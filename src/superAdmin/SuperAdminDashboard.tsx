import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
import axios from "axios";
import Loader from "../loader/Loader";
import Error from "../processMessages/Error";
import "./superAdminDashboard.css";
import { UseTheme } from "../contexts/ThemeContext";

// ─────────────────────────────────────────────────────────────────────────────
// Panel de DeepDev (superadmin): restaurantes, locales y cuenta del dueño.
//
// Igual que AdminDashboard: NO se renderiza ni pide datos hasta que el servidor
// confirme con el token firmado que la cuenta es superadmin. Si alguien llega
// acá rompiendo el PrivateRoute (Burp), el servidor registra el incidente y banea.
// Todo lo que cambia algo va con la clave de firma; el back la vuelve a exigir.
// ─────────────────────────────────────────────────────────────────────────────

const API = import.meta.env.VITE_API_URL;
const http = axios.create({ baseURL: API, withCredentials: true, timeout: 20000 });

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
type Country = "ES" | "CH" | "AR";
type Product = "web" | "web_app";
type Status = "active" | "disabled";

interface Restaurant {
    name: string; legalName: string | null; country: Country; contactEmail: string;
    product: Product; modules: string[]; maxBranches: number; branchCount: number;
    status: Status; disabledReason: string | null; disabledAt: string | null; createdAt: string;
}
interface BranchRow { id: string; name: string; city: string | null; street: string | null; timezone: string; languages: string[]; status: string }
interface EmployeeRow { id: string; name: string; role: string; branchIds: string[]; active: boolean }
interface RestaurantData { currency: string; restaurant: Restaurant | null; branches?: BranchRow[]; employees?: EmployeeRow[] }
interface Check { ok: boolean; ms?: number }
interface Monitor {
    generatedAt: string;
    health: { api: { ok: boolean; uptimeMin: number; memoryMb: number }; database: Check; firebase: Check; mail: Check & { code?: string | null }; currency: string };
    security: {
        incidentsLast7d: number; activeLoginLocks: number; activeAccessKeyLocks: number; blockedIps: number;
        recentIncidents: { type: string; zone: string; action: string; ip: string | null; at: string }[];
    };
    activity: { section: string; result: string; summary: string | null; by: string | null; at: string }[];
    hardware: { printers: unknown[]; devices: unknown[]; pending: boolean };
}

// ── Catálogos (los mismos valores que validan los modelos del back) ───────────
const MODULES: { id: string; label: string }[] = [
    { id: "sala", label: "Sala" },
    { id: "cocina", label: "Cocina / barra" },
    { id: "pedidos_online", label: "Pedidos online" },
    { id: "delivery", label: "Delivery" },
    { id: "reservas", label: "Reservas" },
    { id: "fidelizacion", label: "Fidelización" },
];
const PRODUCTS: { id: Product; label: string; hint: string }[] = [
    { id: "web", label: "Web", hint: "Landing + software por navegador" },
    { id: "web_app", label: "Web + App", hint: "Además, apps de cliente y repartidor" },
];
const LANGUAGES = ["es", "en", "de", "it", "fr"] as const;
const MAX_BRANCHES = 20;

// La moneda NO se elige: la fija el servidor (CURRENCY). El país tiene que coincidir.
const COUNTRY_DEFAULTS: Record<Country, { label: string; currency: string; timezones: string[]; languages: string[] }> = {
    ES: { label: "España", currency: "EUR", timezones: ["Europe/Madrid", "Atlantic/Canary"], languages: ["es", "en"] },
    CH: { label: "Suiza", currency: "CHF", timezones: ["Europe/Zurich"], languages: ["de", "en", "fr", "it"] },
    AR: { label: "Argentina", currency: "ARS", timezones: ["America/Argentina/Buenos_Aires", "America/Argentina/Cordoba", "America/Argentina/Mendoza"], languages: ["es"] },
};
const ROLE_LABELS: Record<string, string> = { admin: "Dueño", encargado: "Encargado", caja: "Caja", camarero: "Camarero", cocina: "Cocina", barra: "Barra", repartidor: "Repartidor" };

const FIELD_LABELS: Record<string, string> = {
    "restaurant.name": "nombre del restaurante", "restaurant.legalName": "razón social", "restaurant.contactEmail": "mail de contacto",
    "restaurant.country": "país", "restaurant.product": "producto", "restaurant.modules": "módulos", "restaurant.maxBranches": "locales comprados",
    "branch.name": "nombre del local", "branch.address.street": "dirección", "branch.address.city": "ciudad",
    "branch.address.postalCode": "código postal", "branch.timezone": "zona horaria", "branch.languages": "idiomas",
    "owner.name": "nombre del dueño", "owner.email": "mail del dueño",
    disabledReason: "motivo", maxBranches: "locales comprados", modules: "módulos", product: "producto",
};

