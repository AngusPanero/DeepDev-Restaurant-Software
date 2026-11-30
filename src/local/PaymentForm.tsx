import { useEffect, useState } from "react";
import { PAY_LABELS, centsToInput, money, opId, parseCents, signedFetch, type PayMethod, type TableSession } from "./deviceApi";
import { PinModal } from "./PinModal";
import "./paymentForm.css";

// ─────────────────────────────────────────────────────────────────────────────
// Registrar un cobro (parcial o total) con la clave del empleado: al tocar
// cualquier "Cobrar" se abre el modal con el teclado listo para la clave. El back
// comprueba que no se cobre de más y que el mismo cobro no entre dos veces.
// El vuelto del efectivo se calcula acá y no se guarda: se guarda lo cobrado.
// ─────────────────────────────────────────────────────────────────────────────
const METHODS: PayMethod[] = ["cash", "card", "qr", "other"];

export function PaymentForm({ keys, tableKey, session, currency, onPaid, onError }: {
    keys: CryptoKeyPair; tableKey: string; session: TableSession; currency: string;
    onPaid: (s: TableSession, released: boolean) => void; onError: (e: unknown) => void;
}) {
    const due = Math.max(0, session.totalCents - session.paidCents);
    const [method, setMethod] = useState<PayMethod>("cash");
    const [amount, setAmount] = useState(centsToInput(due));
    const [tip, setTip] = useState("");
    const [given, setGiven] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Un id por intento: si se corta la wifi y se reintenta, el back no lo duplica
    const [op, setOp] = useState(opId);

    // Cuando cambia lo que resta (otro cobro, otra comanda), el importe se pone en lo que falta
    useEffect(() => { setAmount(centsToInput(due)); }, [due]);

    const amountCents = parseCents(amount);
    const tipCents = tip.trim() ? parseCents(tip) : 0;
    const givenCents = given.trim() ? parseCents(given) : null;
    const change = method === "cash" && givenCents !== null && amountCents !== null ? givenCents - amountCents - (tipCents ?? 0) : null;

    // Qué cobro espera la clave (null = modal cerrado)
    const [asking, setAsking] = useState<{ release: boolean } | null>(null);

    // release = "Cobrar y liberar mesa": cobra y, si queda todo pago, cierra la mesa en el mismo paso
    const submit = (release: boolean) => {
        setError(null);
        if (amountCents === null || amountCents <= 0) return setError("Escribí un importe como 25,50.");
        if (amountCents > due) return setError(`Resta pagar ${money(due, currency)}.`);
        if (tipCents === null) return setError("La propina tiene que ser un importe como 2,00.");
        setAsking({ release });
    };
    // Con la clave del modal: si falla, el error queda en el modal y se puede reintentar
    const charge = async (pin: string) => {
        if (!asking || amountCents === null) return;
        setBusy(true);
        try {
            const d = await signedFetch<{ session: TableSession; released?: boolean; code?: string }>(keys, "POST", `/device/tables/${encodeURIComponent(tableKey)}/pay`,
                { clientOpId: op, method, amountCents, tipCents: tipCents ?? 0, release: asking.release, pin });
            setOp(opId());
            setGiven(""); setTip("");
            setAsking(null);
            if (asking.release && !d.released) setError("El cobro quedó registrado, pero la mesa cambió y no se pudo liberar. Revisá la cuenta y cerrala.");
            onPaid(d.session, !!d.released);
        } catch (e) {
            onError(e);
            throw e;
        } finally {
            setBusy(false);
        }
    };

    return (
        <div className="lc-pay">
            <div className="lc-pay-methods" role="radiogroup" aria-label="Forma de pago">
                {METHODS.map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={method === m} className={`lc-pay-method ${method === m ? "lc-pay-method--on" : ""}`} onClick={() => setMethod(m)}>
                        {PAY_LABELS[m]}
                    </button>
                ))}
            </div>
            <div className="lc-pay-fields">
                <label className="lc-pay-field"><span>Importe ({currency})</span>
                    <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                <label className="lc-pay-field"><span>Propina</span>
                    <input inputMode="decimal" placeholder="0,00" value={tip} onChange={(e) => setTip(e.target.value)} /></label>
                {method === "cash" && (
                    <label className="lc-pay-field"><span>Entrega el cliente</span>
                        <input inputMode="decimal" placeholder="50,00" value={given} onChange={(e) => setGiven(e.target.value)} /></label>
                )}
            </div>
            <div className="lc-pay-quick">
                <button type="button" className="lc-oc-opt" onClick={() => setAmount(centsToInput(due))}>Todo ({money(due, currency)})</button>
                {[2, 3, 4].map((n) => due >= n * 100 && (
                    <button key={n} type="button" className="lc-oc-opt" onClick={() => setAmount(centsToInput(Math.ceil(due / n)))}>1/{n}</button>
                ))}
            </div>
            {change !== null && <p className={change < 0 ? "lc-notice" : "lc-pay-change"}>{change < 0 ? `Faltan ${money(-change, currency)}` : `Vuelto: ${money(change, currency)}`}</p>}
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {/* Si con este cobro queda todo pago, se puede liberar la mesa en el mismo paso.
                "Solo cobrar" deja la mesa abierta (el cliente todavía está sentado). */}
            {amountCents !== null && amountCents === due ? (
                <div className="lc-pay-actions">
                    <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={() => submit(true)}>
                        {busy ? "Registrando…" : `Cobrar ${money(amountCents, currency)} y liberar mesa`}
                    </button>
                    <button type="button" className="lc-line" disabled={busy} onClick={() => submit(false)}>Solo cobrar</button>
                </div>
            ) : (
                <button type="button" className="lc-line lc-line--main" disabled={busy || due === 0} onClick={() => submit(false)}>
                    {busy ? "Registrando…" : `Cobrar ${amountCents ? money(amountCents, currency) : ""} en ${PAY_LABELS[method].toLowerCase()}`}
                </button>
            )}
            {asking && amountCents !== null && (
                <PinModal
                    title={asking.release ? "Cobrar y liberar mesa" : "Cobrar"}
                    detail={`${money(amountCents, currency)}${tipCents ? ` + ${money(tipCents, currency)} de propina` : ""} · ${PAY_LABELS[method]}`}
                    confirmLabel={asking.release ? "Cobrar y liberar" : "Cobrar"}
                    onConfirm={charge} onClose={() => setAsking(null)} />
            )}
        </div>
    );
}