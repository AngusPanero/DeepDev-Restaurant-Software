import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { fmtMoney, http, readApiError, type Ctx } from "../shared/adminShared";
import "./metricasSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Métricas del restaurante (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// Todo lo calcula el back (GET /admin/metrics) con las ventas cerradas, los
// cobros y las reservas; acá solo se elige el rango y el local, y se dibuja.
// Los días son los del local (su zona horaria). Gráficos en SVG propio: barras
// por día con tooltip, mapa de calor día × hora, formas de pago, propinas,
// platos, categorías, personal, duración de mesa, tamaño de grupo y reservas.
// Cada número que muestra un tooltip también está a la vista o en la tabla.
//
// Pedidos online: los bloques de mesas (mesas, comensales, tiempo, personal,
// mapa de calor) son solo de sala; las ventas netas de arriba suman sala + online
// y lo online tiene su bloque (cobrado, devuelto, rechazados y anulados por
// motivo, tiempo de respuesta, retiro / envío). Sin el módulo no aparece nada.
// ─────────────────────────────────────────────────────────────────────────────
type PayMethod = "cash" | "card" | "qr" | "other" | "online";
interface Kpi {
    tickets: number; netCents: number; grossCents: number; tipsCents: number; guests: number;
    avgTicketCents: number; perGuestCents: number; guestsPerTable: number; tipRate: number;
    discountCents: number; discountTickets: number; voidedCents: number; refundedCents: number; avgMinutes: number;
    clubTickets: number; clubNetCents: number;
}
interface Day { date: string; tickets: number; netCents: number; tipsCents: number; guests: number; onlineOrders: number; onlineCents: number }
interface Online {
    netCents: number; chargedCents: number; refundedCents: number; orders: number; avgTicketCents: number; discountCents: number; prevNetCents: number; prevOrders: number;
    received: number; accepted: number; rejected: number; expired: number; review: number; waiting: number; abandoned: number; notChargedCents: number;
    acceptRate: number; avgResponseSec: number | null;
    reasons: { reason: string; count: number; totalCents: number }[];
    channels: { channel: "retiro" | "delivery"; count: number; totalCents: number; feeCents: number }[];
    missing: { name: string; count: number }[];
    staff: { name: string; accepted: number; rejected: number }[];
    refunds: { reason: string; count: number; amountCents: number }[];
    discounts: { kind: string; count: number; amountCents: number }[];
}
interface Cell { tickets: number; netCents: number; guests: number }
interface Metrics {
    empty?: boolean;
    currency: string; timezone: string; branch: string;
    range: { from: string; to: string; days: number }; previous: { from: string; to: string };
    kpi: Kpi; prevKpi: Kpi; byDay: Day[]; heat: Cell[][];
    total?: { netCents: number; prevNetCents: number }; // sala + online
    online?: Online | null;
    methods: { method: PayMethod; count: number; amountCents: number; tipCents: number; tableTipCents: number }[];
    tips: { chargeCents: number; tableCents: number; tableCount: number; voidedCents: number; voidedCount: number; voidedBy: { name: string; count: number; amountCents: number }[] };
    refunds: { reason: string; count: number; amountCents: number }[];
    items: { kind: "item" | "set"; id: string | null; name: string; qty: number; totalCents: number; tickets: number; category: string }[];
    categories: { name: string; qty: number; totalCents: number }[];
    staff: ({ id: string | null; name: string } & Kpi)[];
    branches: { id: string; name: string; tickets: number; netCents: number; tipsCents: number; guests: number; onlineOrders?: number; onlineCents?: number }[];
    duration: { key: string; label: string; tickets: number; netCents: number }[];
    party: { key: string; label: string; tickets: number; netCents: number }[];
    discounts: { kind: string; count: number; amountCents: number }[];
    channels: { channel: string; tickets: number; netCents: number }[];
    reservations: { total: number; seated: number; noShow: number; cancelled: number; pending: number; guests: number };
    club: { newMembers: number } | null;
    branchList: { id: string; name: string; active: boolean }[];
}

const PAY_LABELS: Record<PayMethod, string> = { cash: "Efectivo", card: "Tarjeta (datáfono)", qr: "QR Stripe", other: "Otro", online: "Pedidos online" };
const PAY_ORDER: PayMethod[] = ["cash", "card", "qr", "other", "online"]; // color fijo por forma de pago, nunca por ranking
const ONLINE_REASONS: Record<string, string> = {
    sin_stock: "Faltaba un producto", cerrado: "El local no podía tomar pedidos", demora: "Demasiada demora", direccion: "Fuera de la zona de envío",
    otro: "Otro motivo", sin_respuesta: "Nadie respondió a tiempo", pago: "Venció la autorización del pago",
};
const fmtSec = (s: number) => (s < 60 ? `${s} s` : `${Math.floor(s / 60)} min ${String(s % 60).padStart(2, "0")} s`);
const REFUND_LABELS: Record<string, string> = { cliente: "Lo pidió el cliente", error: "Error al cobrar", duplicado: "Cobro duplicado", anulacion: "Anulación", producto: "Problema con el producto", otro: "Otro" };
const DAYS = ["Lun", "Mar", "Mié", "Jue", "Vie", "Sáb", "Dom"];
const DAY_METRICS = [
    { id: "netCents", label: "Ventas sala" }, { id: "tickets", label: "Mesas" }, { id: "guests", label: "Comensales" }, { id: "tipsCents", label: "Propinas" },
    { id: "onlineCents", label: "Online" },
] as const;
type DayMetric = (typeof DAY_METRICS)[number]["id"];
const MONEY_METRICS = new Set<string>(["netCents", "tipsCents", "onlineCents"]);

// ── Fechas (en la zona del local) ─────────────────────────────────────────────
const todayIn = (tz?: string) => {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
    return `${g("year")}-${g("month")}-${g("day")}`;
};
const addDays = (ymd: string, n: number) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Date(Date.UTC(y, m - 1, d + n)).toISOString().slice(0, 10);
};
const utcDate = (ymd: string) => new Date(`${ymd}T12:00:00Z`);
const fmtDay = (ymd: string, opts: Intl.DateTimeFormatOptions = { day: "numeric", month: "short" }) =>
    new Intl.DateTimeFormat("es-ES", { ...opts, timeZone: "UTC" }).format(utcDate(ymd));
