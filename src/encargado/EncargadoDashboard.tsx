import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties, type KeyboardEvent, type PointerEvent as RPointerEvent, type ReactNode } from "react";
import { FloorView, freeSoonAlerts, type FloorData, type PickedTable } from "../local/FloorView";
import { Payments } from "./Payments";
import { Reservations, type DayList, type ReservationsApi, type ResMenuItem, type ResTable } from "./Reservations";
import { TablePanel, type DeskInfo } from "../local/TablePanel";
import { useDrafts } from "../local/useDrafts";
import { playChime, useSound } from "../local/chime";
import {
    PAY_LABELS, TABLE_STATES, applySoldOut, getBranchTimezone, isFatal, messageFor, money, nameIn, signedFetch, tableState,
    type Current, type DeviceMenu, type DraftLine, type FullReservation, type Signer, type TableSession, type TableState,
} from "../local/deviceApi";
import "./encargadoDashboard.css";

// ─────────────────────────────────────────────────────────────────────────────
// Dashboard de caja: la pantalla principal del local (equipo tipo "caja").
//
// Pantalla ancha (≥1200 px): tres paneles con dos divisores arrastrables
//   plano │ agregar (carta con cantidad rápida) │ cuenta (detalle, precios, mover, cobrar)
// Pantalla mediana: plano │ cuenta con pestañas (un divisor).
// Cuadrada, vertical o celular: plano arriba, cuenta abajo.
// Las posiciones de los divisores quedan guardadas en ESTE equipo.
//
// Lo abre la persona de caja con su clave. Con la pantalla abierta, cualquier
// camarero puede cargar o mover firmando con SU clave; los precios solo se
// cambian con la clave de caja. Al cambiar de turno: "Cambiar de turno".
// "Reservas" abre la agenda (alta, edición, cancelar, no vino) con la clave de
// quien está en la caja; a los 15 min de una reserva con la mesa ocupada, suena.
// ─────────────────────────────────────────────────────────────────────────────
const MENU_REFRESH_MS = 5 * 60 * 1000;
const PRICE_ROLES = ["caja", "admin"];
const ORDER: TableState[] = ["cuenta", "parcial", "pagada", "ocupada"];
const WIDE3 = "(min-width: 1200px) and (min-aspect-ratio: 6/5)";

// ── Divisores (posiciones en % del ancho) ─────────────────────────────────────
const SPLIT2_KEY = "dd_caja_split";         // plano │ cuenta
const SPLIT3_KEY = "dd_caja_split3";        // plano │ agregar │ cuenta  → "a,b"
const S2 = { def: 54, min: 28, max: 72 };
const S3 = { a: 30, b: 64, minA: 16, minGap: 22, maxB: 84 };
const round = (v: number) => Math.round(v * 10) / 10;
const store = {
    read2: () => { try { const v = Number(localStorage.getItem(SPLIT2_KEY)); return v >= S2.min && v <= S2.max ? v : S2.def; } catch { return S2.def; } },
    save2: (v: number) => { try { localStorage.setItem(SPLIT2_KEY, String(v)); } catch { /* sin storage */ } },
    read3: (): [number, number] => {
        try {
            const [a, b] = String(localStorage.getItem(SPLIT3_KEY) || "").split(",").map(Number);
            return a >= S3.minA && b - a >= S3.minGap && b <= S3.maxB ? [a, b] : [S3.a, S3.b];
        } catch { return [S3.a, S3.b]; }
    },
    save3: (v: [number, number]) => { try { localStorage.setItem(SPLIT3_KEY, v.join(",")); } catch { /* sin storage */ } },
};
const clamp3 = (which: 1 | 2, pos: number, [a, b]: [number, number]): [number, number] =>
    which === 1 ? [round(Math.min(b - S3.minGap, Math.max(S3.minA, pos))), b] : [a, round(Math.min(S3.maxB, Math.max(a + S3.minGap, pos)))];

export function useMedia(query: string) {
    const [on, setOn] = useState(() => typeof window !== "undefined" && window.matchMedia(query).matches);
    useEffect(() => {
        const m = window.matchMedia(query);
        const f = () => setOn(m.matches);
        f();
        m.addEventListener("change", f);
        return () => m.removeEventListener("change", f);
    }, [query]);
    return on;
}

