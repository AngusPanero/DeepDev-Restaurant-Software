import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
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
// banea. Lo sensible (locales, impresoras, personal) se firma con la clave del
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
interface Overview {
    currency: string;
    limits: { printersPerBranch: number };
    restaurant: { name: string; country: Country; product: "web" | "web_app"; modules: string[]; maxBranches: number; branchCount: number };
    owner: { name: string; hasPin: boolean; pinLocked: boolean };
    branches: Branch[]; printers: Printer[]; employees: Employee[];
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
const DAYS = [{ v: 1, l: "Lunes" }, { v: 2, l: "Martes" }, { v: 3, l: "Miércoles" }, { v: 4, l: "Jueves" }, { v: 5, l: "Viernes" }, { v: 6, l: "Sábado" }, { v: 0, l: "Domingo" }];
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
    "ordering.lastOrderMinutes": "último pedido", "ordering.maxOrdersPer15Min": "tope de pedidos", "ordering.slots": "franjas",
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

    const setSlot = (i: number, patch: Partial<Slot>) => setSlots((s) => s.map((x, k) => (k === i ? { ...x, ...patch } : x)));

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
                            <div className="ad-slots">
                                <p className="ad-label">Franjas horarias</p>
                                {slots.map((s, i) => (
                                    <div key={i} className="ad-slot">
                                        <select className="ad-input" value={s.day} onChange={(e) => setSlot(i, { day: Number(e.target.value) })}>{DAYS.map((d) => <option key={d.v} value={d.v}>{d.l}</option>)}</select>
                                        <select className="ad-input" value={s.channel} onChange={(e) => setSlot(i, { channel: e.target.value as Slot["channel"] })}>
                                            <option value="pickup">Retiro</option><option value="delivery">Delivery</option>
                                        </select>
                                        <input className="ad-input" type="time" value={s.open} onChange={(e) => setSlot(i, { open: e.target.value })} />
                                        <input className="ad-input" type="time" value={s.close} onChange={(e) => setSlot(i, { close: e.target.value })} />
                                        <button type="button" className="ad-line ad-line--danger" onClick={() => setSlots((x) => x.filter((_, k) => k !== i))}>Quitar</button>
                                    </div>
                                ))}
                                {slots.length < 42 && <button type="button" className="ad-line" onClick={() => setSlots((x) => [...x, { channel: "pickup", day: 1, open: "12:00", close: "15:00" }])}>Agregar franja</button>}
                            </div>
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
                    <p className="ad-kicker"><span>03</span> / Impresoras</p>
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
                    <p className="ad-kicker"><span>04</span> / Personal</p>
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
//  Panel
// ═════════════════════════════════════════════════════════════════════════════
const SECTIONS = [
    { id: "resumen", label: "Resumen", render: (ctx: Ctx) => <SummarySection ctx={ctx} /> },
    { id: "locales", label: "Locales", render: (ctx: Ctx) => <BranchesSection ctx={ctx} /> },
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