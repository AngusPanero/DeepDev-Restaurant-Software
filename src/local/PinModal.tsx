import { useEffect, useState, type ReactNode } from "react";
import { DeviceError, messageFor } from "./deviceApi";
import "./pinModal.css";

// ─────────────────────────────────────────────────────────────────────────────
// Clave antes de una acción con plata (cobrar, cerrar mesa): se abre un modal
// con el teclado listo. Se tipea con los botones en el celular o la tablet, o
// con el teclado físico en la caja (números, Borrar, Enter, Escape). La clave
// nunca queda escrita en la pantalla: se manda y se borra.
// ─────────────────────────────────────────────────────────────────────────────

// Teclado numérico (también lo usan el emparejamiento y la entrada del personal)
export function Keypad({ length, min, value, onChange, onSubmit, busy, submitLabel }: {
    length: number; min: number; value: string; onChange: (v: string) => void; onSubmit: () => void; busy: boolean; submitLabel: string;
}) {
    const press = (d: string) => { if (value.length < length) onChange(value + d); };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (/^\d$/.test(e.key)) press(e.key);
            else if (e.key === "Backspace") onChange(value.slice(0, -1));
            else if (e.key === "Enter") onSubmit();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });
    return (
        <div className="lc-keypad">
            <p className="lc-dots" aria-label={`${value.length} de ${length} dígitos`}>
                {Array.from({ length }, (_, i) => <span key={i} className={i < value.length ? "lc-dot lc-dot--on" : "lc-dot"} />)}
            </p>
            <div className="lc-keys">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button key={d} type="button" className="lc-key" onClick={() => press(d)}>{d}</button>
                ))}
                <button type="button" className="lc-key lc-key--soft" onClick={() => onChange("")} aria-label="Borrar todo">Borrar</button>
                <button type="button" className="lc-key" onClick={() => press("0")}>0</button>
                <button type="button" className="lc-key lc-key--soft" onClick={() => onChange(value.slice(0, -1))} aria-label="Borrar un dígito">←</button>
            </div>
            <button type="button" className="lc-line lc-line--main" disabled={busy || value.length < min} onClick={onSubmit}>{busy ? "Verificando…" : submitLabel}</button>
        </div>
    );
}


export function PinModal({ title, detail, confirmLabel, onConfirm, onClose, children }: {
    title: string; detail?: string; confirmLabel: string;
    onConfirm: (pin: string) => Promise<void>; // si falla, el error se muestra acá y se puede reintentar
    onClose: () => void;
    children?: ReactNode; // algo más para completar antes de la clave (p. ej. una nota)
}) {
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !busy) onClose(); };
        window.addEventListener("keydown", onKey);
        return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    }, [busy, onClose]);

    const submit = async () => {
        if (busy || !/^\d{4,6}$/.test(pin)) return;
        const sent = pin;
        setPin(""); setBusy(true); setError(null);
        try {
            await onConfirm(sent);
        } catch (e) {
            setError(messageFor(e));
            // Clave bloqueada: no tiene sentido seguir intentando acá
            if (e instanceof DeviceError && e.code === "PIN_LOCKED") setPin("");
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="lc-pm-root">
            <div className="lc-pm-backdrop" onClick={() => !busy && onClose()} aria-hidden="true" />
            <div className="lc-pm" role="dialog" aria-modal="true" aria-label={title}>
                <div className="lc-pm-head">
                    <h3 className="lc-pm-title">{title}</h3>
                    <button type="button" className="lc-sheet-close" onClick={onClose} disabled={busy}>Cancelar</button>
                </div>
                {detail && <p className="lc-pm-detail">{detail}</p>}
                {children}
                <p className="lc-tp-label">Tu clave</p>
                {error && <p className="lc-notice" role="alert">{error}</p>}
                <Keypad length={6} min={4} value={pin} onChange={setPin} onSubmit={submit} busy={busy} submitLabel={confirmLabel} />
            </div>
        </div>
    );
}