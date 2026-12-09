import { useCallback, useEffect, useState } from "react";
import { Keypad } from "./PinModal";
import { DeviceError, ROLE_LABELS, hhmm, messageFor, signedFetch, type StaffItem } from "./deviceApi";
import {
    addDays, dayLong, fmtMin, mondayOf, monthEnd, monthStart, shiftsText, dayStatusText, STATUS_LABELS, ABSENCE_LABELS, type DayReport,
} from "../encargado/Schedule";
import "./clockSheet.css";

// ─────────────────────────────────────────────────────────────────────────────
// Fichaje y "Mi horario" en el equipo del local.
//
// Fichar: se elige el nombre, entrada o salida, y la clave. El navegador da la
// ubicación (gratis, sin servicios de mapas) y el SERVIDOR mide la distancia al
// local y pone la hora: desde la calle, en camino o con la hora del equipo
// cambiada no sirve. Sin internet no se ficha.
//
// Mi horario: lo publicado y los fichajes propios (derecho del trabajador a ver
// su registro de jornada). Nada de horas extra ni de otros empleados.
// ─────────────────────────────────────────────────────────────────────────────
interface ClockResult {
    action: "in" | "out"; at: string; name: string; shift?: { start: string; end: string } | null; lateMin?: number; earlyMin?: number;
    forgotBefore?: string | null; inAt?: string; minutes?: number; outside?: boolean; distanceM?: number;
}
type Step = { kind: "who" } | { kind: "action"; who: StaffItem } | { kind: "pin"; who: StaffItem; action: "in" | "out" } | { kind: "done"; result: ClockResult };

// Ubicación del equipo en este momento (sin caché: una posición vieja no sirve)
function currentPosition(): Promise<GeolocationPosition> {
    return new Promise((resolve, reject) => {
        if (!("geolocation" in navigator)) return reject(new Error("NO_GEO"));
        navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    });
}
function geoErrorText(e: unknown) {
    const code = (e as GeolocationPositionError)?.code;
    if (code === 1) return "Este equipo no tiene permiso de ubicación para la app. Activalo en los ajustes del navegador (o del teléfono) para este sitio y probá de nuevo.";
    if (code === 3) return "La ubicación tardó demasiado. Acercate a una ventana o activá el GPS y probá de nuevo.";
    if (code === 2) return "El equipo no pudo saber dónde está. Activá la ubicación (GPS o wifi) y probá de nuevo.";
    return "Este navegador no da la ubicación: no se puede fichar desde acá.";
}

