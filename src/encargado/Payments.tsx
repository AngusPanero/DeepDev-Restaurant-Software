import { useCallback, useEffect, useState } from "react";
import { PaymentsList } from "../local/PaymentForm";
import { DeviceError, PAY_LABELS, getBranchTimezone, messageFor, money, signedFetch, todayIn, type LedgerPayment, type PayMethod } from "../local/deviceApi";

// ─────────────────────────────────────────────────────────────────────────────
// Cobros del día (pantalla de caja): todos los cobros del local con su forma
// de pago y estado, totales por forma de pago y, para Caja o el dueño,
// devolver o anular (también de mesas ya cerradas). El back calcula todo.
// ─────────────────────────────────────────────────────────────────────────────
interface Totals { count: number; amountCents: number; tipCents: number; refundedCents: number }
// Descuentos del club del día (cupones y puntos): solo si el restaurante tiene el módulo
interface DayDiscounts { totalCents: number; list: { table: string; at: string; amountCents: number; kind: "coupon" | "points" | null; label: string }[] }
interface DayPayments { date: string; currency: string; stripe: boolean; totals: Partial<Record<PayMethod, Totals>>; payments: LedgerPayment[] }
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
    const load = useCallback(async () => {
        try {
            setDay(await signedFetch<DayPayments>(keys, "GET", `/device/payments?date=${encodeURIComponent(date)}`));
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
    useEffect(() => { setDay(null); load(); }, [load]);
    useEffect(() => {
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 15_000);
        return () => window.clearInterval(id);
    }, [load]);

    const cur = day?.currency ?? "EUR";
    const totals = Object.entries(day?.totals ?? {}) as [PayMethod, Totals][];
    const net = totals.reduce((n, [, t]) => n + t.amountCents + t.tipCents - t.refundedCents, 0);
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
            <div className="lc-cob-filters" role="radiogroup" aria-label="Filtrar cobros">
                {FILTERS.map((f) => (
                    <button key={f.id} type="button" role="radio" aria-checked={filter === f.id} className={`lc-pay-method ${filter === f.id ? "lc-pay-method--on" : ""}`} onClick={() => setFilter(f.id)}>{f.label}</button>
                ))}
            </div>
            {!day ? <p className="lc-meta">Cargando…</p> : !shown.length ? <p className="lc-meta">No hay cobros{filter !== "todos" ? " con ese filtro" : " este día"}.</p> : (
                <PaymentsList keys={keys} payments={shown} currency={cur} canRefund showTable onChanged={load} onError={onError} />
            )}
        </section>
    );
}