const SIGN_CODES = ["CLAVE_INCORRECTA", "CLAVE_BLOQUEADA", "CLAVE_NO_CONFIGURADA", "ERROR_INTERNO"];
const PIN_RE = /^\d{4}$/;

// ── Errores del back → texto para el panel ────────────────────────────────────
// Nunca se loguea el error entero: error.config.data lleva la clave de firma.
function readApiError(err: any): { message: string; sessionLost: boolean } {
    const data = err?.response?.data;
    const status: number | undefined = err?.response?.status;
    console.error("SuperAdmin API:", status, data?.code || data?.message);

    if (SIGN_CODES.includes(data?.message) && typeof data?.detail === "string") return { message: data.detail, sessionLost: false };
    switch (data?.code) {
        case "OWNER_EMAIL_IN_USE": return { message: "Ese mail ya tiene una cuenta. El dueño necesita un mail que no esté registrado.", sessionLost: false };
        case "RESTAURANT_EXISTS": return { message: "Esta instalación ya tiene su restaurante.", sessionLost: false };
        case "COUNTRY_CURRENCY_MISMATCH": return { message: `El servidor está configurado en ${data.currency}: el país tiene que corresponder a esa moneda.`, sessionLost: false };
        case "BRANCHES_ABOVE_LIMIT": return { message: `Ya tiene ${data.branchCount} locales creados: el tope no puede quedar por debajo.`, sessionLost: false };
        case "OWNER_NOT_FOUND": return { message: "No hay una cuenta de dueño activa.", sessionLost: false };
        case "MAIL_COOLDOWN": return { message: "Ya se mandó un mail a esa casilla hace menos de un minuto. Esperá y probá de nuevo.", sessionLost: false };
        case "FIREBASE_LIMIT": return { message: "Firebase frenó los envíos a esa casilla por demasiados pedidos seguidos. Probá en una hora.", sessionLost: false };
        case "MAIL_FAILED": return { message: `El servidor de mail rechazó el envío (${data.reason}). Revisá el estado en Monitoreo.`, sessionLost: false };
        case "NOT_FOUND": return { message: "Todavía no se dio de alta el restaurante.", sessionLost: false };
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

type Ctx = { onSessionLost: () => void };

// ── Piezas comunes ────────────────────────────────────────────────────────────
function PinField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
    return (
        <label className="sa-field sa-field--pin" htmlFor={id}>
            <span className="sa-label">Clave de firma</span>
            <input id={id} className="sa-input" type="password" inputMode="numeric" autoComplete="off" maxLength={4}
                value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))} />
        </label>
    );
}

