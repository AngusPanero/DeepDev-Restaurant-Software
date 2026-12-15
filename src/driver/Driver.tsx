import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import axios from "axios";
import { UseTheme } from "../contexts/ThemeContext";
import { UseSession } from "../contexts/SessionContext";
import { audioReady, playChime, unlockAudio } from "../local/chime";
import "./driver.css";

// ─────────────────────────────────────────────────────────────────────────────
// Perfil del repartidor (ruta /reparto, rol "repartidor"). Pensado para el móvil
// en el soporte del vehículo: botones grandes, una sola columna, sin cajas.
//
//   Arriba      turno (disponible / pausa / fuera) y un punto verde "En línea"
//               que late; sin señal se pone rojo y dice "Offline".
//   Asignados   lo que le asignó la caja: los acepta en el local con su clave
//   Para salir  "Retirado del local" (con checklist si el dueño lo activó)
//   En reparto  cada pedido muestra solo código, nombre, dirección y "Entregar".
//               El resto (navegar, llamar, ver pedido, dejar para el final, no hay
//               nadie, incidencia) va en el menú ≡ de cada pedido, en una hoja.
//   Sin entregar si no había nadie, el pedido sigue siendo suyo: puede volver a
//               intentar, sumar fotos de respaldo o dejarlo en el local (con su
//               clave, en el local): ahí se desliga y decide la caja.
//   Orden       más cerca primero o el que estuvo listo antes (se guarda en el
//               móvil). Los que deja para el final van al último. El orden se le
//               avisa al back: el mapa del cliente sigue al próximo pedido.
//
// Ubicación: mientras haya un reparto en curso manda su posición cada 7 s.
// En el navegador eso solo funciona con la pantalla encendida (Wake Lock); la
// posición se reenvía al volver la conexión. En segundo plano real hace falta la app.
//
// Nada de esto decide nada: el back valida local, dueño del pedido, PIN e intentos.
// TODO (Angus): pasar los textos a UseLanguage() en los 4 idiomas.
// ─────────────────────────────────────────────────────────────────────────────
const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const http = axios.create({ baseURL: API, withCredentials: true, timeout: 20000 });

type Status = "assigned" | "accepted" | "on_route" | "absent";
type Place = "hand" | "reception" | "door" | "other";
type Incident = "no_responde" | "direccion" | "danado" | "otro";
interface Line { qty: number; name: string; kind: "item" | "set"; options: string[] }
interface Job {
    id: string; code: string; status: Status; sequence: number; attempt: number; pinLocked: boolean; pinLeft: number;
    times: { assignedAt?: string; acceptedAt?: string; pickedUpAt?: string }; checklistOk: boolean; deferredAt: string | null; readyAt: string | null; absentAt: string | null; visits: number; photos: number;
    customerName: string; address: { street: string; floor: string; city: string; postalCode: string; notes: string } | null;
    point: { lat: number; lng: number; verified: boolean } | null; notes: string; lines: Line[]; incidents: number;
}
interface Me {
    driver: { name: string };
    branch: { id: string; name: string; address: string; timezone: string; point: { lat: number; lng: number } | null };
    state: { status: "available" | "paused" | "off"; since: string | null };
    settings: { maxActive: number; acceptRadiusM: number; features: { checklist: boolean; route: boolean; nearNotice: boolean; emergency: boolean; tracking: boolean; liveMap?: boolean } };
    deliveries: Job[];
    today: { code: string; status: string; place: string | null; at: string | null }[];
}
interface Point { lat: number; lng: number; accuracy: number }

const POLL_MS = 10_000;
const SEND_MS = 7_000;
const PIN_RE = /^\d{4,6}$/;
const PLACES: { id: Place; label: string; hint: string }[] = [
    { id: "hand", label: "En mano", hint: "Al cliente, en persona." },
    { id: "reception", label: "Recepción o portería", hint: "Con foto del pedido entregado." },
    { id: "door", label: "En la puerta", hint: "Con foto del pedido en la puerta." },
    { id: "other", label: "A otra persona", hint: "Con su nombre y foto." },
];
const INCIDENTS: { id: Incident; label: string }[] = [
    { id: "no_responde", label: "El cliente no responde" },
    { id: "direccion", label: "Dirección incorrecta" },
    { id: "danado", label: "Pedido dañado" },
    { id: "otro", label: "Otro" },
];
const PLACE_SHORT: Record<string, string> = { hand: "en mano", reception: "recepción", door: "puerta", other: "a otra persona", local: "en el local" };
const TODAY: Record<string, string> = { delivered: "Entregado", absent: "No había nadie", returned: "Lo dejaste en el local", pickup: "Lo retira en el local", failed: "No entregado" };

