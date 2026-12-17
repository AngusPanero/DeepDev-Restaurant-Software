import { useCallback, useEffect, useRef, useState, type PointerEvent as RPointerEvent } from "react";
import { Sheet } from "../local/Sheet";
import { hhmm, isFatal, isNetOnline, messageFor, opId, signedFetch } from "../local/deviceApi";
import { sendOrQueue, useOutbox, type QueuedOp } from "../local/outbox";
import { playChime, useSound } from "../local/chime";
import "./dashboardCocina.css";

// ─────────────────────────────────────────────────────────────────────────────
// Pantalla de cocina / barra (KDS). Lo que importa: las comandas en ORDEN DE
// LLEGADA, con el número de mesa grande y el tiempo que lleva cada una.
//
//   - Cada comanda nueva (o lo que se marcha después) entra al final.
//   - Se puede adelantar o atrasar una comanda: arrastrándola (pantalla
//     táctil o mouse) o con las flechas ← → de cada una.
//   - Si la misma mesa tiene dos comandas separadas por otras (alguien sumó un
//     plato), se pueden unir en una.
//   - Tocar un plato cambia su estado: nuevo → preparando → listo.
//   - "No hay": un plato ya pedido que no se puede hacer. Al camarero le llega
//     el aviso (para anularlo o cambiarlo) y, si se elige, queda agotado.
//   - "Listo" despacha la comanda; se puede recuperar si fue un error.
//   - Agotados al instante y un resumen de cuánto hay que hacer de cada plato.
//   - Eventos (reservas con menú especial): se ven desde 3 h antes, con la hora
//     y lo que hay que preparar; ya sentados, lo que espera "marchar".
// El back arma las comandas desde lo guardado y valida cada cambio.
// ─────────────────────────────────────────────────────────────────────────────
type Station = "cocina" | "barra";
type Status = "nuevo" | "preparando" | "listo" | "sin_stock";
interface KLine { orderId: string; lineId: string; name: string; qty: number; options: string[]; note: string; step: string; setName: string; status: Status }
interface Ticket {
    key: string; tableKey: string; tableLabel: string; guests: number; at: string; fired: boolean; sentBy: string; rank: number;
    lines: KLine[]; held: KLine[]; merged: { key: string; at: string; lines: KLine[] }[];
}
interface Upcoming {
    id: string; startAt: string; tableLabels: string[]; guests: number; title: string; seated: boolean;
    steps: { name: string; items: { name: string; qty: number; note: string; allergens: string[] }[] }[];
}
interface Board { station: Station; canChooseStation: boolean; tickets: Ticket[]; recent: Ticket[]; aggregate: { name: string; options: string[]; qty: number }[]; now: string; upcoming?: Upcoming[] }
const ALLERGEN: Record<string, string> = {
    gluten: "gluten", crustaceos: "crustáceos", huevo: "huevo", pescado: "pescado", cacahuetes: "cacahuetes", soja: "soja", lacteos: "lácteos",
    frutos_cascara: "frutos de cáscara", apio: "apio", mostaza: "mostaza", sesamo: "sésamo", sulfitos: "sulfitos", altramuces: "altramuces", moluscos: "moluscos",
};
interface KItem { id: string; name: string; category: string; soldOut: boolean }

const REFRESH_MS = 5000;
const WARN_MIN = 10, LATE_MIN = 20; // colores por tiempo de espera
const NEXT: Record<Status, Status> = { nuevo: "preparando", preparando: "listo", listo: "nuevo", sin_stock: "nuevo" };
const STATION_LABEL: Record<Station, string> = { cocina: "Cocina", barra: "Barra" };

// Posición nueva para dejar un ticket en `index` dentro de `list` (sin él)
function rankAt(list: Ticket[], index: number) {
    const before = list[index - 1]?.rank, after = list[index]?.rank;
    if (before !== undefined && after !== undefined) return (before + after) / 2;
    if (after !== undefined) return Math.max(0, after - 1000);
    if (before !== undefined) return before + 1000;
    return Date.now();
}

