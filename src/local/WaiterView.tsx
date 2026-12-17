import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { createPortal } from "react-dom";
import { Divider, useMedia } from "../encargado/EncargadoDashboard";
import { FloorView, freeSoonAlerts, type FloorData, type PickedTable } from "./FloorView";
import { TablePanel } from "./TablePanel";
import { applySoldOut, isFatal, signedFetch, type DeviceMenu, type DraftLine } from "./deviceApi";
import { useDrafts } from "./useDrafts";
import { playChime, useSound } from "./chime";
import "./waiterView.css";

// ─────────────────────────────────────────────────────────────────────────────
// Pantalla de sala (camarero, encargado, dueño): plano + mesa elegida.
// En tablet apaisada van lado a lado con un divisor arrastrable (la posición
// queda guardada en ESTE equipo); en el celular, la mesa ocupa la pantalla.
// Las vistas previas de cada mesa viven en memoria de este equipo y se borran
// al salir el empleado (otro no puede enviar lo que armó él).
// ─────────────────────────────────────────────────────────────────────────────
const MENU_REFRESH_MS = 5 * 60 * 1000;
const READY_REFRESH_MS = 6000;
// Quién pidió lo que es "para cualquiera" (el encargado, la caja o el dueño)
const sharedBy = (items: Ready[]) => [...new Set(items.filter((r) => r.shared && r.sentBy).map((r) => r.sentBy!))].join(", ");
// Camareros a cargo que no están conectados (por eso el aviso les llegó a todos)
const offlineOf = (items: Ready[]) => [...new Set(items.flatMap((r) => (r.shared && r.offline) || []))].join(", ");
const sharedWhy = (items: Ready[]) => {
    const off = offlineOf(items);
    if (off) return ` · ${off} sin conexión`;
    const by = sharedBy(items);
    return by ? ` · lo pidió ${by}` : "";
};
// Divisor plano │ mesa (en % del ancho), solo en pantalla grande y apaisada
const WIDE = "(min-width: 1024px) and (orientation: landscape)";
const SPLIT_KEY = "dd_sala_split";
const SPLIT = { def: 54, min: 30, max: 70 };
const clampSplit = (v: number) => Math.round(Math.min(SPLIT.max, Math.max(SPLIT.min, v)) * 10) / 10;
const readSplit = () => { try { const v = Number(localStorage.getItem(SPLIT_KEY)); return v >= SPLIT.min && v <= SPLIT.max ? v : SPLIT.def; } catch { return SPLIT.def; } };
const saveSplit = (v: number) => { try { localStorage.setItem(SPLIT_KEY, String(v)); } catch { /* sin storage */ } };
// shared: ningún camarero a cargo conectado (mesa del encargado, la caja o el dueño, o el camarero
// está sin conexión): les llega y les suena a todos. offline = los camareros a cargo que no están.
interface Ready { id: string; orderId: string; tableKey: string; tableLabel: string; name: string; qty: number; at: string; by?: string; shared?: boolean; sentBy?: string; offline?: string[] }

