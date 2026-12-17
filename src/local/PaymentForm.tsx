import { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
    DeviceError, PAY_LABELS, PAYMENT_STATUS, REFUND_REASONS, REFUND_STATUS, centsToInput, hhmm, messageFor, money, opId, parseCents, signedFetch,
    type LedgerPayment, type PayMethod, type RefundReason, type TableSession,
} from "./deviceApi";
import { PinModal } from "./PinModal";
import { Sheet } from "./Sheet";
import "./paymentForm.css";

// ─────────────────────────────────────────────────────────────────────────────
// Cobrar una mesa (parcial o total) con la clave del empleado.
//
//   Efectivo · Tarjeta (datáfono propio del local) · Otro: se registran al
//   confirmar con la clave. Del datáfono se puede anotar el nº de operación.
//   QR Stripe: el servidor arma el cobro con SU importe, reserva ese monto en la
//   mesa y devuelve el link de Stripe; acá se dibuja el QR para que el cliente
//   lo escanee y pague en su celular. Lo da por pagado el servidor cuando
//   Stripe lo confirma (este equipo solo consulta el estado).
//   Enlace por mail: el mismo cobro de Stripe, pero el link le llega al cliente por
//   email (pedido por teléfono). Dura hasta 23 h; el mail lo manda contactRouter.
//
// Cobros de la mesa y del día: estado de cada uno y, en la pantalla de caja,
// devolver (parcial o total) o anular con la clave de Caja o del dueño.
// El vuelto del efectivo se calcula acá y no se guarda.
// ─────────────────────────────────────────────────────────────────────────────
const METHODS: PayMethod[] = ["cash", "card", "qr", "other"];
const STRIPE_URL = /^https:\/\/checkout\.stripe\.com\//;
const EMAIL_RE = /^[^\s@]{1,64}@[^\s@]+\.[^\s@]{2,}$/;
const localMsg = (text: string) => new DeviceError(0, "LOCAL_MESSAGE", { text });
// Errores del envío del enlace por mail (contactRouter)
const mailError = (e: unknown): string => {
    const code = (e as { code?: string })?.code;
    return code === "TOO_MANY_EMAILS" ? "ya se mandó 5 veces" : code === "WAIT_A_MINUTE" ? "esperá un minuto para reenviarlo" : code === "NOT_PENDING" ? "el cobro ya no está pendiente"
        : code === "MAIL_FAILED" ? "el servidor de correo no respondió" : code === "VALIDATION_ERROR" ? "revisá el email" : messageFor(e);
};

