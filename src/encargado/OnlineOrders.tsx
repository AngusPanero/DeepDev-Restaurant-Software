import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./schedule.css";
import "./onlineOrders.css";
import { DeviceError, messageFor, money, signedFetch } from "../local/deviceApi";
import { audioReady, playChime, unlockAudio } from "../local/chime";

// ─────────────────────────────────────────────────────────────────────────────
// Pedidos online en la caja (Caja, Encargado y el dueño).
//
//   useOnlineOrders  cuenta los pendientes cada pocos segundos y hace sonar la
//                    alarma SIN PARAR mientras haya alguno sin responder.
//   OnlineBadge      botón de la barra con el número de pendientes.
//   OnlineScreen     la bandeja a pantalla completa (no un sheet chico): buscador
//                    por cliente o código y vista en lista o en cuadros (se
//                    guarda en este equipo).
//   OnlineDesk       aceptar (se cobra y sale a cocina), rechazar con motivo (no
//                    se cobra), marcar listo y entregado, pausar. Con reparto:
//                    repartidores del local, asignar, "no había nadie" (nuevo
//                    intento, retiro en el local con el PIN o no entregado),
//                    PIN bloqueado (el encargado autoriza), incidencias y fotos.
//
// Todo lo que cambia algo pide la clave de quien lo hace. El back valida rol,
// local, estado y plazo en cada pedido: esto es solo la interfaz.
// ─────────────────────────────────────────────────────────────────────────────
type Channel = "retiro" | "delivery";
interface DeskLine { itemId: string; name: string; qty: number; unitCents: number; kind: "item" | "set"; options: string[]; note: string; set: { instanceKey: string; setName: string; stepName: string } | null }
export interface DeskOrder {
    id: string; code: string; status: "pending" | "accepting" | "accepted" | "ready" | "completed" | "rejected" | "expired" | "review" | "rejecting";
    channel: Channel; createdAt: string; currency: string; lines: DeskLine[];
    subtotalCents: number; deliveryFeeCents: number; discountCents: number; totalCents: number; discountLabel: string | null;
    acceptBy: string | null; readyAt: string | null;
    reason: { code: string; text: string; unavailable: { itemId: string; name: string }[] } | null;
    customer: { name: string; phone: string; email: string; member: boolean };
    delivery: {
        street: string; floor?: string; city: string; postalCode?: string; notes?: string;
        // Zona de envío: ubicación del móvil del cliente al pedir (null = el local no tiene zona)
        geo: { lat: number | null; lng: number | null; accuracyM: number | null; distanceKm: number | null; verified: boolean } | null;
    } | null; notes: string;
    decision: { by: string; at: string; readyMinutes: number | null; reasonCode: string | null; reason: string } | null;
    readyMarkedAt: string | null; completedAt: string | null; kitchen: { total: number; ready: number; missing: number } | null; timeoutMin: number;
    dispatch: Dispatch | null;
}
// Reparto de un envío (solo si el restaurante tiene repartidores)
type DispatchStatus = "waiting" | "assigned" | "accepted" | "on_route" | "absent" | "returned" | "pickup" | "delivered" | "failed" | "cancelled";
interface Dispatch {
    id: string; status: DispatchStatus; attempt: number; driver: { id: string; name: string } | null;
    times: { assignedAt?: string; acceptedAt?: string; pickedUpAt?: string; absentAt?: string; deliveredAt?: string };
    pinLocked: boolean; pinAttempts: number; place: "hand" | "reception" | "door" | "other" | "local" | null; receiverName: string; authorizedBy: string | null;
    absent: { at: string; note: string; hasPhoto: boolean } | null; hasPhoto: boolean;
    incidents: { id: string; kind: string; note: string; at: string; seen: boolean; hasPhoto: boolean }[];
    visits?: { at: string; note: string }[]; returned?: { at: string; by: string; note: string } | null;
    photos?: { kind: string; id: string | null; label: string; at: string; expiresAt: string }[];
}
interface DriverRow { id: string; name: string; status: "available" | "paused" | "off"; lastSeenAt: string | null; online?: boolean; active: number; onRoute: number; emergency: { at: string; point: { lat: number; lng: number } | null } | null }
interface DeskData { currency: string; timezone: string; defaultReadyMin: number; paused: { until: string; reason: string } | null; enabled: boolean; delivery: boolean; open: DeskOrder[]; done: DeskOrder[] }
interface Count { pending: number; active: number; attention?: number; nextDeadline: string | null }

const REASONS: { code: string; label: string; hint: string }[] = [
    { code: "sin_stock", label: "Falta un producto", hint: "Marca qué falta: al cliente le llega y puede volver a pedir sin eso. Se marca agotado en este local." },
    { code: "cerrado", label: "No podemos tomar pedidos", hint: "El local cerró o hay un problema en la cocina." },
    { code: "demora", label: "Demasiada demora", hint: "La cocina está desbordada." },
    { code: "direccion", label: "No llegamos a la dirección", hint: "Fuera de la zona de envío." },
    { code: "otro", label: "Otro motivo", hint: "Escribe el motivo: el cliente lo lee en el email." },
];
const READY = [10, 15, 20, 30, 45, 60];
const PIN_RE = /^\d{4,6}$/;
const POLL_MS = 8000;

