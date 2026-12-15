import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import axios from "axios";
import { UseTheme } from "../contexts/ThemeContext";
import { UseSession } from "../contexts/SessionContext";
import { audioReady, playChime, unlockAudio } from "../local/chime";
import "./driver.css";

// ─────────────────────────────────────────────────────────────────────────────
// Perfil del repartidor (ruta /reparto, rol "repartidor"). Pensado para el móvil
// en el soporte del vehículo: botones grandes, una sola columna, sin cajas.
//
//   Turno       disponible / pausa / fuera (el encargado solo asigna a "disponible")
//   Asignados   lo que le asignó el encargado: los acepta en el local con su clave
//   Para salir  "Retirado del local" (con checklist de bultos si el dueño lo activó)
//   En reparto  navegar, llamar al cliente, entregar con el PIN del cliente
//               (puerta, recepción u otra persona: con foto), "no hay nadie",
//               dejar para el final, incidencias, emergencia
//
// Ubicación: mientras haya un reparto en curso manda su posición cada 7 s.
// En el navegador eso solo funciona con la pantalla encendida: se pide Wake Lock
// para que no se apague, la posición se reenvía al volver la conexión y se
// muestra hace cuánto salió la última. En segundo plano real hace falta la app.
//
// Nada de esto decide nada: el back valida local, dueño del pedido, PIN e intentos.
// TODO (Angus): pasar los textos a UseLanguage() en los 4 idiomas.
// ─────────────────────────────────────────────────────────────────────────────
const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const http = axios.create({ baseURL: API, withCredentials: true, timeout: 20000 });