export function PaymentForm({ keys, tableKey, session, currency, onPaid, onError, onQr, stripeOn = true }: {
    keys: CryptoKeyPair; tableKey: string; session: TableSession; currency: string;
    onPaid: (s: TableSession | null, released: boolean) => void; onError: (e: unknown) => void;
    // Quien muestra el QR: el panel de la mesa (este formulario se desmonta cuando el QR cubre todo lo que resta)
    onQr?: (p: LedgerPayment) => void;
    stripeOn?: boolean; // el back tiene Stripe configurado
}) {
    const pending = session.pendingCents ?? 0;
    const due = Math.max(0, session.totalCents - session.paidCents - pending);
    const [method, setMethod] = useState<PayMethod>("cash");
    const [amount, setAmount] = useState(centsToInput(due));
    const [tip, setTip] = useState("");
    const [given, setGiven] = useState("");
    const [reference, setReference] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    // Un id por intento: si se corta la wifi y se reintenta, el back no lo duplica
    const [op, setOp] = useState(opId);
    const [qr, setQr] = useState<LedgerPayment | null>(null);

    // Cuando cambia lo que resta (otro cobro, otra comanda), el importe se pone en lo que falta
    useEffect(() => { setAmount(centsToInput(due)); }, [due]);

    const amountCents = parseCents(amount);
    const tipCents = tip.trim() ? parseCents(tip) : 0;
    const givenCents = given.trim() ? parseCents(given) : null;
    const change = method === "cash" && givenCents !== null && amountCents !== null ? givenCents - amountCents - (tipCents ?? 0) : null;

    // Qué cobro espera la clave (null = modal cerrado)
    const [asking, setAsking] = useState<{ release: boolean } | null>(null);
    // Enlace por mail: hoja con el email del cliente y la clave
    const [mailing, setMailing] = useState(false);
    const [mailTo, setMailTo] = useState("");
    const [sentTo, setSentTo] = useState<string | null>(null);

    const submit = (release: boolean) => {
        setError(null);
        if (amountCents === null || amountCents <= 0) return setError("Escribí un importe como 25,50.");
        if (amountCents > due) return setError(`Resta pagar ${money(due, currency)}.`);
        if (tipCents === null) return setError("La propina tiene que ser un importe como 2,00.");
        if (method === "card" && reference && !/^[\p{L}\p{N} ._/#-]{0,40}$/u.test(reference)) return setError("El nº de operación solo puede tener letras, números y . _ / # -");
        setAsking({ release: method === "qr" ? false : release });
    };
    const charge = async (pin: string) => {
        if (!asking || amountCents === null) return;
        setBusy(true);
        try {
            if (method === "qr") {
                const d = await signedFetch<{ payment: LedgerPayment }>(keys, "POST", `/device/tables/${encodeURIComponent(tableKey)}/payments/qr`,
                    { clientOpId: op, amountCents, tipCents: tipCents ?? 0, pin });
                setOp(opId());
                setTip("");
                setAsking(null);
                if (onQr) onQr(d.payment); else setQr(d.payment);
                onPaid(null, false); // la mesa recarga: el importe queda reservado
                return;
            }
            const d = await signedFetch<{ session: TableSession; released?: boolean; code?: string }>(keys, "POST", `/device/tables/${encodeURIComponent(tableKey)}/pay`,
                { clientOpId: op, method, amountCents, tipCents: tipCents ?? 0, release: asking.release, pin, ...(method === "card" && reference.trim() ? { reference: reference.trim() } : {}) });
            setOp(opId());
            setGiven(""); setTip(""); setReference("");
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

    // Crear el cobro de Stripe con via "email" y mandar el enlace (misma clave para las dos cosas)
    const sendByMail = async (pin: string) => {
        if (amountCents === null) return;
        const email = mailTo.trim().toLowerCase();
        if (!EMAIL_RE.test(email)) throw localMsg("Escribí un email válido, como cliente@mail.com.");
        setBusy(true);
        try {
            const d = await signedFetch<{ payment: LedgerPayment }>(keys, "POST", `/device/tables/${encodeURIComponent(tableKey)}/payments/qr`,
                { clientOpId: op, amountCents, tipCents: tipCents ?? 0, pin, via: "email" });
            setOp(opId());
            const m = await signedFetch<{ sentTo: string }>(keys, "POST", `/device/payments/${encodeURIComponent(d.payment.id)}/email`, { email, pin })
                .catch((e) => { setError(`El cobro se creó, pero el mail no salió (${mailError(e)}). Podés reenviarlo desde el cobro.`); return null; });
            setTip(""); setMailing(false); setMailTo("");
            setSentTo(m?.sentTo ?? null);
            setQr(d.payment);
            onPaid(null, false); // la mesa recarga: el importe queda reservado hasta que pague
        } catch (e) { onError(e); throw e; }
        finally { setBusy(false); }
    };

    const methods = METHODS.filter((m) => m !== "qr" || stripeOn);
    return (
        <div className="lc-pay">
            <div className="lc-pay-methods" role="radiogroup" aria-label="Forma de pago">
                {methods.map((m) => (
                    <button key={m} type="button" role="radio" aria-checked={method === m} className={`lc-pay-method ${method === m ? "lc-pay-method--on" : ""}`} onClick={() => setMethod(m)}>
                        {PAY_LABELS[m]}
                    </button>
                ))}
            </div>
            {pending > 0 && <p className="lc-pay-pending">Hay {money(pending, currency)} en un QR esperando pago: ya no se pueden cobrar por otro lado.</p>}
            <div className="lc-pay-fields">
                <label className="lc-pay-field"><span>Importe ({currency})</span>
                    <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                <label className="lc-pay-field"><span>Propina</span>
                    <input inputMode="decimal" placeholder="0,00" value={tip} onChange={(e) => setTip(e.target.value)} /></label>
                {method === "cash" && (
                    <label className="lc-pay-field"><span>Entrega el cliente</span>
                        <input inputMode="decimal" placeholder="50,00" value={given} onChange={(e) => setGiven(e.target.value)} /></label>
                )}
                {method === "card" && (
                    <label className="lc-pay-field"><span>Nº de operación (opcional)</span>
                        <input maxLength={40} autoComplete="off" value={reference} onChange={(e) => setReference(e.target.value)} /></label>
                )}
            </div>
            <div className="lc-pay-quick">
                <button type="button" className="lc-oc-opt" onClick={() => setAmount(centsToInput(due))}>Todo ({money(due, currency)})</button>
                {[2, 3, 4].map((n) => due >= n * 100 && (
                    <button key={n} type="button" className="lc-oc-opt" onClick={() => setAmount(centsToInput(Math.ceil(due / n)))}>1/{n}</button>
                ))}
            </div>
            {method === "card" && <p className="lc-meta">Cobrá primero en el datáfono del local y registralo acá cuando lo apruebe.</p>}
            {method === "qr" && <p className="lc-meta">Se genera un QR de Stripe: el cliente lo escanea y paga en su celular (tarjeta, Apple Pay o Google Pay). Vence en 30 minutos. O mandale el enlace por mail (pedido por teléfono): vale hasta 23 horas.</p>}
            {change !== null && <p className={change < 0 ? "lc-notice" : "lc-pay-change"}>{change < 0 ? `Faltan ${money(-change, currency)}` : `Vuelto: ${money(change, currency)}`}</p>}
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {method !== "qr" && amountCents !== null && amountCents === due && session.paidCents + amountCents >= session.totalCents ? (
                <div className="lc-pay-actions">
                    <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={() => submit(true)}>
                        {busy ? "Registrando…" : `Cobrar ${money(amountCents, currency)} y liberar mesa`}
                    </button>
                    <button type="button" className="lc-line" disabled={busy} onClick={() => submit(false)}>Solo cobrar</button>
                </div>
            ) : (
                <div className="lc-pay-actions">
                    <button type="button" className="lc-line lc-line--main" disabled={busy || due === 0} onClick={() => submit(false)}>
                        {busy ? "Registrando…" : method === "qr" ? `Generar QR por ${amountCents ? money(amountCents + (tipCents ?? 0), currency) : ""}` : `Cobrar ${amountCents ? money(amountCents, currency) : ""} en ${PAY_LABELS[method].toLowerCase()}`}
                    </button>
                    {method === "qr" && (
                        <button type="button" className="lc-line" disabled={busy || due === 0} onClick={() => {
                            setError(null);
                            if (amountCents === null || amountCents <= 0) return setError("Escribí un importe como 25,50.");
                            if (amountCents > due) return setError(`Resta pagar ${money(due, currency)}.`);
                            if (tipCents === null) return setError("La propina tiene que ser un importe como 2,00.");
                            setMailing(true);
                        }}>Enviar enlace por mail</button>
                    )}
                </div>
            )}
            {mailing && amountCents !== null && (
                <PinModal title="Enviar enlace de pago por mail" detail={`${money(amountCents + (tipCents ?? 0), currency)}${tipCents ? ` · incluye ${money(tipCents, currency)} de propina` : ""} · vale hasta 23 horas`}
                    confirmLabel="Enviar enlace" onConfirm={sendByMail} onClose={() => setMailing(false)}>
                    <label className="lc-pay-field lc-pay-field--wide"><span>Email del cliente</span>
                        <input type="email" inputMode="email" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={254} placeholder="cliente@mail.com" value={mailTo} onChange={(e) => setMailTo(e.target.value)} />
                    </label>
                    <p className="lc-meta">Le llega un mail con el botón para pagar con Stripe. La mesa se da por pagada sola cuando paga.</p>
                </PinModal>
            )}
            {asking && amountCents !== null && (
                <PinModal
                    title={method === "qr" ? "Generar QR de Stripe" : asking.release ? "Cobrar y liberar mesa" : "Cobrar"}
                    detail={`${money(amountCents, currency)}${tipCents ? ` + ${money(tipCents, currency)} de propina` : ""} · ${PAY_LABELS[method]}`}
                    confirmLabel={method === "qr" ? "Generar QR" : asking.release ? "Cobrar y liberar" : "Cobrar"}
                    onConfirm={charge} onClose={() => setAsking(null)} />
            )}
            {qr && <QrView keys={keys} payment={qr} currency={currency} onError={onError} sentTo={sentTo}
                onClose={() => { setQr(null); setSentTo(null); }} onFinal={() => onPaid(null, false)} />}
        </div>
    );
}

// ── QR de Stripe: dibuja el link, consulta el estado y permite cancelar ──────
export function QrView({ keys, payment, currency, onClose, onFinal, onError, sentTo = null }: {
    keys: CryptoKeyPair; payment: LedgerPayment; currency: string;
    onClose: () => void; onFinal: (p: LedgerPayment) => void; onError: (e: unknown) => void;
    sentTo?: string | null; // a quién se le mandó el enlace (enmascarado)
}) {
    const [mailed, setMailed] = useState<string | null>(sentTo);
    const [mailing, setMailing] = useState(false);
    const [mailTo, setMailTo] = useState("");
    const resend = async (pin: string) => {
        const email = mailTo.trim().toLowerCase();
        if (!EMAIL_RE.test(email)) throw localMsg("Escribí un email válido, como cliente@mail.com.");
        try {
            const m = await signedFetch<{ sentTo: string }>(keys, "POST", `/device/payments/${encodeURIComponent(payment.id)}/email`, { email, pin });
            setMailed(m.sentTo); setMailing(false); setMailTo("");
        } catch (e) { throw (e as { code?: string })?.code === "PIN_INVALID" || (e as { code?: string })?.code === "PIN_LOCKED" ? e : localMsg(`No se pudo mandar: ${mailError(e)}.`); }
    };
    const [p, setP] = useState(payment);
    const [img, setImg] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const url = p.qr?.url && STRIPE_URL.test(p.qr.url) ? p.qr.url : null; // solo links de Stripe

    useEffect(() => {
        if (!url) return;
        let alive = true;
        QRCode.toDataURL(url, { errorCorrectionLevel: "M", margin: 1, width: 560, color: { dark: "#0A1421", light: "#FFFFFF" } })
            .then((d) => { if (alive) setImg(d); }).catch(() => setImg(null));
        return () => { alive = false; };
    }, [url]);
    // Estado: el servidor lo confirma con Stripe (cada 3 s mientras está pendiente)
    useEffect(() => {
        if (p.status !== "pending") return;
        let alive = true;
        const tick = async () => {
            try {
                const d = await signedFetch<{ payment: LedgerPayment }>(keys, "GET", `/device/payments/${encodeURIComponent(p.id)}`);
                if (!alive) return;
                setP(d.payment);
                if (d.payment.status !== "pending") onFinal(d.payment);
            } catch (e) { onError(e); }
        };
        const id = window.setInterval(tick, 3000);
        return () => { alive = false; window.clearInterval(id); };
    }, [keys, p.id, p.status, onFinal, onError]);
    useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);

    const left = p.qr ? Math.max(0, Math.round((new Date(p.qr.expiresAt).getTime() - now) / 1000)) : 0;
    const cancel = async () => {
        setBusy(true); setError(null);
        try {
            const d = await signedFetch<{ payment: LedgerPayment }>(keys, "POST", `/device/payments/${encodeURIComponent(p.id)}/cancel`, {});
            setP(d.payment);
            onFinal(d.payment);
        } catch (e) { onError(e); setError(messageFor(e)); }
        finally { setBusy(false); }
    };
    const total = p.amountCents + p.tipCents;
    return (
        <Sheet title={`Cobro con QR · Mesa ${p.tableLabel}`} aside={money(total, currency)} onClose={onClose}>
            <div className="lc-qr">
                {p.status === "pending" ? (
                    <>
                        <p className="lc-qr-amount">{money(total, currency)}{p.tipCents ? <span className="lc-meta"> · incluye {money(p.tipCents, currency)} de propina</span> : null}</p>
                        {img ? <img className="lc-qr-img" src={img} alt={`QR para pagar ${money(total, currency)} con Stripe`} width={280} height={280} /> : <p className="lc-meta">Armando el QR…</p>}
                        {mailed && <p className="lc-pay-change">Enlace enviado a {mailed}</p>}
                        <p className="lc-qr-state" role="status" aria-live="polite">Esperando que el cliente pague · vence en {left >= 3600 ? `${Math.floor(left / 3600)} h ${Math.floor((left % 3600) / 60)} min` : `${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}`}</p>
                        {p.lastError && <p className="lc-notice">El último intento fue rechazado ({p.lastError}). El cliente puede probar con otra tarjeta.</p>}
                        <div className="lc-qr-actions">
                            <button type="button" className="lc-line" onClick={onClose}>Cerrar (el QR sigue activo)</button>
                            <button type="button" className="lc-line" onClick={() => setMailing(true)}>{mailed ? "Reenviar por mail" : "Enviar por mail"}</button>
                            <button type="button" className="lc-line lc-line--danger" disabled={busy} onClick={cancel}>Cancelar QR</button>
                        </div>
                    </>
                ) : (
                    <>
                        <p className={`lc-qr-final lc-qr-final--${p.status}`} role="status">{p.status === "succeeded" ? `Pagado: ${money(total, currency)}` : PAYMENT_STATUS[p.status]}</p>
                        {p.status === "review" && <p className="lc-meta">Stripe cobró, pero algo no cuadraba: se devolvió automáticamente. Avisale a caja.</p>}
                        <button type="button" className="lc-line lc-line--main" onClick={onClose}>Listo</button>
                    </>
                )}
                {error && <p className="lc-notice" role="alert">{error}</p>}
            </div>
            {mailing && (
                <PinModal title="Enviar enlace de pago por mail" detail={money(total, currency)} confirmLabel="Enviar enlace" onConfirm={resend} onClose={() => setMailing(false)}>
                    <label className="lc-pay-field lc-pay-field--wide"><span>Email del cliente</span>
                        <input type="email" inputMode="email" autoComplete="off" autoCapitalize="off" spellCheck={false} maxLength={254} placeholder="cliente@mail.com" value={mailTo} onChange={(e) => setMailTo(e.target.value)} />
                    </label>
                </PinModal>
            )}
        </Sheet>
    );
}

// ── Lista de cobros (de una mesa o del día) con devoluciones para caja ───────
export function PaymentsList({ keys, payments, currency, canRefund, onChanged, onError, showTable = false, onDetail }: {
    keys: CryptoKeyPair; payments: LedgerPayment[]; currency: string; canRefund: boolean;
    onChanged: () => void; onError: (e: unknown) => void; showTable?: boolean;
    onDetail?: (p: LedgerPayment) => void; // caja: ver qué se cobró en esa mesa (solo mesas ya cerradas)
}) {
    const [qr, setQr] = useState<LedgerPayment | null>(null);
    const [refund, setRefund] = useState<{ p: LedgerPayment; voidAll: boolean } | null>(null);
    if (!payments.length) return null;
    return (
        <>
            <ul className="lc-paylist">
                {payments.map((p) => (
                    <li key={p.id} className={`lc-paylist-row lc-paylist-row--${p.status}`}>
                        <div className="lc-paylist-main">
                            <p className="lc-paylist-title">
                                {showTable && <span className="lc-paylist-table">{p.tableKey === "online" ? p.tableLabel : `Mesa ${p.tableLabel}`} · </span>}
                                {PAY_LABELS[p.method]} · {hhmm(p.at)} · {p.by}
                                {p.reference && <span className="lc-meta"> · op. {p.reference}</span>}
                            </p>
                            <p className="lc-paylist-sub">
                                <span className="lc-paylist-status">{PAYMENT_STATUS[p.status]}</span>
                                {p.refundedCents > 0 && <span className="lc-paylist-ref"> · devuelto {money(p.refundedCents, currency)}</span>}
                                {p.disputed && <span className="lc-paylist-ref"> · disputa abierta en Stripe</span>}
                                {p.closed && <span className="lc-meta"> · mesa cerrada</span>}
                            </p>
                            {p.refunds.length > 0 && (
                                <ul className="lc-paylist-refunds">
                                    {p.refunds.map((r) => (
                                        <li key={r.id}>{money(r.amountCents, currency)} · {REFUND_REASONS[r.reason]}{r.note ? ` (“${r.note}”)` : ""} · {REFUND_STATUS[r.status] ?? r.status} · {r.by} · {hhmm(r.at)}</li>
                                    ))}
                                </ul>
                            )}
                        </div>
                        <div className="lc-paylist-side">
                            <span className="lc-paylist-amount">{money(p.amountCents, currency)}{p.tipCents ? <span className="lc-meta"> + {money(p.tipCents, currency)}</span> : null}</span>
                            <div className="lc-paylist-acts">
                                {p.status === "pending" && p.qr && <button type="button" className="lc-tp-act" onClick={() => setQr(p)}>Ver QR</button>}
                                {onDetail && p.closed && <button type="button" className="lc-tp-act" onClick={() => onDetail(p)}>{p.tableKey === "online" ? "Ver pedido" : "Ver mesa"}</button>}
                                {canRefund && p.refundableCents > 0 && (
                                    <>
                                        <button type="button" className="lc-tp-act" onClick={() => setRefund({ p, voidAll: false })}>Devolver</button>
                                        {p.refundedCents === 0 && <button type="button" className="lc-tp-act lc-tp-act--danger" onClick={() => setRefund({ p, voidAll: true })}>Anular</button>}
                                    </>
                                )}
                            </div>
                        </div>
                    </li>
                ))}
            </ul>
            {qr && <QrView keys={keys} payment={qr} currency={currency} onError={onError} onClose={() => { setQr(null); onChanged(); }} onFinal={() => onChanged()} />}
            {refund && <RefundSheet keys={keys} payment={refund.p} voidAll={refund.voidAll} currency={currency} onError={onError}
                onClose={() => setRefund(null)} onDone={() => { setRefund(null); onChanged(); }} />}
        </>
    );
}

// ── Devolver / anular: importe, motivo y clave de Caja o del dueño ───────────
function RefundSheet({ keys, payment, voidAll, currency, onClose, onDone, onError }: {
    keys: CryptoKeyPair; payment: LedgerPayment; voidAll: boolean; currency: string;
    onClose: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
    const [amount, setAmount] = useState(centsToInput(payment.refundableCents));
    const [reason, setReason] = useState<RefundReason>(voidAll ? "anulacion" : "cliente");
    const [note, setNote] = useState("");
    const [pin, setPin] = useState("");
    const [op] = useState(opId);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const cents = voidAll ? payment.refundableCents : parseCents(amount);
    const send = useCallback(async () => {
        setError(null);
        if (cents === null || cents <= 0) return setError("Escribí un importe como 5,00.");
        if (cents > payment.refundableCents) return setError(`Se puede devolver hasta ${money(payment.refundableCents, currency)}.`);
        if (!/^\d{4,6}$/.test(pin)) return setError("Escribí tu clave.");
        if (/[\u0000-\u001f]/.test(note)) return setError("La nota tiene caracteres no permitidos.");
        const sent = pin;
        setPin(""); setBusy(true);
        try {
            await signedFetch(keys, "POST", `/device/payments/${encodeURIComponent(payment.id)}/refund`, {
                clientOpId: op, reason, pin: sent, ...(voidAll ? {} : { amountCents: cents }), ...(note.trim() ? { note: note.trim() } : {}),
            });
            onDone();
        } catch (e) { onError(e); setError(messageFor(e)); }
        finally { setBusy(false); }
    }, [cents, payment, currency, pin, note, keys, op, reason, voidAll, onDone, onError]);
    const stripeSide = payment.provider === "stripe";
    return (
        <Sheet title={`${voidAll ? "Anular cobro" : "Devolver"} · Mesa ${payment.tableLabel}`} aside={`${PAY_LABELS[payment.method]} · ${money(payment.amountCents + payment.tipCents, currency)}`} onClose={onClose}>
            <div className="lc-refund">
                <p className="lc-meta">
                    {stripeSide
                        ? "La devolución se hace en Stripe a la misma tarjeta del cliente. Suele tardar entre 5 y 10 días en verse en su cuenta."
                        : payment.method === "cash"
                            ? "Devolvé el efectivo al cliente: acá queda registrado."
                            : "Hacé la devolución en el datáfono del local: acá queda registrada."}
                    {payment.closed ? " La mesa ya está cerrada: se descuenta de la venta." : " Se descuenta de lo cobrado en la mesa."}
                </p>
                {!voidAll && (
                    <label className="lc-pay-field"><span>Importe a devolver (máx. {money(payment.refundableCents, currency)})</span>
                        <input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                )}
                <label className="lc-pay-field"><span>Motivo</span>
                    <select value={reason} onChange={(e) => setReason(e.target.value as RefundReason)}>
                        {(Object.keys(REFUND_REASONS) as RefundReason[]).map((k) => <option key={k} value={k}>{REFUND_REASONS[k]}</option>)}
                    </select></label>
                <label className="lc-pay-field"><span>Nota (opcional)</span>
                    <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                <label className="lc-pay-field"><span>Tu clave</span>
                    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={(e) => { if (e.key === "Enter") send(); }} /></label>
                {error && <p className="lc-notice" role="alert">{error}</p>}
                <div className="lc-qr-actions">
                    <button type="button" className="lc-line lc-line--danger" disabled={busy} onClick={send}>
                        {busy ? "Procesando…" : voidAll ? `Anular y devolver ${money(payment.refundableCents, currency)}` : `Devolver ${cents ? money(cents, currency) : ""}`}
                    </button>
                    <button type="button" className="lc-line" onClick={onClose}>Volver</button>
                </div>
            </div>
        </Sheet>
    );
}