export function ClockPanel({ keys, staff, onClose, onError }: { keys: CryptoKeyPair; staff: StaffItem[]; onClose: () => void; onError: (e: unknown) => void }) {
    const [step, setStep] = useState<Step>({ kind: "who" });
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [locating, setLocating] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Después de fichar, vuelve sola a la lista
    useEffect(() => {
        if (step.kind !== "done") return;
        const id = window.setTimeout(() => setStep({ kind: "who" }), 8000);
        return () => window.clearTimeout(id);
    }, [step]);

    const submit = async () => {
        if (step.kind !== "pin" || busy || !/^\d{4,6}$/.test(pin)) return;
        const sent = pin;
        setPin(""); setBusy(true); setError(null);
        try {
            setLocating(true);
            let pos: GeolocationPosition;
            try { pos = await currentPosition(); } catch (e) { setError(geoErrorText(e)); return; } finally { setLocating(false); }
            const result = await signedFetch<ClockResult>(keys, "POST", "/device/clock", {
                employeeId: step.who.id, pin: sent, action: step.action,
                geo: { lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy },
            });
            setStep({ kind: "done", result });
        } catch (e) {
            if (e instanceof DeviceError && ["DEVICE_NOT_PAIRED", "DEVICE_SIGNATURE", "RESTAURANT_DISABLED", "BRANCH_INACTIVE"].includes(e.code)) { onError(e); return; }
            setError(messageFor(e));
            if (e instanceof DeviceError && e.code === "PIN_LOCKED") setStep({ kind: "who" });
        } finally { setBusy(false); }
    };

    return (
        <div className="lc-split lc-ck">
            <div>
                <p className="lc-kicker"><span>—</span> Fichar</p>
                {step.kind === "who" && <h1 className="lc-title">¿Quién ficha?</h1>}
                {step.kind === "action" && <h1 className="lc-title">Hola, {step.who.name}</h1>}
                {step.kind === "pin" && <h1 className="lc-title">{step.action === "in" ? "Entrada" : "Salida"} · {step.who.name}</h1>}
                {step.kind === "done" && (
                    <div className="lc-ck-done" role="status">
                        <h1 className="lc-title">{step.result.action === "in" ? "Entrada fichada" : "Salida fichada"}</h1>
                        <p className="lc-ck-time">{hhmm(step.result.at)}</p>
                        <p className="lc-text">
                            {step.result.name}
                            {step.result.action === "in" && step.result.shift ? ` · turno ${step.result.shift.start}–${step.result.shift.end}` : ""}
                            {step.result.action === "in" && !step.result.shift ? " · hoy no tenías turno publicado" : ""}
                            {step.result.action === "out" && typeof step.result.minutes === "number" ? ` · trabajaste ${fmtMin(step.result.minutes)} desde las ${hhmm(step.result.inAt ?? step.result.at)}` : ""}
                        </p>
                        {!!step.result.lateMin && <p className="lc-ck-late">Llegaste {fmtMin(step.result.lateMin)} tarde.</p>}
                        {!!step.result.earlyMin && <p className="lc-ck-late">Fichaste {fmtMin(step.result.earlyMin)} antes de tu turno: queda para que lo revisen.</p>}
                        {step.result.forgotBefore && <p className="lc-ck-late">Tu entrada del {new Date(step.result.forgotBefore).toLocaleDateString("es-ES")} había quedado sin salida: la cerró el sistema y la revisa el dueño.</p>}
                        {step.result.outside && <p className="lc-ck-late">Fichaste la salida lejos del local{typeof step.result.distanceM === "number" ? ` (a ${step.result.distanceM} m)` : ""}. Quedó registrada y la revisa el dueño.</p>}
                    </div>
                )}
                {error && <p className="lc-notice" role="alert">{error}</p>}

                {step.kind === "who" && (
                    <ul className="lc-staff">
                        {staff.map((s) => (
                            <li key={s.id}>
                                <button type="button" className="lc-person" disabled={s.locked} onClick={() => { setStep({ kind: "action", who: s }); setError(null); }}>
                                    <span className="lc-person-name">{s.name}</span>
                                    <span className="lc-person-role">{s.locked ? "Bloqueado" : ROLE_LABELS[s.role]}</span>
                                </button>
                            </li>
                        ))}
                        {!staff.length && <li className="lc-meta">No hay personal con horario en este local.</li>}
                    </ul>
                )}
                {step.kind === "action" && (
                    <div className="lc-ck-actions">
                        <button type="button" className="lc-ck-big" onClick={() => { setStep({ kind: "pin", who: step.who, action: "in" }); setPin(""); }}>Fichar entrada</button>
                        <button type="button" className="lc-ck-big" onClick={() => { setStep({ kind: "pin", who: step.who, action: "out" }); setPin(""); }}>Fichar salida</button>
                    </div>
                )}
                {step.kind === "pin" && <p className="lc-meta">{step.action === "in" ? "Al confirmar, el equipo pide la ubicación para comprobar que estás en el local." : "Al confirmar, el equipo pide la ubicación. Si estás lejos del local, la salida se registra igual y la revisa el dueño."} No se guarda dónde estás: solo la distancia al local.</p>}
                <div className="lc-foot">
                    {step.kind === "action" || step.kind === "pin" ? <button type="button" className="lc-line" onClick={() => { setStep({ kind: "who" }); setPin(""); setError(null); }}>← No soy yo</button> : null}
                    {step.kind === "done" && <button type="button" className="lc-line lc-line--main" onClick={() => setStep({ kind: "who" })}>Listo</button>}
                    <button type="button" className="lc-line" onClick={onClose}>Volver a entrar al equipo</button>
                </div>
            </div>
            {step.kind === "pin" && <Keypad length={6} min={4} value={pin} onChange={setPin} onSubmit={submit} busy={busy} submitLabel={locating ? "Buscando ubicación…" : step.action === "in" ? "Fichar entrada" : "Fichar salida"} />}
        </div>
    );
}