function presets(today: string) {
    const y = Number(today.slice(0, 4));
    const monthStart = `${today.slice(0, 7)}-01`;
    const prevMonthEnd = addDays(monthStart, -1);
    return [
        { id: "hoy", label: "Hoy", from: today, to: today },
        { id: "ayer", label: "Ayer", from: addDays(today, -1), to: addDays(today, -1) },
        { id: "7", label: "7 días", from: addDays(today, -6), to: today },
        { id: "30", label: "30 días", from: addDays(today, -29), to: today },
        { id: "mes", label: "Este mes", from: monthStart, to: today },
        { id: "mesant", label: "Mes pasado", from: `${prevMonthEnd.slice(0, 7)}-01`, to: prevMonthEnd },
        { id: "90", label: "90 días", from: addDays(today, -89), to: today },
        { id: "anio", label: `${y}`, from: `${y}-01-01`, to: today },
    ];
}

// ── Formatos ──────────────────────────────────────────────────────────────────
const fmtInt = (n: number) => new Intl.NumberFormat("es-ES").format(n);
const fmtCompactMoney = (c: number, cur: string) =>
    new Intl.NumberFormat("es-ES", { style: "currency", currency: cur, notation: "compact", maximumFractionDigits: 1 }).format(c / 100);
const fmtMin = (m: number) => (m >= 60 ? `${Math.floor(m / 60)} h ${String(m % 60).padStart(2, "0")} min` : `${m} min`);
const pct = (a: number, b: number) => (b > 0 ? Math.round((a / b) * 1000) / 10 : 0);
const fmtPct = (n: number) => `${String(n).replace(".", ",")} %`;
function delta(cur: number, prev: number): { text: string; dir: "up" | "down" | "flat" } | null {
    if (!prev) return cur ? { text: "nuevo", dir: "up" } : null;
    const d = Math.round(((cur - prev) / prev) * 1000) / 10;
    if (Math.abs(d) < 0.5) return { text: "igual", dir: "flat" };
    return { text: `${d > 0 ? "+" : ""}${String(d).replace(".", ",")} %`, dir: d > 0 ? "up" : "down" };
}
// Escala "linda" para el eje: 0 y 4 marcas redondas
function niceMax(v: number) {
    if (v <= 0) return 1;
    const p = 10 ** Math.floor(Math.log10(v));
    const n = v / p;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * p;
}

// Ancho real del contenedor (los SVG se dibujan en píxeles: el texto no se deforma)
function useWidth<T extends HTMLElement>() {
    const ref = useRef<T>(null);
    const [w, setW] = useState(0);
    useLayoutEffect(() => {
        const el = ref.current;
        if (!el) return;
        const ro = new ResizeObserver(([e]) => setW(Math.round(e.contentRect.width)));
        ro.observe(el);
        setW(Math.round(el.getBoundingClientRect().width));
        return () => ro.disconnect();
    }, []);
    return [ref, w] as const;
}