// Divisor arrastrable: dedo o mouse, flechas con el teclado, doble toque = posición original
// (también lo usa la pantalla de sala, local/WaiterView.tsx)
export function Divider({ label, value, min, max, onDrag, onKey, onReset, onEnd, dragging }: {
    label: string; value: number; min: number; max: number; dragging: boolean;
    onDrag: (clientX: number) => void; onKey: (delta: number | "min" | "max") => void; onReset: () => void; onEnd: (active: boolean) => void;
}) {
    const down = (e: RPointerEvent<HTMLDivElement>) => { e.currentTarget.setPointerCapture(e.pointerId); onEnd(true); };
    const move = (e: RPointerEvent<HTMLDivElement>) => { if (dragging) onDrag(e.clientX); };
    const key = (e: KeyboardEvent<HTMLDivElement>) => {
        const step = e.shiftKey ? 6 : 2;
        const d = e.key === "ArrowLeft" ? -step : e.key === "ArrowRight" ? step : e.key === "Home" ? "min" : e.key === "End" ? "max" : null;
        if (d === null) return;
        e.preventDefault();
        onKey(d);
    };
    return (
        <div className={`lc-ed-split ${dragging ? "lc-ed-split--drag" : ""}`} role="separator" aria-orientation="vertical" aria-label={label}
            aria-valuemin={Math.round(min)} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(value)} tabIndex={0}
            onPointerDown={down} onPointerMove={move} onPointerUp={() => onEnd(false)} onPointerCancel={() => onEnd(false)} onKeyDown={key} onDoubleClick={onReset}>
            <span className="lc-ed-split-grip" aria-hidden="true" />
        </div>
    );
}