export function WaiterView({ keys, employeeId, employeeName = "", onError, soundSlot = null }: { keys: CryptoKeyPair; employeeId: string; employeeName?: string; onError: (e: unknown) => void; soundSlot?: HTMLElement | null }) {
    const [table, setTable] = useState<PickedTable | null>(null);
    const [menu, setMenu] = useState<DeviceMenu | null>(null);
    // Vistas previas por mesa (también guardadas en el equipo hasta 5 min)
    const { drafts, setDraft: setDraftFor, saved, keepSaved, discardSaved } = useDrafts(employeeName);
    const [refreshToken, setRefreshToken] = useState(0);
    // Reservas del plano (para la mesa abierta) y aviso de "liberar la mesa": 15 min antes, con sonido, a quien la abrió
    const [plan, setPlan] = useState<FloorData | null>(null);
    const warned = useRef<Set<string>>(new Set());
    const [freeSoon, setFreeSoon] = useState<ReturnType<typeof freeSoonAlerts>>([]);

    // Aviso de "listo en cocina": arriba de todo, con sonido cuando llega algo nuevo.
    // Muestra lo de sus mesas que cocina o barra marcó listo y todavía no se sirvió, y lo "para
    // cualquiera" (mesas del encargado o la caja, sin camarero a cargo).
    const sound = useSound("sala");
    const soundOn = useRef(sound.on);
    soundOn.current = sound.on;
    const [ready, setReady] = useState<Ready[]>([]);
    const [hidden, setHidden] = useState<Set<string>>(new Set()); // "Entendido": no se vuelve a mostrar
    const [fresh, setFresh] = useState(false);
    const seenReady = useRef<Set<string> | null>(null);
    // "No hay": cocina avisa que un plato pedido no se puede hacer (queda hasta que se anula)
    const [out, setOut] = useState<Ready[]>([]);
    const [hiddenOut, setHiddenOut] = useState<Set<string>>(new Set());
    const [freshOut, setFreshOut] = useState(false);
    const seenOut = useRef<Set<string> | null>(null);

    // Divisor (solo tablet apaisada o compu)
    const wide = useMedia(WIDE);
    const rootRef = useRef<HTMLDivElement>(null);
    const [split, setSplit] = useState(readSplit);
    const [dragging, setDragging] = useState(false);
    const divider = {
        dragging,
        onDrag: (x: number) => {
            const r = rootRef.current?.getBoundingClientRect();
            if (r && r.width) setSplit(clampSplit(((x - r.left) / r.width) * 100));
        },
        onEnd: (active: boolean) => { if (active) setDragging(true); else { setDragging(false); setSplit((v) => { saveSplit(v); return v; }); } },
        onKey: (d: number | "min" | "max") => setSplit((v) => { const n = clampSplit(d === "min" ? SPLIT.min : d === "max" ? SPLIT.max : v + d); saveSplit(n); return n; }),
        onReset: () => { setSplit(SPLIT.def); saveSplit(SPLIT.def); },
    };

    // Solo lo que saca al empleado de la pantalla sube a LocalDevice
    const fatal = useCallback((e: unknown) => { if (isFatal(e)) onError(e); }, [onError]);

    useEffect(() => {
        let alive = true;
        const load = () => signedFetch<DeviceMenu>(keys, "GET", "/device/menu").then((m) => { if (alive) setMenu(m); }).catch(fatal);
        load();
        const id = window.setInterval(load, MENU_REFRESH_MS);
        return () => { alive = false; window.clearInterval(id); };
    }, [keys, fatal]);

    useEffect(() => {
        let alive = true;
        const load = async () => {
            try {
                const d = await signedFetch<{ ready: Ready[]; out?: Ready[]; soldOut?: string[] }>(keys, "GET", "/device/ready");
                if (!alive) return;
                setMenu((m) => applySoldOut(m, d.soldOut)); // agotados al instante, sin recargar
                const outList = Array.isArray(d.out) ? d.out : [];
                const firstOut = !seenOut.current;
                if (!seenOut.current) seenOut.current = new Set();
                const newOut = outList.filter((r) => !seenOut.current!.has(r.id));
                newOut.forEach((r) => seenOut.current!.add(r.id));
                // Al entrar se muestra sin sonar; después, cada "no hay" nuevo suena (más urgente que "listo")
                if (newOut.length && !firstOut) {
                    if (soundOn.current) playChime("caja");
                    setFreshOut(true);
                    window.setTimeout(() => setFreshOut(false), 2400);
                }
                setOut(outList);
                const list = Array.isArray(d.ready) ? d.ready : [];
                const first = !seenReady.current;
                if (!seenReady.current) seenReady.current = new Set();
                const added = list.filter((r) => !seenReady.current!.has(r.id));
                added.forEach((r) => seenReady.current!.add(r.id));
                // Al entrar se muestra lo pendiente sin sonar; después, suena con lo nuevo
                if (added.length && !first) {
                    if (soundOn.current) playChime("listo");
                    setFresh(true);
                    window.setTimeout(() => setFresh(false), 2400);
                }
                setReady(list);
            } catch (e) { fatal(e); }
        };
        load();
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, READY_REFRESH_MS);
        return () => { alive = false; window.clearInterval(id); };
    }, [keys, fatal, refreshToken]);
    const shownReady = ready.filter((r) => !hidden.has(r.id));
    const shownOut = out.filter((r) => !hiddenOut.has(r.id));
    const outByTable = useMemo(() => {
        const m = new Map<string, { tableKey: string; tableLabel: string; items: Ready[] }>();
        for (const r of shownOut) {
            const g = m.get(r.tableKey) ?? { tableKey: r.tableKey, tableLabel: r.tableLabel, items: [] };
            g.items.push(r);
            m.set(r.tableKey, g);
        }
        return [...m.values()];
    }, [shownOut]);
    const readyByTable = useMemo(() => {
        const m = new Map<string, { tableKey: string; tableLabel: string; items: Ready[] }>();
        for (const r of shownReady) {
            const g = m.get(r.tableKey) ?? { tableKey: r.tableKey, tableLabel: r.tableLabel, items: [] };
            g.items.push(r);
            m.set(r.tableKey, g);
        }
        return [...m.values()];
    }, [shownReady]);

    const onData = useCallback((d: FloorData) => {
        setPlan(d);
        setMenu((m) => applySoldOut(m, d.soldOut));
        const mine = freeSoonAlerts(d).filter((a) => a.openedById === employeeId);
        const fresh = mine.filter((a) => !warned.current.has(a.reservationId));
        fresh.forEach((a) => warned.current.add(a.reservationId));
        if (fresh.length && soundOn.current) playChime("caja");
        setFreeSoon(mine);
    }, [employeeId]);

    const draft = table ? drafts[table.key] ?? [] : [];
    const setDraft = (d: DraftLine[]) => { if (table) setDraftFor(table.key, d); };
    // Mesas con comanda armada y sin enviar en ESTE equipo (en memoria o guardada hasta 5 min)
    const pendingKeys = useMemo(() => new Set([...Object.entries(drafts).filter(([, d]) => d.length).map(([k]) => k), ...Object.keys(saved)]), [drafts, saved]);

    return (
        <div ref={rootRef} className={`lc-wv ${table ? "lc-wv--table" : ""} ${wide ? "lc-wv--split" : ""} ${dragging ? "lc-wv--drag" : ""}`}
            style={wide ? { "--wv-left": `${split}%` } as CSSProperties : undefined}>
            {outByTable.length > 0 && (
                <div className={`lc-ready lc-ready--out ${freshOut ? "lc-ready--fresh" : ""}`} role="alert">
                    <p className="lc-ready-title"><span className="lc-ready-mark" aria-hidden="true">!</span>No hay en cocina · avisá en la mesa</p>
                    <ul className="lc-ready-list">
                        {outByTable.map((g) => (
                            <li key={g.tableKey}>
                                <button type="button" className="lc-ready-table" onClick={() => setTable({ key: g.tableKey, label: g.tableLabel, seats: 4 })}>Mesa {g.tableLabel}</button>
                                <span className="lc-ready-items">{g.items.map((r) => `${r.qty > 1 ? `${r.qty}× ` : ""}${r.name}`).join(", ")} · {g.items.some((r) => r.shared) ? `avisá en la mesa${sharedBy(g.items) ? ` y a ${sharedBy(g.items)}` : ""}` : "anulalo o cambialo desde la cuenta"}</span>
                                <button type="button" className="lc-tp-act" onClick={() => setHiddenOut((h) => new Set([...h, ...g.items.map((r) => r.id)]))}>Entendido</button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {readyByTable.length > 0 && (
                <div className={`lc-ready ${fresh ? "lc-ready--fresh" : ""}`} role="status" aria-live="polite">
                    <p className="lc-ready-title"><span className="lc-ready-mark" aria-hidden="true">✓</span>Listo para servir</p>
                    <ul className="lc-ready-list">
                        {readyByTable.map((g) => (
                            <li key={g.tableKey}>
                                <button type="button" className="lc-ready-table" onClick={() => setTable({ key: g.tableKey, label: g.tableLabel, seats: 4 })}>Mesa {g.tableLabel}</button>
                                <span className="lc-ready-items">
                                    {g.items.map((r) => `${r.qty > 1 ? `${r.qty}× ` : ""}${r.name}`).join(", ")}
                                    {g.items.some((r) => r.shared) && <span className="lc-ready-shared"> · para cualquiera{sharedWhy(g.items)}</span>}
                                </span>
                                <button type="button" className="lc-tp-act" onClick={() => setHidden((h) => new Set([...h, ...g.items.map((r) => r.id)]))}>Entendido</button>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {freeSoon.length > 0 && (
                <div className="lc-ready lc-ready--res" role="alert">
                    <p className="lc-ready-title">Liberá la mesa: llega una reserva</p>
                    <ul className="lc-ready-list">
                        {freeSoon.map((a) => (
                            <li key={a.reservationId}>
                                <button type="button" className="lc-ready-table" onClick={() => setTable({ key: a.tableKey, label: a.tableLabel, seats: 4 })}>Mesa {a.tableLabel}</button>
                                <span className="lc-ready-items">Reserva de {a.name} a las {a.time}</span>
                            </li>
                        ))}
                    </ul>
                </div>
            )}
            {/* Sonido de "listo en cocina": va en la barra de arriba (entre el tema y Salir) para no gastar
                una fila; si la barra no lo recibe, queda acá como antes */}
            {(() => {
                const btn = <button type="button" className={`lc-tp-act lc-wv-sound-btn ${sound.needsTap || !sound.on ? "lc-wv-sound-btn--ask" : ""}`} aria-pressed={sound.on && sound.ready} onClick={sound.toggle}>{sound.label}</button>;
                return soundSlot ? createPortal(btn, soundSlot) : <div className="lc-wv-sound">{btn}</div>;
            })()}
            <div className="lc-wv-floor">
                <FloorView keys={keys} employeeId={employeeId} selectedKey={table?.key ?? null} refreshToken={refreshToken}
                    onPick={setTable} onError={fatal} pendingKeys={pendingKeys} onData={onData} />
            </div>
            {wide && <Divider label="Ancho del plano y de la mesa" value={split} min={SPLIT.min} max={SPLIT.max} {...divider} />}
            <div className="lc-wv-panel">
                {table
                    ? <TablePanel keys={keys} table={table} menu={menu} draft={draft} setDraft={setDraft} prefKey={employeeId}
                        savedDraft={saved[table.key] ?? null} onKeepSaved={() => keepSaved(table.key)} onDiscardSaved={() => discardSaved(table.key)}
                        onChanged={() => setRefreshToken((n) => n + 1)} onClose={() => setTable(null)} onError={fatal}
                        reservations={plan?.reservations} skewMs={plan?.skewMs} />
                    : <p className="lc-meta lc-wv-hint">Tocá una mesa para abrirla, sumar a la comanda o cobrar.</p>}
            </div>
        </div>
    );
}