type Status = "assigned" | "accepted" | "on_route";
type Place = "hand" | "reception" | "door" | "other";
type Incident = "no_responde" | "direccion" | "danado" | "otro";
interface Line { qty: number; name: string; kind: "item" | "set"; options: string[] }
interface Job {
    id: string; code: string; status: Status; sequence: number; attempt: number; pinLocked: boolean; pinLeft: number;
    times: { assignedAt?: string; acceptedAt?: string; pickedUpAt?: string }; checklistOk: boolean;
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
const TODAY: Record<string, string> = { delivered: "Entregado", absent: "No había nadie", pickup: "Lo retira en el local", failed: "No entregado" };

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

// ═════════════════════════════════════════════════════════════════════════════
//  Seguimiento: posición cada 7 s mientras haya un reparto en curso
// ═════════════════════════════════════════════════════════════════════════════
function useTracking(active: boolean) {
    const last = useRef<Point | null>(null);
    const [sentAt, setSentAt] = useState<number | null>(null);
    const [problem, setProblem] = useState<"" | "denied" | "offline" | "unavailable">("");
    const [awake, setAwake] = useState(false);

    useEffect(() => {
        if (!active) { setProblem(""); return; }
        if (!("geolocation" in navigator)) { setProblem("unavailable"); return; }
        let stop = false;
        let lock: { release: () => Promise<void> } | null = null;
        const watch = navigator.geolocation.watchPosition(
            (p) => { last.current = { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.min(100000, Math.round(p.coords.accuracy)) }; setProblem((x) => (x === "denied" || x === "unavailable" ? "" : x)); },
            (e) => setProblem(e.code === e.PERMISSION_DENIED ? "denied" : "unavailable"),
            { enableHighAccuracy: true, maximumAge: 5000, timeout: 20000 }
        );
        // Si el móvil corta la red, la última posición queda guardada y sale apenas vuelve
        const send = async () => {
            if (stop || !last.current) return;
            if (!navigator.onLine) { setProblem("offline"); return; }
            try { await http.post("/driver/location", { point: last.current }, { timeout: 8000 }); setSentAt(Date.now()); setProblem((x) => (x === "offline" ? "" : x)); }
            catch (e) { const r = readErr(e); if (r.code === "OFFLINE" || r.code === "TIMEOUT") setProblem("offline"); }
        };
        const timer = window.setInterval(send, SEND_MS);
        // Pantalla encendida (Wake Lock): si el sistema la apaga, el navegador deja de dar la posición
        const keepAwake = async () => {
            try {
                const wl = (navigator as Navigator & { wakeLock?: { request: (t: "screen") => Promise<{ release: () => Promise<void>; addEventListener: (t: "release", f: () => void) => void }> } }).wakeLock;
                if (!wl || document.visibilityState !== "visible") return;
                const l = await wl.request("screen");
                lock = l; setAwake(true);
                l.addEventListener("release", () => setAwake(false));
            } catch { setAwake(false); }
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
    return { sentAt, problem, awake, last };
}

// ═════════════════════════════════════════════════════════════════════════════
//  Pantalla
// ═════════════════════════════════════════════════════════════════════════════
export default function Driver() {
    const { theme } = UseTheme();
    const { handleLogout } = UseSession();
    const [me, setMe] = useState<Me | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());
    const [soundOn, setSoundOn] = useState(audioReady);
    const known = useRef<Set<string> | null>(null);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<Me>("/driver/me");
            // Pedido nuevo asignado: sonido y vibración
            const assigned = data.deliveries.filter((d) => d.status === "assigned").map((d) => d.id);
            if (known.current && assigned.some((id) => !known.current!.has(id))) { playChime("listo"); navigator.vibrate?.([200, 100, 200]); }
            known.current = new Set(assigned);
            setMe(data); setError(null);
        } catch (e) { setError(message(readErr(e))); }
    }, []);
    useEffect(() => { load(); const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS); return () => window.clearInterval(id); }, [load]);
    useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);

    const onRoute = !!me?.deliveries.some((d) => d.status === "on_route");
    const track = useTracking(onRoute && !!me && (me.settings.features.tracking || me.settings.features.nearNotice || !!me.settings.features.liveMap));

    const done = (m: string) => { setOk(m); setError(null); load(); window.setTimeout(() => setOk(null), 6000); };
    const fail = (e: unknown) => { const r = readErr(e); setError(message(r)); if (r.code === "DELIVERY_CHANGED") load(); };

    const root = `dr theme-${theme === "light" ? "light" : "dark"}`;
    if (!me) return <main className={root}><p className="dr-meta">{error ?? "Cargando…"}</p></main>;

    const tz = me.branch.timezone;
    const f = me.settings.features;
    const assigned = me.deliveries.filter((d) => d.status === "assigned");
    const toPick = me.deliveries.filter((d) => d.status === "accepted");
    const route = me.deliveries.filter((d) => d.status === "on_route");
    const ago = track.sentAt ? Math.round((now - track.sentAt) / 1000) : null;

    return (
        <main className={root}>
            <header className="dr-head">
                <p className="dr-kicker"><span>{me.branch.name}</span> · {me.driver.name}</p>
                <h1 className="dr-title">{route.length ? "En reparto" : toPick.length ? "Para salir" : assigned.length ? "Te asignaron pedidos" : me.state.status === "available" ? "Esperando pedidos" : "Fuera de turno"}</h1>
                <Shift status={me.state.status} onDone={done} onError={fail} />
                {!soundOn && <button type="button" className="dr-line" onClick={() => { unlockAudio(); window.setTimeout(() => { playChime("listo"); setSoundOn(audioReady()); }, 60); }}>Activar sonido de avisos</button>}
            </header>

            {error && <p className="dr-notice" role="alert">{error}</p>}
            {ok && <p className="dr-ok" role="status">{ok}</p>}

            {/* Estado del seguimiento: el repartidor sabe si el cliente lo está viendo */}
            {route.length > 0 && (f.tracking || f.nearNotice || f.liveMap) && (
                <p className={`dr-track ${track.problem ? "dr-track--bad" : ""}`} role="status">
                    {track.problem === "denied" ? "La ubicación está bloqueada: actívala en los permisos del navegador."
                        : track.problem === "offline" ? "Sin conexión: tu posición se envía apenas vuelva la red."
                        : track.problem === "unavailable" ? "El móvil no da la ubicación. Revisa el GPS."
                        : ago === null ? "Buscando tu ubicación…" : `Ubicación enviada hace ${ago} s`}
                    <span>{track.awake ? "Pantalla siempre encendida" : "Deja esta pantalla abierta y encendida mientras repartes"}</span>
                </p>
            )}

            {assigned.length > 0 && <Assigned jobs={assigned} me={me} onDone={done} onError={fail} />}

            {toPick.length > 0 && (
                <section className="dr-block" aria-label="Para salir">
                    <h2 className="dr-label"><span>{String(toPick.length).padStart(2, "0")}</span> / Para retirar del local</h2>
                    <ol className="dr-jobs">
                        {toPick.map((j) => (
                            <li key={j.id} className="dr-job">
                                <JobHead j={j} tz={tz} />
                                <Pickup j={j} checklist={f.checklist} onDone={done} onError={fail} />
                            </li>
                        ))}
                    </ol>
                </section>
            )}

            {route.length > 0 && (
                <section className="dr-block" aria-label="En reparto">
                    <h2 className="dr-label"><span>{String(route.length).padStart(2, "0")}</span> / En reparto{f.route && route.length > 1 ? " · en orden" : ""}</h2>
                    <ol className="dr-jobs">
                        {route.map((j, i) => <li key={j.id} className="dr-job"><OnRoute j={j} tz={tz} first={i === 0} canDefer={f.route && route.length > 1} lastPoint={() => track.last.current} onDone={done} onError={fail} /></li>)}
                    </ol>
                </section>
            )}

            {!me.deliveries.length && (
                <p className="dr-text">{me.state.status === "available" ? "Cuando el encargado te asigne un pedido suena un aviso y aparece acá. Lo aceptas en el local con tu clave." : "Ponte disponible para que el encargado te pueda asignar pedidos."}</p>
            )}

            {f.emergency && <Emergency onDone={done} onError={fail} />}

            {me.today.length > 0 && (
                <section className="dr-block" aria-label="Hoy">
                    <h2 className="dr-label"><span>{String(me.today.length).padStart(2, "0")}</span> / Hoy</h2>
                    <ul className="dr-today">
                        {me.today.map((t, i) => <li key={i}><span className="dr-code">#{t.code}</span><span>{TODAY[t.status] ?? t.status}{t.place === "door" ? " · puerta" : t.place === "reception" ? " · recepción" : ""}</span><span className="dr-dim">{hhmm(t.at, tz)}</span></li>)}
                    </ul>
                </section>
            )}

            <footer className="dr-foot">
                <p className="dr-meta">{me.branch.address}</p>
                <button type="button" className="dr-line" onClick={handleLogout}>Cerrar sesión</button>
            </footer>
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
    const opts: { id: Me["state"]["status"]; label: string }[] = [{ id: "available", label: "Disponible" }, { id: "paused", label: "Pausa" }, { id: "off", label: "Fuera de turno" }];
    return (
        <div className="dr-shift" role="radiogroup" aria-label="Turno">
            {opts.map((o) => <button key={o.id} type="button" role="radio" aria-checked={o.id === status} disabled={busy} className={`dr-opt ${o.id === status ? "dr-opt--on" : ""}`} onClick={() => set(o.id)}>{o.label}</button>)}
        </div>
    );
}

// ─── Encabezado de un pedido ──────────────────────────────────────────────────
function JobHead({ j, tz, extra }: { j: Job; tz: string; extra?: ReactNode }) {
    return (
        <div className="dr-job-head">
            <p className="dr-code">#{j.code}{j.attempt > 0 ? ` · intento ${j.attempt + 1}` : ""}{j.times.pickedUpAt ? ` · salió ${hhmm(j.times.pickedUpAt, tz)}` : ""}</p>
            <p className="dr-name">{j.customerName || "Cliente"}</p>
            <p className="dr-address">{addressText(j)}</p>
            {j.address?.notes && <p className="dr-warn">“{j.address.notes}”</p>}
            {extra}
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
    return (
        <section className="dr-block dr-block--alert" aria-label="Asignados">
            <h2 className="dr-label"><span>{String(jobs.length).padStart(2, "0")}</span> / Te asignaron</h2>
            <ol className="dr-jobs">
                {jobs.map((j) => (
                    <li key={j.id} className="dr-job">
                        <label className={`dr-check ${pick.includes(j.id) ? "dr-check--on" : ""}`}>
                            <input type="checkbox" checked={pick.includes(j.id)} onChange={() => setPick((p) => (p.includes(j.id) ? p.filter((x) => x !== j.id) : [...p, j.id]))} />
                            <span className="dr-mark" aria-hidden="true" />
                            <JobHead j={j} tz={me.branch.timezone} />
                        </label>
                    </li>
                ))}
            </ol>
            <p className="dr-meta">{me.settings.acceptRadiusM > 0 ? `Se aceptan en el local (a menos de ${me.settings.acceptRadiusM} m), con tu clave.` : "Se aceptan con tu clave."} Puedes llevar hasta {me.settings.maxActive} a la vez.</p>
            {err && <p className="dr-notice" role="alert">{err}</p>}
            <div className="dr-row">
                <PinInput id="dr-accept-pin" label="Tu clave" value={pin} onChange={setPin} max={6} />
                <button type="button" className="dr-line dr-line--main" disabled={busy} onClick={accept}>{busy ? "Aceptando…" : `Aceptar ${pick.length || ""}`}</button>
            </div>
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
            {checklist ? (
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
            ) : <Lines j={j} />}
            {j.notes && <p className="dr-warn">Nota del pedido: “{j.notes}”</p>}
            <button type="button" className="dr-line dr-line--main dr-line--big" disabled={busy || !all} onClick={go}>{busy ? "Un momento…" : "Retirado del local"}</button>
        </>
    );
}

// ─── En reparto ───────────────────────────────────────────────────────────────
type Mode = null | "deliver" | "absent" | "incident";
function OnRoute({ j, tz, first, canDefer, lastPoint, onDone, onError }: { j: Job; tz: string; first: boolean; canDefer: boolean; lastPoint: () => Point | null; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [mode, setMode] = useState<Mode>(null);
    const [phone, setPhone] = useState<string | null>(null);
    const [showLines, setShowLines] = useState(false);
    const call = async () => {
        try {
            const { data } = await http.post<{ phone: string }>(`/driver/deliveries/${j.id}/phone`, {});
            setPhone(data.phone);
            if (data.phone) window.location.href = `tel:${data.phone.replace(/[^\d+]/g, "")}`;
        } catch (e) { onError(e); }
    };
    const defer = async () => { try { await http.post(`/driver/deliveries/${j.id}/defer`, {}); onDone(`#${j.code} queda para el final.`); } catch (e) { onError(e); } };
    return (
        <div className={`dr-route ${first ? "dr-route--next" : ""}`}>
            <JobHead j={j} tz={tz} extra={j.pinLocked ? <p className="dr-notice">PIN bloqueado: llama al local para que el encargado autorice la entrega.</p> : null} />
            <div className="dr-actions">
                <a className="dr-line dr-line--main" href={navUrl(j)} target="_blank" rel="noopener noreferrer">Ver Mapa ↗</a>
                <button type="button" className="dr-line" onClick={call}>Llamar al cliente</button>
                <button type="button" className="dr-line" onClick={() => setShowLines((s) => !s)}>{showLines ? "Ocultar pedido" : "Ver pedido"}</button>
                {canDefer && <button type="button" className="dr-line" onClick={defer}>Dejar para el final</button>}
            </div>
            {phone && <p className="dr-meta">Teléfono: <a className="dr-tel" href={`tel:${phone.replace(/[^\d+]/g, "")}`}>{phone}</a></p>}
            {showLines && <Lines j={j} />}
            {mode === null && (
                <div className="dr-actions">
                    <button type="button" className="dr-line dr-line--main dr-line--big" disabled={j.pinLocked} onClick={() => setMode("deliver")}>Entregar</button>
                    <button type="button" className="dr-line" onClick={() => setMode("absent")}>No hay nadie</button>
                    <button type="button" className="dr-line" onClick={() => setMode("incident")}>Incidencia</button>
                </div>
            )}
            {mode === "deliver" && <DeliverForm j={j} lastPoint={lastPoint} onCancel={() => setMode(null)} onDone={(m) => { setMode(null); onDone(m); }} onError={onError} />}
            {mode === "absent" && <AbsentForm j={j} lastPoint={lastPoint} onCancel={() => setMode(null)} onDone={(m) => { setMode(null); onDone(m); }} onError={onError} />}
            {mode === "incident" && <IncidentForm j={j} lastPoint={lastPoint} onCancel={() => setMode(null)} onDone={(m) => { setMode(null); onDone(m); }} onError={onError} />}
        </div>
    );
}

function PinInput({ id, label, value, onChange, max }: { id: string; label: string; value: string; onChange: (v: string) => void; max: number }) {
    return (
        <label className="dr-field dr-field--pin" htmlFor={id}><span>{label}</span>
            <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={max} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, max))} />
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
                <PinInput id={`dr-pin-${j.id}`} label="PIN del cliente" value={pin} onChange={setPin} max={4} />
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
            onDone(`#${j.code}: avisamos al cliente y al encargado. Vuelve con el pedido al local salvo que te digan otra cosa.`);
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="dr-form">
            <p className="dr-text">Antes, llama al cliente. Si no atiende, marca que no había nadie: le llega un email con la hora de tu visita y el encargado decide si vuelves a intentarlo o si lo pasa a buscar por el local.</p>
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