// Mensaje claro para cada código del back (nunca se muestra el error crudo)
type ApiErr = { status: number; code: string; body: Record<string, unknown> };
const readErr = (e: unknown): ApiErr => {
    if (axios.isAxiosError(e)) {
        const body = (e.response?.data && typeof e.response.data === "object" ? e.response.data : {}) as Record<string, unknown>;
        return { status: e.response?.status ?? 0, code: typeof body.code === "string" ? body.code : e.code === "ECONNABORTED" ? "TIMEOUT" : e.response ? "ERROR" : "OFFLINE", body };
    }
    return { status: 0, code: (e as { cloudinary?: string })?.cloudinary ? "UPLOAD" : "ERROR", body: {} };
};
const message = (e: ApiErr): string => {
    switch (e.code) {
        case "PIN_WRONG": return `PIN incorrecto. Quedan ${Number(e.body.remaining) || 0} intentos.`;
        // Su clave (aceptar) o el PIN del cliente (entregar): el de su clave trae los minutos de bloqueo
        case "PIN_INVALID": return `Clave incorrecta. Quedan ${Number(e.body.remaining) || 0} intentos.`;
        case "PIN_LOCKED": return e.body.retryAfterMinutes ? `Tu clave quedó bloqueada ${Number(e.body.retryAfterMinutes)} min por intentos fallidos.` : "PIN bloqueado después de 5 intentos. Llama al local: el encargado puede autorizar la entrega.";
        case "NOT_AT_LOCAL": return `Tienes que estar en el local para aceptar (estás a ${Number(e.body.distanceM) || "?"} m).`;
        case "LOCATION_REQUIRED": return "Activa la ubicación del móvil para aceptar en el local.";
        case "CHECKLIST_REQUIRED": return "Marca todos los productos antes de salir.";
        case "DELIVERY_CHANGED": return "El encargado cambió este pedido. Se actualizó la lista.";
        case "HAS_DELIVERIES": return "Tienes pedidos en curso: termínalos antes de salir de turno.";
        case "DRIVER_BRANCH": return "Tu usuario no tiene un único local asignado. Pide al dueño que lo revise.";
        case "DELIVERY_UNAVAILABLE": return "El reparto no está activo en este restaurante.";
        case "IMAGE_INVALID": case "IMAGE_NOT_FOUND": case "UPLOAD": return "La foto no se pudo subir. Prueba de nuevo.";
        case "PHOTOS_DISABLED": return "Las fotos no están configuradas. Avisa al local.";
        case "TOO_MANY_REQUESTS": return "Demasiados intentos seguidos. Espera un momento.";
        case "TOO_MANY_VISITS": return "Ya registraste 10 visitas: déjalo en el local.";
        case "TOO_MANY_PHOTOS": return "Ya hay 20 fotos de este pedido.";
        case "VALIDATION_ERROR": return "Revisa los datos.";
        case "OFFLINE": case "TIMEOUT": return "Sin conexión. Prueba de nuevo en un momento.";
        default: return e.status === 401 || e.status === 403 ? "Tu sesión terminó. Vuelve a entrar." : "Algo falló. Prueba de nuevo.";
    }
};
const hhmm = (iso: string | null | undefined, tz: string) => (iso ? new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso)) : "");
const addressText = (j: Job) => (j.address ? [j.address.street, j.address.floor, j.address.postalCode, j.address.city].filter(Boolean).join(", ") : "");
// Navegación: Google Maps con el punto del cliente (si es preciso) o la dirección escrita
const navUrl = (j: Job) => `https://www.google.com/maps/dir/?api=1&travelmode=driving&destination=${j.point?.verified ? `${j.point.lat.toFixed(5)},${j.point.lng.toFixed(5)}` : encodeURIComponent([j.address?.street, j.address?.postalCode, j.address?.city].filter(Boolean).join(", "))}`;

// Ubicación de una vez (aceptar en el local, marcar entrega o ausencia)
const getPoint = (timeout = 12000): Promise<Point | null> => new Promise((resolve) => {
    if (!("geolocation" in navigator)) return resolve(null);
    navigator.geolocation.getCurrentPosition(
        (p) => resolve({ lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.min(100000, Math.round(p.coords.accuracy)) }),
        () => resolve(null), { enableHighAccuracy: true, timeout, maximumAge: 15000 }
    );
});

// Foto: se achica en el móvil (máx. 1600 px, JPEG) y se sube firmada a una carpeta privada del reparto
async function shrink(file: File): Promise<Blob> {
    const bmp = await createImageBitmap(file).catch(() => null);
    if (!bmp) return file;
    const scale = Math.min(1, 1600 / Math.max(bmp.width, bmp.height));
    const c = document.createElement("canvas");
    c.width = Math.round(bmp.width * scale); c.height = Math.round(bmp.height * scale);
    c.getContext("2d")?.drawImage(bmp, 0, 0, c.width, c.height);
    bmp.close();
    return new Promise((r) => c.toBlob((b) => r(b || file), "image/jpeg", 0.82));
}
async function uploadPhoto(jobId: string, file: File): Promise<string> {
    const { data: sig } = await http.post<{ uploadUrl: string; fields: Record<string, string | number> }>(`/driver/deliveries/${encodeURIComponent(jobId)}/photo-signature`, {});
    const form = new FormData();
    Object.entries(sig.fields).forEach(([k, v]) => form.append(k, String(v)));
    form.append("file", await shrink(file), "foto.jpg");
    const res = await fetch(sig.uploadUrl, { method: "POST", body: form, signal: AbortSignal.timeout(60000) });
    if (!res.ok) throw Object.assign(new Error("cloudinary"), { cloudinary: `estado ${res.status}` });
    return String(sig.fields.public_id);
}


// Distancia en línea recta (km), solo para ordenar y mostrar
const km = (a: { lat: number; lng: number }, b: { lat: number; lng: number }) => {
    const r = Math.PI / 180, dLat = (b.lat - a.lat) * r, dLng = (b.lng - a.lng) * r;
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(a.lat * r) * Math.cos(b.lat * r) * Math.sin(dLng / 2) ** 2;
    return 12742 * Math.asin(Math.sqrt(h));
};
const kmText = (v: number) => (v < 1 ? `${Math.round(v * 1000 / 50) * 50} m` : `${v.toLocaleString("es-ES", { maximumFractionDigits: 1 })} km`);

// ═════════════════════════════════════════════════════════════════════════════
//  Seguimiento: posición cada 7 s mientras haya un reparto en curso
// ═════════════════════════════════════════════════════════════════════════════
function useTracking(active: boolean, onSent: () => void) {
    const last = useRef<Point | null>(null);
    const [pos, setPos] = useState<Point | null>(null);
    const [denied, setDenied] = useState(false);
    const sentRef = useRef(onSent);
    sentRef.current = onSent;

    useEffect(() => {
        if (!active || !("geolocation" in navigator)) return;
        let stop = false;
        let lock: { release: () => Promise<void> } | null = null;
        let shown: Point | null = null;
        const watch = navigator.geolocation.watchPosition(
            (p) => {
                const pt = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.min(100000, Math.round(p.coords.accuracy)) };
                last.current = pt; setDenied(false);
                // Para ordenar por cercanía alcanza con actualizar cada ~60 m
                if (!shown || km(shown, pt) > 0.06) { shown = pt; setPos(pt); }
            },
            (e) => { if (e.code === e.PERMISSION_DENIED) setDenied(true); },
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
        );
        // Si el móvil corta la red, la última posición queda guardada y sale apenas vuelve
        const send = async () => {
            if (stop || !last.current || !navigator.onLine) return;
            try { await http.post("/driver/location", { point: last.current }, { timeout: 8000 }); sentRef.current(); } catch { /* el punto rojo ya lo muestra */ }
        };
        const timer = window.setInterval(send, SEND_MS);
        // Pantalla encendida (Wake Lock): si el sistema la apaga, el navegador deja de dar la posición
        const keepAwake = async () => {
            try {
                const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void> }> } }).wakeLock;
                if (wl && document.visibilityState === "visible") lock = await wl.request("screen");
            } catch { /* sin Wake Lock: sigue igual */ }
        };
        const onVisible = () => { if (document.visibilityState === "visible") { keepAwake(); send(); } };
        keepAwake(); send();
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener("online", send);
        return () => {
            stop = true;
            navigator.geolocation.clearWatch(watch);
            window.clearInterval(timer);
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener("online", send);
            lock?.release().catch(() => {});
        };
    }, [active]);
    return { pos, denied, last };
}

