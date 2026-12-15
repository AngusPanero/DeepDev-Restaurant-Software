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
// "Ver detalle" / "Ver mesa": qué se cobró en una mesa ya cerrada (comandas,
// anulaciones, cambios de precio, descuento, cobros, propinas y devoluciones).
//
// "Mesas cerradas": las ventas del día. Si el cliente dejó la propina en la mesa
// (efectivo, o aparte en el datáfono), Caja la carga acá con su clave hasta 24 h
// después del cierre; se suma a la propina de la venta y a las métricas.
//
// "Pedidos online": los cobros de los pedidos web aceptados (Retiro / Envío #CÓDIGO).
// Buscador: por código de pedido online, mesa o nombre de quien cobró / abrió la
// mesa. Filtra en este equipo lo que ya trajo el día (no le pide nada nuevo al back).
// En el detalle de un envío se ve el registro del reparto (quién, cuándo, dónde,
// con PIN o autorizado) y sus fotos mientras existan (se borran a los 15 días),
// para tener respaldo ante un reclamo.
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
    { id: "online", label: "Pedidos online", test: (p) => p.tableKey === "online" },
];
// Los pedidos online no son mesas: "Retiro #K7MR" / "Envío #K7MR"
const isOnlineLabel = (label: string) => /^(Retiro|Envío) #/.test(label);
const placeLabel = (label: string, tableKey?: string) => (tableKey === "online" || isOnlineLabel(label) ? label : `Mesa ${label}`);
// Búsqueda sin acentos, mayúsculas ni "#": "k7mr", "#K7MR", "lucia" y "Lucía" encuentran lo mismo
const fold = (t: string) => t.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/#/g, "").toLowerCase().trim();
const matches = (q: string, ...fields: (string | null | undefined)[]) => !q || fields.some((f) => !!f && fold(f).includes(q));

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
    const [detail, setDetail] = useState<{ sale?: string; session?: string } | null>(null);
    const [search, setSearch] = useState("");
    const q = fold(search).slice(0, 60);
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
    const shown = (day?.payments ?? []).filter(FILTERS.find((f) => f.id === filter)!.test)
        .filter((p) => matches(q, p.tableLabel, p.by, p.reference, ...p.refunds.map((r) => r.by)));
    const shownSales = (sales?.sales ?? []).filter((s) => matches(q, s.tableLabel, s.openedBy, ...s.tableTips.map((t) => t.by)));
    const onlineCount = (day?.payments ?? []).filter((p) => p.tableKey === "online").length;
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
                    Mesas cerradas{sales ? ` · ${q ? `${shownSales.length} de ` : ""}${sales.sales.length}` : ""}
                </button>
            </div>
            <label className="lc-pay-field lc-cob-search"><span>Buscar</span>
                <input type="search" inputMode="search" autoComplete="off" maxLength={60} value={search} onChange={(e) => setSearch(e.target.value)}
                    placeholder="Código de pedido online (K7MR), mesa o nombre del camarero" aria-label="Buscar por código de pedido online, mesa o camarero" />
            </label>
            {view === "cobros" ? (
                <>
                    <div className="lc-cob-filters" role="radiogroup" aria-label="Filtrar cobros">
                        {FILTERS.map((f) => (
                            <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className={`lc-pay-method ${filter === f.id ? "lc-pay-method--on" : ""}`} onClick={() => setFilter(f.id)}>
                                {f.label}{f.id === "online" && onlineCount ? ` · ${onlineCount}` : ""}
                            </button>
                        ))}
                    </div>
                    {!day ? <p className="lc-meta">Cargando…</p> : !shown.length ? <p className="lc-meta">{q ? `Ningún cobro coincide con “${search.trim()}”${filter !== "todos" ? " en este filtro" : ""}.` : filter === "online" ? "No hubo pedidos online cobrados este día." : `No hay cobros${filter !== "todos" ? " con ese filtro" : " este día"}.`}</p> : (
                        <PaymentsList keys={keys} payments={shown} currency={cur} canRefund showTable onChanged={load} onError={onError}
                            onDetail={(p) => setDetail({ session: p.sessionId })} />
                    )}
                </>
            ) : !sales ? <p className="lc-meta">Cargando…</p> : !sales.sales.length ? <p className="lc-meta">No se cerró ninguna mesa este día.</p> : !shownSales.length ? <p className="lc-meta">Ninguna mesa coincide con “{search.trim()}”.</p> : (
                <ul className="lc-paylist">
                    {shownSales.map((s) => (
                        <li key={s.id} className="lc-paylist-row lc-paylist-row--succeeded">
                            <div className="lc-paylist-main">
                                <p className="lc-paylist-title">
                                    <span className="lc-paylist-table">{placeLabel(s.tableLabel)} · </span>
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
                                    <button type="button" className="lc-tp-act" onClick={() => setDetail({ sale: s.id })}>Ver detalle</button>
                                    {s.canTip
                                        ? <button type="button" className="lc-tp-act" onClick={() => setTipFor(s)}>Ingresar propina</button>
                                        : s.tableTips.some((t) => !t.voided) ? null : <span className="lc-meta">Plazo de propina vencido</span>}
                                </div>
                            </div>
                        </li>
                    ))}
                </ul>
            )}
            {detail && <SaleDetailSheet keys={keys} query={detail} onError={onError} onClose={() => setDetail(null)} />}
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
                setOk(`Propina de ${money(cents!, currency)} sumada a ${isOnlineLabel(sale.tableLabel) ? `el pedido ${sale.tableLabel}` : `la mesa ${sale.tableLabel}`}.`);
                setAmount("");
                setOp(opId()); // la próxima carga es otra operación
            }
            onDone();
        } catch (e) { onError(e); setError(messageFor(e)); }
        finally { setBusy(false); }
    };

    return (
        <Sheet title={`Propina en mesa · ${placeLabel(sale.tableLabel)}`} aside={`Cobrado ${money(sale.paidCents - sale.refundedCents, currency)} · propina ${money(sale.tipCents, currency)}`} onClose={onClose}>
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

// ── Detalle de una mesa ya cobrada ───────────────────────────────────────────
interface DetailLine {
    name: string; qty: number; activeQty: number; unitCents: number; totalCents: number; kind: "item" | "set";
    options: string[]; note: string; setName: string | null; setStep: string | null;
    voids: { qty: number; reason: string; by: string; at: string | null }[];
    priceChanges: { fromCents: number; toCents: number; reason: string; by: string; at: string }[];
    moved: number; movedFrom: string | null;
}
interface SaleDetail {
    currency: string;
    sale: SaleRow & {
        grossCents: number; totalCents: number; voidedCents: number; discountLabel: string | null; closedBy: string;
        payments: { method: PayMethod; amountCents: number; tipCents: number; at: string; by: string }[];
        refunds: { method: PayMethod; amountCents: number; tipPartCents: number; reason: string; at: string }[];
        items: { name: string; qty: number; totalCents: number; kind: "item" | "set" }[];
    };
    orders: { n: number; sentAt: string; sentBy: string; movedFrom: string | null; lines: DetailLine[]; reprints: number }[];
    ordersExpired: boolean;
}
const REFUND_REASONS: Record<string, string> = { cliente: "lo pidió el cliente", error: "error al cobrar", duplicado: "cobro duplicado", anulacion: "anulación", producto: "problema con el producto", otro: "otro" };

function SaleDetailSheet({ keys, query, onClose, onError }: {
    keys: CryptoKeyPair; query: { sale?: string; session?: string }; onClose: () => void; onError: (e: unknown) => void;
}) {
    const [d, setD] = useState<SaleDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    useEffect(() => {
        let alive = true;
        const q = query.sale ? `sale=${encodeURIComponent(query.sale)}` : `session=${encodeURIComponent(query.session!)}`;
        signedFetch<SaleDetail>(keys, "GET", `/device/sales/detail?${q}`)
            .then((r) => { if (alive) setD(r); })
            .catch((e) => { if (alive) { onError(e); setError(messageFor(e)); } });
        return () => { alive = false; };
    }, [keys, query, onError]);

    const s = d?.sale;
    const cur = d?.currency ?? "EUR";
    return (
        <Sheet title={s ? `${placeLabel(s.tableLabel)} · cobrada` : "Detalle de la mesa"} aside={s ? `${hhmm(s.openedAt)}–${hhmm(s.closedAt)}` : undefined} onClose={onClose}>
            <div className="lc-sd">
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {!d && !error && <p className="lc-meta">Cargando…</p>}
                {s && d && (
                    <>
                        <p className="lc-meta">
                            {s.guests ? `${s.guests} ${s.guests === 1 ? "comensal" : "comensales"} · ` : ""}
                            abrió {s.openedBy ? `${s.openedBy} ` : ""}a las {hhmm(s.openedAt)} · cerró {s.closedBy ? `${s.closedBy} ` : ""}a las {hhmm(s.closedAt)}
                        </p>

                        {/* Comandas tal cual se enviaron (30 días); después, el resumen por plato */}
                        <section className="lc-sd-block" aria-label="Comandas">
                            <p className="lc-tp-label">{d.ordersExpired ? "Lo que se cobró" : `Comandas (${d.orders.length})`}</p>
                            {d.ordersExpired ? (
                                <>
                                    {s.items.length > 0 && <ul className="lc-sd-lines">
                                        {s.items.map((i, k) => (
                                            <li key={k}><span><strong>{i.qty}×</strong> {i.name}{i.kind === "set" ? " (menú)" : ""}</span><span>{money(i.totalCents, cur)}</span></li>
                                        ))}
                                    </ul>}
                                    <p className="lc-meta">El detalle de cada comanda se guarda 30 días. Queda el resumen por plato.</p>
                                </>
                            ) : d.orders.map((o) => (
                                <div key={o.n} className="lc-sd-order">
                                    <p className="lc-sd-order-head">Comanda {o.n} · {hhmm(o.sentAt)} · {o.sentBy || "—"}{o.movedFrom ? ` · vino de mesa ${o.movedFrom}` : ""}{o.reprints ? ` · reimpresa ×${o.reprints}` : ""}</p>
                                    <ul className="lc-sd-lines">
                                        {o.lines.map((l, k) => (
                                            <li key={k} className={l.activeQty === 0 ? "lc-sd-void" : ""}>
                                                <span>
                                                    <strong>{l.activeQty || l.qty}×</strong> {l.name}
                                                    {l.setName && l.kind === "set" ? <span className="lc-meta"> · menú</span> : null}
                                                    {l.setStep ? <span className="lc-meta"> · {l.setStep}</span> : null}
                                                    {l.options.length > 0 && <span className="lc-sd-sub">{l.options.join(", ")}</span>}
                                                    {l.note && <span className="lc-sd-sub">“{l.note}”</span>}
                                                    {l.voids.map((v, j) => <span key={j} className="lc-sd-sub lc-sd-warn">Anulado {v.qty} · {v.reason}{v.by ? ` · ${v.by}` : ""}{v.at ? ` · ${hhmm(v.at)}` : ""}</span>)}
                                                    {l.priceChanges.map((c, j) => <span key={j} className="lc-sd-sub">Precio {money(c.fromCents, cur)} → {money(c.toCents, cur)} · {c.reason}{c.by ? ` · ${c.by}` : ""}</span>)}
                                                    {l.moved > 0 && <span className="lc-sd-sub">{l.moved} {l.moved === 1 ? "se pasó" : "se pasaron"} a otra mesa</span>}
                                                    {l.movedFrom && <span className="lc-sd-sub">Vino de mesa {l.movedFrom}</span>}
                                                </span>
                                                <span>{l.activeQty === 0 ? "—" : money(l.totalCents, cur)}</span>
                                            </li>
                                        ))}
                                    </ul>
                                </div>
                            ))}
                        </section>

                        <section className="lc-sd-block" aria-label="Totales">
                            <ul className="lc-sd-lines lc-sd-totals">
                                {s.discountCents > 0 && <li><span>Consumo</span><span>{money(s.grossCents, cur)}</span></li>}
                                {s.discountCents > 0 && <li><span>{s.discountLabel || "Descuento del club"}</span><span>−{money(s.discountCents, cur)}</span></li>}
                                <li className="lc-sd-strong"><span>Total</span><span>{money(s.totalCents, cur)}</span></li>
                                <li><span>Cobrado</span><span>{money(s.paidCents, cur)}</span></li>
                                {s.tipCents > 0 && <li><span>Propina{s.tableTipCents ? ` (${money(s.chargeTipCents, cur)} al cobrar + ${money(s.tableTipCents, cur)} en mesa)` : ""}</span><span>{money(s.tipCents, cur)}</span></li>}
                                {s.refundedCents > 0 && <li className="lc-sd-warn"><span>Devuelto después de cerrar</span><span>−{money(s.refundedCents, cur)}</span></li>}
                                {s.voidedCents > 0 && <li className="lc-meta"><span>Anulado antes de cobrar</span><span>{money(s.voidedCents, cur)}</span></li>}
                            </ul>
                        </section>

                        <section className="lc-sd-block" aria-label="Cobros">
                            <p className="lc-tp-label">Cobros</p>
                            <ul className="lc-sd-lines">
                                {s.payments.map((x, k) => (
                                    <li key={k}><span>{PAY_LABELS[x.method]} · {hhmm(x.at)}{x.by ? ` · ${x.by}` : ""}</span><span>{money(x.amountCents, cur)}{x.tipCents ? ` + ${money(x.tipCents, cur)}` : ""}</span></li>
                                ))}
                                {s.tableTips.filter((t) => !t.voided).map((t) => (
                                    <li key={t.id}><span>Propina en mesa · {TABLE_TIP_LABELS[t.method]} · {hhmm(t.at)} · {t.by}</span><span>{money(t.amountCents, cur)}</span></li>
                                ))}
                                {s.refunds.map((r, k) => (
                                    <li key={`r${k}`} className="lc-sd-warn"><span>Devolución · {PAY_LABELS[r.method]} · {REFUND_REASONS[r.reason] ?? r.reason} · {hhmm(r.at)}</span><span>−{money(r.amountCents, cur)}</span></li>
                                ))}
                            </ul>
                        </section>
                        {query.session && isOnlineLabel(s.tableLabel) && <DeliveryRecord keys={keys} orderId={query.session} />}
                        <div className="lc-qr-actions"><button type="button" className="lc-line lc-line--main" onClick={onClose}>Cerrar</button></div>
                    </>
                )}
            </div>
        </Sheet>
    );
}

// ─── Registro del reparto de un envío (para reclamos) ─────────────────────────
interface DeliveryRec {
    code: string;
    delivery: {
        id: string; status: string; attempt: number; driver: { id: string; name: string } | null;
        times: { assignedAt?: string; pickedUpAt?: string; absentAt?: string; deliveredAt?: string };
        place: string | null; receiverName: string; authorizedBy: string | null; pinAttempts: number;
        absent: { at: string; note: string } | null;
        visits?: { at: string; note: string }[]; returned?: { at: string; by: string; note: string } | null;
        incidents: { id: string; kind: string; note: string; at: string }[];
        photos: { kind: "delivery" | "absent" | "incident"; id: string | null; label: string; at: string; expiresAt: string }[];
    };
}
const DLV_STATUS: Record<string, string> = { waiting: "Sin repartidor", assigned: "Asignado", accepted: "Aceptado", on_route: "En reparto", absent: "No había nadie", returned: "Devuelto al local", pickup: "Retira en el local", delivered: "Entregado", failed: "No entregado", cancelled: "Cancelado" };
const DLV_PLACE: Record<string, string> = { hand: "en mano", reception: "en recepción", door: "en la puerta", other: "a otra persona", local: "en el local" };
const DLV_INC: Record<string, string> = { no_responde: "El cliente no responde", direccion: "Dirección incorrecta", danado: "Pedido dañado", otro: "Otro", emergencia: "Emergencia" };
function DeliveryRecord({ keys, orderId }: { keys: CryptoKeyPair; orderId: string }) {
    const [rec, setRec] = useState<DeliveryRec | null>(null);
    const [img, setImg] = useState<{ key: string; url: string } | null>(null);
    const [err, setErr] = useState<string | null>(null);
    useEffect(() => {
        let alive = true;
        // 404 = retiro en el local o restaurante sin reparto: no se muestra nada
        signedFetch<DeliveryRec>(keys, "GET", `/device/delivery/by-order/${encodeURIComponent(orderId)}`).then((r) => { if (alive) setRec(r); }).catch(() => {});
        return () => { alive = false; };
    }, [keys, orderId]);
    if (!rec) return null;
    const d = rec.delivery;
    const show = async (p: DeliveryRec["delivery"]["photos"][number]) => {
        const key = `${p.kind}:${p.id ?? ""}`;
        if (img?.key === key) return setImg(null);
        setErr(null);
        try {
            const r = await signedFetch<{ dataUrl: string }>(keys, "GET", `/device/delivery/${d.id}/photo?kind=${p.kind}${p.id ? `&incident=${p.id}` : ""}`);
            if (/^data:image\/(jpeg|png|webp);base64,/.test(r.dataUrl)) setImg({ key, url: r.dataUrl });
        } catch (e) { setErr(e instanceof DeviceError && e.code === "PHOTO_GONE" ? "La foto ya se borró (se guardan 15 días)." : messageFor(e)); }
    };
    return (
        <section className="lc-sd-block" aria-label="Reparto">
            <p className="lc-tp-label">Reparto</p>
            <ul className="lc-sd-lines">
                <li><span>Estado</span><span>{DLV_STATUS[d.status] ?? d.status}{d.attempt > 0 ? ` · intento ${d.attempt + 1}` : ""}</span></li>
                {d.driver && <li><span>Repartidor</span><span>{d.driver.name}</span></li>}
                {d.times.pickedUpAt && <li><span>Salió del local</span><span>{hhmm(d.times.pickedUpAt)}</span></li>}
                {(d.visits?.length ? d.visits : d.absent ? [d.absent] : []).map((v, n) => <li key={`v${n}`} className="lc-sd-warn"><span>Visita {n + 1} · no había nadie{v.note ? ` · “${v.note}”` : ""}</span><span>{hhmm(v.at)}</span></li>)}
                {d.returned && <li className="lc-sd-warn"><span>Lo dejó en el local {d.returned.by}{d.returned.note ? ` · “${d.returned.note}”` : ""}</span><span>{hhmm(d.returned.at)}</span></li>}
                {d.incidents.map((i) => <li key={i.id} className="lc-sd-warn"><span>{DLV_INC[i.kind] ?? i.kind}{i.note ? ` · “${i.note}”` : ""}</span><span>{hhmm(i.at)}</span></li>)}
                {d.times.deliveredAt && (
                    <li className="lc-sd-strong">
                        <span>Entregado {DLV_PLACE[d.place ?? ""] ?? ""}{d.place === "other" && d.receiverName ? ` (${d.receiverName})` : ""} · {d.place === "local" ? `lo entregó ${d.authorizedBy ?? "la caja"} (firma, sin PIN del cliente)` : d.authorizedBy ? `sin PIN, autorizó ${d.authorizedBy}` : "con el PIN del cliente"}</span>
                        <span>{hhmm(d.times.deliveredAt)}</span>
                    </li>
                )}
            </ul>
            {d.photos.length > 0 ? (
                <ul className="lc-sd-lines">
                    {d.photos.map((p) => {
                        const key = `${p.kind}:${p.id ?? ""}`;
                        return (
                            <li key={key} className="lc-sd-photo">
                                <button type="button" className="lc-tp-act" onClick={() => show(p)}>{img?.key === key ? "Ocultar" : "Ver"} · {p.label}</button>
                                <span className="lc-meta">hasta {new Date(p.expiresAt).toLocaleDateString("es-ES")}</span>
                                {img?.key === key && <img src={img.url} alt={p.label} className="lc-sd-img" />}
                            </li>
                        );
                    })}
                </ul>
            ) : <p className="lc-meta">Sin fotos (o ya se borraron: se guardan 15 días).</p>}
            {err && <p className="lc-notice" role="alert">{err}</p>}
        </section>
    );
}