// ── Mi horario ────────────────────────────────────────────────────────────────
interface MyResp {
    today: string; timezone: string; from: string; to: string; clock: boolean;
    totals: { plannedMin?: number; plannedDueMin?: number; workedMin?: number; faltas?: number; tardanzas?: number; ausencias?: number };
    days: DayReport[];
}
type Range = "week" | "next" | "month";
const RANGE_LABELS: Record<Range, string> = { week: "Esta semana", next: "Semana que viene", month: "Este mes" };

export function MySchedule({ keys, onError }: { keys: CryptoKeyPair; onError: (e: unknown) => void }) {
    const [range, setRange] = useState<Range>("week");
    const [today, setToday] = useState<string | null>(null);
    const [data, setData] = useState<MyResp | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        // La primera vez se pide la semana con la fecha del equipo; después manda la del servidor
        const base = today ?? new Date().toISOString().slice(0, 10);
        const [from, to] = range === "week" ? [mondayOf(base), addDays(mondayOf(base), 6)] : range === "next" ? [addDays(mondayOf(base), 7), addDays(mondayOf(base), 13)] : [monthStart(base), monthEnd(base)];
        try {
            const d = await signedFetch<MyResp>(keys, "GET", `/device/schedule/me?from=${from}&to=${to}`);
            setData(d); setError(null);
            if (d.today !== today) setToday(d.today);
        } catch (e) {
            if (e instanceof DeviceError && ["STAFF_SESSION_EXPIRED", "STAFF_LOGIN_REQUIRED", "DEVICE_NOT_PAIRED"].includes(e.code)) onError(e);
            setError(messageFor(e));
        }
    }, [keys, range, today, onError]);
    useEffect(() => { load(); }, [load]);

    const t = data?.totals ?? {};
    return (
        <section className="hm lc-ck-my" aria-label="Mi horario">
            <nav className="lc-ck-ranges" aria-label="Período">
                {(Object.keys(RANGE_LABELS) as Range[]).map((r) => (
                    <button key={r} type="button" className={`lc-ck-range ${range === r ? "lc-ck-range--on" : ""}`} aria-pressed={range === r} onClick={() => setRange(r)}>{RANGE_LABELS[r]}</button>
                ))}
            </nav>
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {!data ? <p className="lc-meta">Cargando…</p> : (
                <>
                    <dl className="lc-ck-totals">
                        <div><dt>Horas de turno</dt><dd>{fmtMin(t.plannedMin ?? 0)}</dd></div>
                        {data.clock && <div><dt>Trabajadas (fichadas)</dt><dd>{fmtMin(t.workedMin ?? 0)}</dd></div>}
                        {data.clock && !!t.tardanzas && <div><dt>Llegadas tarde</dt><dd>{t.tardanzas}</dd></div>}
                        {!!t.ausencias && <div><dt>Ausencias</dt><dd>{t.ausencias}</dd></div>}
                    </dl>
                    <ul className="lc-ck-days">
                        {data.days.map((d) => {
                            const isToday = d.date === data.today;
                            const past = d.date < data.today;
                            return (
                                <li key={d.date} className={`lc-ck-day ${isToday ? "lc-ck-day--today" : ""} ${!d.plannedMin && !d.absence ? "lc-ck-day--off" : ""}`}>
                                    <p className="lc-ck-day-date">{isToday ? "Hoy · " : ""}{dayLong(d.date)}</p>
                                    <p className="lc-ck-day-plan">{d.absence ? (ABSENCE_LABELS[d.absence] ?? d.absence) : d.planned.length ? shiftsText(d.planned) : "Libre"}</p>
                                    {data.clock && (past || isToday) && (d.entries.length > 0 || d.status === "falta") && (
                                        <p className={`lc-ck-day-status lc-ck-st--${d.status}`}>{d.status === "falta" ? STATUS_LABELS.falta : dayStatusText(d, data.timezone)}</p>
                                    )}
                                </li>
                            );
                        })}
                    </ul>
                    <p className="lc-meta">Ves el horario publicado. Si algo no coincide con lo que hablaste, avisale al encargado o al dueño.</p>
                </>
            )}
        </section>
    );
}