const deskMessage = (e: unknown): string => {
    if (e instanceof DeviceError) {
        switch (e.code) {
            case "ORDER_EXPIRED": return "Se venció el plazo para responder: el pedido se rechazó solo y al cliente no se le cobró.";
            case "ORDER_CHANGED": return "Otro equipo ya respondió este pedido. Se actualizó la lista.";
            case "PAYMENT_FAILED": return "La tarjeta ya no se puede cobrar (la autorización venció o se canceló). El pedido se cerró sin cobrar y se avisó al cliente.";
            case "STRIPE_ERROR": return "El servicio de pago no respondió. El pedido sigue pendiente: prueba de nuevo.";
            case "ONLINE_UNAVAILABLE": return "Los pedidos online no están activos en este restaurante.";
            case "VALIDATION_ERROR": return "Revisa los datos (motivo, productos que faltan o la clave).";
            case "USE_DELIVERY": return "Este envío lo cierra el repartidor con el PIN del cliente (o el encargado desde el reparto).";
            case "DRIVER_NOT_AVAILABLE": return "Ese repartidor no está disponible (en pausa o fuera de turno).";
            case "DRIVER_OFFLINE": return "Ese repartidor no tiene señal hace más de 3 minutos. Asigná a otro o esperá a que vuelva.";
            case "DRIVER_FULL": return `Ese repartidor ya lleva el máximo de pedidos (${Number(e.data.maxActive) || "?"}).`;
            case "DRIVER_NOT_FOUND": return "Ese repartidor no es de este local.";
            case "DELIVERY_CHANGED": return "El reparto cambió mientras tanto. Se actualizó la lista.";
            case "PIN_WRONG": return `PIN del cliente incorrecto. Quedan ${Number(e.data.remaining) || 0} intentos.`;
            case "PIN_LOCKED": if (e.data.retryAfterMinutes) break; return "PIN del cliente bloqueado tras 5 intentos: el encargado puede autorizar la entrega.";
            case "PHOTO_GONE": return "La foto ya no está (se borran a los 15 días).";
            case "DELIVERY_UNAVAILABLE": return "El reparto no está activo en este restaurante.";
        }
    }
    return messageFor(e);
};
const hhmm = (iso: string | null | undefined, tz: string) => (iso ? new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso)) : "");
const leftText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ═════════════════════════════════════════════════════════════════════════════
//  Contador + alarma (vive en LocalDevice: suena aunque la bandeja esté cerrada)
// ═════════════════════════════════════════════════════════════════════════════
export function useOnlineOrders(keys: CryptoKeyPair | null, enabled: boolean) {
    const [available, setAvailable] = useState(false);
    const [count, setCount] = useState<Count>({ pending: 0, active: 0, attention: 0, nextDeadline: null });
    const lastAttention = useRef(0);
    const [soundReady, setSoundReady] = useState(audioReady);
    const timer = useRef<number | null>(null);

    const refresh = useCallback(async () => {
        if (!keys || !enabled) return;
        try {
            const c = await signedFetch<Count>(keys, "GET", "/device/online/count");
            // Algo nuevo del reparto (no había nadie, PIN bloqueado, incidencia, emergencia): un aviso
            if ((c.attention ?? 0) > lastAttention.current) playChime("listo");
            lastAttention.current = c.attention ?? 0;
            setCount(c); setAvailable(true);
        } catch (e) {
            // Sin el módulo (404) o sin permiso (403): no se muestra nada
            if (e instanceof DeviceError && (e.status === 404 || e.status === 403)) { setAvailable(false); setCount({ pending: 0, active: 0, nextDeadline: null }); }
        }
    }, [keys, enabled]);

    useEffect(() => {
        if (!keys || !enabled) { setAvailable(false); return; }
        refresh();
        const id = window.setInterval(() => { if (document.visibilityState === "visible" || available) refresh(); }, available ? POLL_MS : 5 * 60_000);
        return () => window.clearInterval(id);
    }, [keys, enabled, available, refresh]);

    // La alarma suena cada 2,5 s hasta que no quede ninguno sin responder (no se puede silenciar)
    useEffect(() => {
        if (timer.current) { window.clearInterval(timer.current); timer.current = null; }
        if (!available || count.pending <= 0) return;
        const ring = () => { playChime("caja"); setSoundReady(audioReady()); };
        ring();
        timer.current = window.setInterval(ring, 2500);
        return () => { if (timer.current) window.clearInterval(timer.current); timer.current = null; };
    }, [available, count.pending]);

    // Título de la pestaña con el número (se ve aunque el equipo esté en otra pestaña)
    useEffect(() => {
        if (!available) return;
        const base = document.title.replace(/^\(\d+\)\s*/, "");
        document.title = count.pending > 0 ? `(${count.pending}) ${base}` : base;
        return () => { document.title = document.title.replace(/^\(\d+\)\s*/, ""); };
    }, [available, count.pending]);

    const enableSound = useCallback(() => { unlockAudio(); window.setTimeout(() => { playChime("caja"); setSoundReady(audioReady()); }, 60); }, []);
    return { available, count, refresh, soundReady, enableSound };
}

// Botón de la barra: "Online" + número de pendientes con una raya que late
export function OnlineBadge({ pending, active, attention = 0, onClick }: { pending: number; active: number; attention?: number; onClick: () => void }) {
    return (
        <button type="button" className={`oo-badge ${pending > 0 || attention > 0 ? "oo-badge--alert" : ""}`} onClick={onClick}
            aria-label={pending > 0 ? `Pedidos online: ${pending} sin responder` : attention > 0 ? `Pedidos online: ${attention} del reparto para revisar` : `Pedidos online${active ? `: ${active} en curso` : ""}`}>
            <span className="oo-badge-label">Online</span>
            <span className="oo-badge-n" aria-hidden="true">{pending > 0 ? pending : attention > 0 ? `!${attention}` : active || ""}</span>
        </button>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Pantalla completa (reemplaza al sheet: hay espacio para ver varios pedidos)
// ═════════════════════════════════════════════════════════════════════════════
type View = "list" | "grid";
const VIEW_KEY = "dd_online_view";
const readView = (): View => { try { return localStorage.getItem(VIEW_KEY) === "grid" ? "grid" : "list"; } catch { return "list"; } };
export function OnlineScreen({ title, onClose, ...desk }: { title: string; onClose: () => void } & DeskProps) {
    const ref = useRef<HTMLDivElement>(null);
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        ref.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
        window.addEventListener("keydown", onKey);
        return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    }, [onClose]);
    return (
        <div ref={ref} className="oo-screen" role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
            <header className="oo-screen-bar">
                <p className="oo-screen-title">{title}</p>
                <button type="button" className="hs-line" onClick={onClose}>Cerrar</button>
            </header>
            <div className="oo-screen-body"><OnlineDesk {...desk} /></div>
        </div>
    );
}
const norm = (v: string) => v.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/^#/, "").trim();