export function EncargadoDashboard({ keys, current, signers, onError }: {
    keys: CryptoKeyPair; current: Current; signers: Signer[]; onError: (e: unknown) => void;
}) {
    const [table, setTable] = useState<PickedTable | null>(null);
    const [menu, setMenu] = useState<DeviceMenu | null>(null);
    const { drafts, setDraft: setDraftFor, saved, keepSaved, discardSaved } = useDrafts(current.name);
    const [refreshToken, setRefreshToken] = useState(0);
    const [plan, setPlan] = useState<FloorData | null>(null);
    const [showRes, setShowRes] = useState(false);
    const [showPay, setShowPay] = useState(false); // Cobros del día (devoluciones y anulaciones)
    const warned = useRef<Set<string>>(new Set());
    const [freeSoon, setFreeSoon] = useState<ReturnType<typeof freeSoonAlerts>>([]);
    const wide3 = useMedia(WIDE3);

    // Divisores
    const bodyRef = useRef<HTMLDivElement>(null);
    const [s2, setS2] = useState(store.read2);
    const [s3, setS3] = useState<[number, number]>(store.read3);
    const [drag, setDrag] = useState<0 | 1 | 2 | 3>(0); // 1 y 2 = divisores de 3 paneles; 3 = el de 2 paneles
    const pct = (clientX: number) => { const r = bodyRef.current?.getBoundingClientRect(); return r && r.width ? ((clientX - r.left) / r.width) * 100 : null; };

    const fatal = useCallback((e: unknown) => { if (isFatal(e)) onError(e); }, [onError]);
    // Aviso de comanda nueva: sonido + cartel (solo las que mandan otros equipos)
    const sound = useSound("caja");
    const soundOn = useRef(sound.on);
    soundOn.current = sound.on;
    const seen = useRef<Set<string> | null>(null);
    const [arrived, setArrived] = useState<string[]>([]);
    const arrivedTimer = useRef<number | undefined>(undefined);
    const onData = useCallback((d: FloorData) => {
        setPlan(d);
        setMenu((m) => applySoldOut(m, d.soldOut)); // agotados al instante, sin recargar
        // Mesa ocupada y reserva en 15 min: suena una vez por reserva
        const soon = freeSoonAlerts(d);
        const newSoon = soon.filter((a) => !warned.current.has(a.reservationId));
        newSoon.forEach((a) => warned.current.add(a.reservationId));
        if (newSoon.length && soundOn.current) playChime("caja");
        setFreeSoon(soon);
        const list = d.recentOrders ?? [];
        if (!seen.current) { seen.current = new Set(list.map((o) => o.id)); return; } // primera carga: no suena
        const fresh = list.filter((o) => !seen.current!.has(o.id));
        fresh.forEach((o) => seen.current!.add(o.id));
        const others = fresh.filter((o) => !o.mine);
        if (!others.length) return;
        if (soundOn.current) playChime("caja");
        setArrived([...new Set(others.map((o) => o.tableLabel))]);
        window.clearTimeout(arrivedTimer.current);
        arrivedTimer.current = window.setTimeout(() => setArrived([]), 8000);
    }, []);

    useEffect(() => {
        let alive = true;
        const load = () => signedFetch<DeviceMenu>(keys, "GET", "/device/menu").then((m) => { if (alive) setMenu(m); }).catch(fatal);
        load();
        const id = window.setInterval(load, MENU_REFRESH_MS);
        return () => { alive = false; window.clearInterval(id); };
    }, [keys, fatal]);

    // Agenda de reservas: con la clave de quien está en la caja
    const resApi: ReservationsApi = useMemo(() => ({
        list: (date) => signedFetch<DayList>(keys, "GET", `/device/reservations?date=${encodeURIComponent(date)}`),
        save: (id, body, pin) => signedFetch<{ reservation: FullReservation; overSeats?: boolean }>(keys, "POST",
            id ? `/device/reservations/${encodeURIComponent(id)}` : "/device/reservations", { ...body, pin }),
        close: async (id, action, pin) => { await signedFetch(keys, "POST", `/device/reservations/${encodeURIComponent(id)}/${action}`, { pin }); },
    }), [keys]);
    const resTables: ResTable[] = useMemo(() => (plan?.floors ?? []).flatMap((f) => f.tables.map((t) => ({ key: t.key, label: t.label, seats: t.seats, floor: f.name }))), [plan?.floors]);
    const resMenu = useMemo(() => menu ? {
        currency: menu.currency,
        items: menu.items.map((i): ResMenuItem => ({
            id: i.id, name: nameIn(i.names, menu.languages), priceCents: i.priceCents, course: i.course,
            station: i.station ?? "cocina", allergens: i.allergens,
            category: nameIn(menu.categories.find((c) => c.id === i.categoryId)?.names ?? {}, menu.languages),
        })),
    } : null, [menu]);

    const desk: DeskInfo = useMemo(() => ({
        signers: signers.length ? signers : [{ id: current.id, name: current.name, role: current.role }],
        currentId: current.id,
        canEditPrice: PRICE_ROLES.includes(current.role),
    }), [signers, current]);

    const draft = table ? drafts[table.key] ?? [] : [];
    const setDraft = (d: DraftLine[]) => { if (table) setDraftFor(table.key, d); };
    // Mesas con comanda armada y sin enviar en ESTE equipo (en memoria o guardada hasta 5 min)
    const pendingKeys = useMemo(() => new Set([...Object.entries(drafts).filter(([, d]) => d.length).map(([k]) => k), ...Object.keys(saved)]), [drafts, saved]);

    // Resumen de todo el local (todas las plantas)
    const currency = plan?.currency ?? menu?.currency ?? "EUR";
    const tablesByKey = useMemo(() => new Map((plan?.floors ?? []).flatMap((f) => f.tables.map((t) => [t.key, { ...t, floor: f.name }] as const))), [plan]);
    const sessions = plan?.sessions ?? [];
    const counts = ORDER.map((st) => ({ st, n: sessions.filter((s) => tableState(s) === st).length }));
    const owed = sessions.reduce((n, s) => n + Math.max(0, s.totalCents - s.paidCents), 0);
    const toCollect = [...sessions].filter((s) => tableState(s) !== "ocupada")
        .sort((a, b) => ORDER.indexOf(tableState(a)) - ORDER.indexOf(tableState(b)) || a.tableLabel.localeCompare(b.tableLabel, "es", { numeric: true }));
    const pickSession = (s: TableSession) => {
        const t = tablesByKey.get(s.tableKey);
        setTable({ key: s.tableKey, label: t?.label ?? s.tableLabel, seats: t?.seats ?? s.guests });
    };

    const summary = (
        <section className="lc-ed-summary" aria-label="Resumen para cobrar">
            <h2 className="lc-ed-title">Para cobrar</h2>
            {!toCollect.length && <p className="lc-meta">Ninguna mesa está esperando cobro. Tocá una mesa en el plano para ver su cuenta, cargar algo de caja o cobrar.</p>}
            <ul className="lc-ed-list">
                {toCollect.map((s) => {
                    const st = tableState(s);
                    return (
                        <li key={s.id}>
                            <button type="button" className={`lc-ed-row lc-st--${st}`} onClick={() => pickSession(s)}>
                                <span className="lc-ed-row-name"><span className="lc-legend-dot" aria-hidden="true" />Mesa {s.tableLabel}</span>
                                <span className="lc-ed-row-st">
                                    {TABLE_STATES[st]}
                                    {st === "cuenta" && s.billRequest ? ` · ${s.billRequest.method ? PAY_LABELS[s.billRequest.method] : "recibo entregado"}` : ""}
                                    {st === "parcial" ? ` · pagó ${money(s.paidCents, currency)}` : ""}
                                </span>
                                <span className="lc-ed-row-amount">{st === "pagada" ? "Liberar" : money(s.totalCents - s.paidCents, currency)}</span>
                            </button>
                        </li>
                    );
                })}
            </ul>
            {counts[3].n > 0 && <p className="lc-meta">{counts[3].n} {counts[3].n === 1 ? "mesa ocupada" : "mesas ocupadas"} sin pedir la cuenta.</p>}
            <p className="lc-meta lc-ed-help">Con esta pantalla abierta, cualquier camarero puede cargar o mover a una mesa eligiendo su nombre y su clave. Los precios se cambian solo con la clave de caja.</p>
        </section>
    );

    const floor = (
        <div className="lc-ed-floor">
            <FloorView keys={keys} employeeId={`caja:${current.id}`} selectedKey={table?.key ?? null} refreshToken={refreshToken}
                onPick={setTable} onError={fatal} onData={onData} defaultView="horizontal" pendingKeys={pendingKeys} />
        </div>
    );
    const panel = (split?: (add: ReactNode, detail: ReactNode) => ReactNode) => table && (
        <TablePanel keys={keys} table={table} menu={menu} draft={draft} setDraft={setDraft} desk={desk} prefKey={current.id} split={split}
            savedDraft={saved[table.key] ?? null} onKeepSaved={() => keepSaved(table.key)} onDiscardSaved={() => discardSaved(table.key)}
            onChanged={() => setRefreshToken((n) => n + 1)} onClose={() => setTable(null)} onError={fatal}
            reservations={plan?.reservations} skewMs={plan?.skewMs} />
    );

    // Divisores (handlers)
    const d3 = (which: 1 | 2) => ({
        dragging: drag === which,
        onDrag: (x: number) => { const p = pct(x); if (p !== null) setS3((v) => clamp3(which, p, v)); },
        onEnd: (active: boolean) => { if (active) setDrag(which); else { setDrag(0); setS3((v) => { store.save3(v); return v; }); } },
        onKey: (d: number | "min" | "max") => setS3((v) => {
            const cur = which === 1 ? v[0] : v[1];
            const next = clamp3(which, d === "min" ? 0 : d === "max" ? 100 : cur + d, v);
            store.save3(next);
            return next;
        }),
        onReset: () => { const v: [number, number] = [S3.a, S3.b]; setS3(v); store.save3(v); },
    });
    const d2 = {
        dragging: drag === 3,
        onDrag: (x: number) => { const p = pct(x); if (p !== null) setS2(round(Math.min(S2.max, Math.max(S2.min, p)))); },
        onEnd: (active: boolean) => { if (active) setDrag(3); else { setDrag(0); setS2((v) => { store.save2(v); return v; }); } },
        onKey: (d: number | "min" | "max") => setS2((v) => { const n = round(Math.min(S2.max, Math.max(S2.min, d === "min" ? S2.min : d === "max" ? S2.max : v + d))); store.save2(n); return n; }),
        onReset: () => { setS2(S2.def); store.save2(S2.def); },
    };

    return (
        <div className={`lc-ed ${table ? "lc-ed--table" : ""} ${wide3 ? "lc-ed--3" : ""}`}>
            <header className="lc-ed-bar">
                <dl className="lc-ed-counts">
                    <div><dt>Mesas abiertas</dt><dd>{sessions.length}</dd></div>
                    {counts.filter((c) => c.st !== "ocupada").map((c) => (
                        <div key={c.st} className={`lc-st--${c.st} ${c.n ? "lc-ed-count--on" : ""}`}><dt>{TABLE_STATES[c.st]}</dt><dd>{c.n}</dd></div>
                    ))}
                    <div><dt>Por cobrar</dt><dd>{money(owed, currency)}</dd></div>
                </dl>
                <div className="lc-ed-bar-actions">
                    <p className="lc-ed-arrived" role="status" aria-live="polite">{arrived.length ? `Nueva comanda · Mesa ${arrived.join(", ")}` : ""}</p>
                    <button type="button" className={`lc-line ${showPay ? "lc-line--main" : ""}`} aria-pressed={showPay} onClick={() => { setShowPay((v) => !v); setShowRes(false); }}>{showPay ? "Volver a las mesas" : "Cobros"}</button>
                    <button type="button" className={`lc-line ${showRes ? "lc-line--main" : ""}`} aria-pressed={showRes} onClick={() => { setShowRes((v) => !v); setShowPay(false); }}>{showRes ? "Volver a las mesas" : "Reservas"}</button>
                    <button type="button" className="lc-tp-act" aria-pressed={sound.on && sound.ready} data-needs-tap={sound.needsTap || undefined} onClick={sound.toggle}>{sound.label}</button>
                    {table && <button type="button" className="lc-line" onClick={() => setTable(null)}>Ver resumen</button>}
                </div>
            </header>

            {freeSoon.length > 0 && (
                <p className="lc-ed-freesoon" role="alert">
                    Liberar pronto: {freeSoon.map((a) => `Mesa ${a.tableLabel} (reserva ${a.time} · ${a.name})`).join(" · ")}
                </p>
            )}
            {showPay ? (
                <div className="lc-ed-res">
                    <div hidden>{floor}</div>
                    <Payments keys={keys} onError={fatal} />
                </div>
            ) : showRes ? (
                <div className="lc-ed-res">
                    {/* El plano sigue cargándose (oculto) para avisos y reservas del día */}
                    <div hidden>{floor}</div>
                    <Reservations api={resApi} tables={resTables} menu={resMenu} errorText={messageFor} onFatal={fatal} timezone={getBranchTimezone()} />
                </div>
            ) : wide3 ? (
                <div ref={bodyRef} className={`lc-ed-body lc-ed-body--3 ${drag ? "lc-ed-body--drag" : ""}`}
                    style={{ "--ed-a": `${s3[0]}%`, "--ed-b": `${s3[1]}%` } as CSSProperties}>
                    {floor}
                    <Divider label="Ancho del plano" value={s3[0]} min={S3.minA} max={s3[1] - S3.minGap} {...d3(1)} />
                    {table ? panel((add, detail) => (
                        <>
                            <div className="lc-ed-add">{add}</div>
                            <Divider label="Ancho del panel para agregar" value={s3[1]} min={s3[0] + S3.minGap} max={S3.maxB} {...d3(2)} />
                            <div className="lc-ed-panel">{detail}</div>
                        </>
                    )) : (
                        <>
                            <div className="lc-ed-add"><p className="lc-meta lc-ed-hint">Tocá una mesa en el plano para cargarle productos.</p></div>
                            <Divider label="Ancho del panel para agregar" value={s3[1]} min={s3[0] + S3.minGap} max={S3.maxB} {...d3(2)} />
                            <div className="lc-ed-panel">{summary}</div>
                        </>
                    )}
                </div>
            ) : (
                <div ref={bodyRef} className={`lc-ed-body ${drag ? "lc-ed-body--drag" : ""}`} style={{ "--ed-left": `${s2}%` } as CSSProperties}>
                    {floor}
                    <Divider label="Ancho del plano y de la cuenta" value={s2} min={S2.min} max={S2.max} {...d2} />
                    <div className="lc-ed-panel">{table ? panel() : summary}</div>
                </div>
            )}
        </div>
    );
}