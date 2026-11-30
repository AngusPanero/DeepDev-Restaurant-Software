import { useState } from "react";
import { Sheet } from "../local/Sheet";
import { PRICE_REASONS, activeQty, centsToInput, hhmm, messageFor, money, parseCents, signedFetch, type OrderLine } from "../local/deviceApi";
import "./priceForm.css";

// ─────────────────────────────────────────────────────────────────────────────
// Cambiar el precio de una línea desde la caja: descuento puntual, invitación
// o un agregado que no está en la carta. Pide motivo y la clave de caja cada
// vez (aunque la pantalla esté abierta). El back recalcula la cuenta y guarda
// el historial; la cuenta nunca queda por debajo de lo ya cobrado.
// ─────────────────────────────────────────────────────────────────────────────

const QUICK = [10, 20, 50];

export function PriceForm({ keys, tk, orderId, line, currency, onDone, onClose, onError }: {
    keys: CryptoKeyPair; tk: string; orderId: string; line: OrderLine; currency: string;
    onDone: (msg: string) => void; onClose: () => void; onError: (e: unknown) => void;
}) {
    const units = activeQty(line);
    const [value, setValue] = useState(centsToInput(line.unitCents));
    const [reasonCode, setReasonCode] = useState("descuento");
    const [note, setNote] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const cents = parseCents(value);
    const delta = cents === null ? 0 : (cents - line.unitCents) * units;
    const pick = (c: number, reason: string) => { setValue(centsToInput(Math.max(0, Math.round(c)))); setReasonCode(reason); };
    const dirty = cents !== line.unitCents || note.trim() !== "" || pin !== "";

    const submit = async () => {
        setError(null);
        if (cents === null || cents < 0) return setError("Escribí un precio válido.");
        if (cents === line.unitCents) return setError("El precio es el mismo.");
        if (reasonCode === "otro" && note.trim().length < 3) return setError("Escribí el detalle del motivo.");
        if (!/^\d{4,6}$/.test(pin)) return setError("Escribí la clave de caja.");
        setBusy(true);
        const sent = pin;
        setPin("");
        try {
            await signedFetch(keys, "POST", `/device/tables/${tk}/orders/${orderId}/lines/${line.id}/price`, {
                unitCents: cents, reasonCode, ...(note.trim() ? { note: note.trim() } : {}), pin: sent,
            });
            onDone(`${line.name}: ${money(line.unitCents, currency)} → ${money(cents, currency)}.`);
        } catch (e) {
            setError(messageFor(e));
            onError(e);
        } finally {
            setBusy(false);
        }
    };

    return (
        <Sheet title={`Precio · ${line.name}`} aside={units > 1 ? `${units} unidades` : undefined} onClose={onClose} confirmClose={dirty}>
            <div className="lc-pf">
                <div className="lc-pf-now">
                    <label className="lc-pay-field lc-pf-input"><span>Precio por unidad ({currency})</span>
                        <input inputMode="decimal" autoComplete="off" value={value} onChange={(e) => setValue(e.target.value.replace(/[^\d.,]/g, "").slice(0, 10))} /></label>
                    <p className="lc-pf-was">Antes {money(line.unitCents, currency)}</p>
                </div>
                <div className="lc-pf-quick" role="group" aria-label="Atajos">
                    {QUICK.map((p) => (
                        <button key={p} type="button" className="lc-oc-opt" onClick={() => pick(line.unitCents * (1 - p / 100), "descuento")}>−{p} %</button>
                    ))}
                    <button type="button" className="lc-oc-opt" onClick={() => pick(0, "invitacion")}>Invitación</button>
                    <button type="button" className="lc-oc-opt" onClick={() => setValue(centsToInput(line.unitCents))}>Como estaba</button>
                </div>
                <p className={`lc-pf-delta ${delta < 0 ? "lc-pf-delta--down" : delta > 0 ? "lc-pf-delta--up" : ""}`}>
                    {delta === 0 ? "Sin cambio en la cuenta" : `${delta > 0 ? "+" : "−"}${money(Math.abs(delta), currency)} en la cuenta${units > 1 ? ` (${units} × ${money(Math.abs(delta / units), currency)})` : ""}`}
                </p>
                <label className="lc-pay-field"><span>Motivo</span>
                    <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
                        {PRICE_REASONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
                    </select></label>
                <label className="lc-pay-field"><span>{reasonCode === "otro" ? "Detalle (obligatorio)" : "Detalle (opcional)"}</span>
                    <input maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder={reasonCode === "agregado" ? "Con salsa de hongos" : reasonCode === "sin" ? "Sin queso" : "Qué pasó"} /></label>
                {(line.priceChanges?.length ?? 0) > 0 && (
                    <ul className="lc-pf-history" aria-label="Cambios anteriores">
                        {line.priceChanges!.map((c, i) => (
                            <li key={i}>{money(c.fromCents, currency)} → {money(c.toCents, currency)} · {c.reason} · {c.by} · {hhmm(c.at)}</li>
                        ))}
                    </ul>
                )}
                {error && <p className="lc-notice" role="alert">{error}</p>}
                <div className="lc-foot">
                    <label className="lc-pay-field lc-pf-pin"><span>Clave de caja</span>
                        <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
                    <button type="button" className="lc-line lc-line--main" disabled={busy || cents === null} onClick={submit}>
                        {busy ? "Guardando…" : cents === null ? "Precio inválido" : `Cambiar a ${money(cents, currency)}`}
                    </button>
                </div>
            </div>
        </Sheet>
    );
}