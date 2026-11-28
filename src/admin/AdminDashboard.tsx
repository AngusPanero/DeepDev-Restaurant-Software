import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import axios from "axios";
import Loader from "../loader/Loader";
import Error from "../processMessages/Error";
import "./adminDashboard.css";
import { UseTheme } from "../contexts/ThemeContext";

// ─────────────────────────────────────────────────────────────────────────────
// Panel del DUEÑO del restaurante (ruta /admin, rol "admin").
//
// Igual que el panel de DeepDev: NO se renderiza ni pide datos hasta que el
// servidor confirme con el token firmado que la cuenta es el dueño. Si alguien
// llega rompiendo el PrivateRoute (Burp), el servidor registra el incidente y
// banea. Lo sensible (locales, plano, equipos, impresoras, personal) se firma con la clave del
// dueño, y el back la vuelve a exigir: este archivo es solo la interfaz.
// ─────────────────────────────────────────────────────────────────────────────

const API = import.meta.env.VITE_API_URL;
const http = axios.create({ baseURL: API, withCredentials: true, timeout: 20000 });

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
type Country = "ES" | "CH" | "AR";
interface Slot { channel: "pickup" | "delivery"; day: number; open: string; close: string }
interface Ordering {
    enabled: boolean; slots: Slot[]; specialDays: unknown[]; lastOrderMinutes: number;
    maxOrdersPer15Min: number | null; pausedUntil: string | null; pauseReason: string | null;
}
interface Branch {
    id: string; name: string; timezone: string; languages: string[]; physicallyClosed: boolean; status: "active" | "inactive";
    address: { street: string; city: string; postalCode: string | null; country: Country }; ordering: Ordering;
}
interface Printer {
    id: string; branchId: string; name: string; station: string; model: string; keyPrefix: string;
    status: "active" | "revoked"; lastSeenAt: string | null; lastJobAt: string | null; failedJobs: number;
}
interface Employee { id: string; name: string; role: string; branchIds: string[]; active: boolean; pinLocked: boolean }
interface Device {
    id: string; branchId: string; name: string; status: "pending" | "active";
    pairingExpiresAt: string | null; pairedAt: string | null; lastSeenAt: string | null;
}
interface Overview {
    currency: string;
    limits: { printersPerBranch: number; devicesPerBranch: number };
    restaurant: { name: string; country: Country; product: "web" | "web_app"; modules: string[]; maxBranches: number; branchCount: number };
    owner: { name: string; hasPin: boolean; pinLocked: boolean };
    branches: Branch[]; printers: Printer[]; employees: Employee[]; devices: Device[];
}

// ── Catálogos ─────────────────────────────────────────────────────────────────
const MODULE_LABELS: Record<string, string> = {
    sala: "Sala", cocina: "Cocina / barra", pedidos_online: "Pedidos online", delivery: "Delivery", reservas: "Reservas", fidelizacion: "Fidelización",
};
const ROLE_LABELS: Record<string, string> = { encargado: "Encargado", camarero: "Camarero", cocina: "Cocina", barra: "Barra", repartidor: "Repartidor" };
// Qué módulo habilita cada rol (el back lo vuelve a validar)
const ROLE_MODULE: Record<string, string | null> = { encargado: null, camarero: "sala", cocina: "cocina", barra: "cocina", repartidor: "delivery" };
const ROLES_WITH_ACCOUNT = ["encargado", "repartidor"];
const STATIONS: Record<string, string> = { general: "General", cocina: "Cocina", barra: "Barra", caja: "Caja" };
const LANGUAGES = ["es", "en", "de", "it", "fr"] as const;
const TIMEZONES: Record<Country, string[]> = {
    ES: ["Europe/Madrid", "Atlantic/Canary"],
    CH: ["Europe/Zurich"],
    AR: ["America/Argentina/Buenos_Aires", "America/Argentina/Cordoba", "America/Argentina/Mendoza"],
};
const PIN_RE = /^\d{4,6}$/;
const OFFLINE_MS = 2 * 60 * 1000;

const FIELD_LABELS: Record<string, string> = {
    name: "nombre", "address.street": "dirección", "address.city": "ciudad", "address.postalCode": "código postal",
    timezone: "zona horaria", languages: "idiomas", email: "mail", signPin: "clave del empleado", newPin: "clave nueva",
    branchIds: "locales", role: "rol", station: "estación", minutes: "minutos", reason: "motivo",
    "ordering.lastOrderMinutes": "último pedido", "ordering.maxOrdersPer15Min": "tope de pedidos", "ordering.slots": "horarios (se superponen o son más de 42)",
};

// ── Errores del back → texto ──────────────────────────────────────────────────
// Nunca se loguea el error entero: error.config.data lleva las claves.
type ApiError = { message: string; sessionLost: boolean; disabled?: boolean };
function readApiError(err: any): ApiError {
    const data = err?.response?.data;
    const status: number | undefined = err?.response?.status;
    console.error("Admin API:", status, data?.code);
    switch (data?.code) {
        case "PIN_INVALID": return { message: `Clave de firma incorrecta. ${data.remaining === 1 ? "Queda 1 intento" : `Quedan ${data.remaining} intentos`}.`, sessionLost: false };
        case "PIN_LOCKED": return { message: `Demasiados intentos: la firma queda bloqueada ${data.retryAfterMinutes ?? 15} min.`, sessionLost: false };
        case "PIN_NOT_SET": return { message: "Primero creá tu clave de firma en Resumen.", sessionLost: false };
        case "WEAK_PIN": return { message: "Esa clave es demasiado fácil (1234, 0000, repetidas o en escalera). Elegí otra.", sessionLost: false };
        case "REAUTH_REQUIRED": return { message: "Por seguridad, la primera clave se crea con un ingreso reciente: cerrá sesión y volvé a entrar.", sessionLost: false };
        case "BRANCH_LIMIT": return { message: `Ya usás los ${data.maxBranches} locales comprados. Para sumar más, contactá a DeepDev.`, sessionLost: false };
        case "BRANCH_NAME_IN_USE": return { message: "Ya hay un local con ese nombre.", sessionLost: false };
        case "LAST_BRANCH": return { message: "Tiene que quedar al menos un local activo.", sessionLost: false };
        case "MODULE_REQUIRED": return { message: `Necesitás el módulo ${MODULE_LABELS[data.module] ?? data.module}. Consultalo con DeepDev.`, sessionLost: false };
        case "PRINTER_LIMIT": return { message: `Máximo ${data.max} impresoras por local.`, sessionLost: false };
        case "PRINTER_NAME_IN_USE": return { message: "Ese local ya tiene una impresora con ese nombre.", sessionLost: false };
        case "EMAIL_IN_USE": return { message: "Ese mail ya tiene una cuenta. Usá un mail que no esté registrado.", sessionLost: false };
        case "INVALID_BRANCHES": return { message: "Elegí locales activos de tu restaurante.", sessionLost: false };
        case "DEVICE_LIMIT": return { message: `Máximo ${data.max} equipos por local. Revocá uno que ya no uses.`, sessionLost: false };
        case "PUBLIC_API_URL_MISSING": return { message: "Falta configurar la dirección pública del servidor. Avisale a DeepDev.", sessionLost: false };
        case "NOT_FOUND": return { message: "Ya no existe o no está disponible.", sessionLost: false };
        case "RESTAURANT_DISABLED": return { message: "El restaurante está desactivado.", sessionLost: true, disabled: true };
        case "VALIDATION_ERROR": {
            const fields: { path: string }[] = Array.isArray(data.fields) ? data.fields : [];
            const names = [...new Set(fields.map((f) => FIELD_LABELS[f.path] ?? f.path))];
            return { message: names.length ? `Revisá: ${names.join(", ")}.` : "Hay datos inválidos.", sessionLost: false };
        }
    }
    if (status === 401 || status === 403) return { message: "Tu sesión ya no es válida. Volvé a iniciar sesión.", sessionLost: true };
    if (err?.code === "ECONNABORTED") return { message: "El servidor tardó demasiado. Probá de nuevo.", sessionLost: false };
    return { message: "No se pudo completar la acción. Probá de nuevo.", sessionLost: false };
}

// ── Contexto de las secciones ─────────────────────────────────────────────────
type Ctx = { data: Overview; reload: () => Promise<void>; onApiError: (e: ApiError) => void };

// ── Piezas comunes ────────────────────────────────────────────────────────────
const fmtDate = (iso: string | null) => (iso ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—");
const ago = (iso: string | null) => {
    if (!iso) return "nunca";
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return `hace ${s} s`;
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    return fmtDate(iso);
};
const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
const onlyDigits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

function PinInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
    return (
        <label className="ad-field ad-field--pin" htmlFor={id}>
            <span className="ad-label">{label}</span>
            <input id={id} className="ad-input" type="password" inputMode="numeric" autoComplete="off" maxLength={6}
                value={value} onChange={(e) => onChange(onlyDigits(e.target.value))} />
        </label>
    );
}