export function DashboardCocina({ keys, onError }: { keys: CryptoKeyPair; onError: (e: unknown) => void }) {
    const [board, setBoard] = useState<Board | null>(null);
    const [station, setStation] = useState<Station | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [now, setNow] = useState(() => Date.now());
    const [panel, setPanel] = useState<"agotados" | "despachados" | null>(null);
    const [showSummary, setShowSummary] = useState(true);
    // Resumen: "Pendiente" (sin empezar + en preparación, como antes) o "Sin empezar" (descuenta lo que
    // ya está en preparación). Se guarda en este equipo.
    const [sumMode, setSumMode] = useState<"all" | "new">(() => { try { return localStorage.getItem("dd_kitchen_sum") === "new" ? "new" : "all"; } catch { return "all"; } });
    const pickSum = (m: "all" | "new") => { setSumMode(m); try { localStorage.setItem("dd_kitchen_sum", m); } catch { /* modo privado */ } };
    const [busyKey, setBusyKey] = useState<string | null>(null);
    // "No hay": confirmación (y si además queda agotado en la carta)
    const [outLine, setOutLine] = useState<{ l: KLine; tableLabel: string } | null>(null);
    const [outSoldOut, setOutSoldOut] = useState(true);
    const [outMsg, setOutMsg] = useState<string | null>(null);
    // Deshacer un "No hay" (y si vuelve a haber, sacarlo de agotados)
    const [backLine, setBackLine] = useState<{ l: KLine; tableLabel: string } | null>(null);
    const [restock, setRestock] = useState(true);
    const skew = useRef(0); // diferencia entre el reloj del servidor y el del equipo
    // Comanda nueva: suena y queda resaltada unos segundos
    const sound = useSound("cocina");
    const soundOn = useRef(sound.on);
    soundOn.current = sound.on;
    const known = useRef<{ station: string; keys: Set<string> } | null>(null);
    const [fresh, setFresh] = useState<Set<string>>(new Set());

    const fatal = useCallback((e: unknown) => { if (isFatal(e)) onError(e); else setError(messageFor(e)); }, [onError]);
    const q = station ? `?station=${station}` : "";

    // Sin internet: el tablero sale de lo guardado en el equipo y encima se aplica lo que
    // la cocina marcó y todavía no subió (así lo listo se va descontando y no vuelve a aparecer)
    const box = useOutbox();
    const opsRef = useRef<QueuedOp[]>(box.ops);
    opsRef.current = box.ops;
    const load = useCallback(async () => {
        try {
            const d = withPending(await signedFetch<Board>(keys, "GET", `/device/kitchen${q}`), opsRef.current);
            if (isNetOnline()) skew.current = new Date(d.now).getTime() - Date.now();
            const keysNow = new Set(d.tickets.map((t) => t.key));
            // La primera carga (o al cambiar de estación) no suena
            if (known.current && known.current.station === d.station) {
                const added = [...keysNow].filter((k) => !known.current!.keys.has(k));
                if (added.length) {
                    if (soundOn.current) playChime("cocina");
                    setFresh((f) => new Set([...f, ...added]));
                    window.setTimeout(() => setFresh((f) => { const n = new Set(f); added.forEach((k) => n.delete(k)); return n; }), 10_000);
                }
            }
            known.current = { station: d.station, keys: new Set([...(known.current?.station === d.station ? known.current.keys : []), ...keysNow]) };
            setBoard(d);
            setError(null);
        } catch (e) { fatal(e); }
    }, [keys, q, fatal]);

    useEffect(() => { load(); }, [load]);
    useEffect(() => { if (board) load(); }, [box.ops.length]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, REFRESH_MS);
        const tick = window.setInterval(() => setNow(Date.now()), 15_000);
        return () => { window.clearInterval(id); window.clearInterval(tick); };
    }, [load]);

    // Estados y "listo" se guardan si no hay conexión (suben solos al volver); lo demás necesita internet
    const QUEUEABLE: Record<string, { label: string; okCodes: string[] }> = {
        "/device/kitchen/lines/status": { label: "Estado de plato", okCodes: [] },
        "/device/kitchen/tickets/bump": { label: "Comanda lista", okCodes: ["NOT_FOUND"] },
        "/device/kitchen/tickets/move": { label: "Orden de comandas", okCodes: ["NOT_FOUND"] },
    };
    const post = async (path: string, body: Record<string, unknown>, key?: string) => {
        setBusyKey(key ?? null);
        const full = { ...(station ? { station } : {}), ...body };
        try {
            const qd = QUEUEABLE[path];
            if (qd) await sendOrQueue(keys, { id: opId(), kind: "kitchen", path, body: full, okCodes: qd.okCodes, label: qd.label });
            else await signedFetch(keys, "POST", path, full);
        } catch (e) { fatal(e); }
        finally { setBusyKey(null); await load(); }
    };

    const confirmOut = async () => {
        if (!outLine) return;
        const { l, tableLabel } = outLine;
        setOutLine(null);
        setBusyKey(l.lineId);
        try {
            const r = await signedFetch<{ soldOut: boolean }>(keys, "POST", "/device/kitchen/lines/out", { ...(station ? { station } : {}), orderId: l.orderId, lineId: l.lineId, soldOut: outSoldOut });
            setOutMsg(`Mesa ${tableLabel}: avisado que no hay ${l.name}.${r.soldOut ? " Queda agotado en la carta." : ""}`);
            window.setTimeout(() => setOutMsg(null), 6000);
        } catch (e) { fatal(e); }
        finally { setBusyKey(null); await load(); }
    };

    const confirmBack = async () => {
        if (!backLine) return;
        const { l, tableLabel } = backLine;
        setBackLine(null);
        setBusyKey(l.lineId);
        try {
            const r = await signedFetch<{ restocked: boolean }>(keys, "POST", "/device/kitchen/lines/back", { ...(station ? { station } : {}), orderId: l.orderId, lineId: l.lineId, restock });
            setOutMsg(`Mesa ${tableLabel}: ${l.name} vuelve a estar pendiente.${r.restocked ? " Ya no está agotado." : ""}`);
            window.setTimeout(() => setOutMsg(null), 6000);
        } catch (e) { fatal(e); }
        finally { setBusyKey(null); await load(); }
    };
    // Tocar un plato: cambia el estado; si es un "No hay", pregunta antes de deshacerlo
    const tapLine = (l: KLine, tableLabel: string) => {
        if (l.status === "sin_stock") { setRestock(true); setBackLine({ l, tableLabel }); return; }
        cycle(l);
    };

    const tickets = board?.tickets ?? [];
    // Optimista: el tablero se reordena al instante y se confirma con el servidor
    const moveTo = (key: string, index: number) => {
        const t = tickets.find((x) => x.key === key);
        if (!t) return;
        const rest = tickets.filter((x) => x.key !== key);
        const i = Math.max(0, Math.min(rest.length, index));
        const rank = rankAt(rest, i);
        setBoard((b) => b && ({ ...b, tickets: [...rest.slice(0, i), { ...t, rank }, ...rest.slice(i)] }));
        post("/device/kitchen/tickets/move", { key, rank }, key);
    };
    const cycle = (l: KLine) => {
        const status = NEXT[l.status];
        setBoard((b) => b && ({ ...b, tickets: b.tickets.map((t) => ({
            ...t,
            lines: t.lines.map((x) => (x.lineId === l.lineId && x.orderId === l.orderId ? { ...x, status } : x)),
            merged: t.merged.map((m) => ({ ...m, lines: m.lines.map((x) => (x.lineId === l.lineId && x.orderId === l.orderId ? { ...x, status } : x)) })),
        })) }));
        post("/device/kitchen/lines/status", { items: [{ orderId: l.orderId, lineId: l.lineId }], status });
    };

    // ── Arrastrar (dedo o mouse) desde la cabecera de la comanda ──
    const drag = useRef<{ key: string; x: number; y: number; on: boolean } | null>(null);
    const [dragKey, setDragKey] = useState<string | null>(null);
    const [dropAt, setDropAt] = useState<number | null>(null);
    const indexAt = (x: number, y: number) => {
        const el = document.elementFromPoint(x, y)?.closest<HTMLElement>("[data-ticket]");
        if (!el) return null;
        const i = Number(el.dataset.index);
        const r = el.getBoundingClientRect();
        return x > r.left + r.width / 2 ? i + 1 : i;
    };
    const down = (e: RPointerEvent<HTMLElement>, key: string) => {
        if ((e.target as HTMLElement).closest("button")) return;
        drag.current = { key, x: e.clientX, y: e.clientY, on: false };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const move = (e: RPointerEvent<HTMLElement>) => {
        const d = drag.current;
        if (!d) return;
        if (!d.on && Math.hypot(e.clientX - d.x, e.clientY - d.y) > 10) { d.on = true; setDragKey(d.key); }
        if (d.on) setDropAt(indexAt(e.clientX, e.clientY));
    };
    const up = () => {
        const d = drag.current;
        drag.current = null;
        if (d?.on && dropAt !== null) {
            const from = tickets.findIndex((t) => t.key === d.key);
            moveTo(d.key, dropAt > from ? dropAt - 1 : dropAt);
        }
        setDragKey(null); setDropAt(null);
    };

    const ageMin = (iso: string) => Math.max(0, Math.floor((now + skew.current - new Date(iso).getTime()) / 60000));
    const todo = tickets.reduce((n, t) => n + [...t.lines, ...t.merged.flatMap((m) => m.lines)].filter((l) => l.status !== "listo" && l.status !== "sin_stock").reduce((m, l) => m + l.qty, 0), 0);
    const st = board?.station ?? station ?? "cocina";
    // Resumen calculado acá con las comandas que se ven (incluye lo marcado recién, sin esperar al servidor)
    const summary = (() => {
        const agg = new Map<string, { name: string; options: string[]; fresh: number; prep: number }>();
        for (const t of tickets) for (const l of [...t.lines, ...t.merged.flatMap((m) => m.lines)]) {
            if (l.status !== "nuevo" && l.status !== "preparando") continue;
            const k = `${l.name}|${l.options.join(", ")}`;
            const cur = agg.get(k) ?? { name: l.name, options: l.options, fresh: 0, prep: 0 };
            if (l.status === "nuevo") cur.fresh += l.qty; else cur.prep += l.qty;
            agg.set(k, cur);
        }
        const qty = (a: { fresh: number; prep: number }) => (sumMode === "new" ? a.fresh : a.fresh + a.prep);
        return [...agg.values()].filter((a) => qty(a) > 0).map((a) => ({ ...a, qty: qty(a) })).sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, "es"));
    })();

    return (
        <div className={`kd ${showSummary ? "kd--summary" : ""}`}>
            <header className="kd-bar">
                <div className="kd-bar-main">
                    <h1 className="kd-title">{STATION_LABEL[st]}</h1>
                    <p className="kd-count"><b>{tickets.length}</b> {tickets.length === 1 ? "comanda" : "comandas"} · <b>{todo}</b> por hacer</p>
                </div>
                <div className="kd-actions">
                    {board?.canChooseStation && (
                        <div className="kd-stations" role="group" aria-label="Estación">
                            {(["cocina", "barra"] as Station[]).map((s) => (
                                <button key={s} type="button" aria-pressed={st === s} className={`kd-tab ${st === s ? "kd-tab--on" : ""}`} onClick={() => setStation(s)}>{STATION_LABEL[s]}</button>
                            ))}
                        </div>
                    )}
                    <button type="button" className="kd-link" aria-pressed={sound.on && sound.ready} data-needs-tap={sound.needsTap || undefined} onClick={sound.toggle}>{sound.label}</button>
                    <button type="button" className="kd-link" onClick={() => setShowSummary(!showSummary)}>{showSummary ? "Ocultar resumen" : "Resumen"}</button>
                    <button type="button" className="kd-link" onClick={() => setPanel("despachados")}>Despachados{board?.recent.length ? ` (${board.recent.length})` : ""}</button>
                    <button type="button" className="kd-link kd-link--main" onClick={() => setPanel("agotados")}>Agotados</button>
                </div>
            </header>
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {outMsg && <p className="kd-outmsg" role="status">{outMsg}</p>}

            {/* Eventos: reservas con menú especial (desde 3 h antes; ya sentadas, lo que espera marchar) */}
            {(board?.upcoming?.length ?? 0) > 0 && (
                <section className="kd-events" aria-label="Eventos y reservas con menú especial">
                    {board!.upcoming!.map((u) => {
                        const mins = Math.round((new Date(u.startAt).getTime() - now - skew.current) / 60000);
                        return (
                            <article key={u.id} className="kd-event">
                                <header className="kd-event-head">
                                    <p className="kd-event-time">{hhmm(u.startAt)}</p>
                                    <div>
                                        <p className="kd-event-title">Evento · {u.title}</p>
                                        <p className="kd-meta">Mesa {u.tableLabels.join(", ")} · {u.guests} pers. · {u.seated ? "sentados · esperando marchar" : mins > 0 ? `llegan en ${mins >= 60 ? `${Math.floor(mins / 60)} h ${mins % 60} min` : `${mins} min`}` : "ya es la hora"}</p>
                                    </div>
                                </header>
                                {u.steps.map((st, i) => (
                                    <div key={i} className="kd-event-step">
                                        <p className="kd-event-stepname">{st.name}</p>
                                        <ul className="kd-event-items">
                                            {st.items.map((it, j) => (
                                                <li key={j}>
                                                    <span className="kd-summary-qty">{it.qty}</span>
                                                    <span>{it.name}
                                                        {it.note && <span className="kd-summary-opt"> · “{it.note}”</span>}
                                                        {it.allergens.length > 0 && <span className="kd-event-allergens"> · {it.allergens.map((a) => ALLERGEN[a] ?? a).join(", ")}</span>}
                                                    </span>
                                                </li>
                                            ))}
                                        </ul>
                                    </div>
                                ))}
                            </article>
                        );
                    })}
                </section>
            )}

            <div className="kd-body">
                {!board ? <p className="lc-meta">Cargando comandas…</p> : !tickets.length ? (
                    <div className="kd-empty"><p className="kd-empty-title">Sin comandas</p><p className="lc-meta">Las nuevas aparecen acá en orden de llegada.</p></div>
                ) : (
                    <ol className={`kd-board ${dragKey ? "kd-board--drag" : ""}`} aria-label="Comandas en orden de llegada">
                        {tickets.map((t, i) => {
                            const age = ageMin(t.at);
                            const level = age >= LATE_MIN ? "late" : age >= WARN_MIN ? "warn" : "ok";
                            const sameTable = tickets.filter((x) => x.tableKey === t.tableKey && x.key !== t.key);
                            const joinWith = sameTable.find((x) => tickets.indexOf(x) < i) ?? null; // la anterior de esta mesa
                            const all = [...t.lines, ...t.merged.flatMap((m) => m.lines)];
                            const done = all.every((l) => l.status === "listo" || l.status === "sin_stock");
                            return (
                                <li key={t.key} data-ticket data-index={i}
                                    className={`kd-ticket kd-ticket--${level} ${fresh.has(t.key) ? "kd-ticket--new" : ""} ${dragKey === t.key ? "kd-ticket--dragging" : ""} ${dropAt === i && dragKey !== t.key ? "kd-ticket--drop-before" : ""} ${dropAt === i + 1 && i === tickets.length - 1 && dragKey !== t.key ? "kd-ticket--drop-after" : ""}`}>
                                    <header className="kd-ticket-head" onPointerDown={(e) => down(e, t.key)} onPointerMove={move} onPointerUp={up} onPointerCancel={up}>
                                        <span className="kd-pos" aria-label={`Posición ${i + 1}`}>{i + 1}</span>
                                        <p className="kd-table"><span className="kd-table-label">Mesa</span>{t.tableLabel}</p>
                                        <p className={`kd-age kd-age--${level}`} aria-label={`Hace ${age} minutos`}>{age}<span>min</span></p>
                                        <p className="kd-meta">{hhmm(t.at)}{t.fired ? " · marchado" : ""}{t.sentBy ? ` · ${t.sentBy}` : ""}{t.guests ? ` · ${t.guests} pers.` : ""}</p>
                                        <div className="kd-arrows">
                                            <button type="button" className="kd-arrow" disabled={i === 0 || busyKey === t.key} onClick={() => moveTo(t.key, i - 1)} aria-label={`Adelantar mesa ${t.tableLabel}`}>←</button>
                                            <button type="button" className="kd-arrow" disabled={i === tickets.length - 1 || busyKey === t.key} onClick={() => moveTo(t.key, i + 1)} aria-label={`Atrasar mesa ${t.tableLabel}`}>→</button>
                                        </div>
                                    </header>

                                    <ul className="kd-lines">
                                        {t.lines.map((l) => <Line key={l.lineId} l={l} onTap={() => tapLine(l, t.tableLabel)} onOut={() => { setOutSoldOut(true); setOutLine({ l, tableLabel: t.tableLabel }); }} busy={busyKey === l.lineId} />)}
                                    </ul>
                                    {t.merged.map((m) => (
                                        <div key={m.key} className="kd-merged">
                                            <p className="kd-merged-head">
                                                <span>Sumado a las {hhmm(m.at)}</span>
                                                <button type="button" className="kd-mini" onClick={() => post("/device/kitchen/tickets/merge", { from: m.key, into: null }, t.key)}>Separar</button>
                                            </p>
                                            <ul className="kd-lines">{m.lines.map((l) => <Line key={l.lineId} l={l} onTap={() => tapLine(l, t.tableLabel)} onOut={() => { setOutSoldOut(true); setOutLine({ l, tableLabel: t.tableLabel }); }} busy={busyKey === l.lineId} />)}</ul>
                                        </div>
                                    ))}
                                    {t.held.length > 0 && (
                                        <p className="kd-held">En espera: {t.held.map((l) => `${l.qty > 1 ? `${l.qty}× ` : ""}${l.step ? `${l.step} · ` : ""}${l.name}`).join(", ")}</p>
                                    )}

                                    <footer className="kd-ticket-foot">
                                        {joinWith && (
                                            <button type="button" className="kd-mini" disabled={busyKey === t.key}
                                                onClick={() => post("/device/kitchen/tickets/merge", { from: t.key, into: joinWith.key }, t.key)}>
                                                Unir con la de las {hhmm(joinWith.at)}
                                            </button>
                                        )}
                                        <button type="button" className={`kd-done ${done ? "kd-done--ready" : ""}`} disabled={busyKey === t.key}
                                            onClick={() => post("/device/kitchen/tickets/bump", { key: t.key }, t.key)}>Listo</button>
                                    </footer>
                                </li>
                            );
                        })}
                    </ol>
                )}

                {showSummary && board && (
                    <aside className="kd-summary" aria-label="Resumen de lo que hay que hacer">
                        <div className="kd-summary-head">
                            <p className="kd-summary-title">Por hacer</p>
                            <div className="kd-summary-mode" role="radiogroup" aria-label="Qué contar">
                                <button type="button" role="radio" aria-checked={sumMode === "all"} className={`kd-sum-opt ${sumMode === "all" ? "kd-sum-opt--on" : ""}`} onClick={() => pickSum("all")}>Pendiente</button>
                                <button type="button" role="radio" aria-checked={sumMode === "new"} className={`kd-sum-opt ${sumMode === "new" ? "kd-sum-opt--on" : ""}`} onClick={() => pickSum("new")}>Sin empezar</button>
                            </div>
                        </div>
                        <p className="kd-summary-hint">{sumMode === "all" ? "Todo lo que falta, incluido lo que ya está en preparación." : "Lo que todavía nadie empezó (descuenta lo que está en preparación)."}</p>
                        {!summary.length && <p className="lc-meta">{sumMode === "new" ? "Todo lo pendiente ya está en preparación." : "Nada pendiente."}</p>}
                        <ul className="kd-summary-list">
                            {summary.map((a, i) => (
                                <li key={i}>
                                    <span className="kd-summary-qty">{a.qty}</span>
                                    <span>{a.name}{a.options.length ? <span className="kd-summary-opt"> · {a.options.join(", ")}</span> : null}
                                        {sumMode === "all" && a.prep > 0 && <span className="kd-summary-prep"> · {a.prep} en preparación</span>}
                                        {sumMode === "new" && a.prep > 0 && <span className="kd-summary-prep"> · +{a.prep} en preparación</span>}
                                    </span>
                                </li>
                            ))}
                        </ul>
                    </aside>
                )}
            </div>

            {outLine && (
                <Sheet title={`No hay · Mesa ${outLine.tableLabel}`} aside={`${outLine.l.qty}× ${outLine.l.name}`} onClose={() => setOutLine(null)}>
                    <div className="kd-out">
                        <p className="kd-out-text">Al camarero le llega el aviso para anularlo o cambiarlo con el cliente. La cuenta no se toca hasta que él lo anule.</p>
                        <label className="kd-out-check">
                            <input type="checkbox" checked={outSoldOut} onChange={() => setOutSoldOut(!outSoldOut)} />
                            <span>Marcarlo también como agotado (no se puede pedir más hasta que lo vuelvas a habilitar)</span>
                        </label>
                        <div className="kd-out-actions">
                            <button type="button" className="lc-line lc-line--danger" onClick={confirmOut}>Avisar que no hay</button>
                            <button type="button" className="lc-line" onClick={() => setOutLine(null)}>Cancelar</button>
                        </div>
                    </div>
                </Sheet>
            )}
            {backLine && (
                <Sheet title={`Deshacer “No hay” · Mesa ${backLine.tableLabel}`} aside={`${backLine.l.qty}× ${backLine.l.name}`} onClose={() => setBackLine(null)}>
                    <div className="kd-out">
                        <p className="kd-out-text">El plato vuelve a quedar pendiente en la comanda. Si el camarero ya lo anuló, no vuelve a la cuenta.</p>
                        <label className="kd-out-check">
                            <input type="checkbox" checked={restock} onChange={() => setRestock(!restock)} />
                            <span>Volvió a haber: sacarlo también de agotados (se puede volver a pedir)</span>
                        </label>
                        <div className="kd-out-actions">
                            <button type="button" className="lc-line lc-line--main" onClick={confirmBack}>Deshacer el “No hay”</button>
                            <button type="button" className="lc-line" onClick={() => setBackLine(null)}>Cancelar</button>
                        </div>
                    </div>
                </Sheet>
            )}
            {panel === "agotados" && <SoldOut keys={keys} station={st} onClose={() => setPanel(null)} onError={fatal} />}
            {panel === "despachados" && board && (
                <Sheet title="Despachados" aside="Últimas 2 horas" onClose={() => setPanel(null)}>
                    <div className="kd-recent">
                        {!board.recent.length && <p className="lc-meta">Todavía no se despachó nada.</p>}
                        <ul className="kd-recent-list">
                            {board.recent.map((t) => (
                                <li key={t.key}>
                                    <span className="kd-recent-table">Mesa {t.tableLabel}</span>
                                    <span className="kd-recent-items">{t.lines.map((l) => `${l.qty}× ${l.name}`).join(", ")}</span>
                                    <button type="button" className="lc-line" onClick={() => { post("/device/kitchen/tickets/recall", { key: t.key }, t.key); setPanel(null); }}>Recuperar</button>
                                </li>
                            ))}
                        </ul>
                    </div>
                </Sheet>
            )}
        </div>
    );
}

