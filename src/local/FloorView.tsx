import { useCallback, useEffect, useRef, useState } from "react";
import { setClockOffset, useOutbox, type QueuedOp } from "./outbox";
import { PAY_LABELS, TABLE_STATES, durationText, isNetOnline, minutesUntil, money, nextReservation, signedFetch, tableState, type PlanFloor, type PlanReservation, type PlanTable, type Shape, type TableSession, type TableState } from "./deviceApi";
import "./floorView.css";

// ─────────────────────────────────────────────────────────────────────────────
// Plano del local con el estado de cada mesa, por color: libre, ocupada,
// esperando cobro (pidió la cuenta), pago parcial y pagada sin liberar.
// Se refresca cada 10 s para ver lo que hacen los otros camareros.
// Vista (vertical / horizontal / lista) se recuerda en el equipo; la planta,
// por empleado. Son solo preferencias visuales.
//
// Reservas (desde 3 h antes): aro fino alrededor de la mesa y la hora; en la
// última hora el aro se marca y, si la mesa está ocupada, se ve hasta cuándo
// hay que liberarla. Pasados los minutos de tolerancia sin que lleguen, el aro
// pasa a punteado ("no llegó"). Menú especial = doble aro y "Evento", para
// todos y también mientras la mesa está sentada.
// ─────────────────────────────────────────────────────────────────────────────
const SIZES: Record<Shape, [number, number]> = { square: [2, 2], rect2: [4, 2], rect3: [6, 2], round: [2, 2], single: [1, 1], bar: [1, 1] };
const sizeOf = (t: PlanTable) => (t.rot === 90 ? { w: SIZES[t.shape][1], h: SIZES[t.shape][0] } : { w: SIZES[t.shape][0], h: SIZES[t.shape][1] });
const REFRESH_MS = 10_000;

function chairsOf(t: PlanTable) {
    const { w, h } = sizeOf(t);
    const out: { x: number; y: number }[] = [];
    if (t.shape === "round") {
        for (let i = 0; i < t.seats; i++) {
            const a = -Math.PI / 2 + (i / t.seats) * Math.PI * 2;
            out.push({ x: t.x + w / 2 + Math.cos(a) * (w / 2 + 0.32), y: t.y + h / 2 + Math.sin(a) * (h / 2 + 0.32) });
        }
        return out;
    }
    if (w === 1 && h === 1) {
        out.push({ x: t.x + 0.5, y: t.y + 1.32 });
        if (t.seats > 1) out.push({ x: t.x + 0.5, y: t.y - 0.32 });
        return out;
    }
    const per = 2 * (w + h);
    for (let i = 0; i < t.seats; i++) {
        let d = ((i + 0.5) / t.seats) * per;
        if (d < w) { out.push({ x: t.x + d, y: t.y - 0.32 }); continue; }
        d -= w;
        if (d < h) { out.push({ x: t.x + w + 0.32, y: t.y + d }); continue; }
        d -= h;
        if (d < w) { out.push({ x: t.x + w - d, y: t.y + h + 0.32 }); continue; }
        d -= w;
        out.push({ x: t.x - 0.32, y: t.y + h - d });
    }
    return out;
}

export type PlanView = "vertical" | "horizontal" | "list";
const VIEW_KEY = "dd_local_plan_view";
const VIEWS: { id: PlanView; label: string }[] = [
    { id: "vertical", label: "Vertical" },
    { id: "horizontal", label: "Horizontal" },
    { id: "list", label: "Lista" },
];
const readView = (fallback: PlanView): PlanView => {
    try {
        const v = localStorage.getItem(VIEW_KEY);
        return v === "horizontal" || v === "list" || v === "vertical" ? v : fallback;
    } catch {
        return fallback;
    }
};
const floorKeyFor = (employeeId: string) => `dd_local_plan_floor:${employeeId}`;
const readFloor = (employeeId: string) => {
    try { return localStorage.getItem(floorKeyFor(employeeId)) ?? ""; } catch { return ""; }
};
const byLabel = (a: PlanTable, b: PlanTable) => a.label.localeCompare(b.label, "es", { numeric: true });