// Tooltip compartido (posición relativa al gráfico). Los textos van como texto, nunca como HTML.
interface Tip { x: number; y: number; title: string; rows: { label: string; value: string; color?: string }[] }
function Tooltip({ tip, width }: { tip: Tip | null; width: number }) {
    if (!tip) return null;
    const left = Math.min(Math.max(tip.x, 90), Math.max(90, width - 90));
    return (
        <div className="mt-tip" style={{ left, top: tip.y }} role="status">
            <p className="mt-tip-title">{tip.title}</p>
            {tip.rows.map((r, i) => (
                <p key={i} className="mt-tip-row">
                    {r.color && <span className="mt-tip-key" style={{ background: r.color }} aria-hidden="true" />}
                    <strong>{r.value}</strong> <span>{r.label}</span>
                </p>
            ))}
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Gráfico de barras por día / semana / mes
// ═════════════════════════════════════════════════════════════════════════════
interface Bucket { key: string; label: string; short: string; from: string; to: string; tickets: number; netCents: number; tipsCents: number; guests: number; onlineOrders: number; onlineCents: number }
function groupDays(days: Day[]): { grain: "día" | "semana" | "mes"; buckets: Bucket[] } {
    const grain = days.length <= 62 ? "día" : days.length <= 190 ? "semana" : "mes";
    const map = new Map<string, Bucket>();
    for (const d of days) {
        let key = d.date, label = fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" }), short = fmtDay(d.date);
        if (grain === "semana") {
            const wd = (utcDate(d.date).getUTCDay() + 6) % 7; // lunes = 0
            key = addDays(d.date, -wd);
            label = `Semana del ${fmtDay(key)}`;
            short = fmtDay(key);
        } else if (grain === "mes") {
            key = d.date.slice(0, 7);
            label = fmtDay(`${key}-01`, { month: "long", year: "numeric" });
            short = fmtDay(`${key}-01`, { month: "short" });
        }
        const b = map.get(key) ?? { key, label, short, from: d.date, to: d.date, tickets: 0, netCents: 0, tipsCents: 0, guests: 0, onlineOrders: 0, onlineCents: 0 };
        b.to = d.date;
        b.tickets += d.tickets; b.netCents += d.netCents; b.tipsCents += d.tipsCents; b.guests += d.guests;
        b.onlineOrders += d.onlineOrders ?? 0; b.onlineCents += d.onlineCents ?? 0;
        map.set(key, b);
    }
    return { grain, buckets: [...map.values()] };
}

function DayBars({ days, metric, currency, online }: { days: Day[]; metric: DayMetric; currency: string; online: boolean }) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [tip, setTip] = useState<Tip | null>(null);
    const [hover, setHover] = useState<number | null>(null);
    const { grain, buckets } = useMemo(() => groupDays(days), [days]);
    const H = 260, padL = 64, padR = 8, padT = 12, padB = 30;
    const plotW = Math.max(0, width - padL - padR), plotH = H - padT - padB;
    const vals = buckets.map((b) => b[metric]);
    const max = niceMax(Math.max(0, ...vals));
    const step = buckets.length ? plotW / buckets.length : 0;
    const gap = Math.min(2 + step * 0.18, 10);
    const barW = Math.max(1, step - gap);
    const fmt = (v: number) => (MONEY_METRICS.has(metric) ? fmtMoney(v, currency) : fmtInt(v));
    const fmtAxis = (v: number) => (MONEY_METRICS.has(metric) ? fmtCompactMoney(v, currency) : fmtInt(Math.round(v)));
    const every = Math.max(1, Math.ceil(buckets.length / Math.max(1, Math.floor(plotW / 64))));
    const show = (i: number, y: number) => {
        const b = buckets[i];
        setHover(i);
        setTip({
            x: padL + step * i + step / 2, y,
            title: b.label,
            rows: [
                { label: online ? "ventas en sala" : "ventas", value: fmtMoney(b.netCents, currency) },
                { label: b.tickets === 1 ? "mesa" : "mesas", value: fmtInt(b.tickets) },
                { label: "comensales", value: fmtInt(b.guests) },
                { label: "propinas", value: fmtMoney(b.tipsCents, currency) },
                ...(online ? [{ label: `online · ${fmtInt(b.onlineOrders)} ${b.onlineOrders === 1 ? "pedido" : "pedidos"}`, value: fmtMoney(b.onlineCents, currency) }] : []),
            ],
        });
    };
    const move = (e: RPointerEvent<SVGRectElement>) => {
        const r = (e.currentTarget.ownerSVGElement as SVGSVGElement).getBoundingClientRect();
        const i = Math.floor((e.clientX - r.left - padL) / (step || 1));
        if (i >= 0 && i < buckets.length) show(i, Math.max(8, e.clientY - r.top - 120));
    };
    return (
        <div className="mt-chart" ref={ref} onPointerLeave={() => { setTip(null); setHover(null); }}>
            {width > 0 && (
                <svg width={width} height={H} role="img" aria-label={`${DAY_METRICS.find((m) => m.id === metric)?.label} por ${grain}`}>
                    {[0, 0.25, 0.5, 0.75, 1].map((t) => {
                        const y = padT + plotH - t * plotH;
                        return (
                            <g key={t}>
                                <line className={t === 0 ? "mt-axis" : "mt-grid"} x1={padL} x2={width - padR} y1={y} y2={y} />
                                <text className="mt-tick" x={padL - 10} y={y + 4} textAnchor="end">{fmtAxis(max * t)}</text>
                            </g>
                        );
                    })}
                    {buckets.map((b, i) => {
                        const h = (b[metric] / max) * plotH;
                        const x = padL + step * i + gap / 2;
                        const y = padT + plotH - h;
                        const r = Math.min(4, barW / 2, h);
                        return (
                            <g key={b.key}>
                                {h > 0 && (
                                    <path className={`mt-bar ${hover === i ? "mt-bar--on" : ""}`}
                                        d={`M${x},${padT + plotH} V${y + r} Q${x},${y} ${x + r},${y} H${x + barW - r} Q${x + barW},${y} ${x + barW},${y + r} V${padT + plotH} Z`} />
                                )}
                                {i % every === 0 && <text className="mt-tick" x={x + barW / 2} y={H - 10} textAnchor="middle">{b.short}</text>}
                                {/* Foco con teclado: mismo detalle que el hover */}
                                <rect x={padL + step * i} y={padT} width={step} height={plotH} fill="transparent" tabIndex={0}
                                    aria-label={`${b.label}: ${fmt(b[metric])}`} onFocus={() => show(i, 8)} onBlur={() => { setTip(null); setHover(null); }} />
                            </g>
                        );
                    })}
                    {/* Capa de hover: el puntero solo tiene que estar en la columna */}
                    <rect x={padL} y={padT} width={plotW} height={plotH} fill="transparent" onPointerMove={move} onPointerDown={move} />
                </svg>
            )}
            <Tooltip tip={tip} width={width} />
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Mapa de calor: día de la semana × hora en que se abre la mesa
// ═════════════════════════════════════════════════════════════════════════════
function Heatmap({ heat, metric, currency }: { heat: Cell[][]; metric: "tickets" | "netCents"; currency: string }) {
    const [ref, width] = useWidth<HTMLDivElement>();
    const [tip, setTip] = useState<Tip | null>(null);
    const [hover, setHover] = useState<string | null>(null);
    // Solo las horas con movimiento (más una de margen a cada lado)
    const used = heat[0]?.map((_, h) => heat.some((row) => row[h].tickets > 0)) ?? [];
    let first = used.indexOf(true), last = used.lastIndexOf(true);
    if (first < 0) { first = 12; last = 23; }
    first = Math.max(0, first - 1); last = Math.min(23, last + 1);
    const hours = Array.from({ length: last - first + 1 }, (_, i) => first + i);
    const max = Math.max(1, ...heat.flat().map((c) => c[metric]));
    const padL = 40, padT = 22, gap = 2;
    const cw = width > 0 ? Math.max(8, (width - padL) / hours.length) : 0;
    const ch = Math.min(34, Math.max(22, cw * 0.8));
    const H = padT + ch * 7;
    const every = cw < 22 ? 3 : cw < 32 ? 2 : 1;
    const fmt = (c: Cell) => (metric === "netCents" ? fmtMoney(c.netCents, currency) : `${fmtInt(c.tickets)} ${c.tickets === 1 ? "mesa" : "mesas"}`);
    return (
        <div className="mt-chart" ref={ref} onPointerLeave={() => { setTip(null); setHover(null); }}>
            {width > 0 && (
                <svg width={width} height={H} role="img" aria-label="Movimiento por día de la semana y hora">
                    {hours.map((h, i) => i % every === 0 && <text key={h} className="mt-tick" x={padL + cw * i + cw / 2} y={14} textAnchor="middle">{String(h).padStart(2, "0")}</text>)}
                    {DAYS.map((d, di) => (
                        <g key={d}>
                            <text className="mt-tick" x={padL - 8} y={padT + ch * di + ch / 2 + 4} textAnchor="end">{d}</text>
                            {hours.map((h, i) => {
                                const c = heat[di][h];
                                const v = c[metric];
                                const k = `${di}-${h}`;
                                const show = (y: number) => {
                                    setHover(k);
                                    setTip({ x: padL + cw * i + cw / 2, y, title: `${DAYS[di]} · ${String(h).padStart(2, "0")}:00–${String(h).padStart(2, "0")}:59`, rows: [
                                        { label: c.tickets === 1 ? "mesa abierta" : "mesas abiertas", value: fmtInt(c.tickets) },
                                        { label: "ventas", value: fmtMoney(c.netCents, currency) },
                                        { label: "comensales", value: fmtInt(c.guests) },
                                    ] });
                                };
                                return (
                                    <rect key={h} x={padL + cw * i + gap / 2} y={padT + ch * di + gap / 2} width={cw - gap} height={ch - gap} rx={2}
                                        className={`mt-cell ${v ? "" : "mt-cell--zero"} ${hover === k ? "mt-cell--on" : ""}`}
                                        style={v ? { fillOpacity: 0.14 + 0.86 * (v / max) } : undefined}
                                        tabIndex={0} aria-label={`${DAYS[di]} ${h} h: ${fmt(c)}`}
                                        onPointerEnter={() => show(Math.max(0, padT + ch * di - 118))} onFocus={() => show(Math.max(0, padT + ch * di - 118))}
                                        onBlur={() => { setTip(null); setHover(null); }} />
                                );
                            })}
                        </g>
                    ))}
                </svg>
            )}
            <div className="mt-scale" aria-hidden="true"><span>Menos</span><i /><span>Más</span></div>
            <Tooltip tip={tip} width={width} />
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Barras horizontales (HTML: texto nítido y valores siempre a la vista)
// ═════════════════════════════════════════════════════════════════════════════
function HBars({ rows, label }: { rows: { key: string; name: ReactNode; value: number; text: string; sub?: string; color?: string }[]; label: string }) {
    const max = Math.max(1, ...rows.map((r) => r.value));
    if (!rows.length) return <p className="ad-meta">Sin datos en este período.</p>;
    return (
        <ul className="mt-hbars" aria-label={label}>
            {rows.map((r) => (
                <li key={r.key} className="mt-hbar">
                    <span className="mt-hbar-name">{r.name}</span>
                    <span className="mt-hbar-track" aria-hidden="true">
                        <span className="mt-hbar-fill" style={{ width: `${Math.max(r.value > 0 ? 1.5 : 0, (r.value / max) * 100)}%`, ...(r.color ? { background: r.color } : {}) }} />
                    </span>
                    <span className="mt-hbar-value">{r.text}{r.sub && <span className="mt-hbar-sub">{r.sub}</span>}</span>
                </li>
            ))}
        </ul>
    );
}

function Kpis({ items }: { items: { label: string; value: string; d?: ReturnType<typeof delta>; note?: string }[] }) {
    return (
        <dl className="mt-kpis">
            {items.map((k) => (
                <div key={k.label} className="mt-kpi">
                    <dt className="ad-label">{k.label}</dt>
                    <dd className="mt-kpi-value">{k.value}</dd>
                    <dd className="mt-kpi-delta">
                        {k.d && <span className={`mt-d mt-d--${k.d.dir}`}>{k.d.dir === "up" ? "▲" : k.d.dir === "down" ? "▼" : "="} {k.d.text}</span>}
                        {k.note && <span className="mt-kpi-note">{k.note}</span>}
                    </dd>
                </div>
            ))}
        </dl>
    );
}

function Block({ n, title, aside, children, wide = false }: { n: string; title: string; aside?: ReactNode; children: ReactNode; wide?: boolean }) {
    return (
        <section className={`mt-block ${wide ? "mt-block--wide" : ""}`} aria-label={title}>
            <header className="mt-block-head">
                <p className="ad-kicker"><span>{n}</span> / {title}</p>
                {aside && <div className="mt-block-aside">{aside}</div>}
            </header>
            {children}
        </section>
    );
}

function Toggle<T extends string>({ value, options, onChange, label }: { value: T; options: readonly { id: T; label: string }[]; onChange: (v: T) => void; label: string }) {
    return (
        <div className="ad-presets" role="radiogroup" aria-label={label}>
            {options.map((o) => (
                <button key={o.id} type="button" role="radio" aria-checked={value === o.id} className={`ad-preset ${value === o.id ? "ad-preset--on" : ""}`} onClick={() => onChange(o.id)}>{o.label}</button>
            ))}
        </div>
    );
}

// CSV de las ventas por día (para abrir en Excel o Numbers)
function downloadCsv(m: Metrics) {
    const esc = (v: string | number) => (typeof v === "number" ? String(v).replace(".", ",") : `"${v.replace(/"/g, '""')}"`);
    const on = !!m.online;
    const rows = [
        ["Día", "Mesas", "Comensales", `Ventas sala (${m.currency})`, `Propinas (${m.currency})`, ...(on ? ["Pedidos online", `Ventas online (${m.currency})`] : [])],
        ...m.byDay.map((d) => [d.date, d.tickets, d.guests, d.netCents / 100, d.tipsCents / 100, ...(on ? [d.onlineOrders ?? 0, (d.onlineCents ?? 0) / 100] : [])]),
    ];
    const blob = new Blob(["﻿" + rows.map((r) => r.map(esc).join(";")).join("\r\n")], { type: "text/csv;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `ventas-${m.range.from}-a-${m.range.to}.csv`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

// ═════════════════════════════════════════════════════════════════════════════
//  Pedidos online: lo cobrado, lo devuelto y lo que no se cobró (y por qué)
// ═════════════════════════════════════════════════════════════════════════════
function OnlineBlock({ o, cur }: { o: Online; cur: string }) {
    const answered = o.accepted + o.rejected + o.expired;
    const flow = [
        { key: "a", name: "Aceptados y cobrados", value: o.accepted },
        { key: "r", name: "Rechazados por el local", value: o.rejected },
        { key: "e", name: "Nadie respondió a tiempo", value: o.expired },
        { key: "v", name: "Pago en revisión", value: o.review },
        { key: "w", name: "Esperando respuesta ahora", value: o.waiting },
    ].filter((x) => x.value > 0);
    return (
        <Block n="03" title="Pedidos online" wide aside={<span className="ad-meta">{fmtInt(o.received)} {o.received === 1 ? "pedido pagado" : "pedidos pagados"} · por fecha del pedido</span>}>
            <div className="mt-on-top">
                <div>
                    <p className="mt-hero">{fmtMoney(o.netCents, cur)}</p>
                    <p className="ad-meta">
                        {delta(o.netCents, o.prevNetCents) && <span className={`mt-d mt-d--${delta(o.netCents, o.prevNetCents)!.dir}`}>{delta(o.netCents, o.prevNetCents)!.text} · </span>}
                        cobrado {fmtMoney(o.chargedCents, cur)}{o.refundedCents > 0 ? ` − devuelto ${fmtMoney(o.refundedCents, cur)}` : ""}
                    </p>
                </div>
                <Kpis items={[
                    { label: "Pedidos cobrados", value: fmtInt(o.orders), d: delta(o.orders, o.prevOrders) },
                    { label: "Ticket medio", value: fmtMoney(o.avgTicketCents, cur) },
                    { label: "Aceptados", value: fmtPct(o.acceptRate), note: answered ? `${fmtInt(o.accepted)} de ${fmtInt(answered)} respondidos` : "sin respuestas aún" },
                    { label: "Tiempo de respuesta", value: o.avgResponseSec === null ? "—" : fmtSec(o.avgResponseSec), note: "promedio de la caja" },
                    { label: "No cobrado", value: fmtMoney(o.notChargedCents, cur), note: `${fmtInt(o.rejected + o.expired + o.review)} pedidos` },
                ]} />
            </div>
            <div className="mt-on-grid">
                <div className="mt-on-col">
                    <p className="ad-label">Qué pasó con los pedidos</p>
                    <HBars label="Pedidos online por estado" rows={flow.map((x) => ({ ...x, text: fmtInt(x.value), sub: o.received ? fmtPct(pct(x.value, o.received)) : undefined }))} />
                    {o.abandoned > 0 && <p className="ad-meta">Además, {fmtInt(o.abandoned)} {o.abandoned === 1 ? "cliente empezó a pagar y no terminó" : "clientes empezaron a pagar y no terminaron"} (no se cobró nada).</p>}
                </div>
                <div className="mt-on-col">
                    <p className="ad-label">Rechazados y anulados, por motivo</p>
                    {o.reasons.length === 0 ? <p className="ad-meta">Ningún pedido rechazado ni vencido en este período.</p> : (
                        <HBars label="Pedidos no cobrados por motivo" rows={o.reasons.map((r) => ({
                            key: r.reason, name: ONLINE_REASONS[r.reason] ?? r.reason, value: r.count, text: fmtInt(r.count), sub: `${fmtMoney(r.totalCents, cur)} sin cobrar`,
                        }))} />
                    )}
                    {o.missing.length > 0 && (
                        <>
                            <p className="ad-label mt-sub">Productos que faltaron</p>
                            <ul className="mt-plain">{o.missing.map((m) => <li key={m.name}><span>{m.name}</span><span>{fmtInt(m.count)} {m.count === 1 ? "vez" : "veces"}</span></li>)}</ul>
                        </>
                    )}
                </div>
                <div className="mt-on-col">
                    <p className="ad-label">Retiro y envío</p>
                    <HBars label="Pedidos online cobrados por forma de entrega" rows={(["retiro", "delivery"] as const).map((ch) => o.channels.find((c) => c.channel === ch)).filter((c): c is Online["channels"][number] => !!c).map((c) => ({
                        key: c.channel, name: c.channel === "delivery" ? "Envío a domicilio" : "Recoger en el local", value: c.totalCents, text: fmtMoney(c.totalCents, cur),
                        sub: `${fmtInt(c.count)} ${c.count === 1 ? "pedido" : "pedidos"}${c.feeCents ? ` · ${fmtMoney(c.feeCents, cur)} de envíos` : ""}`,
                    }))} />
                    <ul className="mt-plain mt-plain--big">
                        <li><span>Devuelto después de cobrar</span><span>{fmtMoney(o.refundedCents, cur)}</span></li>
                        {o.refunds.map((r) => <li key={r.reason} className="mt-plain-sub"><span>{REFUND_LABELS[r.reason] ?? r.reason} · {fmtInt(r.count)}</span><span>{fmtMoney(r.amountCents, cur)}</span></li>)}
                        <li><span>Descuentos del club</span><span>{fmtMoney(o.discountCents, cur)}</span></li>
                        {o.discounts.map((d) => <li key={d.kind} className="mt-plain-sub"><span>{d.kind === "coupon" ? "Con cupón" : d.kind === "points" ? "Con puntos" : "Otros"} · {fmtInt(d.count)}</span><span>{fmtMoney(d.amountCents, cur)}</span></li>)}
                    </ul>
                </div>
            </div>
            {o.staff.length > 0 && (
                <div className="mt-on-staff">
                    <p className="ad-label">Quién respondió</p>
                    <ul className="mt-plain">{o.staff.map((s) => <li key={s.name}><span>{s.name}</span><span>{fmtInt(s.accepted)} {s.accepted === 1 ? "aceptado" : "aceptados"} · {fmtInt(s.rejected)} {s.rejected === 1 ? "rechazado" : "rechazados"}</span></li>)}</ul>
                </div>
            )}
            <p className="ad-meta">Lo cobrado y lo devuelto cuentan por el día en que se aceptó el pedido; el resto, por el día en que se hizo. Un pedido rechazado o sin respuesta no se cobra: la reserva de la tarjeta se libera.</p>
        </Block>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Sección
// ═════════════════════════════════════════════════════════════════════════════
export function MetricasSection({ ctx }: { ctx: Ctx }) {
    const tz = ctx.data.branches.find((b) => b.status === "active")?.timezone ?? ctx.data.branches[0]?.timezone;
    const today = todayIn(tz);
    const list = useMemo(() => presets(today), [today]);
    const [range, setRange] = useState({ from: addDays(today, -29), to: today });
    const [branch, setBranch] = useState("all");
    const [data, setData] = useState<Metrics | null>(null);
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [dayMetric, setDayMetric] = useState<DayMetric>("netCents");
    const [heatMetric, setHeatMetric] = useState<"tickets" | "netCents">("tickets");
    const [itemSort, setItemSort] = useState<"totalCents" | "qty">("totalCents");
    const [showTable, setShowTable] = useState(false);
    const reqId = useRef(0);

    const load = useCallback(async () => {
        const id = ++reqId.current;
        setLoading(true);
        try {
            const { data } = await http.get<Metrics>("/admin/metrics", { params: { from: range.from, to: range.to, branch } });
            if (id !== reqId.current) return; // llegó una respuesta vieja
            setData(data);
            setError(null);
        } catch (err) {
            if (id !== reqId.current) return;
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setError(e.message);
        } finally {
            if (id === reqId.current) setLoading(false);
        }
    }, [range, branch, ctx]);
    useEffect(() => { load(); }, [load]);

    const activePreset = list.find((p) => p.from === range.from && p.to === range.to)?.id ?? null;
    const setFrom = (v: string) => v && setRange((r) => ({ from: v, to: v > r.to ? v : r.to }));
    const setTo = (v: string) => v && setRange((r) => ({ from: v < r.from ? v : r.from, to: v }));

    const head = (
        <header className="ad-head">
            <div>
                <p className="ad-kicker"><span>10</span> / Métricas{data?.currency ? ` · ${data.currency}` : ""}</p>
                <h1 id="mt-title" className="ad-title">Cómo va el restaurante</h1>
            </div>
            {data && !data.empty && (
                <p className="ad-meta">
                    {data.range.from === data.range.to ? fmtDay(data.range.from, { weekday: "long", day: "numeric", month: "long" }) : `${fmtDay(data.range.from)} – ${fmtDay(data.range.to, { day: "numeric", month: "short", year: "numeric" })}`}
                    {" · comparado con "}{data.previous.from === data.previous.to ? fmtDay(data.previous.from) : `${fmtDay(data.previous.from)} – ${fmtDay(data.previous.to)}`}
                </p>
            )}
        </header>
    );

    const filters = (
        <div className="mt-filters">
            <div className="ad-presets" role="radiogroup" aria-label="Período">
                {list.map((p) => (
                    <button key={p.id} type="button" role="radio" aria-checked={activePreset === p.id} className={`ad-preset ${activePreset === p.id ? "ad-preset--on" : ""}`}
                        onClick={() => setRange({ from: p.from, to: p.to })}>{p.label}</button>
                ))}
            </div>
            <div className="mt-filter-row">
                <label className="ad-field"><span className="ad-label">Desde</span>
                    <input className="ad-input" type="date" value={range.from} max={today} onChange={(e) => setFrom(e.target.value)} /></label>
                <label className="ad-field"><span className="ad-label">Hasta</span>
                    <input className="ad-input" type="date" value={range.to} max={today} onChange={(e) => setTo(e.target.value)} /></label>
                {(data?.branchList?.length ?? ctx.data.branches.length) > 1 && (
                    <label className="ad-field"><span className="ad-label">Local</span>
                        <select className="ad-input" value={branch} onChange={(e) => setBranch(e.target.value)}>
                            <option value="all">Todos los locales</option>
                            {(data?.branchList ?? ctx.data.branches.map((b) => ({ id: b.id, name: b.name, active: b.status === "active" }))).map((b) => (
                                <option key={b.id} value={b.id}>{b.name}{b.active ? "" : " (de baja)"}</option>
                            ))}
                        </select></label>
                )}
            </div>
        </div>
    );

    if (!data) {
        return (
            <section className="ad-section mt" aria-labelledby="mt-title">
                {head}{filters}
                {error ? <p className="ad-notice ad-notice--error" role="alert">{error}</p> : <p className="ad-meta">Cargando métricas…</p>}
            </section>
        );
    }
    if (data.empty) {
        return <section className="ad-section mt">{head}<p className="ad-text">Todavía no hay locales: cuando cierres las primeras mesas, vas a ver acá las ventas.</p></section>;
    }

    const cur = /^[A-Z]{3}$/.test(data.currency) ? data.currency : ctx.data.currency || "EUR"; // sin CURRENCY en el back, la del panel
    const k = data.kpi, p = data.prevKpi;
    const tipsTotal = data.tips.chargeCents + data.tips.tableCents;
    const items = [...data.items].sort((a, b) => b[itemSort] - a[itemSort]);
    const worst = [...data.items].filter((i) => i.kind === "item").sort((a, b) => a.qty - b.qty).slice(0, 6);
    const methods = PAY_ORDER.map((m) => data.methods.find((x) => x.method === m)).filter((x): x is Metrics["methods"][number] => !!x);
    const noShowRate = pct(data.reservations.noShow, data.reservations.seated + data.reservations.noShow);
    const fmtItem = (i: Metrics["items"][number]) => (itemSort === "qty" ? `${fmtInt(i.qty)} u.` : fmtMoney(i.totalCents, cur));

    return (
        <section className={`ad-section mt ${loading ? "mt--loading" : ""}`} aria-labelledby="mt-title" aria-busy={loading}>
            {head}
            {filters}
            {error && <p className="ad-notice ad-notice--error" role="alert">{error}</p>}

            {k.tickets === 0 ? (
                <p className="ad-text mt-none">No se cerró ninguna mesa en este período{branch !== "all" ? " en este local" : ""}{data.online?.orders ? ` (sí hubo ${fmtInt(data.online.orders)} ${data.online.orders === 1 ? "pedido online" : "pedidos online"})` : ""}.</p>
            ) : null}

            <Kpis items={[
                data.online && data.total
                    ? { label: "Ventas netas", value: fmtMoney(data.total.netCents, cur), d: delta(data.total.netCents, data.total.prevNetCents), note: `sala ${fmtMoney(k.netCents, cur)} · online ${fmtMoney(data.online.netCents, cur)}` }
                    : { label: "Ventas netas", value: fmtMoney(k.netCents, cur), d: delta(k.netCents, p.netCents), note: "sin propinas ni devoluciones" },
                { label: "Mesas cerradas", value: fmtInt(k.tickets), d: delta(k.tickets, p.tickets) },
                { label: "Ticket medio", value: fmtMoney(k.avgTicketCents, cur), d: delta(k.avgTicketCents, p.avgTicketCents), note: "por mesa" },
                { label: "Comensales", value: fmtInt(k.guests), d: delta(k.guests, p.guests), note: `${String(k.guestsPerTable).replace(".", ",")} por mesa` },
                { label: "Gasto por comensal", value: fmtMoney(k.perGuestCents, cur), d: delta(k.perGuestCents, p.perGuestCents) },
                { label: "Propinas", value: fmtMoney(k.tipsCents, cur), d: delta(k.tipsCents, p.tipsCents), note: `${fmtPct(k.tipRate)} de las ventas` },
                { label: "Tiempo medio en la mesa", value: fmtMin(k.avgMinutes), d: delta(k.avgMinutes, p.avgMinutes) },
            ]} />

            <div className="mt-grid">
                <Block n="01" title={`Evolución por ${groupDays(data.byDay).grain}`} wide aside={
                    <>
                        <Toggle value={dayMetric} options={data.online ? DAY_METRICS : DAY_METRICS.filter((m) => m.id !== "onlineCents")} onChange={setDayMetric} label="Qué mostrar" />
                        <button type="button" className="ad-preset" aria-pressed={showTable} onClick={() => setShowTable((v) => !v)}>{showTable ? "Ver gráfico" : "Ver tabla"}</button>
                        <button type="button" className="ad-preset" onClick={() => downloadCsv(data)}>Descargar CSV</button>
                    </>
                }>
                    {showTable ? (
                        <div className="mt-table-wrap">
                            <table className="mt-table">
                                <thead><tr><th scope="col">Día</th><th scope="col">Mesas</th><th scope="col">Comensales</th><th scope="col">{data.online ? "Ventas sala" : "Ventas"}</th><th scope="col">Propinas</th>{data.online && <><th scope="col">Pedidos online</th><th scope="col">Ventas online</th></>}</tr></thead>
                                <tbody>
                                    {data.byDay.map((d) => (
                                        <tr key={d.date}><th scope="row">{fmtDay(d.date, { weekday: "short", day: "numeric", month: "short" })}</th><td>{fmtInt(d.tickets)}</td><td>{fmtInt(d.guests)}</td><td>{fmtMoney(d.netCents, cur)}</td><td>{fmtMoney(d.tipsCents, cur)}</td>{data.online && <><td>{fmtInt(d.onlineOrders ?? 0)}</td><td>{fmtMoney(d.onlineCents ?? 0, cur)}</td></>}</tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    ) : <DayBars days={data.byDay} metric={data.online || dayMetric !== "onlineCents" ? dayMetric : "netCents"} currency={cur} online={!!data.online} />}
                </Block>

                <Block n="02" title="Cuándo viene la gente" wide aside={<Toggle value={heatMetric} options={[{ id: "tickets", label: "Mesas" }, { id: "netCents", label: "Ventas" }] as const} onChange={setHeatMetric} label="Qué mostrar" />}>
                    <p className="ad-meta mt-hint">Por día de la semana y hora en que se abrió la mesa.</p>
                    <Heatmap heat={data.heat} metric={heatMetric} currency={cur} />
                </Block>

                {data.online && <OnlineBlock o={data.online} cur={cur} />}

                <Block n="04" title="Formas de pago">
                    <HBars label="Cobrado por forma de pago" rows={methods.map((m) => ({
                        key: m.method, value: m.amountCents, text: fmtMoney(m.amountCents, cur), color: `var(--mt-s-${m.method})`,
                        name: <><span className="mt-swatch" style={{ background: `var(--mt-s-${m.method})` }} aria-hidden="true" />{PAY_LABELS[m.method]}</>,
                        sub: `${fmtInt(m.count)} ${m.count === 1 ? "cobro" : "cobros"} · ${fmtPct(pct(m.amountCents, methods.reduce((n, x) => n + x.amountCents, 0)))}`,
                    }))} />
                </Block>

                <Block n="05" title="Propinas">
                    <p className="mt-hero">{fmtMoney(tipsTotal, cur)}</p>
                    <p className="ad-meta">{fmtPct(k.tipRate)} sobre las ventas · {fmtMoney(k.tickets ? Math.round(k.tipsCents / k.tickets) : 0, cur)} por mesa</p>
                    <HBars label="Propinas por origen" rows={[
                        { key: "charge", name: "Al cobrar", value: data.tips.chargeCents, text: fmtMoney(data.tips.chargeCents, cur) },
                        { key: "table", name: "En la mesa", value: data.tips.tableCents, text: fmtMoney(data.tips.tableCents, cur), sub: `${fmtInt(data.tips.tableCount)} cargadas por caja` },
                    ]} />
                    {data.tips.voidedCount > 0 && (
                        <p className="ad-meta">
                            Anuladas por caja: {fmtInt(data.tips.voidedCount)} · {fmtMoney(data.tips.voidedCents, cur)}
                            {" ("}{data.tips.voidedBy.map((v) => `${v.name} ${fmtInt(v.count)}`).join(", ")}{")"}
                        </p>
                    )}
                    <HBars label="Propinas por forma" rows={methods.filter((m) => m.tipCents + m.tableTipCents > 0).map((m) => ({
                        key: m.method, value: m.tipCents + m.tableTipCents, text: fmtMoney(m.tipCents + m.tableTipCents, cur), color: `var(--mt-s-${m.method})`,
                        name: <><span className="mt-swatch" style={{ background: `var(--mt-s-${m.method})` }} aria-hidden="true" />{PAY_LABELS[m.method]}</>,
                    }))} />
                </Block>

                <Block n="06" title="Platos más vendidos" aside={<Toggle value={itemSort} options={[{ id: "totalCents", label: "Facturación" }, { id: "qty", label: "Unidades" }] as const} onChange={setItemSort} label="Ordenar por" />}>
                    <HBars label="Platos más vendidos" rows={items.slice(0, 12).map((i, n) => ({
                        key: `${i.kind}-${i.id}-${i.name}`, value: i[itemSort], text: fmtItem(i),
                        name: <><span className="mt-rank">{n + 1}</span>{i.name}{i.kind === "set" && <span className="mt-hbar-sub"> menú</span>}</>,
                        sub: itemSort === "qty" ? fmtMoney(i.totalCents, cur) : `${fmtInt(i.qty)} u.`,
                    }))} />
                </Block>

                <Block n="07" title="Por categoría">
                    <HBars label="Ventas por categoría" rows={data.categories.slice(0, 12).map((c) => ({
                        key: c.name, name: c.name, value: c.totalCents, text: fmtMoney(c.totalCents, cur), sub: `${fmtInt(c.qty)} u. · ${fmtPct(pct(c.totalCents, data.categories.reduce((n, x) => n + x.totalCents, 0)))}`,
                    }))} />
                    {worst.length > 0 && (
                        <>
                            <p className="ad-label mt-sub">Los que menos salen</p>
                            <ul className="mt-plain">
                                {worst.map((i) => <li key={`${i.id}-${i.name}`}><span>{i.name}</span><span>{fmtInt(i.qty)} u.</span></li>)}
                            </ul>
                            <p className="ad-meta">Solo los que se vendieron al menos una vez en el período.</p>
                        </>
                    )}
                </Block>

                <Block n="08" title="Personal" wide>
                    {data.staff.length === 0 ? <p className="ad-meta">Sin datos en este período.</p> : (
                        <div className="mt-table-wrap">
                            <table className="mt-table">
                                <thead><tr>
                                    <th scope="col">Abrió la mesa</th><th scope="col">Mesas</th><th scope="col">Comensales</th><th scope="col">Ventas</th>
                                    <th scope="col">Ticket medio</th><th scope="col">Propinas</th><th scope="col">% propina</th><th scope="col">Tiempo medio</th>
                                </tr></thead>
                                <tbody>
                                    {data.staff.map((s) => (
                                        <tr key={s.id ?? "none"}>
                                            <th scope="row">{s.name}</th><td>{fmtInt(s.tickets)}</td><td>{fmtInt(s.guests)}</td><td>{fmtMoney(s.netCents, cur)}</td>
                                            <td>{fmtMoney(s.avgTicketCents, cur)}</td><td>{fmtMoney(s.tipsCents, cur)}</td><td>{fmtPct(s.tipRate)}</td><td>{fmtMin(s.avgMinutes)}</td>
                                        </tr>
                                    ))}
                                </tbody>
                            </table>
                        </div>
                    )}
                    <p className="ad-meta">Cada mesa cuenta para quien la abrió, con todas sus propinas (también las que caja cargó después).{data.staff.some((s) => !s.id) ? " “Sin dato” son mesas cerradas antes de esta versión." : ""}</p>
                </Block>

                <Block n="09" title="Tiempo en la mesa">
                    <HBars label="Mesas por duración" rows={data.duration.map((d) => ({ key: d.key, name: d.label, value: d.tickets, text: `${fmtInt(d.tickets)}`, sub: fmtPct(pct(d.tickets, k.tickets)) }))} />
                </Block>

                <Block n="10" title="Tamaño de los grupos">
                    <HBars label="Mesas por cantidad de comensales" rows={data.party.map((d) => ({
                        key: d.key, name: d.key === "0" ? d.label : `${d.label} ${d.label === "1" ? "persona" : "personas"}`, value: d.tickets, text: `${fmtInt(d.tickets)}`,
                        sub: d.tickets ? `ticket ${fmtMoney(Math.round(d.netCents / d.tickets), cur)}` : undefined,
                    }))} />
                </Block>

                <Block n="11" title={data.online ? "Descuentos, anulaciones y devoluciones en sala" : "Descuentos, anulaciones y devoluciones"}>
                    <ul className="mt-plain mt-plain--big">
                        <li><span>Descuentos del club</span><span>{fmtMoney(k.discountCents, cur)}</span></li>
                        {data.discounts.map((d) => <li key={d.kind} className="mt-plain-sub"><span>{d.kind === "coupon" ? "Con cupón" : d.kind === "points" ? "Con puntos" : "Otros"} · {fmtInt(d.count)}</span><span>{fmtMoney(d.amountCents, cur)}</span></li>)}
                        <li><span>Anulado antes de cobrar</span><span>{fmtMoney(k.voidedCents, cur)}</span></li>
                        <li><span>Devuelto después de cerrar</span><span>{fmtMoney(k.refundedCents, cur)}</span></li>
                        {data.refunds.map((r) => <li key={r.reason} className="mt-plain-sub"><span>{REFUND_LABELS[r.reason] ?? r.reason} · {fmtInt(r.count)}</span><span>{fmtMoney(r.amountCents, cur)}</span></li>)}
                    </ul>
                    <p className="ad-meta">Sobre {fmtMoney(k.grossCents, cur)} de consumo antes de descuentos.</p>
                </Block>

                <Block n="12" title="Reservas">
                    {data.reservations.total === 0 ? <p className="ad-meta">No hubo reservas en este período.</p> : (
                        <>
                            <p className="mt-hero">{fmtInt(data.reservations.total)}</p>
                            <p className="ad-meta">{fmtInt(data.reservations.guests)} comensales reservados · {fmtPct(noShowRate)} no vino</p>
                            <HBars label="Reservas por estado" rows={[
                                { key: "s", name: "Vinieron", value: data.reservations.seated, text: fmtInt(data.reservations.seated) },
                                { key: "n", name: "No vinieron", value: data.reservations.noShow, text: fmtInt(data.reservations.noShow) },
                                { key: "c", name: "Canceladas", value: data.reservations.cancelled, text: fmtInt(data.reservations.cancelled) },
                                { key: "p", name: "Confirmadas sin cerrar", value: data.reservations.pending, text: fmtInt(data.reservations.pending) },
                            ].filter((r) => r.value > 0)} />
                        </>
                    )}
                </Block>

                {data.club && (
                    <Block n="13" title="Club de fidelización">
                        <p className="mt-hero">{fmtPct(pct(k.clubTickets, k.tickets))}</p>
                        <p className="ad-meta">de las mesas eran del club ({fmtInt(k.clubTickets)})</p>
                        <ul className="mt-plain mt-plain--big">
                            <li><span>Ventas con socio del club</span><span>{fmtMoney(k.clubNetCents, cur)}</span></li>
                            <li><span>Ticket medio con socio</span><span>{fmtMoney(k.clubTickets ? Math.round(k.clubNetCents / k.clubTickets) : 0, cur)}</span></li>
                            <li><span>Ticket medio sin socio</span><span>{fmtMoney(k.tickets - k.clubTickets ? Math.round((k.netCents - k.clubNetCents) / (k.tickets - k.clubTickets)) : 0, cur)}</span></li>
                            <li><span>Socios nuevos</span><span>{fmtInt(data.club.newMembers)}</span></li>
                        </ul>
                    </Block>
                )}

                {data.branch === "all" && data.branches.length > 1 && (
                    <Block n="14" title="Por local" wide>
                        <HBars label="Ventas por local" rows={data.branches.map((b) => ({
                            key: b.id, name: b.name, value: b.netCents, text: fmtMoney(b.netCents, cur),
                            sub: `${fmtInt(b.tickets)} mesas · propinas ${fmtMoney(b.tipsCents, cur)}${b.onlineOrders ? ` · online ${fmtMoney(b.onlineCents ?? 0, cur)} (${fmtInt(b.onlineOrders)})` : ""}`,
                        }))} />
                    </Block>
                )}
            </div>
        </section>
    );
}