// Un plato: tocarlo cambia el estado (nuevo → preparando → listo)
function Line({ l, onTap, onOut, busy }: { l: KLine; onTap: () => void; onOut: () => void; busy: boolean }) {
    const label = l.status === "nuevo" ? "nuevo" : l.status === "preparando" ? "preparando" : l.status === "listo" ? "listo" : "no hay (tocar para deshacer)";
    return (
        <li className="kd-line-row">
            <button type="button" className={`kd-line kd-line--${l.status}`} onClick={onTap} disabled={busy} aria-label={`${l.qty} ${l.name}: ${label}. Tocar para cambiar`}>
                <span className="kd-line-qty">{l.qty}</span>
                <span className="kd-line-main">
                    <span className="kd-line-name">{l.step ? <span className="kd-line-step">{l.step} · </span> : null}{l.name}</span>
                    {(l.options.length > 0 || l.note) && <span className="kd-line-sub">{[...l.options, l.note && `“${l.note}”`].filter(Boolean).join(" · ")}</span>}
                    {l.status === "sin_stock" && <span className="kd-line-sub kd-line-wait">Avisado al camarero · tocar para deshacer</span>}
                </span>
                <span className="kd-line-state" aria-hidden="true">{l.status === "listo" ? "✓" : l.status === "preparando" ? "•" : l.status === "sin_stock" ? "No hay" : ""}</span>
            </button>
            {(l.status === "nuevo" || l.status === "preparando") && (
                <button type="button" className="kd-nohay" disabled={busy} onClick={onOut} aria-label={`No hay ${l.name}`}>No hay</button>
            )}
        </li>
    );
}