function Notice({ kind, children }: { kind: "error" | "ok"; children: ReactNode }) {
    return <p className={`ad-notice ad-notice--${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

// Hook para acciones: estado ocupado, error, ok y manejo de sesión
function useAction(ctx: Ctx) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const run = async (fn: () => Promise<string | void>) => {
        if (busy) return false;
        setBusy(true); setError(null); setOk(null);
        try {
            const msg = await fn();
            if (msg) setOk(msg);
            await ctx.reload();
            return true;
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setError(e.message);
            return false;
        } finally {
            setBusy(false);
        }
    };
    return { busy, error, ok, setError, setOk, run };
}

// ═════════════════════════════════════════════════════════════════════════════
//  Resumen y clave de firma
// ═════════════════════════════════════════════════════════════════════════════
function SummarySection({ ctx }: { ctx: Ctx }) {
    const { restaurant: r, owner, branches, employees, printers, currency } = ctx.data;
    const [current, setCurrent] = useState("");
    const [pin, setPin] = useState("");
    const [again, setAgain] = useState("");
    const act = useAction(ctx);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("La clave tiene de 4 a 6 dígitos.");
        if (pin !== again) return act.setError("Las claves no coinciden.");
        const done = await act.run(async () => {
            await http.post("/admin/sign-pin", owner.hasPin ? { newPin: pin, currentPin: current } : { newPin: pin });
            return owner.hasPin ? "Clave de firma cambiada." : "Clave de firma creada.";
        });
        setCurrent(""); setPin(""); setAgain("");
        return done;
    };

    const activeBranches = branches.filter((b) => b.status === "active").length;
    const facts: [string, ReactNode][] = [
        ["Producto", r.product === "web_app" ? "Web + App" : "Web"],
        ["Locales", <>{activeBranches} <span className="ad-dim">/ {r.maxBranches}</span></>],
        ["Personal activo", employees.filter((e) => e.active).length],
        ["Impresoras", printers.filter((p) => p.status === "active").length],
    ];

    return (
        <section className="ad-section" aria-labelledby="ad-sum-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>01</span> / Resumen · {currency}</p>
                    <h1 id="ad-sum-title" className="ad-title">{r.name}</h1>
                </div>
                <p className="ad-meta">Hola, {owner.name}</p>
            </header>

            <div className="ad-facts">
                {facts.map(([l, v]) => <div key={l}><p className="ad-label">{l}</p><p className="ad-fact">{v}</p></div>)}
            </div>
            <p className="ad-text">Módulos: {r.modules.map((m) => MODULE_LABELS[m] ?? m).join(" · ") || "—"}</p>

            <div className="ad-block">
                <p className="ad-kicker"><span>02</span> / Tu clave de firma</p>
                <p className="ad-text">
                    {owner.hasPin
                        ? "La pedimos para dar de alta locales, impresoras y personal. Si la escribís mal 5 veces, se bloquea 15 minutos."
                        : "Todavía no tenés clave de firma. La necesitás para dar de alta locales, impresoras y personal. Por seguridad, se crea dentro de los 10 minutos posteriores a tu ingreso."}
                </p>
                {owner.pinLocked && <Notice kind="error">Tu clave está bloqueada por intentos fallidos. Esperá unos minutos.</Notice>}
                <form className="ad-sign" onSubmit={submit}>
                    <div className="ad-sign-bar">
                        {owner.hasPin && <PinInput id="ad-cur" label="Clave actual" value={current} onChange={setCurrent} />}
                        <PinInput id="ad-new" label="Clave nueva (4 a 6 dígitos)" value={pin} onChange={setPin} />
                        <PinInput id="ad-rep" label="Repetila" value={again} onChange={setAgain} />
                        <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{owner.hasPin ? "Cambiar clave" : "Crear clave"}</button>
                    </div>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    {act.ok && <Notice kind="ok">{act.ok}</Notice>}
                </form>
            </div>
        </section>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Franjas horarias de pedidos online
// ═════════════════════════════════════════════════════════════════════════════
// Se cargan de una vez: días (con atajos como "Lun a Sáb"), canales y uno o
// varios rangos horarios. Cada combinación día × canal × rango se guarda como
// una franja (el back valida lo mismo: máximo 42 y sin superposiciones).
const WEEK = [1, 2, 3, 4, 5, 6, 0]; // orden de la semana, lunes primero (0 = domingo)
const DAY_SHORT: Record<number, string> = { 1: "Lun", 2: "Mar", 3: "Mié", 4: "Jue", 5: "Vie", 6: "Sáb", 0: "Dom" };
const CHANNEL_LABELS: Record<Slot["channel"], string> = { pickup: "Retiro", delivery: "Delivery" };
const DAY_PRESETS: { label: string; days: number[] }[] = [
    { label: "Lun a Vie", days: [1, 2, 3, 4, 5] },
    { label: "Lun a Sáb", days: [1, 2, 3, 4, 5, 6] },
    { label: "Fin de semana", days: [6, 0] },
    { label: "Todos", days: WEEK },
];
const MAX_SLOTS = 42;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
// Rango en minutos; si cierra antes de abrir, cruza la medianoche
const span = (open: string, close: string): [number, number] => {
    const o = toMin(open);
    let c = toMin(close);
    if (c <= o) c += 1440;
    return [o, c];
};
// Mismo día, o días seguidos cuando un horario cruza la medianoche
// (el viernes 20:00–01:00 pisa al sábado 00:30–02:00)
const overlaps = (a: Slot, b: Slot) => {
    if (a.channel !== b.channel) return false;
    const [ao, ac] = span(a.open, a.close);
    const [bo, bc] = span(b.open, b.close);
    const hit = (x0: number, x1: number, y0: number, y1: number) => x0 < y1 && y0 < x1;
    if (a.day === b.day && hit(ao, ac, bo, bc)) return true;
    if ((a.day + 1) % 7 === b.day && hit(ao, ac, bo + 1440, bc + 1440)) return true;
    if ((b.day + 1) % 7 === a.day && hit(bo, bc, ao + 1440, ac + 1440)) return true;
    return false;
};

// "Lun a Sáb", "Lun, Mié, Vie", "Todos los días"
function daysLabel(days: number[]) {
    const idx = WEEK.map((d) => days.includes(d));
    if (idx.every(Boolean)) return "Todos los días";
    const parts: string[] = [];
    let i = 0;
    while (i < 7) {
        if (!idx[i]) { i++; continue; }
        let j = i;
        while (j + 1 < 7 && idx[j + 1]) j++;
        parts.push(j - i >= 2 ? `${DAY_SHORT[WEEK[i]]} a ${DAY_SHORT[WEEK[j]]}` : WEEK.slice(i, j + 1).map((d) => DAY_SHORT[d]).join(", "));
        i = j + 1;
    }
    return parts.join(", ");
}

// Agrupa las franjas que comparten canal y horario para mostrarlas en una línea
function groupSlots(slots: Slot[]) {
    const map = new Map<string, { channel: Slot["channel"]; open: string; close: string; days: number[] }>();
    for (const s of slots) {
        const key = `${s.channel}|${s.open}|${s.close}`;
        const g = map.get(key) ?? { channel: s.channel, open: s.open, close: s.close, days: [] };
        if (!g.days.includes(s.day)) g.days.push(s.day);
        map.set(key, g);
    }
    return [...map.entries()]
        .map(([key, g]) => ({ key, ...g }))
        .sort((a, b) => (a.channel === b.channel ? toMin(a.open) - toMin(b.open) : a.channel === "pickup" ? -1 : 1));
}

function SlotsEditor({ value, onChange }: { value: Slot[]; onChange: (v: Slot[]) => void }) {
    const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
    const [channels, setChannels] = useState<Slot["channel"][]>(["pickup", "delivery"]);
    const [ranges, setRanges] = useState<{ open: string; close: string }[]>([{ open: "12:00", close: "15:00" }]);
    const [error, setError] = useState<string | null>(null);
    const [added, setAdded] = useState(false);
    const groups = groupSlots(value);

    const toggleDay = (d: number) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
    const toggleChannel = (c: Slot["channel"]) => setChannels((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
    const setRange = (i: number, patch: Partial<{ open: string; close: string }>) => setRanges((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));

    const add = () => {
        setError(null);
        setAdded(false);
        if (!days.length) return setError("Elegí al menos un día.");
        if (!channels.length) return setError("Elegí retiro, delivery o los dos.");
        if (ranges.some((r) => !r.open || !r.close || r.open === r.close)) return setError("Cada rango necesita apertura y cierre distintos.");

        const fresh: Slot[] = [];
        for (const day of days) for (const channel of channels) for (const r of ranges) fresh.push({ day, channel, open: r.open, close: r.close });

        // Sin superposiciones: ni entre los rangos nuevos ni con los que ya están
        const all = [...value, ...fresh];
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
            if (overlaps(all[i], all[j])) {
                return setError(`Se superpone ${CHANNEL_LABELS[all[j].channel].toLowerCase()} del ${DAY_SHORT[all[j].day]} ${all[j].open}–${all[j].close} con ${all[i].open}–${all[i].close}.`);
            }
        }
        if (all.length > MAX_SLOTS) return setError(`Máximo ${MAX_SLOTS} franjas por local (quedan ${MAX_SLOTS - value.length}).`);
        onChange(all);
        setAdded(true);
    };
    const removeGroup = (key: string) => { setAdded(false); onChange(value.filter((s) => `${s.channel}|${s.open}|${s.close}` !== key)); };

    return (
        <div className="ad-slots">
            <p className="ad-label">Horarios de pedidos online</p>

            {groups.length === 0
                ? <p className="ad-text">Todavía no hay horarios: sin horarios, el local no recibe pedidos online.</p>
                : (
                    <ul className="ad-slot-list">
                        {groups.map((g) => (
                            <li key={g.key} className="ad-slot-row">
                                <span className="ad-slot-days">{daysLabel(g.days)}</span>
                                <span className="ad-slot-channel">{CHANNEL_LABELS[g.channel]}</span>
                                <span className="ad-slot-time">{g.open} – {g.close}{toMin(g.close) <= toMin(g.open) && <span className="ad-dim"> (día siguiente)</span>}</span>
                                <button type="button" className="ad-line ad-line--danger" onClick={() => removeGroup(g.key)}>Quitar</button>
                            </li>
                        ))}
                    </ul>
                )}

            <div className="ad-slot-new">
                <p className="ad-kicker"><span>+</span> Agregar horarios</p>

                <div className="ad-slot-step">
                    <span className="ad-label">Días</span>
                    <div className="ad-days" role="group" aria-label="Días">
                        {WEEK.map((d) => (
                            <button key={d} type="button" className={`ad-day ${days.includes(d) ? "ad-day--on" : ""}`} aria-pressed={days.includes(d)} onClick={() => toggleDay(d)}>
                                {DAY_SHORT[d]}
                            </button>
                        ))}
                    </div>
                    <div className="ad-presets">
                        {DAY_PRESETS.map((p) => <button key={p.label} type="button" className="ad-preset" onClick={() => setDays(p.days)}>{p.label}</button>)}
                        <button type="button" className="ad-preset" onClick={() => setDays([])}>Ninguno</button>
                    </div>
                </div>

                <div className="ad-slot-step">
                    <span className="ad-label">Tipo de pedido</span>
                    <div className="ad-days" role="group" aria-label="Tipo de pedido">
                        {(Object.keys(CHANNEL_LABELS) as Slot["channel"][]).map((c) => (
                            <button key={c} type="button" className={`ad-day ${channels.includes(c) ? "ad-day--on" : ""}`} aria-pressed={channels.includes(c)} onClick={() => toggleChannel(c)}>
                                {CHANNEL_LABELS[c]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="ad-slot-step">
                    <span className="ad-label">Horarios (podés sumar varios, por ejemplo mediodía y noche)</span>
                    {ranges.map((r, i) => (
                        <div key={i} className="ad-range">
                            <label className="ad-field"><span className="ad-label">Abre</span>
                                <input className="ad-input" type="time" value={r.open} onChange={(e) => setRange(i, { open: e.target.value })} /></label>
                            <label className="ad-field"><span className="ad-label">Cierra</span>
                                <input className="ad-input" type="time" value={r.close} onChange={(e) => setRange(i, { close: e.target.value })} /></label>
                            {ranges.length > 1 && <button type="button" className="ad-line ad-line--danger" onClick={() => setRanges((x) => x.filter((_, k) => k !== i))}>Quitar</button>}
                        </div>
                    ))}
                    {ranges.length < 3 && <button type="button" className="ad-line" onClick={() => setRanges((x) => [...x, { open: "19:00", close: "23:00" }])}>Sumar otro horario</button>}
                </div>

                <p className="ad-text">
                    Se va a agregar: <b>{days.length ? daysLabel(days) : "—"}</b> · <b>{channels.map((c) => CHANNEL_LABELS[c]).join(" y ") || "—"}</b> · <b>{ranges.map((r) => `${r.open}–${r.close}`).join(" y ")}</b>
                </p>
                {error && <Notice kind="error">{error}</Notice>}
                {added && <Notice kind="ok">Horarios agregados a la lista. Tocá «Guardar local» para aplicarlos.</Notice>}
                <button type="button" className="ad-line ad-line--main" onClick={add}>Agregar estos horarios</button>
            </div>
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Locales
// ═════════════════════════════════════════════════════════════════════════════
interface BranchForm { name: string; street: string; city: string; postalCode: string; timezone: string; languages: string[] }
const emptyBranchForm = (country: Country): BranchForm => ({ name: "", street: "", city: "", postalCode: "", timezone: TIMEZONES[country][0], languages: ["es"] });

function BranchFields({ value, onChange, country, prefix }: { value: BranchForm; onChange: (v: BranchForm) => void; country: Country; prefix: string }) {
    const set = <K extends keyof BranchForm>(k: K, v: BranchForm[K]) => onChange({ ...value, [k]: v });
    return (
        <div className="ad-grid">
            <label className="ad-field"><span className="ad-label">Nombre</span><input className="ad-input" maxLength={120} value={value.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Dirección</span><input className="ad-input" maxLength={160} value={value.street} onChange={(e) => set("street", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Ciudad</span><input className="ad-input" maxLength={80} value={value.city} onChange={(e) => set("city", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Código postal</span><input className="ad-input" maxLength={16} value={value.postalCode} onChange={(e) => set("postalCode", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Zona horaria</span>
                <select className="ad-input" value={value.timezone} onChange={(e) => set("timezone", e.target.value)}>
                    {TIMEZONES[country].map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select></label>
            <fieldset className="ad-field ad-field--wide ad-choices">
                <legend className="ad-label">Idiomas de la carta (el primero es el principal)</legend>
                {LANGUAGES.map((l) => (
                    <label key={l} className="ad-choice" htmlFor={`${prefix}-${l}`}>
                        <input id={`${prefix}-${l}`} type="checkbox" checked={value.languages.includes(l)}
                            onChange={() => { const n = toggle(value.languages, l); if (n.length) set("languages", n); }} />
                        <span>{l.toUpperCase()}</span>
                    </label>
                ))}
            </fieldset>
        </div>
    );
}
const branchPayload = (b: BranchForm) => ({
    name: b.name.trim(),
    address: { street: b.street.trim(), city: b.city.trim(), ...(b.postalCode.trim() ? { postalCode: b.postalCode.trim() } : {}) },
    timezone: b.timezone, languages: b.languages,
});

function BranchesSection({ ctx }: { ctx: Ctx }) {
    const { branches, restaurant: r } = ctx.data;
    const [editing, setEditing] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const activeCount = branches.filter((b) => b.status === "active").length;
    const canCreate = activeCount < r.maxBranches;

    return (
        <section className="ad-section" aria-labelledby="ad-br-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>02</span> / Locales · {activeCount} de {r.maxBranches}</p>
                    <h1 id="ad-br-title" className="ad-title">Tus locales</h1>
                </div>
                {canCreate && !creating && <button type="button" className="ad-line" onClick={() => setCreating(true)}>Nuevo local →</button>}
            </header>
            {!canCreate && <p className="ad-text">Usás todos los locales comprados. Para sumar más, contactá a DeepDev.</p>}
            {creating && <CreateBranch ctx={ctx} onClose={() => setCreating(false)} />}

            <ul className="ad-list">
                {branches.map((b) => (
                    <li key={b.id} className="ad-item">
                        <div className="ad-item-row">
                            <div>
                                <p className={`ad-row-name ${b.status === "inactive" ? "ad-dim" : ""}`}>{b.name}</p>
                                <p className="ad-row-sub">{b.address.street}, {b.address.city} · {b.timezone}</p>
                            </div>
                            <BranchStatusLine b={b} hasOnline={r.modules.includes("pedidos_online")} />
                            <button type="button" className="ad-line" onClick={() => setEditing(editing === b.id ? null : b.id)}>{editing === b.id ? "Cerrar" : "Gestionar"}</button>
                        </div>
                        {editing === b.id && <BranchEditor ctx={ctx} b={b} />}
                    </li>
                ))}
            </ul>
        </section>
    );
}

function BranchStatusLine({ b, hasOnline }: { b: Branch; hasOnline: boolean }) {
    if (b.status === "inactive") return <span className="ad-row-cell ad-danger">Dado de baja</span>;
    const paused = b.ordering.pausedUntil && new Date(b.ordering.pausedUntil) > new Date();
    return (
        <span className="ad-row-cell">
            {b.physicallyClosed ? "Cerrado al público" : "Abierto"}
            {hasOnline && <> · Pedidos online {!b.ordering.enabled ? "apagados" : paused ? <span className="ad-danger">en pausa</span> : <span className="ad-accent">activos</span>}</>}
        </span>
    );
}

function CreateBranch({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
    const [form, setForm] = useState<BranchForm>(emptyBranchForm(ctx.data.restaurant.country));
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const done = await act.run(async () => { await http.post("/admin/branches", { ...branchPayload(form), pin }); });
        setPin("");
        if (done) onClose();
    };
    return (
        <form className="ad-sign" onSubmit={submit}>
            <BranchFields value={form} onChange={setForm} country={ctx.data.restaurant.country} prefix="ad-newb" />
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="ad-newb-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y crear</button>
                <button type="button" className="ad-line" onClick={onClose}>Cancelar</button>
            </div>
        </form>
    );
}

function BranchEditor({ ctx, b }: { ctx: Ctx; b: Branch }) {
    const country = ctx.data.restaurant.country;
    const hasOnline = ctx.data.restaurant.modules.includes("pedidos_online");
    const [form, setForm] = useState<BranchForm>({ name: b.name, street: b.address.street, city: b.address.city, postalCode: b.address.postalCode ?? "", timezone: b.timezone, languages: b.languages });
    const [closed, setClosed] = useState(b.physicallyClosed);
    const [enabled, setEnabled] = useState(b.ordering.enabled);
    const [slots, setSlots] = useState<Slot[]>(b.ordering.slots);
    const [lastOrder, setLastOrder] = useState(b.ordering.lastOrderMinutes);
    const [cap, setCap] = useState<string>(b.ordering.maxOrdersPer15Min ? String(b.ordering.maxOrdersPer15Min) : "");
    const [statusPin, setStatusPin] = useState("");
    const save = useAction(ctx);
    const pause = useAction(ctx);
    const status = useAction(ctx);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const capNum = cap.trim() ? Math.floor(Number(cap)) : null;
        if (capNum !== null && (!Number.isFinite(capNum) || capNum < 1 || capNum > 500)) return save.setError("El tope va de 1 a 500 pedidos.");
        await save.run(async () => {
            await http.patch(`/admin/branches/${encodeURIComponent(b.id)}`, {
                ...branchPayload(form),
                physicallyClosed: closed,
                ...(hasOnline ? { ordering: { enabled, slots, lastOrderMinutes: lastOrder, maxOrdersPer15Min: capNum } } : {}),
            });
            return "Local guardado.";
        });
    };
    const doPause = (minutes: number) => pause.run(async () => {
        await http.post(`/admin/branches/${encodeURIComponent(b.id)}/pause`, { minutes });
        return minutes ? `Pedidos en pausa por ${minutes} min.` : "Pedidos reanudados.";
    });
    const doStatus = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(statusPin)) return status.setError("Escribí tu clave de firma.");
        await status.run(async () => {
            await http.post(`/admin/branches/${encodeURIComponent(b.id)}/status`, { status: b.status === "active" ? "inactive" : "active", pin: statusPin });
            return b.status === "active" ? "Local dado de baja: liberó su lugar." : "Local reactivado.";
        });
        setStatusPin("");
    };

    return (
        <div className="ad-editor">
            {b.status === "active" && (
                <form className="ad-block" onSubmit={submit}>
                    <BranchFields value={form} onChange={setForm} country={country} prefix={`ad-b-${b.id}`} />
                    <label className="ad-choice"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /><span>Cerrado al público (solo entran dueño y encargado)</span></label>

                    {hasOnline && (
                        <div className="ad-block">
                            <p className="ad-kicker"><span>—</span> Pedidos online</p>
                            <label className="ad-choice"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span>Aceptar pedidos online en este local</span></label>
                            <div className="ad-grid">
                                <label className="ad-field"><span className="ad-label">Último pedido (min antes del cierre)</span>
                                    <input className="ad-input" type="number" min={0} max={180} value={lastOrder} onChange={(e) => setLastOrder(Math.min(180, Math.max(0, Math.floor(Number(e.target.value) || 0))))} /></label>
                                <label className="ad-field"><span className="ad-label">Tope cada 15 min (vacío = sin tope)</span>
                                    <input className="ad-input" type="number" min={1} max={500} value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, "").slice(0, 3))} /></label>
                            </div>
                            <SlotsEditor value={slots} onChange={setSlots} />
                        </div>
                    )}
                    {save.error && <Notice kind="error">{save.error}</Notice>}
                    {save.ok && <Notice kind="ok">{save.ok}</Notice>}
                    <div className="ad-sign-bar"><button type="submit" className="ad-line ad-line--main" disabled={save.busy}>Guardar local</button></div>
                </form>
            )}

            {b.status === "active" && hasOnline && b.ordering.enabled && (
                <div className="ad-block">
                    <p className="ad-kicker"><span>—</span> Pausa rápida (sin clave)</p>
                    <div className="ad-actions">
                        {[15, 30, 60].map((m) => <button key={m} type="button" className="ad-line" disabled={pause.busy} onClick={() => doPause(m)}>Pausar {m} min</button>)}
                        <button type="button" className="ad-line" disabled={pause.busy} onClick={() => doPause(0)}>Reanudar</button>
                    </div>
                    {pause.error && <Notice kind="error">{pause.error}</Notice>}
                    {pause.ok && <Notice kind="ok">{pause.ok}</Notice>}
                </div>
            )}

            <form className="ad-block" onSubmit={doStatus}>
                <p className="ad-text">{b.status === "active"
                    ? "Dar de baja el local libera su lugar para crear otro. No se borra nada: lo podés reactivar."
                    : "Reactivarlo ocupa uno de tus locales comprados."}</p>
                {status.error && <Notice kind="error">{status.error}</Notice>}
                {status.ok && <Notice kind="ok">{status.ok}</Notice>}
                <div className="ad-sign-bar">
                    <PinInput id={`ad-bs-${b.id}`} label="Tu clave de firma" value={statusPin} onChange={setStatusPin} />
                    <button type="submit" className={`ad-line ${b.status === "active" ? "ad-line--danger" : "ad-line--main"}`} disabled={status.busy}>
                        {b.status === "active" ? "Dar de baja" : "Reactivar"}
                    </button>
                </div>
            </form>
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Impresoras
// ═════════════════════════════════════════════════════════════════════════════
function PrintersSection({ ctx }: { ctx: Ctx }) {
    const { branches, printers, limits } = ctx.data;
    const active = branches.filter((b) => b.status === "active");
    // La URL con la clave vive solo en memoria y se borra al cerrar el aviso
    const [reveal, setReveal] = useState<{ title: string; url: string } | null>(null);

    return (
        <section className="ad-section" aria-labelledby="ad-pr-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>05</span> / Impresoras</p>
                    <h1 id="ad-pr-title" className="ad-title">Comanderas</h1>
                </div>
            </header>
            <p className="ad-text">Cada impresora pertenece a un local: los pedidos y comandas de ese local salen solo por sus impresoras. Hasta {limits.printersPerBranch} por local.</p>

            {reveal && <RevealUrl title={reveal.title} url={reveal.url} onClose={() => setReveal(null)} />}

            {active.map((b) => (
                <div key={b.id} className="ad-block">
                    <p className="ad-kicker"><span>—</span> {b.name}</p>
                    <ul className="ad-list">
                        {printers.filter((p) => p.branchId === b.id && p.status === "active").map((p) => (
                            <PrinterRow key={p.id} ctx={ctx} p={p} onReveal={setReveal} />
                        ))}
                    </ul>
                    <AddPrinter ctx={ctx} branch={b} onReveal={setReveal} />
                </div>
            ))}
        </section>
    );
}

function RevealUrl({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
    };
    return (
        <div className="ad-reveal" role="dialog" aria-label={title}>
            <p className="ad-kicker"><span>!</span> {title}: se muestra una sola vez</p>
            <p className="ad-url">{url}</p>
            <div className="ad-actions">
                <button type="button" className="ad-line ad-line--main" onClick={copy}>{copied ? "Copiada" : "Copiar dirección"}</button>
                <button type="button" className="ad-line" onClick={onClose}>Ya la pegué, cerrar</button>
            </div>
            <ol className="ad-steps">
                <li>Conectá la Epson a la red del local y abrí su página de configuración (escribí la IP de la impresora en el navegador).</li>
                <li>Entrá a <b>Server Direct Print</b>, activalo y pegá esta dirección en <b>URL</b>.</li>
                <li>Guardá. En el panel vas a ver "conectada" cuando la impresora consulte por primera vez.</li>
                <li>No compartas esta dirección: si se filtra, usá "Clave nueva" y la anterior deja de servir.</li>
            </ol>
        </div>
    );
}

function PrinterRow({ ctx, p, onReveal }: { ctx: Ctx; p: Printer; onReveal: (r: { title: string; url: string }) => void }) {
    const [pin, setPin] = useState("");
    const [open, setOpen] = useState(false);
    const act = useAction(ctx);
    const online = !!(p.lastSeenAt && Date.now() - new Date(p.lastSeenAt).getTime() < OFFLINE_MS);

    const rotate = async () => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        await act.run(async () => {
            const { data } = await http.post(`/admin/printers/${encodeURIComponent(p.id)}/rotate`, { pin });
            if (typeof data?.sdpUrl === "string") onReveal({ title: `Clave nueva de ${p.name}`, url: data.sdpUrl });
        });
        setPin("");
    };
    const revoke = async () => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        await act.run(async () => { await http.post(`/admin/printers/${encodeURIComponent(p.id)}/revoke`, { pin }); });
        setPin("");
    };

    return (
        <li className="ad-item">
            <div className="ad-item-row">
                <div><p className="ad-row-name">{p.name}</p><p className="ad-row-sub">{STATIONS[p.station] ?? p.station} · {p.model} · clave {p.keyPrefix}…</p></div>
                <span className={`ad-row-cell ${online ? "ad-accent" : "ad-danger"}`}>
                    {online ? "Conectada" : p.lastSeenAt ? `Sin conexión · ${ago(p.lastSeenAt)}` : "Esperando primera conexión"}
                    {p.failedJobs > 0 && <> · {p.failedJobs} fallidos</>}
                </span>
                <button type="button" className="ad-line" onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Gestionar"}</button>
            </div>
            {open && (
                <div className="ad-sign-bar ad-editor">
                    <PinInput id={`ad-p-${p.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                    <button type="button" className="ad-line" disabled={act.busy} onClick={rotate}>Clave nueva</button>
                    <button type="button" className="ad-line ad-line--danger" disabled={act.busy} onClick={revoke}>Revocar</button>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                </div>
            )}
        </li>
    );
}

