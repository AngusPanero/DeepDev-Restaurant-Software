import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { DeviceError, messageFor, signedFetch } from "./deviceApi";
import { taskMessage } from "../encargado/Tasks";
import "../encargado/tasks.css";

// ─────────────────────────────────────────────────────────────────────────────
// Hoja de tareas del empleado. Consulta sus tareas al entrar y cada minuto:
// si hay alguna que le toca (y no la pospuso ni la está haciendo) la hoja se
// abre sola. Por cada tarea: "La estoy haciendo" (un toque), "Realizada" (con
// su clave) o "Posponer 30 min" (se cuenta cada vez; vuelve a abrirse sola a
// la media hora). Cerrar la hoja con tareas sin tocar las pospone: así no se
// esquiva el conteo.
// ─────────────────────────────────────────────────────────────────────────────
interface PendingTask {
    id: string; title: string; description: string; completion: "each" | "one"; occurrence: string; dueAt: string; time: string | null;
    doing: boolean; doingBy: string[]; snoozeCount: number; snoozedUntil: string | null; popup: boolean;
}
const FATAL = ["DEVICE_NOT_PAIRED", "STAFF_SESSION_EXPIRED", "STAFF_LOGIN_REQUIRED", "BRANCH_CLOSED", "OFF_SHIFT", "DEVICE_SIGNATURE"];
const errorText = (e: unknown) => (e instanceof DeviceError ? taskMessage(e.code, e.data) ?? messageFor(e) : messageFor(e));

export function TaskSheet({ keys, open, onOpenChange, onCount, onError }: {
    keys: CryptoKeyPair; open: boolean; onOpenChange: (v: boolean) => void; onCount: (n: number) => void; onError: (e: unknown) => void;
}) {
    const [tasks, setTasks] = useState<PendingTask[]>([]);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [doneFor, setDoneFor] = useState<string | null>(null); // tarea que está pidiendo la clave
    const [pin, setPin] = useState("");
    const touched = useRef<Set<string>>(new Set()); // tareas que tocó en esta apertura

    const load = useCallback(async () => {
        try {
            const r = await signedFetch<{ tasks: PendingTask[] }>(keys, "GET", "/device/tasks/pending");
            setTasks(r.tasks);
            onCount(r.tasks.length);
            if (r.tasks.some((t) => t.popup)) onOpenChange(true);
        } catch (e) {
            if (e instanceof DeviceError && FATAL.includes(e.code)) onError(e);
            // sin internet o un error pasajero: se reintenta en el próximo minuto
        }
    }, [keys, onCount, onOpenChange, onError]);
    useEffect(() => {
        load();
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000);
        const onVis = () => { if (document.visibilityState === "visible") load(); };
        document.addEventListener("visibilitychange", onVis);
        return () => { window.clearInterval(id); document.removeEventListener("visibilitychange", onVis); };
    }, [load]);
    useEffect(() => { if (open) { touched.current = new Set(); setError(null); } }, [open]);

    const act = async (t: PendingTask, kind: "doing" | "snooze" | "done", sentPin?: string) => {
        if (busy) return;
        setBusy(t.id); setError(null);
        try {
            await signedFetch(keys, "POST", `/device/tasks/${encodeURIComponent(t.id)}/${kind}`, { occurrence: t.occurrence, ...(kind === "done" ? { pin: sentPin } : {}) });
            touched.current.add(t.id);
            if (kind === "done") { setDoneFor(null); setPin(""); }
            await load();
        } catch (e) {
            if (e instanceof DeviceError && FATAL.includes(e.code)) { onError(e); return; }
            setError(errorText(e));
            if (e instanceof DeviceError && (e.code === "TASK_ALREADY_DONE" || e.code === "TASK_NOT_DUE")) await load();
        } finally { setBusy(null); }
    };

    // Cerrar sin tocar = posponer las que se habían abierto solas (se cuentan)
    const close = async () => {
        const left = tasks.filter((t) => t.popup && !touched.current.has(t.id));
        onOpenChange(false);
        setDoneFor(null); setPin("");
        for (const t of left) {
            try { await signedFetch(keys, "POST", `/device/tasks/${encodeURIComponent(t.id)}/snooze`, { occurrence: t.occurrence }); } catch { /* se vuelve a abrir en el próximo minuto */ }
        }
        if (left.length) load();
    };

    if (!open || !tasks.length) return null;
    const anyPopupLeft = tasks.some((t) => t.popup && !touched.current.has(t.id));
    return (
        <Sheet title={tasks.length === 1 ? "Tenés una tarea" : `Tenés ${tasks.length} tareas`} onClose={close}>
            <div className="tk-sheet">
                {error && <p className="lc-notice" role="alert">{error}</p>}
                <ul className="tk-sheet-list">
                    {tasks.map((t) => (
                        <li key={`${t.id}-${t.occurrence}`} className={`tk-card ${t.doing ? "tk-card--doing" : ""}`}>
                            <h3 className="tk-card-title">{t.title}</h3>
                            {t.description && <p className="tk-card-desc">{t.description}</p>}
                            <p className="tk-card-meta">
                                {t.time ? `Para las ${t.time}` : "Al entrar"}
                                {t.completion === "one" ? " · la hace una sola persona" : ""}
                                {t.doing ? " · la estás haciendo" : ""}
                                {t.doingBy.length ? ` · ${t.doingBy.join(", ")} la está haciendo` : ""}
                                {t.snoozeCount ? ` · la pospusiste ${t.snoozeCount} ${t.snoozeCount === 1 ? "vez" : "veces"}` : ""}
                            </p>
                            {doneFor === t.id ? (
                                <div className="tk-card-actions">
                                    <label className="tk-pin" htmlFor={`tk-pin-${t.id}`}><span>Tu clave para marcarla realizada</span>
                                        <input id={`tk-pin-${t.id}`} type="password" inputMode="numeric" autoComplete="off" maxLength={6} autoFocus value={pin}
                                            onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                            onKeyDown={(e) => { if (e.key === "Enter" && /^\d{4,6}$/.test(pin)) act(t, "done", pin); }} />
                                    </label>
                                    <button type="button" className="lc-line lc-line--main" disabled={busy === t.id || !/^\d{4,6}$/.test(pin)} onClick={() => act(t, "done", pin)}>Confirmar</button>
                                    <button type="button" className="lc-line" onClick={() => { setDoneFor(null); setPin(""); }}>Cancelar</button>
                                </div>
                            ) : (
                                <div className="tk-card-actions">
                                    {!t.doing && <button type="button" className="lc-line" disabled={busy === t.id} onClick={() => act(t, "doing")}>La estoy haciendo</button>}
                                    <button type="button" className="lc-line lc-line--main" disabled={busy === t.id} onClick={() => { setDoneFor(t.id); setPin(""); }}>Realizada</button>
                                    <button type="button" className="lc-line" disabled={busy === t.id} onClick={() => act(t, "snooze")}>Posponer 30 min</button>
                                </div>
                            )}
                        </li>
                    ))}
                </ul>
                {anyPopupLeft && <p className="lc-meta">Si cerrás sin elegir, las tareas se posponen 30 min y vuelven a aparecer.</p>}
            </div>
        </Sheet>
    );
}