// Agotados: se marcan y desmarcan al instante (en este local)
function SoldOut({ keys, station, onClose, onError }: { keys: CryptoKeyPair; station: Station; onClose: () => void; onError: (e: unknown) => void }) {
    const [items, setItems] = useState<KItem[] | null>(null);
    const [query, setQuery] = useState("");
    useEffect(() => {
        signedFetch<{ items: KItem[] }>(keys, "GET", `/device/kitchen/items?station=${station}`).then((d) => setItems(d.items || [])).catch(onError);
    }, [keys, station, onError]);
    const toggle = async (it: KItem) => {
        setItems((all) => all && all.map((x) => (x.id === it.id ? { ...x, soldOut: !it.soldOut } : x)));
        try {
            await signedFetch(keys, "POST", `/device/kitchen/items/${encodeURIComponent(it.id)}/sold-out`, { soldOut: !it.soldOut });
        } catch (e) {
            setItems((all) => all && all.map((x) => (x.id === it.id ? { ...x, soldOut: it.soldOut } : x)));
            onError(e);
        }
    };
    const shown = (items ?? []).filter((i) => !query.trim() || i.name.toLowerCase().includes(query.trim().toLowerCase()));
    const out = (items ?? []).filter((i) => i.soldOut).length;
    return (
        <Sheet title="Agotados" aside={out ? `${out} agotado${out === 1 ? "" : "s"}` : undefined} onClose={onClose}>
            <div className="kd-so">
                <p className="lc-meta">Lo que marques acá deja de poder pedirse en este local al instante. Tocalo de nuevo cuando vuelva a haber.</p>
                <input className="lc-oc-search" type="search" placeholder="Buscar plato…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar plato" />
                {!items ? <p className="lc-meta">Cargando…</p> : (
                    <ul className="kd-so-list">
                        {shown.map((it, i) => (
                            <li key={it.id}>
                                {(i === 0 || shown[i - 1].category !== it.category) && <p className="kd-so-cat">{it.category}</p>}
                                <button type="button" role="switch" aria-checked={it.soldOut} className={`kd-so-item ${it.soldOut ? "kd-so-item--out" : ""}`} onClick={() => toggle(it)}>
                                    <span className="kd-so-name">{it.name}</span>
                                    <span className="kd-so-state">{it.soldOut ? "Agotado" : "Hay"}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
            </div>
        </Sheet>
    );
}

// Lo marcado sin internet aplicado sobre el tablero (guardado o recién llegado)
function withPending(board: Board, ops: QueuedOp[]): Board {
    const mine = ops.filter((o) => o.kind === "kitchen" && o.status === "pending");
    if (!mine.length) return board;
    const statusOf = new Map<string, Status>();
    const bumped = new Set<string>();
    for (const o of mine) {
        if (o.path.endsWith("/lines/status")) for (const it of (o.body.items as { orderId: string; lineId: string }[]) || []) statusOf.set(`${it.orderId}:${it.lineId}`, o.body.status as Status);
        if (o.path.endsWith("/tickets/bump")) bumped.add(String(o.body.key));
    }
    const fix = (ls: KLine[]) => ls.map((l) => (statusOf.has(`${l.orderId}:${l.lineId}`) ? { ...l, status: statusOf.get(`${l.orderId}:${l.lineId}`)! } : l));
    const tickets = board.tickets
        .filter((t) => !bumped.has(t.key))
        .map((t) => ({ ...t, lines: fix(t.lines), merged: t.merged.map((m) => ({ ...m, lines: fix(m.lines) })) }));
    // Lo que falta hacer, otra vez con lo que ya quedó listo
    const agg = new Map<string, { name: string; options: string[]; qty: number }>();
    for (const t of tickets) for (const l of [...t.lines, ...t.merged.flatMap((m) => m.lines)]) {
        if (l.status === "listo" || l.status === "sin_stock") continue;
        const k = `${l.name}|${l.options.join(", ")}`;
        const cur = agg.get(k) ?? { name: l.name, options: l.options, qty: 0 };
        cur.qty += l.qty;
        agg.set(k, cur);
    }
    const aggregate = [...agg.values()].sort((a, b) => b.qty - a.qty || a.name.localeCompare(b.name, "es"));
    return { ...board, tickets, recent: [...board.tickets.filter((t) => bumped.has(t.key)), ...board.recent], aggregate };
}