function AddPrinter({ ctx, branch, onReveal }: { ctx: Ctx; branch: Branch; onReveal: (r: { title: string; url: string }) => void }) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [station, setStation] = useState("cocina");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const done = await act.run(async () => {
            const { data } = await http.post(`/admin/branches/${encodeURIComponent(branch.id)}/printers`, { name: name.trim(), station, pin });
            if (typeof data?.sdpUrl === "string") onReveal({ title: `Dirección de ${name.trim()}`, url: data.sdpUrl });
        });
        setPin("");
        if (done) { setOpen(false); setName(""); }
    };
    if (!open) return <button type="button" className="ad-line" onClick={() => setOpen(true)}>Agregar impresora →</button>;
    return (
        <form className="ad-sign" onSubmit={submit}>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Nombre</span><input className="ad-input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Cocina planta baja" /></label>
                <label className="ad-field"><span className="ad-label">Estación</span>
                    <select className="ad-input" value={station} onChange={(e) => setStation(e.target.value)}>{Object.entries(STATIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            </div>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id={`ad-np-${branch.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y generar dirección</button>
                <button type="button" className="ad-line" onClick={() => setOpen(false)}>Cancelar</button>
            </div>
        </form>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Personal
// ═════════════════════════════════════════════════════════════════════════════
function StaffSection({ ctx }: { ctx: Ctx }) {
    const { employees, branches } = ctx.data;
    const [creating, setCreating] = useState(false);
    const [filter, setFilter] = useState<string>("todos");
    const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? "—";
    const list = employees.filter((e) => filter === "todos" || e.branchIds.includes(filter));

    return (
        <section className="ad-section" aria-labelledby="ad-st-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>06</span> / Personal</p>
                    <h1 id="ad-st-title" className="ad-title">Tu equipo</h1>
                </div>
                {!creating && <button type="button" className="ad-line" onClick={() => setCreating(true)}>Nuevo empleado →</button>}
            </header>
            <p className="ad-text">Camarero, cocina y barra entran desde los equipos del local con su clave. Encargado y repartidor además tienen cuenta propia: les llega un mail para elegir su contraseña.</p>
            {creating && <CreateEmployee ctx={ctx} onClose={() => setCreating(false)} />}

            <div className="ad-filters">
                <label className="ad-field"><span className="ad-label">Local</span>
                    <select className="ad-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
                        <option value="todos">Todos</option>
                        {branches.filter((b) => b.status === "active").map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select></label>
            </div>
            <ul className="ad-list">
                {list.map((e) => <EmployeeRow key={e.id} ctx={ctx} e={e} branchName={branchName} />)}
            </ul>
        </section>
    );
}

function BranchChecks({ ctx, value, onChange, prefix }: { ctx: Ctx; value: string[]; onChange: (v: string[]) => void; prefix: string }) {
    return (
        <fieldset className="ad-field ad-field--wide ad-choices">
            <legend className="ad-label">Locales donde trabaja</legend>
            {ctx.data.branches.filter((b) => b.status === "active").map((b) => (
                <label key={b.id} className="ad-choice" htmlFor={`${prefix}-${b.id}`}>
                    <input id={`${prefix}-${b.id}`} type="checkbox" checked={value.includes(b.id)} onChange={() => onChange(toggle(value, b.id))} />
                    <span>{b.name}</span>
                </label>
            ))}
        </fieldset>
    );
}

function CreateEmployee({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
    const modules = ctx.data.restaurant.modules;
    const roles = Object.keys(ROLE_LABELS).filter((r) => !ROLE_MODULE[r] || modules.includes(ROLE_MODULE[r] as string));
    const firstBranch = ctx.data.branches.find((b) => b.status === "active")?.id;
    const [name, setName] = useState("");
    const [role, setRole] = useState(roles[0] ?? "encargado");
    const [branchIds, setBranchIds] = useState<string[]>(firstBranch ? [firstBranch] : []);
    const [email, setEmail] = useState("");
    const [signPin, setSignPin] = useState("");
    const [again, setAgain] = useState("");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const needsEmail = ROLES_WITH_ACCOUNT.includes(role);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!branchIds.length) return act.setError("Elegí al menos un local.");
        if (!PIN_RE.test(signPin)) return act.setError("La clave del empleado tiene de 4 a 6 dígitos.");
        if (signPin !== again) return act.setError("Las claves del empleado no coinciden.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const done = await act.run(async () => {
            await http.post("/admin/employees", { name: name.trim(), role, branchIds, signPin, ...(needsEmail ? { email: email.trim() } : {}), pin });
            return needsEmail ? "Empleado creado. Le llegó un mail para elegir su contraseña." : "Empleado creado.";
        });
        setPin(""); setSignPin(""); setAgain("");
        if (done) onClose();
    };

    return (
        <form className="ad-sign" onSubmit={submit}>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Nombre</span><input className="ad-input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label className="ad-field"><span className="ad-label">Rol</span>
                    <select className="ad-input" value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></label>
                {needsEmail && <label className="ad-field"><span className="ad-label">Mail (sin cuenta previa)</span><input className="ad-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
                <BranchChecks ctx={ctx} value={branchIds} onChange={setBranchIds} prefix="ad-ne" />
                <PinInput id="ad-ne-pin" label="Clave del empleado (4 a 6 dígitos)" value={signPin} onChange={setSignPin} />
                <PinInput id="ad-ne-pin2" label="Repetila" value={again} onChange={setAgain} />
            </div>
            <p className="ad-text">La clave del empleado la elige él con vos al lado: con ella firma cada acción en el local. Nadie la puede ver después, tampoco vos.</p>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="ad-ne-owner" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y crear</button>
                <button type="button" className="ad-line" onClick={onClose}>Cancelar</button>
            </div>
        </form>
    );
}

type EmpMode = null | "branches" | "pin" | "status";
function EmployeeRow({ ctx, e, branchName }: { ctx: Ctx; e: Employee; branchName: (id: string) => string }) {
    const [mode, setMode] = useState<EmpMode>(null);
    const [branchIds, setBranchIds] = useState<string[]>(e.branchIds);
    const [newPin, setNewPin] = useState("");
    const [again, setAgain] = useState("");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);

    const submit = async (ev: FormEvent) => {
        ev.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const url = `/admin/employees/${encodeURIComponent(e.id)}`;
        if (mode === "pin") {
            if (!PIN_RE.test(newPin)) return act.setError("La clave nueva tiene de 4 a 6 dígitos.");
            if (newPin !== again) return act.setError("Las claves no coinciden.");
        }
        if (mode === "branches" && !branchIds.length) return act.setError("Elegí al menos un local.");
        const done = await act.run(async () => {
            if (mode === "branches") { await http.patch(url, { branchIds, pin }); return "Locales actualizados."; }
            if (mode === "pin") { await http.post(`${url}/sign-pin`, { newPin, pin }); return "Clave del empleado cambiada."; }
            await http.post(`${url}/status`, { active: !e.active, pin });
            return e.active ? "Empleado dado de baja: ya no puede entrar." : "Empleado reactivado.";
        });
        setPin(""); setNewPin(""); setAgain("");
        if (done) setMode(null);
    };

    return (
        <li className="ad-item">
            <div className="ad-item-row">
                <div>
                    <p className={`ad-row-name ${e.active ? "" : "ad-dim"}`}>{e.name}</p>
                    <p className="ad-row-sub">{ROLE_LABELS[e.role] ?? e.role} · {e.branchIds.map(branchName).join(", ")}</p>
                </div>
                <span className={`ad-row-cell ${e.active ? "" : "ad-danger"}`}>{e.active ? (e.pinLocked ? "Clave bloqueada" : "Activo") : "Baja"}</span>
                <div className="ad-actions ad-actions--tight">
                    {e.active && <button type="button" className="ad-line" onClick={() => setMode(mode === "branches" ? null : "branches")}>Locales</button>}
                    {e.active && <button type="button" className="ad-line" onClick={() => setMode(mode === "pin" ? null : "pin")}>Clave nueva</button>}
                    <button type="button" className={`ad-line ${e.active ? "ad-line--danger" : ""}`} onClick={() => setMode(mode === "status" ? null : "status")}>{e.active ? "Dar de baja" : "Reactivar"}</button>
                </div>
            </div>
            {mode && (
                <form className="ad-sign ad-editor" onSubmit={submit}>
                    {mode === "branches" && <BranchChecks ctx={ctx} value={branchIds} onChange={setBranchIds} prefix={`ad-eb-${e.id}`} />}
                    {mode === "pin" && (
                        <div className="ad-sign-bar">
                            <PinInput id={`ad-ep-${e.id}`} label="Clave nueva del empleado" value={newPin} onChange={setNewPin} />
                            <PinInput id={`ad-ep2-${e.id}`} label="Repetila" value={again} onChange={setAgain} />
                        </div>
                    )}
                    {mode === "status" && <p className="ad-text">{e.active ? "No puede volver a entrar ni firmar. Si tiene cuenta, se cierran sus sesiones al instante." : "Vuelve a poder entrar con su clave."}</p>}
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    <div className="ad-sign-bar">
                        <PinInput id={`ad-eo-${e.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                        <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y guardar</button>
                    </div>
                </form>
            )}
            {act.ok && !mode && <Notice kind="ok">{act.ok}</Notice>}
        </li>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Plano del local: plantas, mesas, paredes y rótulos
// ═════════════════════════════════════════════════════════════════════════════
// El back vuelve a validar todo (formas, límites, mesas pisadas, nombres
// repetidos) y exige la clave del dueño para guardar. Acá solo se dibuja.
type Shape = "square" | "rect2" | "rect3" | "round" | "single" | "bar";
interface PlanTable { key: string; label: string; shape: Shape; x: number; y: number; rot: 0 | 90; seats: number }
interface PlanWall { x1: number; y1: number; x2: number; y2: number }
interface PlanLabel { x: number; y: number; text: string }
interface PlanFloor { key: string; name: string; width: number; height: number; tables: PlanTable[]; walls: PlanWall[]; labels: PlanLabel[] }

const SHAPES: Record<Shape, { w: number; h: number; seats: number; maxSeats: number; label: string }> = {
    square: { w: 2, h: 2, seats: 4, maxSeats: 4, label: "Cuadrada · 4" },
    rect2: { w: 4, h: 2, seats: 6, maxSeats: 6, label: "Dos bloques · 6" },
    rect3: { w: 6, h: 2, seats: 8, maxSeats: 8, label: "Tres bloques · 8" },
    round: { w: 2, h: 2, seats: 4, maxSeats: 6, label: "Redonda" },
    single: { w: 1, h: 1, seats: 1, maxSeats: 2, label: "Individual" },
    bar: { w: 1, h: 1, seats: 1, maxSeats: 1, label: "Taburete de barra" },
};
const PLAN = { floors: 5, tables: 150, walls: 200, labels: 60, minW: 10, maxW: 60, minH: 8, maxH: 40 };
type Tool = "select" | "table" | "wall" | "label" | "erase";
const TOOLS: { id: Tool; label: string; hint: string }[] = [
    { id: "select", label: "Mover", hint: "Arrastrá mesas, paredes y rótulos. Tocá una pared y estirala desde sus puntas." },
    { id: "table", label: "Mesa", hint: "Elegí la forma y tocá el plano donde va." },
    { id: "wall", label: "Pared", hint: "Arrastrá de un punto a otro. Las paredes van en línea recta." },
    { id: "label", label: "Rótulo", hint: "Tocá el plano para escribir “Barra”, “Entrada”, “Terraza”…" },
    { id: "erase", label: "Borrar", hint: "Tocá una mesa, pared o rótulo para quitarlo." },
];
const PLAN_ERRORS: Record<string, string> = {
    TABLES_OVERLAP: "Hay mesas encimadas.", TABLE_OUT_OF_BOUNDS: "Hay una mesa fuera del plano.",
    TABLE_LABEL_DUPLICATED: "Dos mesas tienen el mismo nombre en el local.", TOO_MANY_SEATS: "Una mesa tiene más comensales de los que entran.",
    TABLE_DUPLICATED: "Hay una mesa repetida. Recargá el plano.", FLOOR_DUPLICATED: "Hay una planta repetida. Recargá el plano.",
    WALL_OUT_OF_BOUNDS: "Hay una pared fuera del plano.", WALL_EMPTY: "Hay una pared sin largo.", LABEL_OUT_OF_BOUNDS: "Hay un rótulo fuera del plano.",
    TOO_MANY_TABLES: `Máximo ${PLAN.tables} mesas por local.`,
    PLAN_CHANGED: "Alguien guardó el plano mientras lo editabas. Recargalo para no pisar sus cambios.",
};

const newKey = () => Math.random().toString(36).slice(2, 10) || "k";
const sizeOf = (t: Pick<PlanTable, "shape" | "rot">) => (t.rot === 90 ? { w: SHAPES[t.shape].h, h: SHAPES[t.shape].w } : { w: SHAPES[t.shape].w, h: SHAPES[t.shape].h });
const boxesOverlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fits = (f: PlanFloor, t: PlanTable, ignoreKey?: string) => {
    const s = sizeOf(t);
    if (t.x < 0 || t.y < 0 || t.x + s.w > f.width || t.y + s.h > f.height) return false;
    return !f.tables.some((o) => o.key !== ignoreKey && boxesOverlap({ x: t.x, y: t.y, ...s }, { x: o.x, y: o.y, ...sizeOf(o) }));
};
const nextTableLabel = (floors: PlanFloor[]) => {
    const used = new Set(floors.flatMap((f) => f.tables.map((t) => t.label.toLowerCase())));
    let n = 1;
    while (used.has(String(n))) n++;
    return String(n);
};
const blankFloor = (name: string): PlanFloor => ({ key: newKey(), name, width: 24, height: 16, tables: [], walls: [], labels: [] });

// Misma revisión que el back, para avisar antes de pedir la clave
function planIssue(floors: PlanFloor[]): string | null {
    const labels = new Set<string>();
    let total = 0;
    for (const f of floors) {
        if (!f.name.trim()) return "Cada planta necesita un nombre.";
        for (const t of f.tables) {
            const l = t.label.trim().toLowerCase();
            if (!l) return "Hay una mesa sin nombre.";
            if (labels.has(l)) return `El nombre “${t.label}” está repetido.`;
            labels.add(l);
            if (!fits(f, t, t.key)) return `La mesa ${t.label} está encimada o fuera del plano.`;
        }
        total += f.tables.length;
        if (f.labels.some((l) => !l.text.trim())) return "Hay un rótulo vacío.";
    }
    return total > PLAN.tables ? PLAN_ERRORS.TOO_MANY_TABLES : null;
}

// Sillas alrededor de la mesa: repartidas a la misma distancia por el borde
function chairsOf(t: PlanTable) {
    const { w, h } = sizeOf(t);
    const out: { x: number; y: number }[] = [];
    if (t.shape === "round") {
        const r = w / 2 + 0.32;
        for (let i = 0; i < t.seats; i++) {
            const a = -Math.PI / 2 + (i / t.seats) * Math.PI * 2;
            out.push({ x: t.x + w / 2 + Math.cos(a) * r, y: t.y + h / 2 + Math.sin(a) * r });
        }
        return out;
    }
    const gap = 0.32;
    // Taburete o individual: silla abajo (y arriba si son dos)
    if (w === 1 && h === 1) {
        out.push({ x: t.x + 0.5, y: t.y + 1 + gap });
        if (t.seats > 1) out.push({ x: t.x + 0.5, y: t.y - gap });
        return out;
    }
    const per = 2 * (w + h);
    for (let i = 0; i < t.seats; i++) {
        let d = ((i + 0.5) / t.seats) * per;
        if (d < w) { out.push({ x: t.x + d, y: t.y - gap }); continue; }
        d -= w;
        if (d < h) { out.push({ x: t.x + w + gap, y: t.y + d }); continue; }
        d -= h;
        if (d < w) { out.push({ x: t.x + w - d, y: t.y + h + gap }); continue; }
        d -= w;
        out.push({ x: t.x - gap, y: t.y + h - d });
    }
    return out;
}

function TableShape({ t, state }: { t: PlanTable; state: "idle" | "selected" | "invalid" }) {
    const { w, h } = sizeOf(t);
    const cls = `ad-plan-table ad-plan-table--${state}`;
    const isRound = t.shape === "round" || t.shape === "bar";
    return (
        <g className={cls}>
            {chairsOf(t).map((c, i) => <circle key={i} className="ad-plan-chair" cx={c.x} cy={c.y} r={0.18} />)}
            {isRound
                ? <ellipse className="ad-plan-top" cx={t.x + w / 2} cy={t.y + h / 2} rx={w / 2 - 0.08} ry={h / 2 - 0.08} />
                : <rect className="ad-plan-top" x={t.x + 0.08} y={t.y + 0.08} width={w - 0.16} height={h - 0.16} rx={0.12} />}
            <text className="ad-plan-name" x={t.x + w / 2} y={t.y + h / 2} fontSize={w === 1 ? 0.42 : 0.62}>{t.label}</text>
        </g>
    );
}

type Drag =
    | { kind: "table"; key: string; dx: number; dy: number; x: number; y: number; moved: boolean }
    | { kind: "label"; index: number; dx: number; dy: number; x: number; y: number }
    | { kind: "wall"; x1: number; y1: number; x2: number; y2: number }
    | { kind: "wallMove"; index: number; sx: number; sy: number; ox: number; oy: number }
    | { kind: "wallEnd"; index: number; end: 1 | 2; x: number; y: number };
type Selection = { kind: "table"; key: string } | { kind: "label"; index: number } | { kind: "wall"; index: number } | null;

// Pared recta: el punto que se arrastra se alinea con el otro extremo
const straight = (fx: number, fy: number, x: number, y: number) =>
    Math.abs(x - fx) >= Math.abs(y - fy) ? { x, y: fy } : { x: fx, y };
// Cuánto se puede correr una pared entera sin salir del plano
const wallShift = (w: PlanWall, f: PlanFloor, dx: number, dy: number) => ({
    dx: Math.min(f.width - Math.max(w.x1, w.x2), Math.max(-Math.min(w.x1, w.x2), dx)),
    dy: Math.min(f.height - Math.max(w.y1, w.y2), Math.max(-Math.min(w.y1, w.y2), dy)),
});

function PlanSection({ ctx }: { ctx: Ctx }) {
    const branches = ctx.data.branches.filter((b) => b.status === "active");
    const [branchId, setBranchId] = useState<string>(branches[0]?.id ?? "");
    const [floors, setFloors] = useState<PlanFloor[] | null>(null);
    const [version, setVersion] = useState(0);
    const [history, setHistory] = useState<PlanFloor[][]>([]);
    const [dirty, setDirty] = useState(false);
    const [floorKey, setFloorKey] = useState<string>("");
    const [tool, setTool] = useState<Tool>("select");
    const [shape, setShape] = useState<Shape>("square");
    const [sel, setSel] = useState<Selection>(null);
    const [drag, setDrag] = useState<Drag | null>(null);
    const [hint, setHint] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const planRef = useRef<HTMLDivElement | null>(null);

    const load = useCallback(async (id: string) => {
        if (!id) return;
        setFloors(null); setLoadError(null); setSel(null); setHistory([]); setDirty(false);
        try {
            const { data } = await http.get(`/admin/branches/${encodeURIComponent(id)}/floor-plan`);
            const list: PlanFloor[] = Array.isArray(data?.floors) && data.floors.length ? data.floors : [blankFloor("Planta baja")];
            setFloors(list);
            setVersion(Number(data?.version) || 0);
            setFloorKey(list[0].key);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setLoadError(e.message);
        }
    }, [ctx]);
    useEffect(() => { load(branchId); }, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps

    const floor = floors?.find((f) => f.key === floorKey) ?? floors?.[0] ?? null;

    const commit = (next: PlanFloor[]) => {
        if (!floors) return;
        setHistory((h) => [...h.slice(-49), floors]);
        setFloors(next);
        setDirty(true);
        act.setOk(null);
    };
    const updateFloor = (fn: (f: PlanFloor) => PlanFloor) => {
        if (!floors || !floor) return;
        commit(floors.map((f) => (f.key === floor.key ? fn(f) : f)));
    };
    const undo = () => {
        if (!history.length) return;
        setFloors(history[history.length - 1]);
        setHistory((h) => h.slice(0, -1));
        setSel(null);
        setDirty(true);
    };
    const flash = (msg: string) => { setHint(msg); window.setTimeout(() => setHint((h) => (h === msg ? null : h)), 2600); };

    // Coordenadas del puntero en unidades de grilla
    const toGrid = (clientX: number, clientY: number) => {
        const svg = svgRef.current;
        const m = svg?.getScreenCTM();
        if (!svg || !m) return { x: 0, y: 0 };
        const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
        return { x: p.x, y: p.y };
    };
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

    const onBackgroundDown = (e: ReactPointerEvent<SVGSVGElement>) => {
        if (!floor || !floors) return;
        const p = toGrid(e.clientX, e.clientY);
        if (tool === "table") {
            if (floor.tables.length >= PLAN.tables) return flash(PLAN_ERRORS.TOO_MANY_TABLES);
            const s = SHAPES[shape];
            const t: PlanTable = {
                key: newKey(), label: nextTableLabel(floors), shape, rot: 0, seats: s.seats,
                x: clamp(Math.round(p.x - s.w / 2), 0, floor.width - s.w), y: clamp(Math.round(p.y - s.h / 2), 0, floor.height - s.h),
            };
            if (!fits(floor, t)) return flash("No entra ahí: pisa otra mesa.");
            updateFloor((f) => ({ ...f, tables: [...f.tables, t] }));
            setSel({ kind: "table", key: t.key });
        } else if (tool === "wall") {
            if (floor.walls.length >= PLAN.walls) return flash(`Máximo ${PLAN.walls} paredes por planta.`);
            const x = clamp(Math.round(p.x), 0, floor.width), y = clamp(Math.round(p.y), 0, floor.height);
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag({ kind: "wall", x1: x, y1: y, x2: x, y2: y });
        } else if (tool === "label") {
            if (floor.labels.length >= PLAN.labels) return flash(`Máximo ${PLAN.labels} rótulos por planta.`);
            const l: PlanLabel = { x: clamp(Math.round(p.x), 0, floor.width), y: clamp(Math.round(p.y), 0, floor.height), text: "Rótulo" };
            updateFloor((f) => ({ ...f, labels: [...f.labels, l] }));
            setSel({ kind: "label", index: floor.labels.length });
            setTool("select");
        } else {
            setSel(null);
        }
    };

    const onTableDown = (e: ReactPointerEvent, t: PlanTable) => {
        e.stopPropagation();
        if (tool === "erase") { updateFloor((f) => ({ ...f, tables: f.tables.filter((o) => o.key !== t.key) })); setSel(null); return; }
        if (tool !== "select") { setTool("select"); }
        const p = toGrid(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        setSel({ kind: "table", key: t.key });
        setDrag({ kind: "table", key: t.key, dx: p.x - t.x, dy: p.y - t.y, x: t.x, y: t.y, moved: false });
    };
    const onLabelDown = (e: ReactPointerEvent, index: number) => {
        e.stopPropagation();
        if (!floor) return;
        if (tool === "erase") { updateFloor((f) => ({ ...f, labels: f.labels.filter((_, i) => i !== index) })); setSel(null); return; }
        const l = floor.labels[index];
        const p = toGrid(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        setSel({ kind: "label", index });
        setDrag({ kind: "label", index, dx: p.x - l.x, dy: p.y - l.y, x: l.x, y: l.y });
    };
    const onWallDown = (e: ReactPointerEvent, index: number) => {
        if (tool === "erase") {
            e.stopPropagation();
            updateFloor((f) => ({ ...f, walls: f.walls.filter((_, i) => i !== index) }));
            setSel(null);
            return;
        }
        if (tool !== "select") return; // con "Pared" se puede arrancar una pared nueva encima de otra
        e.stopPropagation();
        const p = toGrid(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        setSel({ kind: "wall", index });
        setDrag({ kind: "wallMove", index, sx: Math.round(p.x), sy: Math.round(p.y), ox: 0, oy: 0 });
    };
    const onHandleDown = (e: ReactPointerEvent, index: number, end: 1 | 2) => {
        e.stopPropagation();
        if (!floor) return;
        const w = floor.walls[index];
        svgRef.current?.setPointerCapture(e.pointerId);
        setDrag({ kind: "wallEnd", index, end, x: end === 1 ? w.x1 : w.x2, y: end === 1 ? w.y1 : w.y2 });
    };
    // Pared con el arrastre en curso aplicado (para dibujarla mientras se mueve)
    const wallPreview = (w: PlanWall, i: number): PlanWall => {
        if (drag?.kind === "wallMove" && drag.index === i) return { x1: w.x1 + drag.ox, y1: w.y1 + drag.oy, x2: w.x2 + drag.ox, y2: w.y2 + drag.oy };
        if (drag?.kind === "wallEnd" && drag.index === i) return drag.end === 1 ? { ...w, x1: drag.x, y1: drag.y } : { ...w, x2: drag.x, y2: drag.y };
        return w;
    };

    const onMove = (e: ReactPointerEvent) => {
        if (!drag || !floor) return;
        const p = toGrid(e.clientX, e.clientY);
        if (drag.kind === "table") {
            const t = floor.tables.find((o) => o.key === drag.key);
            if (!t) return;
            const s = sizeOf(t);
            const x = clamp(Math.round(p.x - drag.dx), 0, floor.width - s.w), y = clamp(Math.round(p.y - drag.dy), 0, floor.height - s.h);
            if (x !== drag.x || y !== drag.y) setDrag({ ...drag, x, y, moved: true });
        } else if (drag.kind === "label") {
            setDrag({ ...drag, x: clamp(Math.round(p.x - drag.dx), 0, floor.width), y: clamp(Math.round(p.y - drag.dy), 0, floor.height) });
        } else if (drag.kind === "wallMove") {
            const w = floor.walls[drag.index];
            if (!w) return;
            const { dx, dy } = wallShift(w, floor, Math.round(p.x) - drag.sx, Math.round(p.y) - drag.sy);
            if (dx !== drag.ox || dy !== drag.oy) setDrag({ ...drag, ox: dx, oy: dy });
        } else if (drag.kind === "wallEnd") {
            const w = floor.walls[drag.index];
            if (!w) return;
            const fixed = drag.end === 1 ? { x: w.x2, y: w.y2 } : { x: w.x1, y: w.y1 };
            const pt = straight(fixed.x, fixed.y, clamp(Math.round(p.x), 0, floor.width), clamp(Math.round(p.y), 0, floor.height));
            if (pt.x !== drag.x || pt.y !== drag.y) setDrag({ ...drag, x: pt.x, y: pt.y });
        } else {
            let x2 = clamp(Math.round(p.x), 0, floor.width), y2 = clamp(Math.round(p.y), 0, floor.height);
            if (Math.abs(x2 - drag.x1) >= Math.abs(y2 - drag.y1)) y2 = drag.y1; else x2 = drag.x1;
            setDrag({ ...drag, x2, y2 });
        }
    };
    const onUp = () => {
        if (!drag || !floor) return;
        if (drag.kind === "table" && drag.moved) {
            const t = floor.tables.find((o) => o.key === drag.key);
            if (t && fits(floor, { ...t, x: drag.x, y: drag.y }, t.key)) {
                updateFloor((f) => ({ ...f, tables: f.tables.map((o) => (o.key === t.key ? { ...o, x: drag.x, y: drag.y } : o)) }));
            } else flash("Ahí pisa otra mesa: volvió a su lugar.");
        } else if (drag.kind === "label") {
            const l = floor.labels[drag.index];
            if (l && (l.x !== drag.x || l.y !== drag.y)) updateFloor((f) => ({ ...f, labels: f.labels.map((o, i) => (i === drag.index ? { ...o, x: drag.x, y: drag.y } : o)) }));
        } else if (drag.kind === "wallMove" && (drag.ox || drag.oy)) {
            const moved = wallPreview(floor.walls[drag.index], drag.index);
            updateFloor((f) => ({ ...f, walls: f.walls.map((w, i) => (i === drag.index ? moved : w)) }));
        } else if (drag.kind === "wallEnd") {
            const w = floor.walls[drag.index];
            const next = wallPreview(w, drag.index);
            if (next.x1 === next.x2 && next.y1 === next.y2) flash("La pared no puede quedar sin largo: volvió como estaba.");
            else if (next.x1 !== w.x1 || next.y1 !== w.y1 || next.x2 !== w.x2 || next.y2 !== w.y2) {
                updateFloor((f) => ({ ...f, walls: f.walls.map((o, i) => (i === drag.index ? next : o)) }));
            }
        } else if (drag.kind === "wall" && (drag.x1 !== drag.x2 || drag.y1 !== drag.y2)) {
            const w = { x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2 };
            updateFloor((f) => ({ ...f, walls: [...f.walls, w] }));
        }
        setDrag(null);
    };

    const selTable = sel?.kind === "table" ? floor?.tables.find((t) => t.key === sel.key) ?? null : null;
    const selLabel = sel?.kind === "label" ? floor?.labels[sel.index] ?? null : null;
    const selWall = sel?.kind === "wall" ? floor?.walls[sel.index] ?? null : null;
    const removeWall = (index: number) => { updateFloor((f) => ({ ...f, walls: f.walls.filter((_, i) => i !== index) })); setSel(null); };
    const patchTable = (patch: Partial<PlanTable>) => {
        if (!selTable || !floor) return;
        const next = { ...selTable, ...patch };
        if ((patch.rot !== undefined || patch.shape !== undefined) && !fits(floor, next, selTable.key)) return flash("Girada no entra: hacele lugar primero.");
        updateFloor((f) => ({ ...f, tables: f.tables.map((t) => (t.key === selTable.key ? next : t)) }));
    };

    // Teclado: flechas mueven, R gira, Supr borra (la mesa o pared elegida)
    const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
        const tag = (e.target as HTMLElement).tagName;
        if (!floor || tag === "INPUT" || tag === "SELECT") return;
        const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (selWall && sel?.kind === "wall") {
            if (moves[e.key]) {
                e.preventDefault();
                const { dx, dy } = wallShift(selWall, floor, moves[e.key][0], moves[e.key][1]);
                if (dx || dy) updateFloor((f) => ({ ...f, walls: f.walls.map((w, i) => (i === sel.index ? { x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy } : w)) }));
            } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeWall(sel.index); }
            return;
        }
        if (!selTable) return;
        if (moves[e.key]) {
            e.preventDefault();
            const n = { ...selTable, x: selTable.x + moves[e.key][0], y: selTable.y + moves[e.key][1] };
            if (fits(floor, n, selTable.key)) patchTable({ x: n.x, y: n.y });
        } else if (e.key === "r" || e.key === "R") patchTable({ rot: selTable.rot === 90 ? 0 : 90 });
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); updateFloor((f) => ({ ...f, tables: f.tables.filter((t) => t.key !== selTable.key) })); setSel(null); }
    };

    const resizeFloor = (patch: { width?: number; height?: number }) => {
        if (!floor) return;
        const next = { ...floor, ...patch };
        const outside = next.tables.some((t) => !fits({ ...next, tables: [] }, t)) || next.walls.some((w) => Math.max(w.x1, w.x2) > next.width || Math.max(w.y1, w.y2) > next.height)
            || next.labels.some((l) => l.x > next.width || l.y > next.height);
        if (outside) return flash("Hay elementos en esa zona: movelos antes de achicar.");
        updateFloor(() => next);
    };
    const addFloor = () => {
        if (!floors || floors.length >= PLAN.floors) return;
        const f = blankFloor(`Planta ${floors.length + 1}`);
        commit([...floors, f]);
        setFloorKey(f.key);
        setSel(null);
    };
    const removeFloor = () => {
        if (!floors || !floor || floors.length < 2) return;
        if (floor.tables.length) return flash("Quitá las mesas de esta planta antes de borrarla.");
        const rest = floors.filter((f) => f.key !== floor.key);
        commit(rest);
        setFloorKey(rest[0].key);
    };

    const issue = floors ? planIssue(floors) : null;
    const save = async () => {
        if (!floors) return;
        if (issue) return act.setError(issue);
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        // Solo los campos que el back acepta (lista blanca también acá)
        const clean = floors.map((f) => ({
            key: f.key, name: f.name.trim(), width: f.width, height: f.height,
            tables: f.tables.map((t) => ({ key: t.key, label: t.label.trim(), shape: t.shape, x: t.x, y: t.y, rot: t.rot, seats: t.seats })),
            walls: f.walls.map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 })),
            labels: f.labels.map((l) => ({ x: l.x, y: l.y, text: l.text.trim() })),
        }));
        const sentPin = pin;
        setPin("");
        try {
            act.setError(null);
            const { data } = await http.put(`/admin/branches/${encodeURIComponent(branchId)}/floor-plan`, { version, floors: clean, pin: sentPin });
            setVersion(Number(data?.version) || version + 1);
            setDirty(false);
            setHistory([]);
            act.setOk("Plano guardado. Los equipos del local ya ven el nuevo.");
        } catch (err) {
            const code = (err as any)?.response?.data?.code;
            if (code && PLAN_ERRORS[code]) return act.setError(PLAN_ERRORS[code]);
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else act.setError(e.message);
        }
    };

    if (!branches.length) return <section className="ad-section"><p className="ad-empty">Primero creá un local.</p></section>;

    const seatsTotal = floors?.reduce((n, f) => n + f.tables.reduce((m, t) => m + t.seats, 0), 0) ?? 0;
    const tablesTotal = floors?.reduce((n, f) => n + f.tables.length, 0) ?? 0;
    const shownTables = floor?.tables.map((t) => (drag?.kind === "table" && drag.key === t.key ? { ...t, x: drag.x, y: drag.y } : t)) ?? [];
    const dragInvalid = drag?.kind === "table" && floor ? (() => { const t = floor.tables.find((o) => o.key === drag.key); return !!t && !fits(floor, { ...t, x: drag.x, y: drag.y }, t.key); })() : false;

    return (
        <section className="ad-section" aria-labelledby="ad-pl-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>03</span> / Plano · {tablesTotal} mesas · {seatsTotal} comensales</p>
                    <h1 id="ad-pl-title" className="ad-title">Mesas y salón</h1>
                </div>
                {branches.length > 1 && (
                    <label className="ad-field"><span className="ad-label">Local</span>
                        <select className="ad-input" value={branchId} disabled={dirty} onChange={(e) => setBranchId(e.target.value)}>
                            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select></label>
                )}
            </header>
            <p className="ad-text">Dibujá cada planta como la ve el camarero: mesas con su número, paredes y rótulos. El tamaño de cada mesa sale de su forma (un bloque, cuatro personas; dos, seis; tres, ocho).</p>

            {loadError && <Notice kind="error">{loadError}</Notice>}
            {!floors && !loadError && <p className="ad-meta">Cargando plano…</p>}

            {floors && floor && (
                <div className="ad-plan" ref={planRef} tabIndex={-1} onKeyDown={onKey}>
                    <div className="ad-plan-floors" role="tablist" aria-label="Plantas">
                        {floors.map((f) => (
                            <button key={f.key} type="button" role="tab" aria-selected={f.key === floor.key}
                                className={`ad-day ${f.key === floor.key ? "ad-day--on" : ""}`} onClick={() => { setFloorKey(f.key); setSel(null); }}>
                                {f.name || "Sin nombre"}
                            </button>
                        ))}
                        {floors.length < PLAN.floors && <button type="button" className="ad-preset" onClick={addFloor}>+ Planta</button>}
                    </div>

                    <div className="ad-grid">
                        <label className="ad-field"><span className="ad-label">Nombre de la planta</span>
                            <input className="ad-input" maxLength={40} value={floor.name} onChange={(e) => updateFloor((f) => ({ ...f, name: e.target.value }))} /></label>
                        <label className="ad-field"><span className="ad-label">Ancho (celdas)</span>
                            <input className="ad-input" type="number" min={PLAN.minW} max={PLAN.maxW} value={floor.width}
                                onChange={(e) => resizeFloor({ width: clamp(Number(e.target.value) || PLAN.minW, PLAN.minW, PLAN.maxW) })} /></label>
                        <label className="ad-field"><span className="ad-label">Largo (celdas)</span>
                            <input className="ad-input" type="number" min={PLAN.minH} max={PLAN.maxH} value={floor.height}
                                onChange={(e) => resizeFloor({ height: clamp(Number(e.target.value) || PLAN.minH, PLAN.minH, PLAN.maxH) })} /></label>
                    </div>

                    <div className="ad-plan-tools">
                        <div className="ad-presets" role="toolbar" aria-label="Herramientas del plano">
                            {TOOLS.map((t) => (
                                <button key={t.id} type="button" aria-pressed={tool === t.id} className={`ad-day ${tool === t.id ? "ad-day--on" : ""}`}
                                    onClick={() => { setTool(t.id); setSel(null); }}>{t.label}</button>
                            ))}
                        </div>
                        <div className="ad-actions ad-actions--tight">
                            <button type="button" className="ad-line" disabled={!history.length} onClick={undo}>Deshacer</button>
                            {floors.length > 1 && <button type="button" className="ad-line ad-line--danger" onClick={removeFloor}>Borrar planta</button>}
                        </div>
                    </div>
                    {tool === "table" && (
                        <div className="ad-presets" aria-label="Forma de la mesa">
                            {(Object.keys(SHAPES) as Shape[]).map((s) => (
                                <button key={s} type="button" aria-pressed={shape === s} className={`ad-preset ${shape === s ? "ad-preset--on" : ""}`} onClick={() => setShape(s)}>{SHAPES[s].label}</button>
                            ))}
                        </div>
                    )}
                    <p className="ad-meta" aria-live="polite">{hint ?? TOOLS.find((t) => t.id === tool)?.hint}</p>

                    <div className="ad-plan-stage">
                        <svg ref={svgRef} className={`ad-plan-svg ad-plan-svg--${tool}`} viewBox={`-1 -1 ${floor.width + 2} ${floor.height + 2}`}
                            role="img" aria-label={`Plano de ${floor.name}: ${floor.tables.length} mesas`}
                            onPointerDownCapture={() => planRef.current?.focus({ preventScroll: true })}
                            onPointerDown={onBackgroundDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
                            <rect className="ad-plan-floor" x={0} y={0} width={floor.width} height={floor.height} />
                            <g className="ad-plan-grid">
                                {Array.from({ length: floor.width - 1 }, (_, i) => <line key={`v${i}`} x1={i + 1} y1={0} x2={i + 1} y2={floor.height} />)}
                                {Array.from({ length: floor.height - 1 }, (_, i) => <line key={`h${i}`} x1={0} y1={i + 1} x2={floor.width} y2={i + 1} />)}
                            </g>
                            {floor.walls.map((raw, i) => {
                                const w = wallPreview(raw, i);
                                const on = sel?.kind === "wall" && sel.index === i;
                                return (
                                    <g key={i} className="ad-plan-wall-g" onPointerDown={(e) => onWallDown(e, i)}>
                                        <line className="ad-plan-wall-hit" x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />
                                        <line className={`ad-plan-wall ${on ? "ad-plan-wall--on" : ""}`} x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />
                                    </g>
                                );
                            })}
                            {drag?.kind === "wall" && <line className="ad-plan-wall ad-plan-wall--draft" x1={drag.x1} y1={drag.y1} x2={drag.x2} y2={drag.y2} />}
                            {shownTables.map((t) => (
                                <g key={t.key} onPointerDown={(e) => onTableDown(e, t)} className="ad-plan-hit">
                                    <TableShape t={t} state={drag?.kind === "table" && drag.key === t.key && dragInvalid ? "invalid" : selTable?.key === t.key ? "selected" : "idle"} />
                                </g>
                            ))}
                            {floor.labels.map((l, i) => {
                                const pos = drag?.kind === "label" && drag.index === i ? drag : l;
                                return (
                                    <text key={i} className={`ad-plan-label ${sel?.kind === "label" && sel.index === i ? "ad-plan-label--on" : ""}`}
                                        x={pos.x} y={pos.y} onPointerDown={(e) => onLabelDown(e, i)}>{l.text || "…"}</text>
                                );
                            })}
                            {selWall && sel?.kind === "wall" && tool === "select" && (() => {
                                const w = wallPreview(selWall, sel.index);
                                return ([1, 2] as const).map((end) => (
                                    <circle key={end} className="ad-plan-handle" cx={end === 1 ? w.x1 : w.x2} cy={end === 1 ? w.y1 : w.y2} r={0.34}
                                        onPointerDown={(e) => onHandleDown(e, sel.index, end)} />
                                ));
                            })()}
                        </svg>
                    </div>

                    {selTable && (
                        <div className="ad-sign-bar ad-plan-edit" aria-label={`Mesa ${selTable.label}`}>
                            <label className="ad-field"><span className="ad-label">Mesa</span>
                                <input className="ad-input" maxLength={12} value={selTable.label} onChange={(e) => patchTable({ label: e.target.value })} /></label>
                            <label className="ad-field"><span className="ad-label">Comensales</span>
                                <select className="ad-input" value={selTable.seats} onChange={(e) => patchTable({ seats: Number(e.target.value) })}>
                                    {Array.from({ length: SHAPES[selTable.shape].maxSeats }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                                </select></label>
                            <span className="ad-row-sub">{SHAPES[selTable.shape].label}</span>
                            {selTable.shape !== "round" && selTable.shape !== "single" && selTable.shape !== "bar" && selTable.shape !== "square" &&
                                <button type="button" className="ad-line" onClick={() => patchTable({ rot: selTable.rot === 90 ? 0 : 90 })}>Girar</button>}
                            <button type="button" className="ad-line ad-line--danger" onClick={() => { updateFloor((f) => ({ ...f, tables: f.tables.filter((t) => t.key !== selTable.key) })); setSel(null); }}>Quitar mesa</button>
                        </div>
                    )}
                    {selWall && sel?.kind === "wall" && (
                        <div className="ad-sign-bar ad-plan-edit" aria-label="Pared elegida">
                            <span className="ad-row-name ad-row-name--small">Pared · {Math.abs(selWall.x2 - selWall.x1) + Math.abs(selWall.y2 - selWall.y1)} celdas</span>
                            <span className="ad-row-sub">Arrastrala para moverla o estirala desde las puntas. Con el teclado: flechas.</span>
                            <button type="button" className="ad-line ad-line--danger" onClick={() => removeWall(sel.index)}>Quitar pared</button>
                        </div>
                    )}
                    {selLabel && sel?.kind === "label" && (
                        <div className="ad-sign-bar ad-plan-edit">
                            <label className="ad-field ad-field--grow"><span className="ad-label">Rótulo</span>
                                <input className="ad-input" maxLength={30} value={selLabel.text} autoFocus
                                    onChange={(e) => updateFloor((f) => ({ ...f, labels: f.labels.map((l, i) => (i === sel.index ? { ...l, text: e.target.value } : l)) }))} /></label>
                            <button type="button" className="ad-line ad-line--danger" onClick={() => { updateFloor((f) => ({ ...f, labels: f.labels.filter((_, i) => i !== sel.index) })); setSel(null); }}>Quitar rótulo</button>
                        </div>
                    )}

                    <details className="ad-plan-list">
                        <summary className="ad-line">Ver mesas en lista ({floor.tables.length})</summary>
                        <ul className="ad-slot-list">
                            {floor.tables.map((t) => (
                                <li key={t.key} className="ad-slot-row">
                                    <button type="button" className="ad-slot-days ad-plan-pick" onClick={() => { setTool("select"); setSel({ kind: "table", key: t.key }); }}>Mesa {t.label}</button>
                                    <span className="ad-slot-channel">{SHAPES[t.shape].label}</span>
                                    <span className="ad-slot-time">{t.seats} comensales</span>
                                </li>
                            ))}
                        </ul>
                    </details>

                    {issue && dirty && <Notice kind="error">{issue}</Notice>}
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    {act.ok && <Notice kind="ok">{act.ok}</Notice>}
                    <div className="ad-sign-bar">
                        <PinInput id="ad-plan-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                        <button type="button" className="ad-line ad-line--main" disabled={!dirty || !!issue} onClick={save}>Firmar y guardar plano</button>
                        {dirty && <button type="button" className="ad-line" onClick={() => load(branchId)}>Descartar cambios</button>}
                        {dirty && <span className="ad-meta">Cambios sin guardar</span>}
                    </div>
                </div>
            )}
        </section>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Equipos del local
// ═════════════════════════════════════════════════════════════════════════════
// El código de 6 dígitos vive solo en memoria: se muestra una vez y vence a
// los 10 minutos. La tablet lo escribe en /local y genera su propia llave.
function DevicesSection({ ctx }: { ctx: Ctx }) {
    const { branches, devices, limits } = ctx.data;
    const active = branches.filter((b) => b.status === "active");
    const [reveal, setReveal] = useState<{ name: string; code: string; expiresAt: string } | null>(null);
    const localUrl = `${window.location.origin}/local`;

    return (
        <section className="ad-section" aria-labelledby="ad-dv-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>04</span> / Equipos</p>
                    <h1 id="ad-dv-title" className="ad-title">Tablets y pantallas</h1>
                </div>
            </header>
            <p className="ad-text">Solo los equipos que vinculás acá pueden abrir la sala o la cocina, y cada uno queda atado a un local. Si una tablet se pierde o la roban, revocala y deja de funcionar al instante. Hasta {limits.devicesPerBranch} por local.</p>

            {reveal && <PairingCode {...reveal} url={localUrl} onClose={() => setReveal(null)} />}

            {active.map((b) => (
                <div key={b.id} className="ad-block">
                    <p className="ad-kicker"><span>—</span> {b.name}</p>
                    <ul className="ad-list">
                        {devices.filter((d) => d.branchId === b.id).map((d) => <DeviceRow key={d.id} ctx={ctx} d={d} onReveal={setReveal} />)}
                    </ul>
                    {!devices.some((d) => d.branchId === b.id) && <p className="ad-meta">Todavía no hay equipos en este local.</p>}
                    <AddDevice ctx={ctx} branch={b} onReveal={setReveal} />
                </div>
            ))}
        </section>
    );
}

function PairingCode({ name, code, expiresAt, url, onClose }: { name: string; code: string; expiresAt: string; url: string; onClose: () => void }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
    const left = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
    return (
        <div className="ad-reveal" role="dialog" aria-label={`Código para ${name}`}>
            <p className="ad-kicker"><span>!</span> Código para “{name}”: sirve una sola vez</p>
            <p className="ad-code" aria-label={left ? `Código ${code.split("").join(" ")}` : "Código vencido"}>
                {left ? <>{code.slice(0, 3)}<span> </span>{code.slice(3)}</> : "Vencido"}
            </p>
            <p className="ad-meta">{left ? `Vence en ${mm}:${ss}` : "Pedí un código nuevo desde la lista."}</p>
            <ol className="ad-steps">
                <li>En la tablet, abrí <b>{url}</b> (guardala como acceso directo en la pantalla de inicio).</li>
                <li>Escribí el código. La tablet genera su llave privada y queda vinculada a este local.</li>
                <li>Listo: el personal entra tocando su nombre y escribiendo su clave.</li>
            </ol>
            <div className="ad-actions"><button type="button" className="ad-line" onClick={onClose}>Cerrar</button></div>
        </div>
    );
}

function DeviceRow({ ctx, d, onReveal }: { ctx: Ctx; d: Device; onReveal: (r: { name: string; code: string; expiresAt: string }) => void }) {
    const [open, setOpen] = useState(false);
    const [pin, setPin] = useState("");
    const [name, setName] = useState(d.name);
    const act = useAction(ctx);
    const expired = d.status === "pending" && (!d.pairingExpiresAt || new Date(d.pairingExpiresAt).getTime() < Date.now());
    const online = d.status === "active" && !!(d.lastSeenAt && Date.now() - new Date(d.lastSeenAt).getTime() < OFFLINE_MS);

    const signed = async (path: string, after?: (data: any) => void) => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin;
        setPin("");
        await act.run(async () => { const { data } = await http.post(path, { pin: sent }); after?.(data); });
    };
    const rename = async () => {
        if (name.trim().length < 2) return act.setError("El nombre tiene que tener al menos 2 letras.");
        await act.run(async () => { await http.patch(`/admin/devices/${encodeURIComponent(d.id)}`, { name: name.trim() }); return "Nombre guardado."; });
    };

    return (
        <li className="ad-item">
            <div className="ad-item-row">
                <div><p className="ad-row-name">{d.name}</p><p className="ad-row-sub">{d.status === "active" ? `Vinculado ${fmtDate(d.pairedAt)}` : "Sin vincular"}</p></div>
                <span className={`ad-row-cell ${online ? "ad-accent" : d.status === "active" ? "" : "ad-danger"}`}>
                    {d.status === "active" ? (online ? "En uso ahora" : `Visto ${ago(d.lastSeenAt)}`) : expired ? "Código vencido" : "Esperando el código"}
                </span>
                <button type="button" className="ad-line" onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Gestionar"}</button>
            </div>
            {open && (
                <div className="ad-editor">
                    <div className="ad-sign-bar">
                        <label className="ad-field ad-field--grow"><span className="ad-label">Nombre</span>
                            <input className="ad-input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
                        <button type="button" className="ad-line" disabled={act.busy || name.trim() === d.name} onClick={rename}>Guardar nombre</button>
                    </div>
                    <div className="ad-sign-bar">
                        <PinInput id={`ad-d-${d.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                        {d.status === "pending" && (
                            <button type="button" className="ad-line ad-line--main" disabled={act.busy}
                                onClick={() => signed(`/admin/devices/${encodeURIComponent(d.id)}/code`, (data) => {
                                    if (typeof data?.code === "string") onReveal({ name: d.name, code: data.code, expiresAt: data.expiresAt });
                                })}>Código nuevo</button>
                        )}
                        <button type="button" className="ad-line ad-line--danger" disabled={act.busy}
                            onClick={() => signed(`/admin/devices/${encodeURIComponent(d.id)}/revoke`)}>{d.status === "active" ? "Revocar equipo" : "Cancelar"}</button>
                    </div>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    {act.ok && <Notice kind="ok">{act.ok}</Notice>}
                </div>
            )}
        </li>
    );
}

function AddDevice({ ctx, branch, onReveal }: { ctx: Ctx; branch: Branch; onReveal: (r: { name: string; code: string; expiresAt: string }) => void }) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (name.trim().length < 2) return act.setError("Poné un nombre, por ejemplo “Tablet barra”.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin;
        setPin("");
        const done = await act.run(async () => {
            const { data } = await http.post(`/admin/branches/${encodeURIComponent(branch.id)}/devices`, { name: name.trim(), pin: sent });
            if (typeof data?.code === "string") onReveal({ name: name.trim(), code: data.code, expiresAt: data.expiresAt });
        });
        if (done) { setOpen(false); setName(""); }
    };
    if (!open) return <button type="button" className="ad-line" onClick={() => setOpen(true)}>Vincular equipo →</button>;
    return (
        <form className="ad-sign" onSubmit={submit}>
            <label className="ad-field"><span className="ad-label">Nombre del equipo</span>
                <input className="ad-input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Tablet sala 1" /></label>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id={`ad-nd-${branch.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y generar código</button>
                <button type="button" className="ad-line" onClick={() => setOpen(false)}>Cancelar</button>
            </div>
        </form>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Panel
// ═════════════════════════════════════════════════════════════════════════════
const SECTIONS = [
    { id: "resumen", label: "Resumen", render: (ctx: Ctx) => <SummarySection ctx={ctx} /> },
    { id: "locales", label: "Locales", render: (ctx: Ctx) => <BranchesSection ctx={ctx} /> },
    { id: "plano", label: "Plano", render: (ctx: Ctx) => <PlanSection ctx={ctx} /> },
    { id: "equipos", label: "Equipos", render: (ctx: Ctx) => <DevicesSection ctx={ctx} /> },
    { id: "impresoras", label: "Impresoras", render: (ctx: Ctx) => <PrintersSection ctx={ctx} /> },
    { id: "personal", label: "Personal", render: (ctx: Ctx) => <StaffSection ctx={ctx} /> },
] as const satisfies ReadonlyArray<{ id: string; label: string; render: (ctx: Ctx) => ReactNode }>;
type SectionId = (typeof SECTIONS)[number]["id"];

const STORAGE_KEY = "dd_admin_tab";
const isSectionId = (v: unknown): v is SectionId => SECTIONS.some((s) => s.id === v);
function readStoredSection(): SectionId {
    try {
        const v = localStorage.getItem(STORAGE_KEY);
        return isSectionId(v) ? v : "resumen";
    } catch {
        return "resumen";
    }
}

// "checking" → esperando al servidor · "ok" → dueño real · "threat" → incidente + ban
// "refresh" → le acaban de dar el rol · "blocked" → IP bloqueada · "banned" · "not-verified"
// "disabled" → restaurante desactivado por DeepDev · "denied" → sin sesión válida
type AccessStatus = "checking" | "ok" | "threat" | "refresh" | "blocked" | "banned" | "not-verified" | "disabled" | "denied";

export default function AdminDashboard() {
    const { theme } = UseTheme();
    const [active, setActive] = useState<SectionId>(readStoredSection);
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);
    const [access, setAccess] = useState<AccessStatus>("checking");
    const [incidentId, setIncidentId] = useState<string | null>(null);
    const [blockedMin, setBlockedMin] = useState<number | null>(null);
    const [data, setData] = useState<Overview | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const verifyStartedRef = useRef(false);

    // ── Verificación de acceso contra el servidor (antes de pedir cualquier dato)
    useEffect(() => {
        if (verifyStartedRef.current) return; // StrictMode corre los efectos dos veces
        verifyStartedRef.current = true;
        axios.post(`${API}/security/verify-admin-access`, { path: window.location.pathname, tab: readStoredSection() }, { withCredentials: true, timeout: 60000 })
            .then((res) => setAccess(res.data?.ok === true ? "ok" : "denied"))
            .catch((err) => {
                const d = err.response?.data;
                switch (d?.code) {
                    case "SECURITY_THREAT": setIncidentId(typeof d.incidentId === "string" ? d.incidentId : null); setAccess("threat"); return;
                    case "SESSION_REFRESH_REQUIRED": setAccess("refresh"); return;
                    case "IP_BLOCKED": setBlockedMin(typeof d.retryAfterMinutes === "number" ? d.retryAfterMinutes : null); setAccess("blocked"); return;
                    case "USER_BANNED": setAccess("banned"); return;
                    case "auth/email-not-verified": setAccess("not-verified"); return;
                    default: setAccess("denied");
                }
            });
    }, []);

    const onApiError = useCallback((e: ApiError) => setAccess(e.disabled ? "disabled" : "denied"), []);

    const reload = useCallback(async () => {
        try {
            const { data } = await http.get<Overview>("/admin/overview");
            setData(data);
            setLoadError(null);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) onApiError(e);
            else setLoadError(e.message);
        }
    }, [onApiError]);

    useEffect(() => { if (access === "ok") reload(); }, [access, reload]);

    const ctx = useMemo<Ctx | null>(() => (data ? { data, reload, onApiError } : null), [data, reload, onApiError]);

    const selectSection = (id: SectionId) => {
        setActive(id);
        try { localStorage.setItem(STORAGE_KEY, id); } catch { /* sin storage: no se recuerda */ }
    };
    const handleKeyDown = (e: KeyboardEvent<HTMLButtonElement>, index: number) => {
        const last = SECTIONS.length - 1;
        let next: number | null = null;
        if (e.key === "ArrowRight") next = index === last ? 0 : index + 1;
        if (e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
        if (e.key === "Home") next = 0;
        if (e.key === "End") next = last;
        if (next === null) return;
        e.preventDefault();
        selectSection(SECTIONS[next].id);
        tabRefs.current[next]?.focus();
    };
    const current = SECTIONS.find((s) => s.id === active) ?? SECTIONS[0];

    if (access === "checking") return <Loader />;
    if (access === "threat") return (
        <Error errorMessage={
            "Amenaza de seguridad detectada: intento de acceso no autorizado al panel del restaurante. " +
            "El incidente fue registrado con los datos de tu sesión y tu cuenta fue suspendida." +
            (incidentId ? ` Incidente: ${incidentId}` : "")
        } />
    );
    if (access === "refresh") return <Error errorMessage={"Tu cuenta se actualizó. Cerrá sesión y volvé a ingresar para acceder al panel."} />;
    if (access === "blocked") return <Error errorMessage={"Se detectaron demasiados intentos de acceso desde tu conexión. El acceso quedó bloqueado temporalmente" + (blockedMin ? `: probá de nuevo en ${blockedMin} min.` : ".")} />;
    if (access === "banned") return <Error errorMessage={"Esta cuenta está suspendida. Contactate con DeepDev."} />;
    if (access === "not-verified") return <Error errorMessage={"Verificá tu email antes de ingresar."} />;
    if (access === "disabled") return <Error errorMessage={"El restaurante está desactivado temporalmente. Contactate con DeepDev."} />;
    if (access !== "ok") return <Error errorMessage={"No autorizado, por favor inicia sesión."} />;
    if (!ctx) return loadError ? <Error errorMessage={loadError} /> : <Loader />;

    return (
        <div className={`ad-root ${theme === "light" ? "theme-light" : "theme-dark"}`}>
            <div className="ad-bar">
                <div className="ad-bar-inner">
                    <nav className="ad-tabs" role="tablist" aria-label="Secciones del panel del restaurante">
                        {SECTIONS.map((s, i) => {
                            const selected = s.id === active;
                            return (
                                <button key={s.id} ref={(el) => { tabRefs.current[i] = el; }} id={`ad-tab-${s.id}`} role="tab" type="button"
                                    aria-selected={selected} aria-controls={`ad-panel-${s.id}`} tabIndex={selected ? 0 : -1}
                                    className={`ad-tab ${selected ? "ad-tab--active" : ""}`} onClick={() => selectSection(s.id)} onKeyDown={(e) => handleKeyDown(e, i)}>
                                    {s.label}
                                </button>
                            );
                        })}
                    </nav>
                    {!ctx.data.owner.hasPin && <button type="button" className="ad-line ad-line--main" onClick={() => selectSection("resumen")}>Creá tu clave de firma</button>}
                </div>
            </div>
            <div className="ad-content" role="tabpanel" id={`ad-panel-${current.id}`} aria-labelledby={`ad-tab-${current.id}`}>
                {current.render(ctx)}
            </div>
        </div>
    );
}