// ═════════════════════════════════════════════════════════════════════════════
//  Bandeja
// ═════════════════════════════════════════════════════════════════════════════
interface DeskProps { keys: CryptoKeyPair; canAssign: boolean; onChanged: () => void; soundReady: boolean; onEnableSound: () => void; onFatal: (e: unknown) => void }
export function OnlineDesk({ keys, canAssign, onChanged, soundReady, onEnableSound, onFatal }: DeskProps) {
    const [data, setData] = useState<DeskData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());
    const [open, setOpen] = useState<{ id: string; mode: "accept" | "reject" } | null>(null);
    const [tab, setTab] = useState<DeskTab>(readTab);
    const pickTab = (t: DeskTab) => { setTab(t); try { localStorage.setItem(TAB_KEY, t); } catch { /* modo privado */ } };
    const [expanded, setExpanded] = useState<Set<string>>(new Set());
    const known = useRef<Set<string>>(new Set());
    const [fresh, setFresh] = useState<Set<string>>(new Set());
    const [query, setQuery] = useState("");
    const [view, setView] = useState<View>(readView);
    const [drivers, setDrivers] = useState<{ maxActive: number; drivers: DriverRow[] } | null>(null);
    const pickView = (v: View) => { setView(v); try { localStorage.setItem(VIEW_KEY, v); } catch { /* modo privado: solo esta vez */ } };

    const load = useCallback(async () => {
        try {
            const d = await signedFetch<DeskData>(keys, "GET", "/device/online/orders");
            const ids = d.open.filter((o) => o.status === "pending").map((o) => o.id);
            const isNew = ids.filter((id) => !known.current.has(id));
            if (known.current.size && isNew.length) setFresh((f) => new Set([...f, ...isNew]));
            ids.forEach((id) => known.current.add(id));
            setData(d); setError(null);
            if (d.delivery) setDrivers(await signedFetch<{ maxActive: number; drivers: DriverRow[] }>(keys, "GET", "/device/delivery/drivers").catch(() => null));
        } catch (e) {
            if (e instanceof DeviceError && (e.status === 401 || e.code === "STAFF_SESSION_EXPIRED")) onFatal(e);
            else setError(deskMessage(e));
        }
    }, [keys, onFatal]);
    useEffect(() => { load(); const id = window.setInterval(load, POLL_MS); return () => window.clearInterval(id); }, [load]);
    useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);

    const done = (msg: string) => { setOk(msg); setOpen(null); load(); onChanged(); window.setTimeout(() => setOk(null), 6000); };
    const fail = (e: unknown) => { setError(deskMessage(e)); if (e instanceof DeviceError && ["ORDER_CHANGED", "ORDER_EXPIRED", "PAYMENT_FAILED"].includes(e.code)) { setOpen(null); load(); onChanged(); } };
    const post = <T,>(path: string, body: unknown) => signedFetch<T>(keys, "POST", path, body);

    if (!data) return <section className="hs oo"><p className="hs-meta">{error ?? "Cargando pedidos…"}</p></section>;
    // Buscador: código (con o sin #) o nombre del cliente, sin tildes
    const q = norm(query);
    const match = (o: DeskOrder) => !q || norm(o.code).includes(q) || norm(o.customer.name).includes(q);
    const allPending = data.open.filter((o) => o.status === "pending" || o.status === "accepting");
    const working = data.open.filter((o) => o.status === "accepted" || o.status === "ready");
    // Un envío que pasó a "lo retira el cliente en el local" se atiende en Para retirar
    const toLocal = (o: DeskOrder) => o.channel === "retiro" || o.dispatch?.status === "pickup";
    const pickups = working.filter(toLocal);
    const sends = working.filter((o) => !toLocal(o));
    const listOf: Record<DeskTab, DeskOrder[]> = { new: allPending, pickup: pickups, delivery: sends, drivers: [], done: data.done };
    const shown = listOf[tab].filter(match);
    const listClass = `oo-list ${view === "grid" ? "oo-list--grid" : ""}`;
    const dispatchProps = { keys, canAssign, tz: data.timezone, drivers, onDone: done, onError: fail };
    const tz = data.timezone;
    // Envíos que piden algo: sin repartidor, no había nadie, devuelto, PIN bloqueado o incidencia
    const sendAlerts = sends.filter((o) => !o.dispatch || o.dispatch.status === "waiting" || needsAttention(o.dispatch)).length;
    const sos = drivers?.drivers.filter((d) => d.emergency).length ?? 0;
    const tabs: [DeskTab, string, number, boolean][] = [
        ["new", "Nuevos", allPending.length, allPending.length > 0],
        ["delivery", "Envíos", sends.length, sendAlerts > 0],
        ["pickup", "Para retirar", pickups.length, false],
        ...(data.delivery ? [["drivers", "Repartidores", drivers?.drivers.length ?? 0, sos > 0] as [DeskTab, string, number, boolean]] : []),
        ["done", "Terminados", data.done.length, false],
    ];
    const toggle = (id: string) => setExpanded((x) => { const n = new Set(x); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    const readyAct = (o: DeskOrder) => <Act label={o.channel === "delivery" ? "Listo para salir" : "Listo para recoger"} main onRun={async () => { try { await post(`/device/online/orders/${o.id}/ready`, {}); done(`#${o.code} listo. Se avisó al cliente por email.`); } catch (e) { fail(e); } }} />;
    const completeAct = (o: DeskOrder) => <Act label="Entregado" onRun={async () => { try { await post(`/device/online/orders/${o.id}/complete`, {}); done(`#${o.code} entregado.`); } catch (e) { fail(e); } }} />;

    return (
        <section className="hs oo" aria-label="Pedidos online">
            {/* Pestañas + buscador + vista: una sola franja */}
            <nav className="oo-tabs" aria-label="Pedidos">
                {tabs.map(([id, label, n, alert]) => (
                    <button key={id} type="button" aria-pressed={tab === id} className={`oo-tab ${tab === id ? "oo-tab--on" : ""} ${alert ? "oo-tab--alert" : ""}`} onClick={() => pickTab(id)}>
                        {label}{n > 0 && <span className="oo-tab-n">{n}</span>}
                    </button>
                ))}
            </nav>
            <div className="oo-tools">
                <label className="hs-field oo-search"><span className="oo-sr">Buscar por cliente o código</span>
                    <input type="search" value={query} onChange={(e) => setQuery(e.target.value.slice(0, 60))} placeholder="Buscar cliente o código" autoComplete="off" enterKeyHint="search" />
                </label>
                <div className="oo-view" role="radiogroup" aria-label="Vista">
                    <button type="button" role="radio" aria-checked={view === "list"} className={`oo-min ${view === "list" ? "oo-min--on" : ""}`} onClick={() => pickView("list")}>Lista</button>
                    <button type="button" role="radio" aria-checked={view === "grid"} className={`oo-min ${view === "grid" ? "oo-min--on" : ""}`} onClick={() => pickView("grid")}>Cuadros</button>
                </div>
            </div>
            {!soundReady && allPending.length > 0 && (
                <p className="oo-sound"><span>El navegador no deja sonar la alarma todavía.</span><button type="button" className="hs-line hs-line--main" onClick={onEnableSound}>Activar sonido</button></p>
            )}
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {ok && <p className="hs-ok" role="status">{ok}</p>}
            {!data.enabled && <p className="hs-meta">Los pedidos online están apagados en este local (el dueño los activa en Locales → Pedidos online).</p>}

            {tab === "new" && <Pause keys={keys} paused={data.paused} timezone={tz} onDone={(m) => done(m)} onError={fail} />}
            {tab === "drivers" && (drivers ? <Drivers keys={keys} data={drivers} tz={tz} onDone={done} onError={fail} /> : <p className="hs-meta">Cargando repartidores…</p>)}

            {tab !== "drivers" && (
                <>
                    {!listOf[tab].length && <p className="oo-empty">{EMPTY[tab]}</p>}
                    {listOf[tab].length > 0 && q && !shown.length && <p className="oo-empty">Ningún pedido de esta pestaña coincide con “{query.trim()}”.</p>}
                    <ul className={listClass}>
                        {shown.map((o) => {
                            const isOpen = open?.id === o.id;
                            const more = expanded.has(o.id);
                            if (tab === "new") {
                                // Nuevos: se ve todo lo que hace falta para decidir
                                const left = o.acceptBy ? Math.max(0, Math.round((new Date(o.acceptBy).getTime() - now) / 1000)) : 0;
                                return (
                                    <li key={o.id} className={`oo-card oo-card--pending ${fresh.has(o.id) ? "oo-order--new" : ""}`} onAnimationEnd={() => setFresh((f) => { const n = new Set(f); n.delete(o.id); return n; })}>
                                        <CardTop o={o} tz={tz} status={<span className={`oo-left ${left < 120 ? "oo-left--late" : ""}`} aria-label={`Quedan ${leftText(left)} para responder`}>{o.status === "accepting" ? "Cobrando…" : leftText(left)}</span>} />
                                        <OrderBody o={o} />
                                        {o.status === "pending" && !isOpen && (
                                            <div className="hs-row">
                                                <button type="button" className="hs-line hs-line--main" onClick={() => { setOpen({ id: o.id, mode: "accept" }); setError(null); }}>Aceptar y cobrar</button>
                                                <button type="button" className="hs-line hs-line--danger" onClick={() => { setOpen({ id: o.id, mode: "reject" }); setError(null); }}>Rechazar</button>
                                            </div>
                                        )}
                                        {isOpen && open.mode === "accept" && <AcceptForm o={o} defaultMin={data.defaultReadyMin} onCancel={() => setOpen(null)}
                                            onSubmit={async (readyMinutes, pin) => { try { await post(`/device/online/orders/${o.id}/accept`, { readyMinutes, pin }); done(`Pedido #${o.code} aceptado: se cobraron ${money(o.totalCents, o.currency)} y salió a cocina.`); } catch (e) { fail(e); } }} />}
                                        {isOpen && open.mode === "reject" && <RejectForm o={o} onCancel={() => setOpen(null)}
                                            onSubmit={async (body) => { try { await post(`/device/online/orders/${o.id}/reject`, body); done(`Pedido #${o.code} rechazado. No se cobró y el cliente recibió el motivo.`); } catch (e) { fail(e); } }} />}
                                    </li>
                                );
                            }
                            if (tab === "done") {
                                const failed = o.dispatch?.status === "failed";
                                return (
                                    <li key={o.id} className="oo-card oo-card--done">
                                        <CardTop o={o} tz={tz} status={<span className={`oo-st oo-st--${failed ? "rejected" : o.status}`}>{failed ? "No entregado" : o.status === "completed" ? "Entregado" : o.status === "review" ? "Pago en revisión" : o.status === "expired" ? "Sin respuesta" : "Rechazado"}</span>} />
                                        {o.reason && <p className="oo-sub">{REASONS.find((r) => r.code === o.reason!.code)?.label ?? (o.reason.code === "sin_respuesta" ? "Nadie respondió a tiempo" : o.reason.code === "pago" ? "La autorización del pago venció" : "Rechazado")}{o.reason.text ? ` · “${o.reason.text}”` : ""}{o.reason.unavailable.length ? ` · faltaba: ${o.reason.unavailable.map((u) => u.name).join(", ")}` : ""}{o.decision?.by ? ` · ${o.decision.by}` : ""}</p>}
                                        <MoreToggle open={more} onClick={() => toggle(o.id)} />
                                        {more && <OrderBody o={o} />}
                                        {more && o.dispatch && <DispatchPanel o={o} d={o.dispatch} {...dispatchProps} />}
                                    </li>
                                );
                            }
                            // Para retirar / Envíos: lo justo a la vista, el resto en "Ver detalle"
                            const d = o.dispatch;
                            const byDriver = !!d && !["delivered", "failed", "cancelled"].includes(d.status);
                            const status = d?.status === "pickup" ? (o.status === "ready" ? "Listo para recoger" : "En cocina · lo retira") : d && byDriver ? DISPATCH_SHORT[d.status] : o.status === "ready" ? (o.channel === "delivery" ? "Listo para salir" : "Listo para recoger") : o.readyAt ? `Listo ${hhmm(o.readyAt, tz)}` : "En cocina";
                            return (
                                <li key={o.id} className={`oo-card ${d && (needsAttention(d) || d.status === "waiting") ? "oo-order--attention" : ""}`}>
                                    <CardTop o={o} tz={tz} status={<span className={`oo-ready ${d && needsAttention(d) ? "oo-ready--alert" : ""}`}>{status}</span>} />
                                    <p className="oo-sub">
                                        {o.lines.filter((l) => !(l.kind === "item" && l.set)).reduce((n, l) => n + l.qty, 0)} productos
                                        {o.kitchen && o.kitchen.total > 0 && <> · cocina {o.kitchen.ready}/{o.kitchen.total}{o.kitchen.missing ? ` · ${o.kitchen.missing} sin stock` : ""}</>}
                                        {o.delivery && <> · {o.delivery.street}{o.delivery.geo?.distanceKm != null ? ` · ${o.delivery.geo.distanceKm.toLocaleString("es-ES", { maximumFractionDigits: 1 })} km` : ""}</>}
                                    </p>
                                    {d && <DispatchPanel o={o} d={d} compact={!more} {...dispatchProps} />}
                                    {d?.status === "pickup" && o.status === "accepted" && <div className="hs-row">{readyAct(o)}</div>}
                                    {!byDriver && (
                                        <div className="hs-row">
                                            {o.status === "accepted" && (!d || d.status === "pickup") && readyAct(o)}
                                            {completeAct(o)}
                                        </div>
                                    )}
                                    <MoreToggle open={more} onClick={() => toggle(o.id)} />
                                    {more && <OrderBody o={o} />}
                                </li>
                            );
                        })}
                    </ul>
                </>
            )}
            {tab === "new" && <p className="hs-meta">Al aceptar se cobra la tarjeta y la comanda sale a cocina y barra. Si nadie responde en {data.open[0]?.timeoutMin ?? "unos"} minutos, el pedido se rechaza solo y no se cobra. Las devoluciones se hacen desde Cobros.</p>}
        </section>
    );
}

type DeskTab = "new" | "pickup" | "delivery" | "drivers" | "done";
const TAB_KEY = "dd_online_tab";
const readTab = (): DeskTab => { try { const v = localStorage.getItem(TAB_KEY); return v === "pickup" || v === "delivery" || v === "drivers" || v === "done" ? v : "new"; } catch { return "new"; } };
const EMPTY: Record<DeskTab, string> = {
    new: "No hay pedidos nuevos. Cuando entre uno, suena la alarma hasta que lo aceptes o lo rechaces.",
    pickup: "No hay pedidos para retirar en curso.",
    delivery: "No hay envíos en curso.",
    drivers: "",
    done: "Todavía no hay pedidos terminados hoy.",
};
// Encabezado de cada tarjeta: código, hora, nombre, estado y total
function CardTop({ o, tz, status }: { o: DeskOrder; tz: string; status: ReactNode }) {
    return (
        <div className="oo-top">
            <p className="oo-code"><span>#{o.code}</span> {o.channel === "delivery" ? (o.dispatch?.status === "pickup" ? "Envío · lo retira en el local" : "Envío") : "Retiro"} · {hhmm(o.createdAt, tz)}</p>
            <div className="oo-top-side">{status}</div>
            <p className="oo-name">{o.customer.name}{o.customer.member && <span className="oo-member"> · socio</span>}</p>
            <span className="oo-total">{money(o.totalCents, o.currency)}</span>
        </div>
    );
}
function MoreToggle({ open, onClick }: { open: boolean; onClick: () => void }) {
    return <button type="button" className="oo-more" aria-expanded={open} onClick={onClick}>{open ? "Ocultar detalle" : "Ver detalle"}<span aria-hidden="true">{open ? "−" : "+"}</span></button>;
}

function OrderBody({ o }: { o: DeskOrder }) {
    return (
        <div className="oo-body">
            <ul className="oo-lines">
                {o.lines.filter((l) => !(l.kind === "item" && l.set)).map((l, i) => {
                    const parts = l.kind === "set" && l.set ? o.lines.filter((x) => x.kind === "item" && x.set?.instanceKey === l.set!.instanceKey) : [];
                    return (
                        <li key={i}>
                            <span className="oo-qty">{l.qty}×</span>
                            <span className="oo-line-name">{l.name}
                                {(l.options.length > 0 || parts.length > 0) && <span className="oo-line-sub"> {[...parts.map((p) => `${p.name}${p.options.length ? ` (${p.options.join(", ")})` : ""}`), ...l.options].join(" · ")}</span>}
                                {l.note && <span className="oo-line-note"> “{l.note}”</span>}
                            </span>
                        </li>
                    );
                })}
            </ul>
            <p className="oo-contact">
                <a href={`tel:${o.customer.phone.replace(/[^\d+]/g, "")}`}>{o.customer.phone}</a>
                {o.delivery && <> · {[o.delivery.street, o.delivery.floor, o.delivery.postalCode, o.delivery.city].filter(Boolean).join(", ")}</>}
                {/* Distancia al local (línea recta desde donde estaba el móvil del cliente al pedir) */}
                {o.delivery?.geo?.distanceKm != null && Number.isFinite(o.delivery.geo.distanceKm) && (
                    <span className={`oo-km ${o.delivery.geo.verified ? "" : "oo-km--check"}`} title={o.delivery.geo.verified ? "Distancia en línea recta al local" : "Ubicación poco precisa: revisá la dirección"}>
                        {" · "}{o.delivery.geo.distanceKm.toLocaleString("es-ES", { minimumFractionDigits: 1, maximumFractionDigits: 1 })} km{o.delivery.geo.verified ? "" : " ?"}
                    </span>
                )}
            </p>
            {o.delivery?.notes && <p className="hs-meta">Para el repartidor: “{o.delivery.notes}”</p>}
            {o.delivery?.geo && <GeoLine d={o.delivery} />}
            {o.notes && <p className="oo-note">Nota: “{o.notes}”</p>}
            {o.discountCents > 0 && <p className="hs-meta">{o.discountLabel} · −{money(o.discountCents, o.currency)}</p>}
        </div>
    );
}
// Distancia del cliente al local y links para comparar su punto con la dirección que escribió.
// Solo links de Google Maps armados con números y la dirección codificada: nada se carga solo.
const MAPS = "https://www.google.com/maps/search/?api=1&query=";
function GeoLine({ d }: { d: NonNullable<DeskOrder["delivery"]> }) {
    const g = d.geo!;
    const point = g.lat !== null && g.lng !== null && Number.isFinite(g.lat) && Number.isFinite(g.lng) ? `${g.lat.toFixed(5)},${g.lng.toFixed(5)}` : null;
    const address = [d.street, d.postalCode, d.city].filter(Boolean).join(", ");
    return (
        <p className={g.verified ? "hs-meta" : "oo-note"}>
            {g.verified
                ? <>Ubicación del cliente al pedir: a {(g.distanceKm ?? 0).toLocaleString("es-ES", { maximumFractionDigits: 1 })} km{g.accuracyM ? ` (±${g.accuracyM} m)` : ""}. </>
                : point ? <>Ubicación poco precisa ({g.distanceKm !== null ? `a ${g.distanceKm.toLocaleString("es-ES", { maximumFractionDigits: 1 })} km, ` : ""}±{g.accuracyM ?? "?"} m): revisá que la dirección esté en la zona. </>
                : <>Sin ubicación comprobada: revisá que la dirección esté en la zona de envío antes de aceptar. </>}
            {point && <a className="oo-map" href={`${MAPS}${point}`} target="_blank" rel="noopener noreferrer">Ver punto</a>}
            {point && " · "}
            <a className="oo-map" href={`${MAPS}${encodeURIComponent(address)}`} target="_blank" rel="noopener noreferrer">Ver dirección</a>
        </p>
    );
}

function PinField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
    return (
        <label className="hs-field hs-field--pin" htmlFor={id}><span>Tu clave</span>
            <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
    );
}
function Act({ label, main, onRun }: { label: string; main?: boolean; onRun: () => Promise<void> }) {
    const [busy, setBusy] = useState(false);
    return <button type="button" className={`hs-line ${main ? "hs-line--main" : ""}`} disabled={busy} onClick={async () => { setBusy(true); try { await onRun(); } finally { setBusy(false); } }}>{label}</button>;
}