export interface PickedTable { key: string; label: string; seats: number }
export interface RecentOrder { id: string; at: string; tableLabel: string; mine: boolean }
export interface FloorData { floors: PlanFloor[]; sessions: TableSession[]; currency: string; recentOrders?: RecentOrder[]; reservations?: PlanReservation[]; skewMs?: number; soldOut?: string[] }
const SOON_MIN = 60;
// Mesas ocupadas con una reserva confirmada en los próximos 15 min (aviso con sonido)
export function freeSoonAlerts(d: FloorData, minutes = 15) {
    const now = Date.now() + (d.skewMs ?? 0);
    const out: { reservationId: string; tableKey: string; tableLabel: string; time: string; name: string; openedById: string | null }[] = [];
    for (const s of d.sessions) {
        const r = nextReservation(d.reservations, s.tableKey);
        if (!r || r.id === s.reservationId) continue;
        const m = minutesUntil(r.startAt, now);
        if (m <= minutes && m >= -5) out.push({ reservationId: r.id, tableKey: s.tableKey, tableLabel: s.tableLabel, time: r.time, name: r.name, openedById: s.openedById ?? null });
    }
    return out;
}

export function FloorView({ keys, employeeId, selectedKey, refreshToken, onPick, onError, onData, defaultView = "vertical", pendingKeys }: {
    keys: CryptoKeyPair; employeeId: string; selectedKey: string | null; refreshToken: number;
    onPick: (t: PickedTable) => void; onError: (e: unknown) => void;
    onData?: (d: FloorData) => void; // la caja arma su resumen y los avisos (comandas, reservas) con esto
    defaultView?: PlanView; // si el equipo todavía no eligió una vista (la caja arranca en horizontal)
    pendingKeys?: Set<string>; // mesas con comanda armada y sin enviar en este equipo
}) {
    const [floors, setFloors] = useState<PlanFloor[] | null>(null);
    const [sessions, setSessions] = useState<TableSession[]>([]);
    const [currency, setCurrency] = useState("EUR");
    const [floorKey, setFloorKey] = useState("");
    const [view, setView] = useState<PlanView>(() => readView(defaultView));
    const [reservations, setReservations] = useState<PlanReservation[]>([]);
    const [skew, setSkew] = useState(0); // reloj del servidor − reloj del equipo
    const [, setTick] = useState(0);
    useEffect(() => { const id = window.setInterval(() => setTick((n) => n + 1), 30_000); return () => window.clearInterval(id); }, []);

    const outbox = useOutbox();
    const opsRef = useRef<QueuedOp[]>(outbox.ops);
    opsRef.current = outbox.ops;
    const skewRef = useRef(0);
    const load = useCallback(async (first: boolean) => {
        try {
            const d = await signedFetch<{ floors: PlanFloor[]; sessions: TableSession[]; currency: string; recentOrders?: RecentOrder[]; reservations?: PlanReservation[]; now?: string; soldOut?: string[] }>(keys, "GET", "/device/tables");
            const list = Array.isArray(d.floors) ? d.floors : [];
            const res = Array.isArray(d.reservations) ? d.reservations : [];
            const live = isNetOnline(); // sin conexión, d es la foto guardada: su hora del servidor es vieja
            const sk = live && d.now ? new Date(d.now).getTime() - Date.now() : skewRef.current;
            if (live && d.now) setClockOffset(sk);
            skewRef.current = sk;
            // Mesas abiertas sin internet que el servidor todavía no conoce: se ven abiertas igual
            const known = Array.isArray(d.sessions) ? d.sessions : [];
            const extra = opsRef.current
                .filter((o) => o.kind === "open" && o.tableKey && !known.some((x) => x.tableKey === o.tableKey))
                .map((o): TableSession => ({ id: `local:${o.id}`, tableKey: o.tableKey!, tableLabel: o.tableLabel ?? "", guests: o.guests ?? 1, totalCents: 0, paidCents: 0, tipCents: 0, openedAt: new Date(o.at).toISOString(), openedBy: o.staffName }));
            d.sessions = [...known, ...extra];
            setFloors(list);
            setSessions(d.sessions);
            setCurrency(d.currency || "EUR");
            setReservations(res);
            setSkew(Number.isFinite(sk) ? sk : 0);
            onData?.({ floors: list, sessions: Array.isArray(d.sessions) ? d.sessions : [], currency: d.currency || "EUR", recentOrders: Array.isArray(d.recentOrders) ? d.recentOrders : [], reservations: res, skewMs: Number.isFinite(sk) ? sk : 0, soldOut: Array.isArray(d.soldOut) ? d.soldOut : undefined });
            if (first) {
                const saved = readFloor(employeeId);
                setFloorKey(list.some((f) => f.key === saved) ? saved : list[0]?.key ?? "");
            }
        } catch (e) {
            if (first) onError(e);
        }
    }, [keys, employeeId, onError, onData]);

    useEffect(() => { load(true); }, [load]);
    // Se abrió o subió algo de la cola: el plano se actualiza al instante
    useEffect(() => { if (floors) load(false); }, [outbox.ops.length]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { if (refreshToken) load(false); }, [refreshToken, load]);
    useEffect(() => {
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(false); }, REFRESH_MS);
        return () => window.clearInterval(id);
    }, [load]);

    const chooseView = (v: PlanView) => {
        setView(v);
        try { localStorage.setItem(VIEW_KEY, v); } catch { /* sin storage: no se recuerda */ }
    };
    const chooseFloor = (key: string) => {
        setFloorKey(key);
        try { localStorage.setItem(floorKeyFor(employeeId), key); } catch { /* sin storage */ }
    };

    if (!floors) return <p className="lc-meta">Cargando el plano…</p>;
    if (!floors.length) return <p className="lc-meta">El dueño todavía no dibujó el plano de este local.</p>;
    const floor = floors.find((f) => f.key === floorKey) ?? floors[0];
    const byTable = new Map(sessions.map((s) => [s.tableKey, s]));
    const openHere = floor.tables.filter((t) => byTable.has(t.key)).length;
    const stateOf = (t: PlanTable): TableState => tableState(byTable.get(t.key));
    // Reservas de cada mesa: la próxima confirmada y la sentada (menú especial)
    const now = Date.now() + skew;
    const resOf = (t: PlanTable) => {
        const s = byTable.get(t.key);
        const seated = s?.reservationId ? reservations.find((r) => r.id === s.reservationId) : undefined;
        const next = nextReservation(reservations, t.key);
        const mins = next ? minutesUntil(next.startAt, now) : null;
        const late = !!next && now >= new Date(next.noShowAlertAt).getTime();
        const lateMin = next ? Math.max(0, -minutesUntil(next.startAt, now)) : 0;
        return { seated, next, mins, soon: mins !== null && mins <= SOON_MIN, late, lateMin, event: !!(seated?.special || next?.special) };
    };
    const resText = (t: PlanTable) => {
        const r = resOf(t);
        const ev = r.event ? "Evento · " : "";
        if (!r.next) return r.seated?.special ? ` · Evento: ${r.seated.special.title}` : "";
        if (r.late) return ` · ${ev}No llegó la reserva de las ${r.next.time} (${durationText(r.lateMin)})`;
        if (byTable.get(t.key) && r.soon) return ` · ${ev}Liberar antes de las ${r.next.time} (faltan ${durationText(r.mins ?? 0)})`;
        return ` · ${ev}Reserva ${r.next.time} · ${r.next.guests} pers.`;
    };
    const statusText = (t: PlanTable) => `${baseText(t)}${resText(t)}`;
    const baseText = (t: PlanTable) => {
        const s = byTable.get(t.key);
        const st = stateOf(t);
        if (!s) return `Libre · ${t.seats} lugares`;
        if (st === "cuenta") return `${s.billRequest?.method ? `Pidió la cuenta · ${PAY_LABELS[s.billRequest.method]}` : "Recibo entregado"} · ${money(s.totalCents, currency)}`;
        if (st === "parcial") return `Pagó ${money(s.paidCents, currency)} · falta ${money(s.totalCents - s.paidCents, currency)}`;
        if (st === "pagada") return `Pagada · ${money(s.totalCents, currency)}`;
        return `${s.guests} pers. · ${money(s.totalCents, currency)}`;
    };
    const used = new Set(floor.tables.map(stateOf));
    const isPending = (key: string) => !!pendingKeys?.has(key);
    // Sin enviar en todas las plantas (botones para ir directo a la mesa)
    const allTables = floors.flatMap((f) => f.tables);
    const pendingTables = allTables.filter((t) => isPending(t.key)).sort(byLabel);
    const pick = (t: PlanTable) => onPick({ key: t.key, label: t.label, seats: t.seats });

    // Vertical = girado 90° a la derecha; se giran posiciones, no el texto
    const vertical = view === "vertical";
    const W = vertical ? floor.height : floor.width;
    const H = vertical ? floor.width : floor.height;
    const pt = (x: number, y: number) => (vertical ? { x: floor.height - y, y: x } : { x, y });
    const box = (t: PlanTable) => {
        const { w, h } = sizeOf(t);
        return vertical ? { x: floor.height - (t.y + h), y: t.x, w: h, h: w } : { x: t.x, y: t.y, w, h };
    };

    return (
        <section className="lc-floor" aria-label="Plano del local">
            <div className="lc-floor-bar">
                {floors.length > 1 ? (
                    <nav className="lc-tabs" aria-label="Plantas">
                        {floors.map((f) => (
                            <button key={f.key} type="button" aria-pressed={f.key === floor.key} className={`lc-tab ${f.key === floor.key ? "lc-tab--on" : ""}`}
                                onClick={() => chooseFloor(f.key)}>{f.name}</button>
                        ))}
                    </nav>
                ) : <p className="lc-floor-name">{floor.name}</p>}
                <div className="lc-views" role="group" aria-label="Cómo ver el plano">
                    {VIEWS.map((v) => (
                        <button key={v.id} type="button" aria-pressed={view === v.id} className={`lc-view ${view === v.id ? "lc-view--on" : ""}`}
                            onClick={() => chooseView(v.id)}>{v.label}</button>
                    ))}
                </div>
            </div>
            {/* Comandas armadas que nadie envió: se ve siempre arriba del plano */}
            {pendingTables.length > 0 && (
                <div className="lc-pending" role="status">
                    <span className="lc-pending-mark" aria-hidden="true" />
                    <span className="lc-pending-text">{pendingTables.length === 1 ? "Comanda sin enviar en" : "Comandas sin enviar en"}</span>
                    {pendingTables.map((t) => (
                        <button key={t.key} type="button" className="lc-pending-table" onClick={() => pick(t)}>Mesa {t.label}</button>
                    ))}
                </div>
            )}
            {/* Reservas: mesas ocupadas que hay que liberar pronto y reservas que no llegaron (todas las plantas) */}
            {(() => {
                const items = allTables.map((t) => ({ t, r: resOf(t) })).filter(({ t, r }) => r.next && (r.late || (r.soon && byTable.has(t.key))))
                    .sort((a, b) => new Date(a.r.next!.startAt).getTime() - new Date(b.r.next!.startAt).getTime());
                if (!items.length) return null;
                return (
                    <div className="lc-res-alerts" role="status">
                        {items.map(({ t, r }) => (
                            <button key={t.key} type="button" className={`lc-res-alert ${r.late ? "lc-res-alert--late" : ""} ${r.event ? "lc-res-alert--event" : ""}`} onClick={() => pick(t)}>
                                <span className="lc-res-alert-table">Mesa {t.label}</span>
                                <span className="lc-res-alert-text">
                                    {r.late
                                        ? `No llegó ${r.next!.name} · ${r.next!.time} · hace ${durationText(r.lateMin)}`
                                        : `Liberar antes de las ${r.next!.time} · faltan ${durationText(r.mins ?? 0)} · reserva de ${r.next!.name}`}
                                    {r.event ? " · Evento" : ""}
                                </span>
                            </button>
                        ))}
                    </div>
                );
            })()}
            <div className="lc-floor-meta">
                <p className="lc-meta">{openHere} de {floor.tables.length} mesas abiertas</p>
                {/* Leyenda: solo los estados que hay ahora en esta planta */}
                <ul className="lc-legend" aria-label="Colores de las mesas">
                    {(Object.keys(TABLE_STATES) as TableState[]).filter((k) => k !== "libre" && used.has(k)).map((k) => (
                        <li key={k} className={`lc-legend-item lc-st--${k}`}><span className="lc-legend-dot" aria-hidden="true" />{TABLE_STATES[k]}</li>
                    ))}
                    {floor.tables.some((t) => resOf(t).next && !resOf(t).event) && <li className="lc-legend-item lc-legend-res"><span className="lc-legend-ring" aria-hidden="true" />Reservada</li>}
                    {floor.tables.some((t) => resOf(t).event) && <li className="lc-legend-item lc-legend-event"><span className="lc-legend-ring lc-legend-ring--double" aria-hidden="true" />Evento</li>}
                </ul>
            </div>

            {view === "list" ? (
                <ul className="lc-tables">
                    {[...floor.tables].sort(byLabel).map((t) => {
                        const s = byTable.get(t.key);
                        return (
                            <li key={t.key}>
                                <button type="button" className={`lc-person lc-st--${stateOf(t)} ${selectedKey === t.key ? "lc-person--on" : ""} ${resOf(t).event ? "lc-person--event" : resOf(t).next ? "lc-person--res" : ""}`} onClick={() => pick(t)}>
                                    <span className="lc-person-name">{s && <span className="lc-legend-dot" aria-hidden="true" />}Mesa {t.label}{resOf(t).event && <span className="lc-event-word"> · Evento</span>}</span>
                                    <span className={`lc-person-role ${s ? "lc-st-text" : ""}`}>
                                        {isPending(t.key) && <span className="lc-pending-tag">Sin enviar · </span>}{statusText(t)}
                                    </span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            ) : (
                <svg className={`lc-plan lc-plan--${view}`} viewBox={`-1 -1 ${W + 2} ${H + 2}`} role="group" aria-label={`Plano de ${floor.name}`}>
                    <rect className="lc-plan-floor" x={0} y={0} width={W} height={H} />
                    {floor.walls.map((w, i) => {
                        const a = pt(w.x1, w.y1), b = pt(w.x2, w.y2);
                        return <line key={i} className="lc-plan-wall" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
                    })}
                    {floor.tables.map((t) => {
                        const r = box(t);
                        const s = byTable.get(t.key);
                        const round = t.shape === "round" || t.shape === "bar";
                        const small = Math.min(r.w, r.h) === 1;
                        const rs = resOf(t);
                        const ring = (pad: number, cls: string) => (round
                            ? <ellipse className={cls} cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2 + pad} ry={r.h / 2 + pad} />
                            : <rect className={cls} x={r.x - pad} y={r.y - pad} width={r.w + pad * 2} height={r.h + pad * 2} rx={0.2 + pad * 0.3} />);
                        const resCls = rs.next ? `lc-plan-table--res ${rs.soon ? "lc-plan-table--res-soon" : ""} ${rs.late ? "lc-plan-table--res-late" : ""}` : "";
                        return (
                            <g key={t.key} className={`lc-plan-table lc-st--${stateOf(t)} ${s ? "lc-plan-table--busy" : ""} ${selectedKey === t.key ? "lc-plan-table--on" : ""} ${isPending(t.key) ? "lc-plan-table--pending" : ""} ${resCls} ${rs.event ? "lc-plan-table--event" : ""}`}
                                role="button" tabIndex={0} aria-label={`Mesa ${t.label}, ${statusText(t)}${isPending(t.key) ? ", comanda sin enviar" : ""}`}
                                onClick={() => pick(t)} onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") pick(t); }}>
                                {/* Comanda sin enviar: aro punteado que gira alrededor de la mesa */}
                                {isPending(t.key) && (round
                                    ? <ellipse className="lc-plan-pending" cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2 + 0.5} ry={r.h / 2 + 0.5} />
                                    : <rect className="lc-plan-pending" x={r.x - 0.5} y={r.y - 0.5} width={r.w + 1} height={r.h + 1} rx={0.3} />)}
                                {/* Reserva: aro fino (doble si es evento) */}
                                {(rs.next || rs.event) && ring(0.58, "lc-plan-res")}
                                {rs.event && ring(0.76, "lc-plan-res lc-plan-res--outer")}
                                {chairsOf(t).map((c, i) => { const q = pt(c.x, c.y); return <circle key={i} className="lc-plan-chair" cx={q.x} cy={q.y} r={0.18} />; })}
                                {round
                                    ? <ellipse className="lc-plan-top" cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2 - 0.08} ry={r.h / 2 - 0.08} />
                                    : <rect className="lc-plan-top" x={r.x + 0.08} y={r.y + 0.08} width={r.w - 0.16} height={r.h - 0.16} rx={0.12} />}
                                <text className="lc-plan-name" x={r.x + r.w / 2} y={r.y + r.h / 2 - (s && !small ? 0.22 : 0)} fontSize={small ? 0.42 : 0.62}>{t.label}</text>
                                {rs.next && !small && <text className="lc-plan-restime" x={r.x + r.w / 2} y={r.y + 0.44} fontSize={0.3}>{rs.event ? "Evento " : ""}{rs.next.time}</text>}
                                {!rs.next && rs.seated?.special && !small && <text className="lc-plan-restime" x={r.x + r.w / 2} y={r.y + 0.44} fontSize={0.3}>Evento</text>}
                                {s && !small && <text className="lc-plan-total" x={r.x + r.w / 2} y={r.y + r.h / 2 + 0.42} fontSize={0.34}>{stateOf(t) === "parcial" ? money(s.totalCents - s.paidCents, currency) : money(s.totalCents, currency)}</text>}
                            </g>
                        );
                    })}
                    {floor.labels.map((l, i) => { const q = pt(l.x, l.y); return <text key={i} className="lc-plan-label" x={q.x} y={q.y}>{l.text}</text>; })}
                </svg>
            )}
        </section>
    );
}