function Notice({ kind, children }: { kind: "error" | "ok"; children: ReactNode }) {
    return <p className={`sa-notice sa-notice--${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
const fmtDate = (iso: string | null) => (iso ? new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)) : "—");

function ModulesField({ value, onChange, prefix }: { value: string[]; onChange: (v: string[]) => void; prefix: string }) {
    return (
        <fieldset className="sa-field sa-field--wide sa-choices">
            <legend className="sa-label">Módulos comprados</legend>
            {MODULES.map((m) => (
                <label key={m.id} className="sa-choice" htmlFor={`${prefix}-${m.id}`}>
                    <input id={`${prefix}-${m.id}`} type="checkbox" checked={value.includes(m.id)} onChange={() => onChange(toggle(value, m.id))} />
                    <span>{m.label}</span>
                </label>
            ))}
        </fieldset>
    );
}

function ProductField({ value, onChange, name }: { value: Product; onChange: (v: Product) => void; name: string }) {
    return (
        <fieldset className="sa-field sa-choices">
            <legend className="sa-label">Producto</legend>
            {PRODUCTS.map((p) => (
                <label key={p.id} className="sa-choice" title={p.hint}>
                    <input type="radio" name={name} checked={value === p.id} onChange={() => onChange(p.id)} />
                    <span>{p.label}</span>
                </label>
            ))}
        </fieldset>
    );
}

function BranchesField({ value, onChange, id }: { value: number; onChange: (v: number) => void; id: string }) {
    return (
        <label className="sa-field" htmlFor={id}>
            <span className="sa-label">Locales comprados</span>
            <input id={id} className="sa-input" type="number" min={1} max={MAX_BRANCHES} value={value}
                onChange={(e) => onChange(Math.min(MAX_BRANCHES, Math.max(1, Math.floor(Number(e.target.value) || 1))))} />
        </label>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Sección: Restaurante (alta única o ficha)
// ═════════════════════════════════════════════════════════════════════════════
function RestaurantSection({ ctx }: { ctx: Ctx }) {
    const [data, setData] = useState<RestaurantData | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<RestaurantData>("/superadmin/restaurant");
            setData(data);
            setError(null);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) return ctx.onSessionLost();
            setError(e.message);
        }
    }, [ctx]);

    useEffect(() => { load(); }, [load]);

    if (!data) return <section className="sa-section">{error ? <Notice kind="error">{error}</Notice> : <Loader />}</section>;
    if (!data.restaurant) return <CreateRestaurant currency={data.currency} ctx={ctx} onCreated={load} />;
    return <RestaurantView data={data as Required<RestaurantData> & { restaurant: Restaurant }} ctx={ctx} reload={load} />;
}

// ── Alta única ────────────────────────────────────────────────────────────────
function CreateRestaurant({ currency, ctx, onCreated }: { currency: string; ctx: Ctx; onCreated: () => void }) {
    // País inicial: el que corresponde a la moneda del servidor
    const initial = ((Object.keys(COUNTRY_DEFAULTS) as Country[]).find((c) => COUNTRY_DEFAULTS[c].currency === currency) ?? "ES") as Country;
    const [country, setCountry] = useState<Country>(initial);
    const [name, setName] = useState("");
    const [legalName, setLegalName] = useState("");
    const [contactEmail, setContactEmail] = useState("");
    const [product, setProduct] = useState<Product>("web");
    const [modules, setModules] = useState<string[]>(["sala", "cocina"]);
    const [maxBranches, setMaxBranches] = useState(1);
    const [branchName, setBranchName] = useState("");
    const [street, setStreet] = useState("");
    const [city, setCity] = useState("");
    const [postalCode, setPostalCode] = useState("");
    const [timezone, setTimezone] = useState(COUNTRY_DEFAULTS[initial].timezones[0]);
    const [languages, setLanguages] = useState<string[]>(COUNTRY_DEFAULTS[initial].languages);
    const [ownerName, setOwnerName] = useState("");
    const [ownerEmail, setOwnerEmail] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const changeCountry = (c: Country) => {
        setCountry(c);
        setTimezone(COUNTRY_DEFAULTS[c].timezones[0]);
        setLanguages(COUNTRY_DEFAULTS[c].languages);
    };
    const mismatch = COUNTRY_DEFAULTS[country].currency !== currency;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (busy) return;
        if (!PIN_RE.test(pin)) { setError("La clave de firma tiene 4 dígitos."); return; }
        setBusy(true);
        setError(null);
        try {
            await http.post("/superadmin/restaurant", {
                restaurant: {
                    name: name.trim(), ...(legalName.trim() ? { legalName: legalName.trim() } : {}),
                    country, contactEmail: contactEmail.trim(), product, modules, maxBranches,
                },
                branch: {
                    name: branchName.trim(),
                    address: { street: street.trim(), city: city.trim(), ...(postalCode.trim() ? { postalCode: postalCode.trim() } : {}) },
                    timezone, languages,
                },
                owner: { name: ownerName.trim(), email: ownerEmail.trim() },
                pin,
            });
            onCreated();
        } catch (err) {
            const ex = readApiError(err);
            if (ex.sessionLost) return ctx.onSessionLost();
            setError(ex.message);
        } finally {
            setPin("");
            setBusy(false);
        }
    };

    return (
        <section className="sa-section" aria-labelledby="sa-create-title">
            <header className="sa-head">
                <div>
                    <p className="sa-kicker"><span>01</span> / Alta única</p>
                    <h1 id="sa-create-title" className="sa-title">Dar de alta el restaurante</h1>
                </div>
                <p className="sa-meta">Moneda del servidor: <span className="accent">{currency}</span></p>
            </header>

            <form className="sa-form" onSubmit={submit}>
                <div className="sa-block">
                    <p className="sa-kicker"><span>01</span> / Restaurante y compra</p>
                    <div className="sa-grid">
                        <label className="sa-field"><span className="sa-label">Nombre comercial</span>
                            <input className="sa-input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required /></label>
                        <label className="sa-field"><span className="sa-label">Razón social</span>
                            <input className="sa-input" maxLength={160} value={legalName} onChange={(e) => setLegalName(e.target.value)} /></label>
                        <label className="sa-field"><span className="sa-label">Mail de contacto</span>
                            <input className="sa-input" type="email" maxLength={254} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} required /></label>
                        <label className="sa-field"><span className="sa-label">País</span>
                            <select className="sa-input" value={country} onChange={(e) => changeCountry(e.target.value as Country)}>
                                {(Object.keys(COUNTRY_DEFAULTS) as Country[]).map((c) => <option key={c} value={c}>{COUNTRY_DEFAULTS[c].label}</option>)}
                            </select></label>
                        <ProductField value={product} onChange={setProduct} name="sa-new-product" />
                        <BranchesField value={maxBranches} onChange={setMaxBranches} id="sa-new-max" />
                        <ModulesField value={modules} onChange={setModules} prefix="sa-new-mod" />
                    </div>
                    {mismatch && <Notice kind="error">Este servidor cobra en {currency}: elegí el país que corresponde o revisá la variable CURRENCY.</Notice>}
                </div>

                <div className="sa-block">
                    <p className="sa-kicker"><span>02</span> / Primer local</p>
                    <p className="sa-text">{maxBranches > 1
                        ? `Los otros ${maxBranches - 1} locales los crea el dueño desde su perfil, cada uno con sus impresoras y su personal.`
                        : "Si más adelante compra más locales, los crea el dueño desde su perfil, cada uno con sus impresoras y su personal."}</p>
                    <div className="sa-grid">
                        <label className="sa-field"><span className="sa-label">Nombre del local</span>
                            <input className="sa-input" maxLength={120} value={branchName} onChange={(e) => setBranchName(e.target.value)} required /></label>
                        <label className="sa-field"><span className="sa-label">Dirección</span>
                            <input className="sa-input" maxLength={160} value={street} onChange={(e) => setStreet(e.target.value)} required /></label>
                        <label className="sa-field"><span className="sa-label">Ciudad</span>
                            <input className="sa-input" maxLength={80} value={city} onChange={(e) => setCity(e.target.value)} required /></label>
                        <label className="sa-field"><span className="sa-label">Código postal</span>
                            <input className="sa-input" maxLength={12} value={postalCode} onChange={(e) => setPostalCode(e.target.value)} /></label>
                        <label className="sa-field"><span className="sa-label">Zona horaria</span>
                            <select className="sa-input" value={timezone} onChange={(e) => setTimezone(e.target.value)}>
                                {COUNTRY_DEFAULTS[country].timezones.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                            </select></label>
                        <fieldset className="sa-field sa-field--wide sa-choices">
                            <legend className="sa-label">Idiomas de la carta (el primero es el principal)</legend>
                            {LANGUAGES.map((l) => (
                                <label key={l} className="sa-choice">
                                    <input type="checkbox" checked={languages.includes(l)}
                                        onChange={() => { const next = toggle(languages, l); if (next.length) setLanguages(next); }} />
                                    <span>{l.toUpperCase()}</span>
                                </label>
                            ))}
                        </fieldset>
                    </div>
                </div>

                <div className="sa-block">
                    <p className="sa-kicker"><span>03</span> / Dueño</p>
                    <p className="sa-text">Un solo dueño: el cliente que pagó. Le llega un enlace para elegir su contraseña; nadie más la conoce.</p>
                    <div className="sa-grid">
                        <label className="sa-field"><span className="sa-label">Nombre</span>
                            <input className="sa-input" maxLength={80} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required /></label>
                        <label className="sa-field"><span className="sa-label">Mail (sin cuenta previa)</span>
                            <input className="sa-input" type="email" maxLength={254} value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required /></label>
                    </div>
                </div>

                {error && <Notice kind="error">{error}</Notice>}
                <div className="sa-sign-bar">
                    <PinField id="sa-create-pin" value={pin} onChange={setPin} />
                    <button type="submit" className="sa-line sa-line--main" disabled={busy || mismatch}>{busy ? "Creando…" : "Firmar y dar de alta"}</button>
                </div>
            </form>
        </section>
    );
}

// ── Ficha del restaurante ─────────────────────────────────────────────────────
type Pending = null | "purchase" | "disable" | "enable";

function RestaurantView({ data, ctx, reload }: { data: Required<RestaurantData> & { restaurant: Restaurant }; ctx: Ctx; reload: () => Promise<void> }) {
    const r = data.restaurant;
    const [pending, setPending] = useState<Pending>(null);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [product, setProduct] = useState<Product>(r.product);
    const [modules, setModules] = useState<string[]>(r.modules);
    const [maxBranches, setMaxBranches] = useState(r.maxBranches);
    const [reason, setReason] = useState("");
    const disabled = r.status === "disabled";
    const branchName = (id: string) => data.branches.find((b) => b.id === id)?.name ?? "—";

    const start = (p: Pending) => {
        setPending(p); setPin(""); setError(null); setOk(null); setReason("");
        setProduct(r.product); setModules(r.modules); setMaxBranches(r.maxBranches);
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!pending || busy) return;
        if (!PIN_RE.test(pin)) { setError("La clave de firma tiene 4 dígitos."); return; }
        if (pending === "disable" && reason.trim().length < 3) { setError("Escribí el motivo de la desactivación."); return; }
        setBusy(true);
        setError(null);
        try {
            const body = pending === "purchase" ? { product, modules, maxBranches, pin }
                : pending === "disable" ? { status: "disabled", disabledReason: reason.trim(), pin }
                : { status: "active", pin };
            const res = await http.patch("/superadmin/restaurant", body);
            setOk(pending === "purchase" ? "Compra actualizada."
                : pending === "disable" ? `Restaurante desactivado. Se cerraron ${res.data?.revokedSessions ?? 0} sesiones.`
                : "Restaurante reactivado.");
            setPending(null);
            await reload();
        } catch (err) {
            const ex = readApiError(err);
            if (ex.sessionLost) return ctx.onSessionLost();
            setError(ex.message);
        } finally {
            setPin("");
            setBusy(false);
        }
    };

    const resend = async () => {
        if (busy) return;
        setBusy(true); setError(null); setOk(null);
        try {
            await http.post("/superadmin/restaurant/owner/access-mail", {});
            setOk("Le reenviamos al dueño el mail para elegir su contraseña (máximo uno por minuto).");
        } catch (err) {
            const ex = readApiError(err);
            if (ex.sessionLost) return ctx.onSessionLost();
            setError(ex.message);
        } finally {
            setBusy(false);
        }
    };

    return (
        <section className="sa-section" aria-labelledby="sa-r-title">
            <header className="sa-head">
                <div>
                    <p className="sa-kicker"><span>{COUNTRY_DEFAULTS[r.country]?.label ?? r.country}</span> / {r.contactEmail} · {data.currency}</p>
                    <h1 id="sa-r-title" className="sa-title">{r.name}</h1>
                    {r.legalName && <p className="sa-meta">{r.legalName}</p>}
                </div>
                <div>
                    <p className={`sa-status sa-status--${disabled ? "suspended" : "active"}`}>{disabled ? "Desactivado" : "Activo"}</p>
                    {disabled && <p className="sa-meta">{r.disabledReason} · {fmtDate(r.disabledAt)}</p>}
                </div>
            </header>

            {error && <Notice kind="error">{error}</Notice>}
            {ok && <Notice kind="ok">{ok}</Notice>}

            <div className="sa-facts">
                <div><p className="sa-label">Producto</p><p className="sa-fact">{PRODUCTS.find((p) => p.id === r.product)?.label}</p></div>
                <div><p className="sa-label">Locales</p><p className="sa-fact">{r.branchCount} <span className="sa-dim">/ {r.maxBranches}</span></p></div>
                <div><p className="sa-label">Módulos</p><p className="sa-fact sa-fact--small">{r.modules.map((m) => MODULES.find((x) => x.id === m)?.label ?? m).join(" · ") || "—"}</p></div>
                <div><p className="sa-label">Alta</p><p className="sa-fact sa-fact--small">{fmtDate(r.createdAt)}</p></div>
            </div>

            <div className="sa-actions">
                <button type="button" className="sa-line" onClick={() => start("purchase")}>Producto, módulos y locales</button>
                <button type="button" className="sa-line" onClick={resend} disabled={busy}>Reenviar acceso al dueño</button>
                <button type="button" className={`sa-line ${disabled ? "" : "sa-line--danger"}`} onClick={() => start(disabled ? "enable" : "disable")}>
                    {disabled ? "Reactivar" : "Desactivar"}
                </button>
            </div>

            {pending && (
                <form className="sa-sign" onSubmit={submit}>
                    {pending === "purchase" && (
                        <div className="sa-grid">
                            <ProductField value={product} onChange={setProduct} name="sa-edit-product" />
                            <BranchesField value={maxBranches} onChange={setMaxBranches} id="sa-edit-max" />
                            <ModulesField value={modules} onChange={setModules} prefix="sa-edit-mod" />
                        </div>
                    )}
                    {pending === "disable" && (
                        <>
                            <p className="sa-text">Se cortan al instante las sesiones de todas sus cuentas y nadie del restaurante puede entrar. La web de pedidos queda cerrada. No se borra nada.</p>
                            <label className="sa-field sa-field--grow"><span className="sa-label">Motivo (queda en la auditoría)</span>
                                <input className="sa-input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                        </>
                    )}
                    {pending === "enable" && <p className="sa-text">El restaurante vuelve a funcionar tal como estaba.</p>}
                    <div className="sa-sign-bar">
                        <PinField id="sa-r-pin" value={pin} onChange={setPin} />
                        <button type="submit" className="sa-line sa-line--main" disabled={busy}>{busy ? "Firmando…" : "Firmar y guardar"}</button>
                        <button type="button" className="sa-line" onClick={() => { setPending(null); setPin(""); }}>Cancelar</button>
                    </div>
                </form>
            )}

            <div className="sa-block">
                <p className="sa-kicker"><span>{String(data.branches.length).padStart(2, "0")}</span> / Locales (los gestiona el dueño)</p>
                <ul className="sa-list">
                    {data.branches.map((b) => (
                        <li key={b.id} className="sa-list-row">
                            <span className="sa-row-name">{b.name}</span>
                            <span className="sa-row-sub">{[b.street, b.city].filter(Boolean).join(", ")}</span>
                            <span className="sa-row-cell">{b.timezone}</span>
                            <span className="sa-row-cell">{b.languages.map((l) => l.toUpperCase()).join(" ")}</span>
                        </li>
                    ))}
                </ul>
            </div>

            <div className="sa-block">
                <p className="sa-kicker"><span>{String(data.employees.length).padStart(2, "0")}</span> / Personal</p>
                <ul className="sa-list">
                    {data.employees.map((e) => (
                        <li key={e.id} className="sa-list-row">
                            <span className="sa-row-name">{e.name}</span>
                            <span className="sa-row-cell">{ROLE_LABELS[e.role] ?? e.role}</span>
                            <span className="sa-row-sub">{e.branchIds.map(branchName).join(", ") || "Todos los locales"}</span>
                            <span className="sa-row-cell">{e.active ? "Activo" : "Baja"}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Sección: Monitoreo (sin datos sensibles: el back ya los manda enmascarados)
// ═════════════════════════════════════════════════════════════════════════════
const INCIDENT_LABELS: Record<string, string> = {
    "unauthorized-admin-access": "Acceso indebido a zona admin",
    "unauthorized-superadmin-access": "Acceso indebido al panel de DeepDev",
};
const ACTION_LABELS: Record<string, string> = { banned: "baneado", "already-banned": "ya estaba baneado", "skipped-admin": "admin (sin ban)", "ban-failed": "falló el ban" };
// Errores típicos del SMTP, explicados (el back solo manda el código)
const MAIL_ERRORS: Record<string, string> = {
    EAUTH: "Usuario o clave SMTP incorrectos (revisá SMTP_USER y PASS_EMAIL)",
    ETIMEDOUT: "El servidor SMTP no responde (host o puerto)",
    ECONNECTION: "No se pudo conectar al SMTP (host o puerto)",
    ESOCKET: "Error de conexión con el SMTP (puerto o SSL)",
    EDNS: "No se encuentra el host SMTP",
};
const RESULT_LABELS: Record<string, string> = { ok: "ok", rejected: "rechazado", error: "error", bad_pin: "clave incorrecta", locked: "firma bloqueada" };

function MonitorSection({ ctx }: { ctx: Ctx }) {
    const [m, setM] = useState<Monitor | null>(null);
    const [error, setError] = useState<string | null>(null);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<Monitor>("/superadmin/monitor");
            setM(data);
            setError(null);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) return ctx.onSessionLost();
            setError(e.message);
        }
    }, [ctx]);

    // Se actualiza sola cada 30 s mientras el panel está abierto y visible
    useEffect(() => {
        load();
        const t = setInterval(() => { if (document.visibilityState === "visible") load(); }, 30000);
        return () => clearInterval(t);
    }, [load]);

    if (!m) return <section className="sa-section">{error ? <Notice kind="error">{error}</Notice> : <Loader />}</section>;

    const checks: { label: string; c: Check; extra?: string }[] = [
        { label: "API", c: m.health.api, extra: `${m.health.api.uptimeMin} min en línea · ${m.health.api.memoryMb} MB` },
        { label: "Base de datos", c: m.health.database, extra: m.health.database.ms !== undefined ? `${m.health.database.ms} ms` : undefined },
        { label: "Firebase", c: m.health.firebase, extra: m.health.firebase.ms !== undefined ? `${m.health.firebase.ms} ms` : undefined },
        { label: "Mail", c: m.health.mail, extra: m.health.mail.ok ? "SMTP conectado" : MAIL_ERRORS[m.health.mail.code ?? ""] ?? `Error ${m.health.mail.code ?? ""}` },
    ];
    const counters: [string, number, boolean][] = [
        ["Incidentes (7 días)", m.security.incidentsLast7d, m.security.incidentsLast7d > 0],
        ["Logins bloqueados ahora", m.security.activeLoginLocks, m.security.activeLoginLocks > 0],
        ["Claves de acceso bloqueadas", m.security.activeAccessKeyLocks, m.security.activeAccessKeyLocks > 0],
        ["IPs bloqueadas (1 h)", m.security.blockedIps, m.security.blockedIps > 0],
    ];

    return (
        <section className="sa-section" aria-labelledby="sa-m-title">
            <header className="sa-head">
                <div>
                    <p className="sa-kicker"><span>02</span> / Monitoreo</p>
                    <h1 id="sa-m-title" className="sa-title">Estado del sistema</h1>
                </div>
                <div>
                    <p className="sa-meta">Actualizado {fmtDate(m.generatedAt)}</p>
                    <button type="button" className="sa-line" onClick={load}>Actualizar</button>
                </div>
            </header>
            {error && <Notice kind="error">{error}</Notice>}

            <div className="sa-block">
                <p className="sa-kicker"><span>01</span> / Servicios</p>
                <ul className="sa-list">
                    {checks.map((k) => (
                        <li key={k.label} className="sa-list-row sa-list-row--3">
                            <span className="sa-row-name">{k.label}</span>
                            <span className={`sa-row-cell sa-status sa-status--${k.c.ok ? "active" : "suspended"}`}>{k.c.ok ? "Funciona" : "Con problemas"}</span>
                            <span className="sa-row-sub">{k.extra ?? ""}</span>
                        </li>
                    ))}
                </ul>
            </div>

            <div className="sa-block">
                <p className="sa-kicker"><span>02</span> / Seguridad</p>
                <div className="sa-facts">
                    {counters.map(([label, n, warn]) => (
                        <div key={label}><p className="sa-label">{label}</p><p className={`sa-fact ${warn ? "danger" : ""}`}>{n}</p></div>
                    ))}
                </div>
                {m.security.recentIncidents.length > 0 && (
                    <ul className="sa-list">
                        {m.security.recentIncidents.map((i, k) => (
                            <li key={k} className="sa-list-row">
                                <span className="sa-row-name sa-row-name--small">{INCIDENT_LABELS[i.type] ?? i.type}</span>
                                <span className="sa-row-cell">{ACTION_LABELS[i.action] ?? i.action}</span>
                                <span className="sa-row-sub">IP {i.ip ?? "—"}</span>
                                <span className="sa-row-cell">{fmtDate(i.at)}</span>
                            </li>
                        ))}
                    </ul>
                )}
            </div>

            <div className="sa-block">
                <p className="sa-kicker"><span>03</span> / Hardware</p>
                {m.hardware.pending
                    ? <p className="sa-text">Las impresoras y los equipos de cada local aparecen acá cuando el dueño los empareja desde su perfil: última conexión, trabajos pendientes y fallidos.</p>
                    : null}
            </div>

            <div className="sa-block">
                <p className="sa-kicker"><span>04</span> / Acciones firmadas</p>
                <ul className="sa-list">
                    {m.activity.map((a, k) => (
                        <li key={k} className="sa-list-row">
                            <span className="sa-row-name sa-row-name--small">{a.summary ?? a.section}</span>
                            <span className={`sa-row-cell ${a.result === "ok" ? "" : "danger"}`}>{RESULT_LABELS[a.result] ?? a.result}</span>
                            <span className="sa-row-sub">{a.by ?? "—"}</span>
                            <span className="sa-row-cell">{fmtDate(a.at)}</span>
                        </li>
                    ))}
                </ul>
            </div>
        </section>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Panel
// ═════════════════════════════════════════════════════════════════════════════
const SECTIONS = [
    { id: "restaurante", label: "Restaurante", render: (ctx: Ctx) => <RestaurantSection ctx={ctx} /> },
    { id: "monitoreo", label: "Monitoreo", render: (ctx: Ctx) => <MonitorSection ctx={ctx} /> },
] as const satisfies ReadonlyArray<{ id: string; label: string; render: (ctx: Ctx) => ReactNode }>;

type SectionId = (typeof SECTIONS)[number]["id"];

// Clave propia: no se pisa con la sección guardada del otro panel
const STORAGE_KEY = "dd_superadmin_tab";
const DEFAULT_SECTION: SectionId = SECTIONS[0].id;

const isSectionId = (value: unknown): value is SectionId => SECTIONS.some((s) => s.id === value);

function readStoredSection(): SectionId {
    try {
        const stored = localStorage.getItem(STORAGE_KEY);
        return isSectionId(stored) ? stored : DEFAULT_SECTION;
    } catch {
        return DEFAULT_SECTION;
    }
}

// "checking"     → esperando al servidor · "ok" → superadmin real
// "threat"       → el servidor detectó que NO es superadmin (incidente registrado + ban)
// "refresh"      → le acaban de dar el rol y su sesión es vieja: tiene que reloguearse
// "blocked"      → demasiados intentos desde esta IP: bloqueo temporal
// "banned"       → la cuenta está suspendida
// "not-verified" → email sin verificar
// "denied"       → sin sesión válida o error de red: no se muestra nada
type AccessStatus = "checking" | "ok" | "threat" | "refresh" | "blocked" | "banned" | "not-verified" | "denied";

export default function SuperAdminDashboard() {
    const { theme } = UseTheme();
    const [active, setActive] = useState<SectionId>(readStoredSection);
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

    // ── Verificación de acceso contra el servidor ─────────────────────────────
    const [access, setAccess] = useState<AccessStatus>("checking");
    const [incidentId, setIncidentId] = useState<string | null>(null);
    const [blockedMin, setBlockedMin] = useState<number | null>(null);
    const verifyStartedRef = useRef(false);

    useEffect(() => {
        // Evita el doble pedido de React StrictMode en desarrollo
        if (verifyStartedRef.current) return;
        verifyStartedRef.current = true;

        axios.post(
            `${API}/security/verify-superadmin-access`,
            { path: window.location.pathname, tab: readStoredSection() },
            { withCredentials: true, timeout: 60000 } // Render puede tardar en despertar
        )
            .then((res) => setAccess(res.data?.ok === true ? "ok" : "denied"))
            .catch((err) => {
                const data = err.response?.data;
                switch (data?.code) {
                    case "SECURITY_THREAT":
                        setIncidentId(typeof data.incidentId === "string" ? data.incidentId : null);
                        setAccess("threat");
                        return;
                    case "SESSION_REFRESH_REQUIRED":
                        setAccess("refresh");
                        return;
                    case "IP_BLOCKED":
                        setBlockedMin(typeof data.retryAfterMinutes === "number" ? data.retryAfterMinutes : null);
                        setAccess("blocked");
                        return;
                    case "USER_BANNED":
                        setAccess("banned");
                        return;
                    case "auth/email-not-verified":
                        setAccess("not-verified");
                        return;
                    default:
                        setAccess("denied");
                }
            });
    }, []);

    // Si en medio del uso el back deja de reconocer la sesión, se cierra el panel
    const onSessionLost = useCallback(() => setAccess("denied"), []);
    const ctx = useMemo<Ctx>(() => ({ onSessionLost }), [onSessionLost]);

    const selectSection = (id: SectionId) => {
        setActive(id);
        try {
            localStorage.setItem(STORAGE_KEY, id);
        } catch {
            // Sin storage disponible: la sección cambia igual, solo no se recuerda
        }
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
            "Amenaza de seguridad detectada: intento de acceso no autorizado al panel de DeepDev. " +
            "El incidente fue registrado con los datos de tu sesión y tu cuenta fue suspendida." +
            (incidentId ? ` Incidente: ${incidentId}` : "")
        } />
    );

    if (access === "refresh") return (
        <Error errorMessage={"Tu cuenta se actualizó. Cerrá sesión y volvé a ingresar para acceder al panel."} />
    );

    if (access === "blocked") return (
        <Error errorMessage={
            "Se detectaron demasiados intentos de acceso a esta zona desde tu conexión. El acceso quedó bloqueado temporalmente" +
            (blockedMin ? `: probá de nuevo en ${blockedMin} min.` : ".")
        } />
    );

    if (access === "banned") return <Error errorMessage={"Esta cuenta está suspendida. Contactate con DeepDev."} />;

    if (access === "not-verified") return <Error errorMessage={"Verificá tu email antes de ingresar."} />;

    if (access !== "ok") return <Error errorMessage={"No autorizado, por favor inicia sesión."} />;


    return (
        <div className={`sa-root ${theme === "light" ? "theme-light" : "theme-dark"}`}>
            <div className="sa-bar">
                <div className="sa-bar-inner">
                    <nav className="sa-tabs" role="tablist" aria-label="Secciones del panel de DeepDev">
                        {SECTIONS.map((section, index) => {
                            const selected = section.id === active;
                            return (
                                <button
                                    key={section.id}
                                    ref={(el) => { tabRefs.current[index] = el; }}
                                    id={`sa-tab-${section.id}`}
                                    role="tab"
                                    type="button"
                                    aria-selected={selected}
                                    aria-controls={`sa-panel-${section.id}`}
                                    tabIndex={selected ? 0 : -1}
                                    className={`sa-tab ${selected ? "sa-tab--active" : ""}`}
                                    onClick={() => selectSection(section.id)}
                                    onKeyDown={(e) => handleKeyDown(e, index)}
                                >
                                    {section.label}
                                </button>
                            );
                        })}
                    </nav>
                </div>
            </div>

            <div className="sa-content" role="tabpanel" id={`sa-panel-${current.id}`} aria-labelledby={`sa-tab-${current.id}`}>
                {current.render(ctx)}
            </div>
        </div>
    );
}