function AcceptForm({ o, defaultMin, onCancel, onSubmit }: { o: DeskOrder; defaultMin: number; onCancel: () => void; onSubmit: (min: number, pin: string) => Promise<void> }) {
    const [min, setMin] = useState(READY.includes(defaultMin) ? defaultMin : 20);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const submit = async () => {
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        await onSubmit(min, p);
        setBusy(false);
    };
    return (
        <div className="hs-editor oo-form">
            <p className="hs-label">{o.channel === "delivery" ? "Sale en" : "Listo en"}</p>
            <div className="oo-mins" role="radiogroup" aria-label="Tiempo">
                {READY.map((m) => <button key={m} type="button" role="radio" aria-checked={m === min} className={`oo-min ${m === min ? "oo-min--on" : ""}`} onClick={() => setMin(m)}>{m}<span> min</span></button>)}
            </div>
            <p className="hs-meta">Se cobran {money(o.totalCents, o.currency)} de la tarjeta del cliente y la comanda sale a cocina. Le llega un email con la hora estimada.</p>
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <PinField id={`oo-acc-${o.id}`} value={pin} onChange={setPin} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={submit}>{busy ? "Cobrando…" : "Aceptar y cobrar"}</button>
                <button type="button" className="hs-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

function RejectForm({ o, onCancel, onSubmit }: { o: DeskOrder; onCancel: () => void; onSubmit: (body: { reasonCode: string; note: string; unavailableItemIds: string[]; pin: string }) => Promise<void> }) {
    const [code, setCode] = useState("");
    const [note, setNote] = useState("");
    const [missing, setMissing] = useState<string[]>([]);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    // Productos del pedido (sin repetir): los platos de un menú también se pueden marcar
    const items = [...new Map(o.lines.filter((l) => l.kind === "item").map((l) => [l.itemId, l.name])).entries()];
    const submit = async () => {
        if (!code) return setErr("Elige el motivo.");
        if (code === "sin_stock" && !missing.length) return setErr("Marca qué producto falta.");
        if (code === "otro" && note.trim().length < 3) return setErr("Escribe el motivo.");
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        await onSubmit({ reasonCode: code, note: note.trim(), unavailableItemIds: code === "sin_stock" ? missing : [], pin: p });
        setBusy(false);
    };
    const hint = REASONS.find((r) => r.code === code)?.hint;
    return (
        <div className="hs-editor oo-form">
            <fieldset className="oo-reasons">
                <legend className="hs-label">Motivo (lo lee el cliente)</legend>
                {REASONS.map((r) => (
                    <label key={r.code} className={`oo-reason ${code === r.code ? "oo-reason--on" : ""}`}>
                        <input type="radio" name={`oo-rs-${o.id}`} checked={code === r.code} onChange={() => setCode(r.code)} />
                        <span className="oo-mark" aria-hidden="true" /><span>{r.label}</span>
                    </label>
                ))}
            </fieldset>
            {hint && <p className="hs-meta">{hint}</p>}
            {code === "sin_stock" && (
                <fieldset className="oo-reasons">
                    <legend className="hs-label">¿Qué falta?</legend>
                    {items.map(([id, name]) => (
                        <label key={id} className={`oo-reason ${missing.includes(id) ? "oo-reason--on" : ""}`}>
                            <input type="checkbox" checked={missing.includes(id)} onChange={() => setMissing((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))} />
                            <span className="oo-mark" aria-hidden="true" /><span>{name}</span>
                        </label>
                    ))}
                </fieldset>
            )}
            <label className="hs-field hs-field--wide"><span>{code === "otro" ? "Motivo" : "Detalle para el cliente (opcional)"}</span>
                <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={code === "sin_stock" ? "Se terminó hace un momento" : ""} />
            </label>
            <p className="hs-meta">No se cobra nada: se libera la reserva de la tarjeta, vuelve el descuento del club si lo usó y el cliente recibe un email con el motivo{code === "sin_stock" ? " y un botón para volver a pedir sin lo que falta" : ""}.</p>
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <PinField id={`oo-rej-${o.id}`} value={pin} onChange={setPin} />
                <button type="button" className="hs-line hs-line--danger" disabled={busy} onClick={submit}>{busy ? "Rechazando…" : "Rechazar pedido"}</button>
                <button type="button" className="hs-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

// Pausa: la cocina se llenó (los clientes ven "en pausa" y no pueden pagar)
function Pause({ keys, paused, timezone, onDone, onError }: { keys: CryptoKeyPair; paused: DeskData["paused"]; timezone: string; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [open, setOpen] = useState(false);
    const [min, setMin] = useState(30);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const send = async (minutes: number) => {
        if (!PIN_RE.test(pin)) return onError(new DeviceError(400, "VALIDATION_ERROR", {}));
        setBusy(true);
        const p = pin; setPin("");
        try { await signedFetch(keys, "POST", "/device/online/pause", { minutes, pin: p }); setOpen(false); onDone(minutes ? `Pedidos online en pausa ${minutes} min.` : "Pedidos online reanudados."); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="oo-pause">
            <p className="hs-text">{paused ? <><b className="oo-paused">En pausa</b> hasta las {hhmm(paused.until, timezone)}: los clientes no pueden pagar pedidos nuevos.</> : "Recibiendo pedidos."}</p>
            {!open ? <button type="button" className="hs-line" onClick={() => setOpen(true)}>{paused ? "Reanudar o cambiar" : "Pausar pedidos"}</button> : (
                <div className="hs-row">
                    <div className="oo-mins" role="radiogroup" aria-label="Minutos de pausa">
                        {[15, 30, 60, 120].map((m) => <button key={m} type="button" role="radio" aria-checked={m === min} className={`oo-min ${m === min ? "oo-min--on" : ""}`} onClick={() => setMin(m)}>{m}<span> min</span></button>)}
                    </div>
                    <PinField id="oo-pause-pin" value={pin} onChange={setPin} />
                    <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={() => send(min)}>Pausar {min} min</button>
                    {paused && <button type="button" className="hs-line" disabled={busy} onClick={() => send(0)}>Reanudar ahora</button>}
                    <button type="button" className="hs-line" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button>
                </div>
            )}
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Reparto
// ═════════════════════════════════════════════════════════════════════════════
const DISPATCH_SHORT: Record<DispatchStatus, string> = {
    waiting: "Sin repartidor", assigned: "Asignado", accepted: "Por retirar", on_route: "En reparto",
    absent: "No había nadie", returned: "Devuelto al local", pickup: "Retira en el local", delivered: "Entregado", failed: "No entregado", cancelled: "Cancelado",
};
const PLACE_TEXT: Record<string, string> = { hand: "en mano", reception: "en recepción", door: "en la puerta", other: "a otra persona", local: "en el local" };
const INCIDENT_TEXT: Record<string, string> = { no_responde: "El cliente no responde", direccion: "Dirección incorrecta", danado: "Pedido dañado", otro: "Otro" };
const needsAttention = (d: Dispatch) => d.status === "absent" || d.status === "returned" || d.pinLocked || d.incidents.some((i) => !i.seen);
type DispatchCtx = { keys: CryptoKeyPair; canAssign: boolean; tz: string; drivers: { maxActive: number; drivers: DriverRow[] } | null; onDone: (m: string) => void; onError: (e: unknown) => void };

// Repartidores del local: turno, cuántos lleva y emergencias
function Drivers({ keys, data, tz, onDone, onError }: { keys: CryptoKeyPair; data: { maxActive: number; drivers: DriverRow[] }; tz: string; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    if (!data.drivers.length) return <p className="hs-meta">No hay repartidores en este local. El dueño los crea en Personal con el rol Repartidor.</p>;
    return (
        <div className="oo-drivers" aria-label="Repartidores">
            {data.drivers.map((d) => (
                <div key={d.id} className={`oo-driver ${d.emergency ? "oo-driver--sos" : ""}`}>
                    <p className="oo-driver-name">{d.name}</p>
                    <p className="hs-meta">{d.status === "available" ? "Disponible" : d.status === "paused" ? "En pausa" : "Fuera de turno"}{d.status !== "off" && d.online === false ? <span className="oo-nosignal"> · sin señal desde las {hhmm(d.lastSeenAt, tz)}</span> : null} · {d.active}/{data.maxActive}{d.onRoute ? ` · ${d.onRoute} en reparto` : ""}</p>
                    {d.emergency && (
                        <p className="oo-sos" role="alert">
                            Emergencia {hhmm(d.emergency.at, tz)}
                            {d.emergency.point && <> · <a className="oo-map" href={`${MAPS}${d.emergency.point.lat.toFixed(5)},${d.emergency.point.lng.toFixed(5)}`} target="_blank" rel="noopener noreferrer">Ver dónde</a></>}
                            {" · "}<button type="button" className="oo-link" onClick={async () => { try { await signedFetch(keys, "POST", `/device/delivery/drivers/${d.id}/emergency-seen`, {}); onDone(`Emergencia de ${d.name} marcada como atendida.`); } catch (e) { onError(e); } }}>Atendida</button>
                        </p>
                    )}
                </div>
            ))}
        </div>
    );
}

function DispatchPanel({ o, d, keys, canAssign, tz, drivers, compact, onDone, onError }: { o: DeskOrder; d: Dispatch; compact?: boolean } & DispatchCtx) {
    const [photo, setPhoto] = useState<{ url: string; label: string } | null>(null);
    const post = (path: string, body: unknown) => signedFetch(keys, "POST", `/device/delivery/${d.id}/${path}`, body);
    const run = (path: string, msg: string) => async (pin: string, note: string) => { try { await post(path, { pin, ...(note ? { note } : {}) }); onDone(msg); } catch (e) { onError(e); } };
    const showPhoto = async (kind: string, label: string, incident?: string) => {
        try {
            const r = await signedFetch<{ dataUrl: string }>(keys, "GET", `/device/delivery/${d.id}/photo?kind=${kind}${incident ? `&incident=${incident}` : ""}`);
            if (/^data:image\/(jpeg|png|webp);base64,/.test(r.dataUrl)) setPhoto({ url: r.dataUrl, label });
        } catch (e) { onError(e); }
    };
    const who = d.driver?.name ?? "";
    const line =
        d.status === "waiting" ? (d.attempt > 0 ? `Nuevo intento (${d.attempt + 1}): falta asignar repartidor.` : "Falta asignar repartidor.")
        : d.status === "assigned" ? `Asignado a ${who} ${hhmm(d.times.assignedAt, tz)}: lo tiene que aceptar en el local.`
        : d.status === "accepted" ? `${who} lo aceptó ${hhmm(d.times.acceptedAt, tz)}: falta que lo retire.`
        : d.status === "on_route" ? `En reparto con ${who} desde las ${hhmm(d.times.pickedUpAt, tz)}.`
        : d.status === "absent" ? `${who || "El repartidor"} pasó a las ${hhmm(d.absent?.at, tz)} y no había nadie${(d.visits?.length ?? 0) > 1 ? ` (visita ${d.visits!.length})` : ""}. Puede volver a intentar o dejarlo en el local.${d.absent?.note ? ` “${d.absent.note}”` : ""}`
        : d.status === "returned" ? `${d.returned?.by || who || "El repartidor"} lo dejó en el local a las ${hhmm(d.returned?.at, tz)} tras ${d.visits?.length || 1} ${(d.visits?.length || 1) === 1 ? "visita" : "visitas"} sin nadie.${d.returned?.note ? ` “${d.returned.note}”` : ""}`
        : d.status === "pickup" ? "El cliente lo pasa a buscar por el local: se entrega con tu clave, sin pedirle el PIN."
        : d.status === "delivered" ? `Entregado ${PLACE_TEXT[d.place ?? ""] ?? ""}${d.place === "other" && d.receiverName ? ` (${d.receiverName})` : ""} a las ${hhmm(d.times.deliveredAt, tz)}${who && d.place !== "local" ? ` por ${who}` : ""}${d.place === "local" ? (d.authorizedBy ? ` · lo entregó ${d.authorizedBy}` : "") : d.authorizedBy ? ` · sin PIN, autorizó ${d.authorizedBy}` : ""}.`
        : d.status === "failed" ? "No se entregó." : "Cancelado.";
    const free = (drivers?.drivers ?? []).filter((x) => x.status === "available" && x.online !== false && x.active < (drivers?.maxActive ?? 0));
    return (
        <div className="oo-dispatch">
            <p className={`oo-dispatch-line ${needsAttention(d) ? "oo-dispatch-line--alert" : ""}`}><span className="oo-dispatch-tag">Reparto</span> {line}</p>
            {d.pinLocked && d.status === "on_route" && <p className="oo-note">El PIN del cliente se bloqueó tras {d.pinAttempts} intentos.</p>}
            {compact && (d.incidents.length > 0 || (d.photos?.length ?? 0) > 0) && <p className="oo-sub">{d.incidents.length ? `${d.incidents.length} ${d.incidents.length === 1 ? "incidencia" : "incidencias"}${d.incidents.some((i) => !i.seen) ? " sin ver" : ""}` : ""}{d.incidents.length && d.photos?.length ? " · " : ""}{d.photos?.length ? `${d.photos.length} ${d.photos.length === 1 ? "foto" : "fotos"}` : ""} · en el detalle</p>}
            {!compact && d.incidents.length > 0 && (
                <ul className="oo-incidents">
                    {d.incidents.map((i) => (
                        <li key={i.id} className={i.seen ? "" : "oo-incident--new"}>
                            <span>{INCIDENT_TEXT[i.kind] ?? i.kind} · {hhmm(i.at, tz)}{i.note ? ` · “${i.note}”` : ""}</span>
                        </li>
                    ))}
                    {d.incidents.some((i) => !i.seen) && <li><button type="button" className="oo-link" onClick={async () => { try { await post("seen", {}); onDone("Incidencias marcadas como vistas."); } catch (e) { onError(e); } }}>Marcar como vistas</button></li>}
                </ul>
            )}
            {/* Todas las fotos del reparto, en el orden en que se sacaron */}
            {!compact && (d.photos?.length ?? 0) > 0 && (
                <p className="hs-row">
                    {d.photos!.map((p) => <button key={`${p.kind}:${p.id ?? ""}`} type="button" className="oo-link" onClick={() => showPhoto(p.kind, p.label, p.id ?? undefined)}>{p.label} · {hhmm(p.at, tz)}</button>)}
                </p>
            )}
            {photo && (
                <figure className="oo-photo">
                    <img src={photo.url} alt={photo.label} />
                    <figcaption className="hs-meta">{photo.label} · se borra a los 15 días · <button type="button" className="oo-link" onClick={() => setPhoto(null)}>Cerrar</button></figcaption>
                </figure>
            )}

            {/* Asignar o quitar repartidor: cualquiera de la caja, con su clave */}
            {(d.status === "waiting" || d.status === "assigned") && <AssignForm o={o} d={d} free={free} keys={keys} onDone={onDone} onError={onError} />}
            {/* Volvió al local: se le vuelve a asignar un repartidor directo, o lo retira el cliente */}
            {d.status === "returned" && (
                <div className="oo-returned">
                    <p className="hs-text">Cliente: <a className="oo-tel" href={`tel:${o.customer.phone.replace(/[^\d+]/g, "")}`}>{o.customer.phone}</a>. Coordiná con él y elegí:</p>
                    <p className="hs-label">Enviarlo de nuevo</p>
                    <AssignForm o={o} d={d} free={free} keys={keys} onDone={onDone} onError={onError} />
                    <p className="hs-label">O que lo retire en el local</p>
                    <PinAction id={`pkr-${d.id}`} label="Lo retira el cliente en el local" main onRun={run("pickup", `#${o.code} pasó a Para retirar: se avisó al cliente que lo puede retirar con su PIN.`)} />
                    {canAssign && <PinAction id={`far-${d.id}`} label="No se entrega" danger withNote="Motivo (queda registrado)" onRun={run("fail", `#${o.code} cerrado como no entregado. Si corresponde, la devolución se hace desde Cobros.`)} />}
                </div>
            )}
            {(d.status === "assigned" || d.status === "accepted") && <PinAction id={`un-${d.id}`} label="Quitar repartidor" onRun={run("unassign", `#${o.code}: se quitó a ${who}.`)} />}

            {/* No había nadie: el repartidor puede volver a intentar; si lo deja en el local, decide el encargado.
                El encargado también puede decidir antes (por ejemplo, si el cliente llamó). */}
            {d.status === "absent" && (
                canAssign ? (
                    <div className="oo-absent">
                        <p className="hs-text">Llama al cliente: <a className="oo-tel" href={`tel:${o.customer.phone.replace(/[^\d+]/g, "")}`}>{o.customer.phone}</a>. Ya recibió un email con la hora de la visita y su PIN.</p>
                        <PinAction id={`re-${d.id}`} label="Nuevo intento de entrega" main onRun={run("retry", `#${o.code}: vuelve a la lista para asignar repartidor.`)} />
                        <PinAction id={`pk-${d.id}`} label="Lo retira en el local" onRun={run("pickup", `#${o.code} pasó a Para retirar: se avisó al cliente que lo puede retirar con su PIN.`)} />
                        <PinAction id={`fa-${d.id}`} label="No se entrega" danger withNote="Motivo (queda registrado)" onRun={run("fail", `#${o.code} cerrado como no entregado. Si corresponde, la devolución se hace desde Cobros.`)} />
                    </div>
                ) : <p className="hs-meta">El encargado decide: nuevo intento, retiro en el local o no se entrega.</p>
            )}

            {/* Retiro en el local: cualquiera de caja lo entrega con el PIN del cliente */}
            {d.status === "pickup" && <HandoverForm o={o} d={d} keys={keys} onDone={onDone} onError={onError} />}
            {d.status === "pickup" && canAssign && <PinAction id={`fp-${d.id}`} label="No se entrega" danger withNote="Motivo (queda registrado)" onRun={run("fail", `#${o.code} cerrado como no entregado.`)} />}

            {/* PIN bloqueado: el encargado autoriza con su clave (queda en la auditoría) */}
            {d.pinLocked && d.status === "on_route" && (
                canAssign
                    ? <PinAction id={`au-${d.id}`} label="Autorizar entrega sin PIN" main withNote="Cómo se verificó (DNI, llamada…)" onRun={run("authorize", `#${o.code} entregado con tu autorización.`)} />
                    : <p className="hs-meta">Solo el encargado o el dueño pueden autorizar la entrega.</p>
            )}
        </div>
    );
}

function AssignForm({ o, d, free, keys, onDone, onError }: { o: DeskOrder; d: Dispatch; free: DriverRow[]; keys: CryptoKeyPair; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [driverId, setDriverId] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    if (!free.length) return <p className="hs-meta">No hay repartidores disponibles con lugar.</p>;
    const send = async () => {
        if (!driverId) return setErr("Elige el repartidor.");
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        try { await signedFetch(keys, "POST", `/device/delivery/${d.id}/assign`, { driverId, pin: p }); onDone(`#${o.code} ${d.status === "returned" ? "sale de nuevo con" : "asignado a"} ${free.find((x) => x.id === driverId)?.name ?? "el repartidor"}. Le sonó el aviso.`); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="oo-form">
            <div className="oo-mins" role="radiogroup" aria-label="Repartidor">
                {free.map((x) => <button key={x.id} type="button" role="radio" aria-checked={x.id === driverId} className={`oo-min oo-min--name ${x.id === driverId ? "oo-min--on" : ""}`} onClick={() => setDriverId(x.id)}>{x.name}<span> {x.active}</span></button>)}
            </div>
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <PinField id={`oo-as-${d.id}`} value={pin} onChange={setPin} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={send}>{d.status === "assigned" ? "Cambiar repartidor" : d.status === "returned" ? "Enviar con este repartidor" : "Asignar"}</button>
            </div>
        </div>
    );
}

// Entrega en el local de un envío que volvió: sin el PIN del cliente, firma quien atiende
function HandoverForm({ o, d, keys, onDone, onError }: { o: DeskOrder; d: Dispatch; keys: CryptoKeyPair; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [who, setWho] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const send = async () => {
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        try { await signedFetch(keys, "POST", `/device/delivery/${d.id}/handover`, { pin: p, receiverName: who.trim() }); onDone(`#${o.code} entregado en el local.`); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="oo-form">
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <label className="hs-field" htmlFor={`oo-who-${d.id}`}><span>Quién lo retira (opcional)</span>
                    <input id={`oo-who-${d.id}`} maxLength={80} value={who} placeholder={o.customer.name} onChange={(e) => setWho(e.target.value)} autoComplete="off" />
                </label>
                <PinField id={`oo-hp-${d.id}`} value={pin} onChange={setPin} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={send}>Entregar en el local</button>
            </div>
            <p className="hs-meta">No hace falta el PIN del cliente: queda registrado que lo entregaste vos.</p>
        </div>
    );
}

// Botón que se abre en clave (+ motivo) y confirma: para acciones del reparto
function PinAction({ id, label, main, danger, withNote, onRun }: { id: string; label: string; main?: boolean; danger?: boolean; withNote?: string; onRun: (pin: string, note: string) => Promise<void> }) {
    const [open, setOpen] = useState(false);
    const [pin, setPin] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const cls = `hs-line ${main ? "hs-line--main" : ""} ${danger ? "hs-line--danger" : ""}`;
    if (!open) return <button type="button" className={cls} onClick={() => setOpen(true)}>{label}</button>;
    const send = async () => {
        if (withNote && note.trim().length < 3) return setErr("Escribe el motivo.");
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        await onRun(p, note.trim());
        setBusy(false); setOpen(false);
    };
    return (
        <div className="oo-form">
            {withNote && <label className="hs-field hs-field--wide"><span>{withNote}</span><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>}
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <PinField id={id} value={pin} onChange={setPin} />
                <button type="button" className={cls} disabled={busy} onClick={send}>{label}</button>
                <button type="button" className="hs-line" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button>
            </div>
        </div>
    );
}