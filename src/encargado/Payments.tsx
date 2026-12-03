import { useCallback, useEffect, useState } from "react";
import { PaymentsList } from "../local/PaymentForm";
import { Sheet } from "../local/Sheet";
import {
    DeviceError, PAY_LABELS, TABLE_TIP_LABELS, centsToInput, getBranchTimezone, hhmm, messageFor, money, opId, parseCents, signedFetch, todayIn,
    type LedgerPayment, type PayMethod, type SaleRow, type TableTip, type TableTipMethod,
} from "../local/deviceApi";

// ─────────────────────────────────────────────────────────────────────────────
// Cobros del día (pantalla de caja): todos los cobros del local con su forma
// de pago y estado, totales por forma de pago y, para Caja o el dueño,
// devolver o anular (también de mesas ya cerradas). El back calcula todo.
//
// "Mesas cerradas": las ventas del día. Si el cliente dejó la propina en la mesa
// (efectivo, o aparte en el datáfono), Caja la carga acá con su clave hasta 24 h
// después del cierre; se suma a la propina de la venta y a las métricas.
// ─────────────────────────────────────────────────────────────────────────────
interface Totals { count: number; amountCents: number; tipCents: number; refundedCents: number }
// Descuentos del club del día (cupones y puntos): solo si el restaurante tiene el módulo
interface DayDiscounts { totalCents: number; list: { table: string; at: string; amountCents: number; kind: "coupon" | "points" | null; label: string }[] }
interface DayPayments {
    date: string; currency: string; stripe: boolean; totals: Partial<Record<PayMethod, Totals>>; payments: LedgerPayment[];
    tableTips?: Partial<Record<TableTipMethod, { count: number; amountCents: number }>>;
}
interface DaySales { date: string; currency: string; sales: SaleRow[] }
const addDays = (ymd: string, n: number) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const FILTERS: { id: string; label: string; test: (p: LedgerPayment) => boolean }[] = [
    { id: "todos", label: "Todos", test: () => true },
    { id: "cobrados", label: "Cobrados", test: (p) => p.status === "succeeded" },
    { id: "pendientes", label: "QR pendientes", test: (p) => p.status === "pending" },
    { id: "devueltos", label: "Con devolución", test: (p) => p.refundedCents > 0 },
    { id: "problemas", label: "A revisar", test: (p) => p.status === "review" || p.disputed },
];