// ═════════════════════════════════════════════════════════════════════════════
//  Pantalla
// ═════════════════════════════════════════════════════════════════════════════
// Pestañas (se guarda la última en el móvil)
type Tab = "deliver" | "accept" | "done" | "failed";
const TAB_KEY = "dd_driver_tab";
const readTab = (): Tab => { try { const v = localStorage.getItem(TAB_KEY); return v === "accept" || v === "done" || v === "failed" ? v : "deliver"; } catch { return "deliver"; } };
type Sort = "near" | "ready";
const SORT_KEY = "dd_driver_sort";
const readSort = (): Sort => { try { return localStorage.getItem(SORT_KEY) === "ready" ? "ready" : "near"; } catch { return "near"; } };
const OFFLINE_AFTER_MS = 30_000;
type Open = null | { kind: "menu" | "deliver" | "absent" | "incident" | "lines" | "evidence" | "return"; job: Job };

export default function Driver() {
    const { theme } = UseTheme();
    const { handleLogout } = UseSession();
    const [me, setMe] = useState<Me | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [soundOn, setSoundOn] = useState(audioReady);
    const [sort, setSort] = useState<Sort>(readSort);
    const [open, setOpen] = useState<Open>(null);
    const [tab, setTab] = useState<Tab>(readTab);
    const pickTab = (t: Tab) => { setTab(t); try { localStorage.setItem(TAB_KEY, t); } catch { /* modo privado */ } window.scrollTo({ top: 0 }); };
    // "En línea": hubo respuesta del servidor hace menos de 30 s y el móvil tiene red
    const [lastOk, setLastOk] = useState(0);
    const [now, setNow] = useState(Date.now());
    const known = useRef<Set<string> | null>(null);
    const sentOrder = useRef("");

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<Me>("/driver/me");
            const assigned = data.deliveries.filter((d) => d.status === "assigned").map((d) => d.id);
            if (known.current && assigned.some((id) => !known.current!.has(id))) { playChime("listo"); navigator.vibrate?.([200, 100, 200]); }
            known.current = new Set(assigned);
            setMe(data); setError(null); setLastOk(Date.now());
        } catch (e) { setError(message(readErr(e))); }
    }, []);
    useEffect(() => { load(); const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS); return () => window.clearInterval(id); }, [load]);
    useEffect(() => {
        const tick = () => setNow(Date.now());
        const id = window.setInterval(tick, 5000);
        window.addEventListener("online", tick); window.addEventListener("offline", tick);
        return () => { window.clearInterval(id); window.removeEventListener("online", tick); window.removeEventListener("offline", tick); };
    }, []);

    const onRoute = !!me?.deliveries.some((d) => d.status === "on_route");
    const f = me?.settings.features;
    const track = useTracking(onRoute && !!f && (f.tracking || f.nearNotice || !!f.liveMap), () => setLastOk(Date.now()));
    const online = navigator.onLine && now - lastOk < OFFLINE_AFTER_MS;

    // Orden: los que dejó para el final van últimos; el resto por cercanía o por hora de listo
    const origin = track.pos ?? me?.branch.point ?? null;
    const order = useCallback((list: Job[]) => {
        const dist = (j: Job) => (origin && j.point ? km(origin, j.point) : Infinity);
        const time = (j: Job) => new Date(j.readyAt || j.times.acceptedAt || 0).getTime();
        return [...list].sort((a, b) => {
            if (!!a.deferredAt !== !!b.deferredAt) return a.deferredAt ? 1 : -1;
            if (a.deferredAt && b.deferredAt) return new Date(a.deferredAt).getTime() - new Date(b.deferredAt).getTime();
            return sort === "near" ? dist(a) - dist(b) || time(a) - time(b) : time(a) - time(b) || dist(a) - dist(b);
        });
    }, [origin, sort]);
    const route = useMemo(() => order(me?.deliveries.filter((d) => d.status === "on_route") ?? []), [me, order]);
    const toPick = useMemo(() => order(me?.deliveries.filter((d) => d.status === "accepted") ?? []), [me, order]);
    const missed = useMemo(() => order(me?.deliveries.filter((d) => d.status === "absent") ?? []), [me, order]);

    // El back sabe el orden (el mapa del cliente sigue al próximo)
    useEffect(() => {
        const ids = [...route, ...toPick].map((j) => j.id);
        const key = ids.join(",");
        if (!ids.length || key === sentOrder.current) return;
        sentOrder.current = key;
        http.post("/driver/sequence", { ids }).catch(() => { sentOrder.current = ""; });
    }, [route, toPick]);

    const pickSort = (s: Sort) => { setSort(s); try { localStorage.setItem(SORT_KEY, s); } catch { /* modo privado */ } };
    const done = (m: string) => { setOpen(null); setOk(m); setError(null); load(); window.setTimeout(() => setOk(null), 6000); };
    const fail = (e: unknown) => { const r = readErr(e); setError(message(r)); if (r.code === "DELIVERY_CHANGED") { setOpen(null); load(); } };

    const root = `dr theme-${theme === "light" ? "light" : "dark"}`;
    if (!me || !f) return <main className={root}><p className="dr-meta">{error ?? "Cargando…"}</p></main>;
    const tz = me.branch.timezone;
    const assigned = me.deliveries.filter((d) => d.status === "assigned");
    const failedToday = me.today.filter((t) => t.status === "returned" || t.status === "failed");
    const deliveredToday = me.today.filter((t) => t.status === "delivered" || t.status === "pickup");
    const show = (t: Tab) => tab === t;
    const distOf = (j: Job) => (track.pos && j.point ? kmText(km(track.pos, j.point)) : null);

    return (
        <main className={root}>
            <header className="dr-head">
                <p className="dr-kicker"><span>{me.branch.name}</span> · {me.driver.name}</p>
                <div className="dr-head-row">
                    <Shift status={me.state.status} onDone={done} onError={fail} />
                    <span className={`dr-live ${online ? "dr-live--on" : "dr-live--off"}`} role="status" aria-live="polite">
                        <span className="dr-live-dot" aria-hidden="true" />{online ? "En línea" : "Offline"}
                    </span>
                </div>
                {!soundOn && <button type="button" className="dr-line" onClick={() => { unlockAudio(); window.setTimeout(() => { playChime("listo"); setSoundOn(audioReady()); }, 60); }}>Activar sonido de avisos</button>}
            </header>

            {error && <p className="dr-notice" role="alert">{error}</p>}
            {ok && <p className="dr-ok" role="status">{ok}</p>}
            {route.length > 0 && track.denied && <p className="dr-notice" role="alert">La ubicación está bloqueada: actívala en los permisos del navegador.</p>}

            {/* Pestañas: Todos · Por aceptar · Por entregar · Fallidos */}
            <nav className="dr-tabs" aria-label="Ver">
                {([
                    ["deliver", "Por entregar", toPick.length + route.length],
                    ["accept", "Por aceptar", assigned.length],
                    ["done", "Entregados", deliveredToday.length],
                    ["failed", "Fallidos", missed.length + failedToday.length],
                ] as [Tab, string, number][]).map(([id, label, n]) => (
                    <button key={id} type="button" aria-pressed={tab === id} className={`dr-tab ${tab === id ? "dr-tab--on" : ""} ${id === "accept" && n > 0 ? "dr-tab--alert" : ""}`} onClick={() => pickTab(id)}>
                        {label}{n > 0 && <span className="dr-tab-n">{n}</span>}
                    </button>
                ))}
            </nav>

            {show("accept") && assigned.length > 0 && <Assigned jobs={assigned} me={me} onDone={done} onError={fail} />}

            {show("deliver") && route.length > 0 && (
                <section className="dr-block" aria-label="En reparto">
                    <div className="dr-block-head">
                        <h2 className="dr-label"><span>{String(route.length).padStart(2, "0")}</span> / En reparto</h2>
                        {route.length > 1 && (
                            <div className="dr-sort" role="radiogroup" aria-label="Ordenar">
                                <button type="button" role="radio" aria-checked={sort === "near"} className={`dr-sort-opt ${sort === "near" ? "dr-sort-opt--on" : ""}`} onClick={() => pickSort("near")}>Más cerca</button>
                                <button type="button" role="radio" aria-checked={sort === "ready"} className={`dr-sort-opt ${sort === "ready" ? "dr-sort-opt--on" : ""}`} onClick={() => pickSort("ready")}>Listo antes</button>
                            </div>
                        )}
                    </div>
                    <ol className="dr-jobs">
                        {route.map((j, i) => (
                            <li key={j.id} className={`dr-card ${i === 0 ? "dr-card--next" : ""}`}>
                                <CardHead j={j} tz={tz} dist={distOf(j)} onMenu={() => setOpen({ kind: "menu", job: j })} />
                                {j.pinLocked
                                    ? <p className="dr-notice">PIN bloqueado: llama al local para que autoricen la entrega.</p>
                                    : <button type="button" className="dr-line dr-line--main dr-line--big" onClick={() => setOpen({ kind: "deliver", job: j })}>Entregar</button>}
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {show("failed") && missed.length > 0 && (
                <section className="dr-block dr-block--alert" aria-label="Sin entregar">
                    <h2 className="dr-label"><span>{String(missed.length).padStart(2, "0")}</span> / Sin entregar · no había nadie</h2>
                    <ol className="dr-jobs">
                        {missed.map((j) => (
                            <li key={j.id} className="dr-card">
                                <CardHead j={j} tz={tz} dist={distOf(j)} onMenu={() => setOpen({ kind: "menu", job: j })} />
                                <p className="dr-meta">{j.visits} {j.visits === 1 ? "visita" : "visitas"}{j.absentAt ? ` · la última a las ${hhmm(j.absentAt, tz)}` : ""}{j.photos ? ` · ${j.photos} ${j.photos === 1 ? "foto" : "fotos"}` : ""}</p>
                                <div className="dr-row">
                                    <RetryButton j={j} onDone={done} onError={fail} />
                                    <button type="button" className="dr-line" onClick={() => setOpen({ kind: "return", job: j })}>Dejar en el local</button>
                                </div>
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {show("deliver") && toPick.length > 0 && (
                <section className="dr-block" aria-label="Para retirar">
                    <h2 className="dr-label"><span>{String(toPick.length).padStart(2, "0")}</span> / Para retirar del local</h2>
                    <ol className="dr-jobs">
                        {toPick.map((j) => (
                            <li key={j.id} className="dr-card">
                                <CardHead j={j} tz={tz} dist={null} onMenu={() => setOpen({ kind: "menu", job: j })} />
                                <Pickup j={j} checklist={f.checklist} onDone={done} onError={fail} />
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {tab === "accept" && !assigned.length && <p className="dr-text">No tienes pedidos esperando que los aceptes.</p>}
            {tab === "deliver" && !toPick.length && !route.length && (
                <p className="dr-text">{me.state.status === "available" ? "No tienes pedidos por entregar. Cuando te asignen uno suena un aviso y aparece en Por aceptar." : "Ponte disponible para que te puedan asignar pedidos."}</p>
            )}
            {tab === "done" && (
                deliveredToday.length ? (
                    <section className="dr-block" aria-label="Entregados hoy">
                        <h2 className="dr-label"><span>{String(deliveredToday.length).padStart(2, "0")}</span> / Entregados hoy</h2>
                        <ul className="dr-today">
                            {deliveredToday.map((t, i) => <li key={i}><span className="dr-code">#{t.code}</span><span>{t.status === "pickup" ? "Lo retira en el local" : `Entregado${t.place ? ` · ${PLACE_SHORT[t.place] ?? t.place}` : ""}`}</span><span className="dr-dim">{hhmm(t.at, tz)}</span></li>)}
                        </ul>
                    </section>
                ) : <p className="dr-text">Hoy todavía no entregaste pedidos.</p>
            )}

            {/* Fallidos de hoy que ya no son suyos (los dejó en el local o se cerraron) */}
            {tab === "failed" && failedToday.length > 0 && (
                <section className="dr-block" aria-label="Fallidos de hoy">
                    <h2 className="dr-label"><span>{String(failedToday.length).padStart(2, "0")}</span> / Hoy, ya no son tuyos</h2>
                    <ul className="dr-today">
                        {failedToday.map((t, i) => <li key={i}><span className="dr-code">#{t.code}</span><span>{TODAY[t.status] ?? t.status}</span><span className="dr-dim">{hhmm(t.at, tz)}</span></li>)}
                    </ul>
                </section>
            )}
            {tab === "failed" && !missed.length && !failedToday.length && <p className="dr-text">Hoy no tienes pedidos sin entregar.</p>}

            <footer className="dr-foot">
                {f.emergency && <Emergency onDone={done} onError={fail} />}
                <button type="button" className="dr-line" onClick={handleLogout}>Cerrar sesión</button>
            </footer>

            {open && (
                <JobSheet open={open} tz={tz} canDefer={f.route && open.job.status === "on_route" && route.length > 1}
                    lastPoint={() => track.last.current} onSwitch={(kind) => setOpen({ kind, job: open.job })}
                    onClose={() => setOpen(null)} onDone={done} onError={fail} />
            )}
        </main>
    );
}

// ─── Turno ────────────────────────────────────────────────────────────────────
function Shift({ status, onDone, onError }: { status: Me["state"]["status"]; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [busy, setBusy] = useState(false);
    const set = async (s: Me["state"]["status"]) => {
        if (s === status) return;
        setBusy(true);
        try { await http.post("/driver/shift", { status: s }); onDone(s === "available" ? "Estás disponible." : s === "paused" ? "En pausa: no te asignan pedidos nuevos." : "Saliste del turno."); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    const opts: { id: Me["state"]["status"]; label: string }[] = [{ id: "available", label: "Disponible" }, { id: "paused", label: "Pausa" }, { id: "off", label: "Fuera" }];
    return (
        <div className="dr-shift" role="radiogroup" aria-label="Turno">
            {opts.map((o) => <button key={o.id} type="button" role="radio" aria-checked={o.id === status} disabled={busy} className={`dr-opt ${o.id === status ? "dr-opt--on" : ""}`} onClick={() => set(o.id)}>{o.label}</button>)}
        </div>
    );
}

// ─── Tarjeta: código, nombre, dirección y menú ────────────────────────────────
function CardHead({ j, dist, onMenu }: { j: Job; tz: string; dist: string | null; onMenu: () => void }) {
    return (
        <div className="dr-card-head">
            <div className="dr-card-txt">
                <p className="dr-code">#{j.code}{j.attempt > 0 ? ` · intento ${j.attempt + 1}` : ""}{j.deferredAt ? " · al final" : ""}{dist ? <span className="dr-dist"> · {dist}</span> : null}</p>
                <p className="dr-name">{j.customerName || "Cliente"}</p>
                <p className="dr-address">{addressText(j)}</p>
            </div>
            <button type="button" className="dr-burger" aria-label={`Opciones del pedido ${j.code}`} onClick={onMenu}><span /><span /><span /></button>
        </div>
    );
}
function Lines({ j }: { j: Job }) {
    return (
        <ul className="dr-lines">
            {j.lines.map((l, i) => <li key={i}><span className="dr-qty">{l.qty}×</span><span>{l.name}{l.options.length ? <span className="dr-dim"> · {l.options.join(", ")}</span> : null}</span></li>)}
        </ul>
    );
}

// ─── Asignados: se aceptan juntos, en el local y con la clave ────────────────
function Assigned({ jobs, me, onDone, onError }: { jobs: Job[]; me: Me; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [pick, setPick] = useState<string[]>(() => jobs.map((j) => j.id));
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    useEffect(() => { setPick((p) => { const ids = jobs.map((j) => j.id); const keep = p.filter((x) => ids.includes(x)); return [...keep, ...ids.filter((x) => !p.includes(x) && !keep.includes(x))]; }); }, [jobs]);
    const accept = async () => {
        if (!pick.length) return setErr("Elige al menos un pedido.");
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        const point = me.settings.acceptRadiusM > 0 ? await getPoint() : null;
        if (me.settings.acceptRadiusM > 0 && !point) { setBusy(false); return setErr("No pudimos leer tu ubicación. Activa el GPS: hay que aceptar en el local."); }
        try { const { data } = await http.post<{ accepted: number }>("/driver/accept", { ids: pick, pin: p, ...(point ? { point } : {}) }); onDone(data.accepted ? `Aceptaste ${data.accepted} ${data.accepted === 1 ? "pedido" : "pedidos"}. Retíralos del local.` : "Esos pedidos ya no estaban asignados a ti."); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    // Un solo bloque: los pedidos en filas cortas y abajo la clave con "Aceptar"
    return (
        <section className="dr-accept" aria-label="Por aceptar">
            <ul className="dr-acc-list">
                {jobs.map((j) => (
                    <li key={j.id}>
                        <label className={`dr-acc-row ${pick.includes(j.id) ? "dr-acc-row--on" : ""}`}>
                            <input type="checkbox" checked={pick.includes(j.id)} onChange={() => setPick((p) => (p.includes(j.id) ? p.filter((x) => x !== j.id) : [...p, j.id]))} />
                            <span className="dr-mark" aria-hidden="true" />
                            <span className="dr-acc-txt"><b>#{j.code}</b> {j.customerName || "Cliente"}<span className="dr-dim"> · {j.address?.street ?? ""}</span></span>
                        </label>
                    </li>
                ))}
            </ul>
            {err && <p className="dr-notice" role="alert">{err}</p>}
            <div className="dr-row">
                <PinInput id="dr-accept-pin" label="Tu clave" value={pin} onChange={setPin} max={6} />
                <button type="button" className="dr-line dr-line--main" disabled={busy || !pick.length} onClick={accept}>{busy ? "Aceptando…" : pick.length > 1 ? `Aceptar ${pick.length}` : "Aceptar"}</button>
            </div>
            <p className="dr-meta">{me.settings.acceptRadiusM > 0 ? "En el local, con tu clave" : "Con tu clave"} · hasta {me.settings.maxActive} a la vez</p>
        </section>
    );
}

// ─── Retirado del local ───────────────────────────────────────────────────────
function Pickup({ j, checklist, onDone, onError }: { j: Job; checklist: boolean; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [checked, setChecked] = useState<number[]>([]);
    const [busy, setBusy] = useState(false);
    const all = !checklist || checked.length === j.lines.length;
    const go = async () => {
        setBusy(true);
        try { await http.post(`/driver/deliveries/${j.id}/pickup`, checklist ? { checklistOk: all } : {}); onDone(`#${j.code} en reparto. El cliente ya sabe que vas en camino.`); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <>
            {checklist && (
                <fieldset className="dr-list">
                    <legend className="dr-label">Revisa lo que llevas</legend>
                    {j.lines.map((l, i) => (
                        <label key={i} className={`dr-check dr-check--row ${checked.includes(i) ? "dr-check--on" : ""}`}>
                            <input type="checkbox" checked={checked.includes(i)} onChange={() => setChecked((c) => (c.includes(i) ? c.filter((x) => x !== i) : [...c, i]))} />
                            <span className="dr-mark" aria-hidden="true" />
                            <span><span className="dr-qty">{l.qty}×</span> {l.name}{l.options.length ? <span className="dr-dim"> · {l.options.join(", ")}</span> : null}</span>
                        </label>
                    ))}
                </fieldset>
            )}
            <button type="button" className="dr-line dr-line--main dr-line--big" disabled={busy || !all} onClick={go}>{busy ? "Un momento…" : "Retirado del local"}</button>
        </>
    );
}

// ─── Hoja de cada pedido: menú, entregar, no hay nadie, incidencia, ver pedido ─
function JobSheet({ open, tz, canDefer, lastPoint, onSwitch, onClose, onDone, onError }: {
    open: NonNullable<Open>; tz: string; canDefer: boolean; lastPoint: () => Point | null;
    onSwitch: (k: NonNullable<Open>["kind"]) => void; onClose: () => void; onDone: (m: string) => void; onError: (e: unknown) => void;
}) {
    const j = open.job;
    const [phone, setPhone] = useState<string | null>(null);
    const ref = useRef<HTMLDivElement>(null);
    // Se enfoca UNA vez al abrir. Antes este efecto dependía de onClose (una función nueva en cada
    // render) y, con la pantalla actualizándose cada pocos segundos, le robaba el foco al campo del
    // PIN y cerraba el teclado.
    const closeRef = useRef(onClose);
    closeRef.current = onClose;
    useEffect(() => {
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        ref.current?.focus({ preventScroll: true });
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") closeRef.current(); };
        window.addEventListener("keydown", onKey);
        return () => { document.body.style.overflow = prev; window.removeEventListener("keydown", onKey); };
    }, []);
    const call = async () => {
        try {
            const { data } = await http.post<{ phone: string }>(`/driver/deliveries/${j.id}/phone`, {});
            setPhone(data.phone);
            if (data.phone) window.location.href = `tel:${data.phone.replace(/[^\d+]/g, "")}`;
        } catch (e) { onError(e); }
    };
    const defer = async () => { try { await http.post(`/driver/deliveries/${j.id}/defer`, {}); onDone(`#${j.code} queda para el final.`); } catch (e) { onError(e); } };
    const onRoute = j.status === "on_route";
    const title = { menu: "Opciones", deliver: "Entregar", absent: "No hay nadie", incident: "Incidencia", lines: "Pedido", evidence: "Agregar foto", return: "Dejar en el local" }[open.kind];
    const missed = j.status === "absent";
    return (
        <div className="dr-sheet-wrap" role="presentation" onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={ref} className="dr-sheet" role="dialog" aria-modal="true" aria-label={`${title} · pedido ${j.code}`} tabIndex={-1}>
                <span className="dr-sheet-grip" aria-hidden="true" />
                <header className="dr-sheet-head">
                    <div>
                        <p className="dr-code">#{j.code} · {title}</p>
                        <p className="dr-sheet-name">{j.customerName || "Cliente"}</p>
                        <p className="dr-meta">{addressText(j)}</p>
                    </div>
                    <button type="button" className="dr-line" onClick={onClose}>Cerrar</button>
                </header>
                {j.address?.notes && <p className="dr-warn">“{j.address.notes}”</p>}

                {open.kind === "menu" && (
                    <ul className="dr-menu">
                        <li><a className="dr-menu-row" href={navUrl(j)} target="_blank" rel="noopener noreferrer">Navegar<span aria-hidden="true">↗</span></a></li>
                        <li><button type="button" className="dr-menu-row" onClick={call}>Llamar al cliente{phone ? <span className="dr-dim">{phone}</span> : null}</button></li>
                        <li><button type="button" className="dr-menu-row" onClick={() => onSwitch("lines")}>Ver pedido<span className="dr-dim">{j.lines.reduce((n, l) => n + l.qty, 0)} productos</span></button></li>
                        {canDefer && !j.deferredAt && <li><button type="button" className="dr-menu-row" onClick={defer}>Dejar para el final</button></li>}
                        {missed && <li><RetryButton j={j} row onDone={onDone} onError={onError} /></li>}
                        {onRoute && <li><button type="button" className="dr-menu-row" onClick={() => onSwitch("absent")}>No hay nadie</button></li>}
                        {(onRoute || missed) && <li><button type="button" className="dr-menu-row" onClick={() => onSwitch("evidence")}>Agregar foto<span className="dr-dim">{j.photos ? `${j.photos} ${j.photos === 1 ? "foto" : "fotos"}` : "respaldo"}</span></button></li>}
                        {(onRoute || missed) && <li><button type="button" className="dr-menu-row" onClick={() => onSwitch("incident")}>Incidencia</button></li>}
                        {(onRoute || missed) && <li><button type="button" className="dr-menu-row" onClick={() => onSwitch("return")}>Dejar en el local<span className="dr-dim">te desliga del pedido</span></button></li>}
                    </ul>
                )}
                {open.kind === "lines" && (
                    <>
                        <Lines j={j} />
                        {j.notes && <p className="dr-warn">Nota del pedido: “{j.notes}”</p>}
                        <p className="dr-meta">{j.times.pickedUpAt ? `Salió a las ${hhmm(j.times.pickedUpAt, tz)}` : ""}</p>
                        <button type="button" className="dr-line" onClick={() => onSwitch("menu")}>Volver</button>
                    </>
                )}
                {open.kind === "deliver" && <DeliverForm j={j} lastPoint={lastPoint} onCancel={onClose} onDone={onDone} onError={onError} />}
                {open.kind === "absent" && <AbsentForm j={j} lastPoint={lastPoint} onCancel={() => onSwitch("menu")} onDone={onDone} onError={onError} />}
                {open.kind === "incident" && <IncidentForm j={j} lastPoint={lastPoint} onCancel={() => onSwitch("menu")} onDone={onDone} onError={onError} />}
                {open.kind === "evidence" && <EvidenceForm j={j} lastPoint={lastPoint} onCancel={() => onSwitch("menu")} onDone={onDone} onError={onError} />}
                {open.kind === "return" && <ReturnForm j={j} onCancel={() => onSwitch("menu")} onDone={onDone} onError={onError} />}
            </div>
        </div>
    );
}

// type="text" a propósito: con type="password" iOS ofrece "Usar contraseña segura" y el llavero,
// y el teclado se cierra. La clave del repartidor se tapa con -webkit-text-security; el PIN del
// cliente queda visible para que vea lo que tipea.
function PinInput({ id, label, value, onChange, max, mask = true }: { id: string; label: string; value: string; onChange: (v: string) => void; max: number; mask?: boolean }) {
    return (
        <label className="dr-field dr-field--pin" htmlFor={id}><span>{label}</span>
            <input id={id} name={`${id}-${max}`} type="text" inputMode="numeric" pattern="[0-9]*" autoComplete="off" autoCorrect="off" autoCapitalize="off" spellCheck={false}
                data-1p-ignore="" data-lpignore="true" data-form-type="other" enterKeyHint="done"
                className={mask ? "dr-masked" : undefined} maxLength={max} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, max))} />
        </label>
    );
}
function PhotoInput({ file, onFile, required }: { file: File | null; onFile: (f: File | null) => void; required: boolean }) {
    const [url, setUrl] = useState<string | null>(null);
    useEffect(() => { if (!file) { setUrl(null); return; } const u = URL.createObjectURL(file); setUrl(u); return () => URL.revokeObjectURL(u); }, [file]);
    return (
        <div className="dr-photo">
            <label className="dr-line">
                {file ? "Cambiar foto" : required ? "Sacar foto del pedido" : "Agregar foto (opcional)"}
                <input type="file" accept="image/jpeg,image/png,image/webp" capture="environment" onChange={(e) => onFile(e.target.files?.[0] ?? null)} />
            </label>
            {url && <img src={url} alt="Foto que se va a enviar" />}
        </div>
    );
}

function DeliverForm({ j, lastPoint, onCancel, onDone, onError }: { j: Job; lastPoint: () => Point | null; onCancel: () => void; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [place, setPlace] = useState<Place>("hand");
    const [pin, setPin] = useState("");
    const [who, setWho] = useState("");
    const [note, setNote] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const needPhoto = place !== "hand";
    const send = async () => {
        if (!/^\d{4}$/.test(pin)) return setErr("Escribe los 4 dígitos del PIN que te dice el cliente.");
        if (place === "other" && who.trim().length < 2) return setErr("Escribe quién lo recibió.");
        if (needPhoto && !file) return setErr("Saca una foto del pedido entregado.");
        setBusy(true); setErr("");
        try {
            const photoId = file && needPhoto ? await uploadPhoto(j.id, file) : undefined;
            const point = lastPoint() ?? (await getPoint(6000));
            const p = pin; setPin("");
            await http.post(`/driver/deliveries/${j.id}/deliver`, { pin: p, place, receiverName: place === "other" ? who.trim() : "", note: note.trim(), ...(photoId ? { photoId } : {}), ...(point ? { point } : {}) });
            onDone(`#${j.code} entregado.`);
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="dr-form">
            <fieldset className="dr-list">
                <legend className="dr-label">¿Dónde lo dejas?</legend>
                {PLACES.map((p) => (
                    <label key={p.id} className={`dr-check dr-check--row ${place === p.id ? "dr-check--on" : ""}`}>
                        <input type="radio" name={`dr-place-${j.id}`} checked={place === p.id} onChange={() => setPlace(p.id)} />
                        <span className="dr-mark" aria-hidden="true" /><span>{p.label} <span className="dr-dim">· {p.hint}</span></span>
                    </label>
                ))}
            </fieldset>
            {place === "other" && <label className="dr-field"><span>Quién lo recibió</span><input maxLength={80} value={who} onChange={(e) => setWho(e.target.value)} autoComplete="off" /></label>}
            {needPhoto && <PhotoInput file={file} onFile={setFile} required />}
            <label className="dr-field"><span>Nota (opcional)</span><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <p className="dr-meta">Siempre con el PIN: el cliente te lo dice en persona o por teléfono. Tienes {j.pinLeft} intentos.</p>
            {err && <p className="dr-notice" role="alert">{err}</p>}
            <div className="dr-row">
                <PinInput id={`dr-pin-${j.id}`} label="PIN del cliente" value={pin} onChange={setPin} max={4} mask={false} />
                <button type="button" className="dr-line dr-line--main" disabled={busy} onClick={send}>{busy ? "Enviando…" : "Confirmar entrega"}</button>
                <button type="button" className="dr-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

function AbsentForm({ j, lastPoint, onCancel, onDone, onError }: { j: Job; lastPoint: () => Point | null; onCancel: () => void; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [note, setNote] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const send = async () => {
        setBusy(true);
        try {
            const photoId = file ? await uploadPhoto(j.id, file) : undefined;
            const point = lastPoint() ?? (await getPoint(6000));
            await http.post(`/driver/deliveries/${j.id}/absent`, { note: note.trim(), ...(photoId ? { photoId } : {}), ...(point ? { point } : {}) });
            onDone(`#${j.code}: visita registrada y cliente avisado. Lo tienes en "Sin entregar".`);
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="dr-form">
            <p className="dr-text">Antes, llama al cliente. Si no atiende, marca que no había nadie: queda la visita con la hora y tu foto, y al cliente le llega un email. El pedido sigue siendo tuyo: puedes volver a intentar o, si no hay forma, dejarlo en el local.</p>
            <label className="dr-field"><span>Qué pasó (opcional)</span><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Toqué el timbre dos veces" /></label>
            <PhotoInput file={file} onFile={setFile} required={false} />
            <div className="dr-row">
                <button type="button" className="dr-line dr-line--danger" disabled={busy} onClick={send}>{busy ? "Enviando…" : "No había nadie"}</button>
                <button type="button" className="dr-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

function IncidentForm({ j, lastPoint, onCancel, onDone, onError }: { j: Job; lastPoint: () => Point | null; onCancel: () => void; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [kind, setKind] = useState<Incident | "">("");
    const [note, setNote] = useState("");
    const [file, setFile] = useState<File | null>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const send = async () => {
        if (!kind) return setErr("Elige qué pasó.");
        if (kind === "otro" && note.trim().length < 3) return setErr("Cuenta qué pasó.");
        setBusy(true); setErr("");
        try {
            const photoId = file ? await uploadPhoto(j.id, file) : undefined;
            const point = lastPoint();
            await http.post(`/driver/deliveries/${j.id}/incident`, { kind, note: note.trim(), ...(photoId ? { photoId } : {}), ...(point ? { point } : {}) });
            onDone("Avisamos al local.");
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="dr-form">
            <fieldset className="dr-list">
                <legend className="dr-label">Incidencia</legend>
                {INCIDENTS.map((k) => (
                    <label key={k.id} className={`dr-check dr-check--row ${kind === k.id ? "dr-check--on" : ""}`}>
                        <input type="radio" name={`dr-inc-${j.id}`} checked={kind === k.id} onChange={() => setKind(k.id)} />
                        <span className="dr-mark" aria-hidden="true" /><span>{k.label}</span>
                    </label>
                ))}
            </fieldset>
            <label className="dr-field"><span>{kind === "otro" ? "Qué pasó" : "Detalle (opcional)"}</span><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            <PhotoInput file={file} onFile={setFile} required={false} />
            {err && <p className="dr-notice" role="alert">{err}</p>}
            <div className="dr-row">
                <button type="button" className="dr-line dr-line--main" disabled={busy} onClick={send}>{busy ? "Enviando…" : "Avisar al local"}</button>
                <button type="button" className="dr-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

// Emergencia: dos toques (se arma y se confirma) para no mandarla sin querer
function Emergency({ onDone, onError }: { onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [armed, setArmed] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => { if (!armed) return; const t = window.setTimeout(() => setArmed(false), 5000); return () => window.clearTimeout(t); }, [armed]);
    const send = async () => {
        setBusy(true);
        try { const point = await getPoint(6000); await http.post("/driver/emergency", point ? { point } : {}); setArmed(false); onDone("Aviso de emergencia enviado al local con tu ubicación. Si corre peligro tu vida, llama al 112."); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <section className="dr-block dr-emergency" aria-label="Emergencia">
            <button type="button" className="dr-line dr-line--danger" disabled={busy} onClick={() => (armed ? send() : setArmed(true))}>{armed ? "Toca otra vez para avisar al local" : "Emergencia"}</button>
            <p className="dr-meta">Avisa al encargado con tu ubicación. No reemplaza al 112.</p>
        </section>
    );
}

// ─── Sin entregar: volver a intentar, foto de respaldo y dejar en el local ────
function RetryButton({ j, row, onDone, onError }: { j: Job; row?: boolean; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [busy, setBusy] = useState(false);
    const go = async () => {
        setBusy(true);
        try { await http.post(`/driver/deliveries/${j.id}/retry`, {}); onDone(`#${j.code} otra vez en reparto (intento ${j.attempt + 2}).`); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return <button type="button" className={row ? "dr-menu-row" : "dr-line dr-line--main dr-line--big"} disabled={busy} onClick={go}>{busy ? "Un momento…" : "Volver a intentar"}</button>;
}

function EvidenceForm({ j, lastPoint, onCancel, onDone, onError }: { j: Job; lastPoint: () => Point | null; onCancel: () => void; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [file, setFile] = useState<File | null>(null);
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const send = async () => {
        if (!file) return setErr("Saca la foto.");
        setBusy(true); setErr("");
        try {
            const photoId = await uploadPhoto(j.id, file);
            const point = lastPoint();
            await http.post(`/driver/deliveries/${j.id}/evidence`, { photoId, note: note.trim(), ...(point ? { point } : {}) });
            onDone("Foto guardada. La ven el cliente y el local.");
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="dr-form">
            <p className="dr-text">Sirve de respaldo: la puerta, el timbre, el portero, el pedido. La ven el cliente y el local, y se borra a los 15 días.</p>
            <PhotoInput file={file} onFile={setFile} required />
            <label className="dr-field"><span>Qué muestra (opcional)</span><input maxLength={80} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Timbre sin nombre" /></label>
            {err && <p className="dr-notice" role="alert">{err}</p>}
            <div className="dr-row">
                <button type="button" className="dr-line dr-line--main" disabled={busy} onClick={send}>{busy ? "Subiendo…" : "Guardar foto"}</button>
                <button type="button" className="dr-line" disabled={busy} onClick={onCancel}>Volver</button>
            </div>
        </div>
    );
}

function ReturnForm({ j, onCancel, onDone, onError }: { j: Job; onCancel: () => void; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [pin, setPin] = useState("");
    const [note, setNote] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const send = async () => {
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        const point = await getPoint(8000);
        try {
            await http.post(`/driver/deliveries/${j.id}/return`, { pin: p, note: note.trim(), ...(point ? { point } : {}) });
            onDone(`#${j.code} quedó en el local. Ya no es tu responsabilidad: decide la caja.`);
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="dr-form">
            <p className="dr-text">Úsalo cuando ya no hubo forma de encontrar al cliente. Se hace en el local, con tu clave: el pedido queda a cargo de la caja y deja de ser tu responsabilidad.</p>
            <label className="dr-field"><span>Qué pasó (opcional)</span><input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Dos visitas, no atiende el teléfono" /></label>
            {err && <p className="dr-notice" role="alert">{err}</p>}
            <div className="dr-row">
                <PinInput id={`dr-ret-${j.id}`} label="Tu clave" value={pin} onChange={setPin} max={6} />
                <button type="button" className="dr-line dr-line--danger" disabled={busy} onClick={send}>{busy ? "Un momento…" : "Lo dejo en el local"}</button>
                <button type="button" className="dr-line" disabled={busy} onClick={onCancel}>Volver</button>
            </div>
        </div>
    );
}