export function Payments({ keys, onError }: { keys: CryptoKeyPair; onError: (e: unknown) => void }) {
    const today = todayIn(getBranchTimezone());
    const [date, setDate] = useState(today);
    const [day, setDay] = useState<DayPayments | null>(null);
    const [filter, setFilter] = useState("todos");
    const [error, setError] = useState<string | null>(null);
    const [discounts, setDiscounts] = useState<DayDiscounts | null>(null);
    const [view, setView] = useState<"cobros" | "mesas">("cobros");
    const [sales, setSales] = useState<DaySales | null>(null);
    const [tipFor, setTipFor] = useState<SaleRow | null>(null);
    const load = useCallback(async () => {
        try {
            const q = `date=${encodeURIComponent(date)}`;
            const [d, s] = await Promise.all([
                signedFetch<DayPayments>(keys, "GET", `/device/payments?${q}`),
                signedFetch<DaySales>(keys, "GET", `/device/sales?${q}`),
            ]);
            setDay(d);
            setSales(s);
            // La hoja abierta se actualiza con lo último del servidor
            setTipFor((cur) => (cur ? s.sales.find((x) => x.id === cur.id) ?? null : null));
            setError(null);
        } catch (e) { onError(e); setError(messageFor(e)); }
        // Sin el módulo del club el back responde MODULE_REQUIRED: se oculta sin error
        try {
            setDiscounts(await signedFetch<DayDiscounts>(keys, "GET", `/device/club/discounts?date=${encodeURIComponent(date)}`));
        } catch (e) {
            setDiscounts(null);
            if (!(e instanceof DeviceError && (e.code === "MODULE_REQUIRED" || e.code === "FORBIDDEN"))) onError(e);
        }
    }, [keys, date, onError]);
    useEffect(() => { setDay(null); setSales(null); load(); }, [load]);
    useEffect(() => {
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 15_000);
        return () => window.clearInterval(id);
    }, [load]);

    const cur = day?.currency ?? "EUR";
    const totals = Object.entries(day?.totals ?? {}) as [PayMethod, Totals][];
    const tableTips = Object.entries(day?.tableTips ?? {}) as [TableTipMethod, { count: number; amountCents: number }][];
    const tableTipTotal = tableTips.reduce((n, [, t]) => n + t.amountCents, 0);
    const net = totals.reduce((n, [, t]) => n + t.amountCents + t.tipCents - t.refundedCents, 0) + tableTipTotal;
    const shown = (day?.payments ?? []).filter(FILTERS.find((f) => f.id === filter)!.test);
    return (
        <section className="lc-cob" aria-label="Cobros del día">
            <header className="lc-cob-head">
                <h2 className="lc-cob-title">Cobros</h2>
                <div className="lc-cob-day">
                    <button type="button" className="lc-tp-act" onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">←</button>
                    <input type="date" value={date} max={today} onChange={(e) => e.target.value && setDate(e.target.value)} aria-label="Día" />
                    <button type="button" className="lc-tp-act" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">→</button>
                    {date !== today && <button type="button" className="lc-tp-act" onClick={() => setDate(today)}>Hoy</button>}
                </div>
            </header>
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {day && (
                <dl className="lc-cob-totals">
                    {totals.map(([m, t]) => (
                        <div key={m}>
                            <dt>{PAY_LABELS[m]} · {t.count}</dt>
                            <dd>{money(t.amountCents + t.tipCents - t.refundedCents, cur)}</dd>
                            <dd className="lc-meta">{t.tipCents ? `${money(t.tipCents, cur)} propina` : ""}{t.refundedCents ? `${t.tipCents ? " · " : ""}${money(t.refundedCents, cur)} devuelto` : ""}</dd>
                        </div>
                    ))}
                    {tableTipTotal > 0 && (
                        <div>
                            <dt>Propina en mesa · {tableTips.reduce((n, [, t]) => n + t.count, 0)}</dt>
                            <dd>{money(tableTipTotal, cur)}</dd>
                            <dd className="lc-meta">{tableTips.map(([m, t]) => `${money(t.amountCents, cur)} ${m === "cash" ? "efectivo" : "tarjeta"}`).join(" · ")}</dd>
                        </div>
                    )}
                    <div className="lc-cob-net"><dt>Neto del día</dt><dd>{money(net, cur)}</dd></div>
                </dl>
            )}
            {discounts && discounts.list.length > 0 && (
                <p className="lc-meta">
                    Descuentos del club: {money(discounts.totalCents, cur)} en {discounts.list.length} {discounts.list.length === 1 ? "mesa" : "mesas"}
                    {" · "}{discounts.list.filter((d) => d.kind === "coupon").length} con cupón · {discounts.list.filter((d) => d.kind === "points").length} con puntos
                </p>
            )}
            {day && !day.stripe && <p className="lc-meta">Stripe no está configurado: los cobros con QR están apagados.</p>}
            <div className="lc-cob-filters" role="tablist" aria-label="Ver">
                <button type="button" role="tab" aria-selected={view === "cobros"} className={`lc-pay-method ${view === "cobros" ? "lc-pay-method--on" : ""}`} onClick={() => setView("cobros")}>Cobros</button>
                <button type="button" role="tab" aria-selected={view === "mesas"} className={`lc-pay-method ${view === "mesas" ? "lc-pay-method--on" : ""}`} onClick={() => setView("mesas")}>
                    Mesas cerradas{sales ? ` · ${sales.sales.length}` : ""}
                </button>
            </div>
            {view === "cobros" ? (
                <>
                    <div className="lc-cob-filters" role="radiogroup" aria-label="Filtrar cobros">
                        {FILTERS.map((f) => (
                            <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className={`lc-pay-method ${filter === f.id ? "lc-pay-method--on" : ""}`} onClick={() => setFilter(f.id)}>{f.label}</button>
                        ))}
                    </div>
                    {!day ? <p className="lc-meta">Cargando…</p> : !shown.length ? <p className="lc-meta">No hay cobros{filter !== "todos" ? " con ese filtro" : " este día"}.</p> : (
                        <PaymentsList keys={keys} payments={shown} currency={cur} canRefund showTable onChanged={load} onError={onError} />
                    )}
                </>
            ) : !sales ? <p className="lc-meta">Cargando…</p> : !sales.sales.length ? <p className="lc-meta">No se cerró ninguna mesa este día.</p> : (
                <ul className="lc-paylist">
                    {sales.sales.map((s) => (
                        <li key={s.id} className="lc-paylist-row lc-paylist-row--succeeded">
                            <div className="lc-paylist-main">
                                <p className="lc-paylist-title">
                                    <span className="lc-paylist-table">Mesa {s.tableLabel} · </span>
                                    {hhmm(s.openedAt)}–{hhmm(s.closedAt)}{s.openedBy ? ` · ${s.openedBy}` : ""}
                                </p>
                                <p className="lc-paylist-sub">
                                    {s.guests ? `${s.guests} ${s.guests === 1 ? "comensal" : "comensales"} · ` : ""}cobrado {money(s.paidCents, cur)}
                                    {s.discountCents > 0 && ` · descuento ${money(s.discountCents, cur)}`}
                                    {s.refundedCents > 0 && <span className="lc-paylist-ref"> · devuelto {money(s.refundedCents, cur)}</span>}
                                </p>
                                {s.tableTips.length > 0 && (
                                    <ul className="lc-paylist-refunds">
                                        {s.tableTips.map((t) => (
                                            <li key={t.id} className={t.voided ? "lc-cob-tip--void" : ""}>
                                                Propina en mesa {money(t.amountCents, cur)} · {TABLE_TIP_LABELS[t.method]} · {t.by} · {hhmm(t.at)}
                                                {t.voided && ` · anulada${t.voidedBy ? ` por ${t.voidedBy}` : ""}`}
                                            </li>
                                        ))}
                                    </ul>
                                )}
                            </div>
                            <div className="lc-paylist-side">
                                <span className="lc-paylist-amount">{money(s.paidCents - s.refundedCents, cur)}{s.tipCents ? <span className="lc-meta"> + {money(s.tipCents, cur)}</span> : null}</span>
                                <div className="lc-paylist-acts">
                                    {s.canTip
                                        ? <button type="button" className="lc-tp-act" onClick={() => setTipFor(s)}>Ingresar propina</button>
                                        : s.tableTips.some((t) => !t.voided) ? null : <span className="lc-meta">Plazo de propina vencido</span>}
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {tipFor && <TipSheet keys={keys} sale={tipFor} currency={cur} onError={onError} onClose={() => setTipFor(null)} onDone={load} />}
        </section>
    );
}

// ── Propina que quedó en la mesa: importe, forma y clave de Caja o del dueño ──
// También muestra las ya cargadas, para anular una equivocada (queda registrada).
function TipSheet({ keys, sale, currency, onClose, onDone, onError }: {
    keys: CryptoKeyPair; sale: SaleRow; currency: string; onClose: () => void; onDone: () => void; onError: (e: unknown) => void;
}) {
    const [amount, setAmount] = useState("");
    const [method, setMethod] = useState<TableTipMethod>("cash");
    const [pin, setPin] = useState("");
    const [op, setOp] = useState(opId);
    const [voiding, setVoiding] = useState<TableTip | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const cents = parseCents(amount);
    const active = sale.tableTips.filter((t) => !t.voided);

    const send = async () => {
        setError(null); setOk(null);
        if (!voiding && (cents === null || cents <= 0)) return setError("Escribí un importe como 5,00.");
        if (!voiding && cents !== null && cents > 50_000) return setError(`La propina puede ser de hasta ${money(50_000, currency)}.`);
        if (!/^\d{4,6}$/.test(pin)) return setError("Escribí tu clave.");
        const sent = pin;
        setPin(""); setBusy(true);
        try {
            if (voiding) {
                await signedFetch(keys, "POST", `/device/sales/${encodeURIComponent(sale.id)}/tips/${encodeURIComponent(voiding.id)}/void`, { pin: sent });
                setOk(`Propina de ${money(voiding.amountCents, currency)} anulada.`);
                setVoiding(null);
            } else {
                await signedFetch(keys, "POST", `/device/sales/${encodeURIComponent(sale.id)}/tips`, { clientOpId: op, amountCents: cents, method, pin: sent });
                setOk(`Propina de ${money(cents!, currency)} sumada a la mesa ${sale.tableLabel}.`);
                setAmount("");
                setOp(opId()); // la próxima carga es otra operación
            }
            onDone();
        } catch (e) { onError(e); setError(messageFor(e)); }
        finally { setBusy(false); }
    };

    return (
        <Sheet title={`Propina en mesa · Mesa ${sale.tableLabel}`} aside={`Cobrado ${money(sale.paidCents - sale.refundedCents, currency)} · propina ${money(sale.tipCents, currency)}`} onClose={onClose}>
            <div className="lc-refund">
                <p className="lc-meta">
                    Para la propina que el cliente dejó en la mesa al irse. Se suma a la propina de esta venta y queda registrada con tu nombre.
                    Se puede cargar o anular hasta las {hhmm(sale.tipUntil)} del día siguiente al cierre.
                </p>
                {sale.chargeTipCents > 0 && <p className="lc-meta">Al cobrar ya se cargaron {money(sale.chargeTipCents, currency)} de propina.</p>}
                {active.length > 0 && (
                    <ul className="lc-paylist-refunds">
                        {active.map((t) => (
                            <li key={t.id}>
                                {money(t.amountCents, currency)} · {TABLE_TIP_LABELS[t.method]} · {t.by} · {hhmm(t.at)}{" "}
                                <button type="button" className="lc-tp-act lc-tp-act--danger" aria-pressed={voiding?.id === t.id}
                                    onClick={() => { setVoiding(voiding?.id === t.id ? null : t); setError(null); setOk(null); }}>
                                    {voiding?.id === t.id ? "No anular" : "Anular"}
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                {voiding ? (
                    <p className="lc-notice" role="status">Vas a anular la propina de {money(voiding.amountCents, currency)} ({TABLE_TIP_LABELS[voiding.method].toLowerCase()}). Confirmá con tu clave.</p>
                ) : (
                    <>
                        <label className="lc-pay-field"><span>Importe de la propina</span>
                            <input inputMode="decimal" placeholder={centsToInput(500)} value={amount} onChange={(e) => setAmount(e.target.value)} /></label>
                        <div className="lc-cob-filters" role="radiogroup" aria-label="Forma de la propina">
                            {(Object.keys(TABLE_TIP_LABELS) as TableTipMethod[]).map((m) => (
                                <button key={m} type="button" role="radio" aria-checked={method === m} className={`lc-pay-method ${method === m ? "lc-pay-method--on" : ""}`} onClick={() => setMethod(m)}>{TABLE_TIP_LABELS[m]}</button>
                            ))}
                        </div>
                    </>
                )}
                <label className="lc-pay-field"><span>Tu clave</span>
                    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={(e) => { if (e.key === "Enter") send(); }} /></label>
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {ok && <p className="lc-meta" role="status">{ok}</p>}
                <div className="lc-qr-actions">
                    <button type="button" className={`lc-line ${voiding ? "lc-line--danger" : "lc-line--main"}`} disabled={busy || !sale.canTip} onClick={send}>
                        {busy ? "Guardando…" : voiding ? `Anular ${money(voiding.amountCents, currency)}` : `Sumar propina${cents ? ` de ${money(cents, currency)}` : ""}`}
                    </button>
                    <button type="button" className="lc-line" onClick={onClose}>Listo</button>
                </div>
            </div>
        </Sheet>
    );
}