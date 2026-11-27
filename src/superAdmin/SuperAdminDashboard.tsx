import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent, type ReactNode } from "react";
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
type Plan = "web" | "web_app";
type TenantStatus = "active" | "suspended";

interface TenantRow {
    id: string; name: string; country: Country; contactEmail: string; plan: Plan;
    modules: string[]; status: TenantStatus; createdAt: string; branches: number;
}
interface TenantList { page: number; pages: number; total: number; items: TenantRow[] }
interface BranchRow {
    id: string; name: string; timezone: string; currency: string; languages: string[]; status: string;
    address: { street: string; city: string; postalCode: string | null; country: Country };
}
interface EmployeeRow { id: string; name: string; role: string; branchIds: string[]; active: boolean }
interface TenantDetail {
    tenant: TenantRow & { legalName: string | null };
    branches: BranchRow[];
    employees: EmployeeRow[];
}

// ── Catálogos (los mismos valores que validan los modelos del back) ───────────
const MODULES: { id: string; label: string }[] = [
    { id: "sala", label: "Sala" },
    { id: "cocina", label: "Cocina / barra" },
    { id: "pedidos_online", label: "Pedidos online" },
    { id: "delivery", label: "Delivery" },
    { id: "reservas", label: "Reservas" },
    { id: "fidelizacion", label: "Fidelización" },
    { id: "multi_local", label: "Multi-local" },
];
const PLANS: { id: Plan; label: string }[] = [
    { id: "web", label: "Web" },
    { id: "web_app", label: "Web + App" },
];
const LANGUAGES = ["es", "en", "de", "it", "fr"] as const;

// Valores por defecto según el país. La zona horaria se puede cambiar (Canarias).
const COUNTRY_DEFAULTS: Record<Country, { label: string; currency: string; timezones: string[]; languages: string[] }> = {
    ES: { label: "España", currency: "EUR", timezones: ["Europe/Madrid", "Atlantic/Canary"], languages: ["es", "en"] },
    CH: { label: "Suiza", currency: "CHF", timezones: ["Europe/Zurich"], languages: ["de", "en", "fr", "it"] },
    AR: { label: "Argentina", currency: "ARS", timezones: ["America/Argentina/Buenos_Aires", "America/Argentina/Cordoba", "America/Argentina/Mendoza"], languages: ["es"] },
};

const FIELD_LABELS: Record<string, string> = {
    "tenant.name": "nombre del restaurante", "tenant.legalName": "razón social", "tenant.contactEmail": "mail de contacto",
    "tenant.country": "país", "tenant.plan": "plan", "tenant.modules": "módulos",
    "branch.name": "nombre del local", "branch.address.street": "dirección", "branch.address.city": "ciudad",
    "branch.address.postalCode": "código postal", "branch.timezone": "zona horaria", "branch.currency": "moneda",
    "branch.languages": "idiomas", "owner.name": "nombre del dueño", "owner.email": "mail del dueño",
    name: "nombre", "address.street": "dirección", "address.city": "ciudad", "address.postalCode": "código postal",
    timezone: "zona horaria", currency: "moneda", languages: "idiomas", modules: "módulos",
};

const SIGN_CODES = ["CLAVE_INCORRECTA", "CLAVE_BLOQUEADA", "CLAVE_NO_CONFIGURADA", "ERROR_INTERNO"];
const PIN_RE = /^\d{4}$/;

// ── Errores del back → texto para el panel ────────────────────────────────────
// Nunca se loguea el error entero: error.config.data lleva la clave de firma.
// sessionLost: 401/403 que no son de la firma → la sesión ya no sirve.
function readApiError(err: any): { message: string; sessionLost: boolean } {
    const data = err?.response?.data;
    const status: number | undefined = err?.response?.status;
    console.error("SuperAdmin API:", status, data?.code || data?.message);

    if (SIGN_CODES.includes(data?.message) && typeof data?.detail === "string") {
        return { message: data.detail, sessionLost: false };
    }
    switch (data?.code) {
        case "OWNER_EMAIL_IN_USE":
            return { message: "Ese mail ya tiene una cuenta. El dueño necesita un mail que no esté registrado.", sessionLost: false };
        case "MODULE_REQUIRED":
            return { message: "Para sumar otro local, primero activá el módulo Multi-local.", sessionLost: false };
        case "BRANCH_NAME_IN_USE":
            return { message: "Ese restaurante ya tiene un local con ese nombre.", sessionLost: false };
        case "OWNER_NOT_FOUND":
            return { message: "Este restaurante no tiene una cuenta de dueño activa.", sessionLost: false };
        case "NOT_FOUND":
            return { message: "No existe (o ya no existe) ese restaurante.", sessionLost: false };
        case "VALIDATION_ERROR": {
            const fields: { path: string }[] = Array.isArray(data.fields) ? data.fields : [];
            const names = [...new Set(fields.map((f) => FIELD_LABELS[f.path] ?? f.path))];
            return { message: names.length ? `Revisá: ${names.join(", ")}.` : "Hay datos inválidos.", sessionLost: false };
        }
    }
    if (status === 401 || status === 403) {
        return { message: "Tu sesión ya no es válida. Volvé a iniciar sesión.", sessionLost: true };
    }
    if (err?.code === "ECONNABORTED") return { message: "El servidor tardó demasiado. Probá de nuevo.", sessionLost: false };
    return { message: "No se pudo completar la acción. Probá de nuevo.", sessionLost: false };
}

// ── Contexto que reciben las secciones ────────────────────────────────────────
type Go = (id: "restaurantes" | "alta") => void;
type Ctx = {
    onSessionLost: () => void;
    openTenantId: string | null;
    setOpenTenantId: (id: string | null) => void;
};

// ── Clave de firma (4 dígitos) ────────────────────────────────────────────────
function PinField({ value, onChange, id }: { value: string; onChange: (v: string) => void; id: string }) {
    return (
        <label className="sa-field sa-field--pin" htmlFor={id}>
            <span className="sa-label">Clave de firma</span>
            <input
                id={id}
                className="sa-input"
                type="password"
                inputMode="numeric"
                autoComplete="off"
                maxLength={4}
                value={value}
                onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 4))}
            />
        </label>
    );
}

function Notice({ kind, children }: { kind: "error" | "ok"; children: ReactNode }) {
    return <p className={`sa-notice sa-notice--${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

// ── Campos de un local (alta y nuevo local) ───────────────────────────────────
interface BranchForm {
    name: string; street: string; city: string; postalCode: string;
    timezone: string; currency: string; languages: string[];
}
const emptyBranch = (country: Country): BranchForm => ({
    name: "", street: "", city: "", postalCode: "",
    timezone: COUNTRY_DEFAULTS[country].timezones[0],
    currency: COUNTRY_DEFAULTS[country].currency,
    languages: COUNTRY_DEFAULTS[country].languages,
});
const branchPayload = (b: BranchForm) => ({
    name: b.name.trim(),
    address: { street: b.street.trim(), city: b.city.trim(), ...(b.postalCode.trim() ? { postalCode: b.postalCode.trim() } : {}) },
    timezone: b.timezone,
    currency: b.currency,
    languages: b.languages,
    defaultLanguage: b.languages[0],
});

const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);

function BranchFields({ value, onChange, country, prefix }: { value: BranchForm; onChange: (b: BranchForm) => void; country: Country; prefix: string }) {
    const set = <K extends keyof BranchForm>(k: K, v: BranchForm[K]) => onChange({ ...value, [k]: v });
    return (
        <div className="sa-grid">
            <label className="sa-field"><span className="sa-label">Nombre del local</span>
                <input className="sa-input" maxLength={120} value={value.name} onChange={(e) => set("name", e.target.value)} placeholder="Centro" required />
            </label>
            <label className="sa-field"><span className="sa-label">Dirección</span>
                <input className="sa-input" maxLength={160} value={value.street} onChange={(e) => set("street", e.target.value)} required />
            </label>
            <label className="sa-field"><span className="sa-label">Ciudad</span>
                <input className="sa-input" maxLength={80} value={value.city} onChange={(e) => set("city", e.target.value)} required />
            </label>
            <label className="sa-field"><span className="sa-label">Código postal</span>
                <input className="sa-input" maxLength={12} value={value.postalCode} onChange={(e) => set("postalCode", e.target.value)} />
            </label>
            <label className="sa-field"><span className="sa-label">Zona horaria</span>
                <select className="sa-input" value={value.timezone} onChange={(e) => set("timezone", e.target.value)}>
                    {COUNTRY_DEFAULTS[country].timezones.map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select>
            </label>
            <label className="sa-field"><span className="sa-label">Moneda</span>
                <select className="sa-input" value={value.currency} onChange={(e) => set("currency", e.target.value)}>
                    {["EUR", "CHF", "ARS", "USD"].map((c) => <option key={c} value={c}>{c}</option>)}
                </select>
            </label>
            <fieldset className="sa-field sa-field--wide sa-choices">
                <legend className="sa-label">Idiomas de la carta (el primero es el principal)</legend>
                {LANGUAGES.map((l) => (
                    <label key={l} className="sa-choice" htmlFor={`${prefix}-lang-${l}`}>
                        <input
                            id={`${prefix}-lang-${l}`}
                            type="checkbox"
                            checked={value.languages.includes(l)}
                            onChange={() => {
                                const next = toggle(value.languages, l);
                                if (next.length) set("languages", next);
                            }}
                        />
                        <span>{l.toUpperCase()}</span>
                    </label>
                ))}
            </fieldset>
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Sección: Restaurantes (listado + ficha)
// ═════════════════════════════════════════════════════════════════════════════
function TenantsSection({ go, ctx }: { go: Go; ctx: Ctx }) {
    const [query, setQuery] = useState("");
    const [status, setStatus] = useState<"" | TenantStatus>("");
    const [page, setPage] = useState(1);
    const [list, setList] = useState<TenantList | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const { onSessionLost, openTenantId, setOpenTenantId } = ctx;

    const load = useCallback(async (q: string, st: string, p: number) => {
        setLoading(true);
        setError(null);
        try {
            const { data } = await http.get<TenantList>("/superadmin/tenants", {
                params: { ...(q ? { q } : {}), ...(st ? { status: st } : {}), page: p },
            });
            setList(data);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) return onSessionLost();
            setError(e.message);
        } finally {
            setLoading(false);
        }
    }, [onSessionLost]);

    // Búsqueda con espera de 350 ms para no pedir en cada tecla
    useEffect(() => {
        const t = setTimeout(() => load(query.trim(), status, page), 350);
        return () => clearTimeout(t);
    }, [query, status, page, load]);

    if (openTenantId) {
        return (
            <TenantDetailView
                tenantId={openTenantId}
                onBack={() => { setOpenTenantId(null); load(query.trim(), status, page); }}
                onSessionLost={onSessionLost}
            />
        );
    }

    return (
        <section className="sa-section" aria-labelledby="sa-tenants-title">
            <header className="sa-head">
                <div>
                    <p className="sa-kicker"><span>01</span> / Restaurantes</p>
                    <h1 id="sa-tenants-title" className="sa-title">Restaurantes</h1>
                </div>
                <button type="button" className="sa-line" onClick={() => go("alta")}>Nuevo restaurante →</button>
            </header>

            <div className="sa-filters">
                <label className="sa-field sa-field--grow"><span className="sa-label">Buscar por nombre o mail</span>
                    <input className="sa-input" maxLength={60} value={query} onChange={(e) => { setQuery(e.target.value); setPage(1); }} />
                </label>
                <label className="sa-field"><span className="sa-label">Estado</span>
                    <select className="sa-input" value={status} onChange={(e) => { setStatus(e.target.value as "" | TenantStatus); setPage(1); }}>
                        <option value="">Todos</option>
                        <option value="active">Activos</option>
                        <option value="suspended">Suspendidos</option>
                    </select>
                </label>
            </div>

            {error && <Notice kind="error">{error}</Notice>}

            {loading && !list ? <Loader /> : list && (
                <>
                    <p className="sa-meta">{list.total} {list.total === 1 ? "restaurante" : "restaurantes"}</p>
                    {list.items.length === 0 ? (
                        <p className="sa-empty">No hay restaurantes con ese filtro.</p>
                    ) : (
                        <ul className="sa-rows" aria-busy={loading}>
                            {list.items.map((t) => (
                                <li key={t.id}>
                                    <button type="button" className="sa-row" onClick={() => setOpenTenantId(t.id)}>
                                        <span className="sa-row-main">
                                            <span className="sa-row-name">{t.name}</span>
                                            <span className="sa-row-sub">{t.contactEmail}</span>
                                        </span>
                                        <span className="sa-row-cell">{COUNTRY_DEFAULTS[t.country]?.label ?? t.country}</span>
                                        <span className="sa-row-cell">{PLANS.find((p) => p.id === t.plan)?.label ?? t.plan}</span>
                                        <span className="sa-row-cell">{t.branches} {t.branches === 1 ? "local" : "locales"}</span>
                                        <span className={`sa-row-cell sa-status sa-status--${t.status}`}>{t.status === "active" ? "Activo" : "Suspendido"}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {list.pages > 1 && (
                        <nav className="sa-pager" aria-label="Páginas">
                            <button type="button" className="sa-line" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>← Anterior</button>
                            <span className="sa-meta">{list.page} / {list.pages}</span>
                            <button type="button" className="sa-line" disabled={page >= list.pages} onClick={() => setPage((p) => p + 1)}>Siguiente →</button>
                        </nav>
                    )}
                </>
            )}
        </section>
    );
}

// ── Ficha de un restaurante ───────────────────────────────────────────────────
type Pending = null | "status" | "modules" | "branch";

function TenantDetailView({ tenantId, onBack, onSessionLost }: { tenantId: string; onBack: () => void; onSessionLost: () => void }) {
    const [detail, setDetail] = useState<TenantDetail | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [pending, setPending] = useState<Pending>(null);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [modules, setModules] = useState<string[]>([]);
    const [plan, setPlan] = useState<Plan>("web");
    const [branch, setBranch] = useState<BranchForm | null>(null);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<TenantDetail>(`/superadmin/tenants/${encodeURIComponent(tenantId)}`);
            setDetail(data);
            setModules(data.tenant.modules);
            setPlan(data.tenant.plan);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) return onSessionLost();
            setError(e.message);
        }
    }, [tenantId, onSessionLost]);

    useEffect(() => { load(); }, [load]);

    const startAction = (p: Pending) => {
        setPending(p);
        setPin("");
        setError(null);
        setOk(null);
        if (p === "branch" && detail) setBranch(emptyBranch(detail.tenant.country));
    };

    // Toda acción firmada pasa por acá: la clave viaja una vez y se borra siempre
    const submitSigned = async (e: FormEvent) => {
        e.preventDefault();
        if (!detail || !pending || busy) return;
        if (!PIN_RE.test(pin)) { setError("La clave de firma tiene 4 dígitos."); return; }

        setBusy(true);
        setError(null);
        try {
            const url = `/superadmin/tenants/${encodeURIComponent(tenantId)}`;
            if (pending === "status") {
                const next: TenantStatus = detail.tenant.status === "active" ? "suspended" : "active";
                const { data } = await http.patch(url, { status: next, pin });
                setOk(next === "suspended"
                    ? `Restaurante suspendido. Se cerraron ${data?.revokedSessions ?? 0} sesiones.`
                    : "Restaurante reactivado.");
            } else if (pending === "modules") {
                await http.patch(url, { plan, modules, pin });
                setOk("Plan y módulos guardados.");
            } else if (pending === "branch" && branch) {
                await http.post(`${url}/branches`, { ...branchPayload(branch), pin });
                setOk("Local creado.");
            }
            setPending(null);
            await load();
        } catch (err) {
            const ex = readApiError(err);
            if (ex.sessionLost) return onSessionLost();
            setError(ex.message);
        } finally {
            setPin("");
            setBusy(false);
        }
    };

    const resendAccess = async () => {
        if (busy) return;
        setBusy(true);
        setError(null);
        setOk(null);
        try {
            await http.post(`/superadmin/tenants/${encodeURIComponent(tenantId)}/owner/access-mail`, {});
            setOk("Le reenviamos al dueño el mail para elegir su contraseña (máximo uno por minuto).");
        } catch (err) {
            const ex = readApiError(err);
            if (ex.sessionLost) return onSessionLost();
            setError(ex.message);
        } finally {
            setBusy(false);
        }
    };

    if (!detail) {
        return (
            <section className="sa-section">
                <button type="button" className="sa-line" onClick={onBack}>← Restaurantes</button>
                {error ? <Notice kind="error">{error}</Notice> : <Loader />}
            </section>
        );
    }

    const { tenant, branches, employees } = detail;
    const suspended = tenant.status === "suspended";
    const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? "—";

    return (
        <section className="sa-section" aria-labelledby="sa-detail-title">
            <button type="button" className="sa-line" onClick={onBack}>← Restaurantes</button>

            <header className="sa-head">
                <div>
                    <p className="sa-kicker"><span>{COUNTRY_DEFAULTS[tenant.country]?.label ?? tenant.country}</span> / {tenant.contactEmail}</p>
                    <h1 id="sa-detail-title" className="sa-title">{tenant.name}</h1>
                    {tenant.legalName && <p className="sa-meta">{tenant.legalName}</p>}
                </div>
                <p className={`sa-status sa-status--${tenant.status}`}>{suspended ? "Suspendido" : "Activo"}</p>
            </header>

            {error && <Notice kind="error">{error}</Notice>}
            {ok && <Notice kind="ok">{ok}</Notice>}

            <div className="sa-actions">
                <button type="button" className="sa-line" onClick={() => startAction("modules")}>Plan y módulos</button>
                <button type="button" className="sa-line" onClick={() => startAction("branch")}>Nuevo local</button>
                <button type="button" className="sa-line" onClick={resendAccess} disabled={busy}>Reenviar acceso al dueño</button>
                <button type="button" className={`sa-line ${suspended ? "" : "sa-line--danger"}`} onClick={() => startAction("status")}>
                    {suspended ? "Reactivar" : "Suspender"}
                </button>
            </div>

            {pending && (
                <form className="sa-sign" onSubmit={submitSigned}>
                    {pending === "status" && (
                        <p className="sa-text">
                            {suspended
                                ? "El restaurante vuelve a funcionar: sus cuentas pueden iniciar sesión otra vez."
                                : "Se cortan al instante las sesiones de todas sus cuentas y nadie del local puede entrar hasta reactivarlo."}
                        </p>
                    )}
                    {pending === "modules" && (
                        <div className="sa-grid">
                            <fieldset className="sa-field sa-choices">
                                <legend className="sa-label">Plan</legend>
                                {PLANS.map((p) => (
                                    <label key={p.id} className="sa-choice">
                                        <input type="radio" name="sa-plan" checked={plan === p.id} onChange={() => setPlan(p.id)} />
                                        <span>{p.label}</span>
                                    </label>
                                ))}
                            </fieldset>
                            <fieldset className="sa-field sa-field--wide sa-choices">
                                <legend className="sa-label">Módulos</legend>
                                {MODULES.map((m) => (
                                    <label key={m.id} className="sa-choice">
                                        <input type="checkbox" checked={modules.includes(m.id)} onChange={() => setModules((cur) => toggle(cur, m.id))} />
                                        <span>{m.label}</span>
                                    </label>
                                ))}
                            </fieldset>
                        </div>
                    )}
                    {pending === "branch" && branch && (
                        <BranchFields value={branch} onChange={setBranch} country={tenant.country} prefix="sa-new-branch" />
                    )}

                    <div className="sa-sign-bar">
                        <PinField id="sa-detail-pin" value={pin} onChange={setPin} />
                        <button type="submit" className="sa-line sa-line--main" disabled={busy}>{busy ? "Firmando…" : "Firmar y guardar"}</button>
                        <button type="button" className="sa-line" onClick={() => { setPending(null); setPin(""); }}>Cancelar</button>
                    </div>
                </form>
            )}

            <div className="sa-block">
                <p className="sa-kicker"><span>{String(branches.length).padStart(2, "0")}</span> / Locales</p>
                <ul className="sa-list">
                    {branches.map((b) => (
                        <li key={b.id} className="sa-list-row">
                            <span className="sa-row-name">{b.name}</span>
                            <span className="sa-row-sub">{b.address.street}, {b.address.city}</span>
                            <span className="sa-row-cell">{b.timezone}</span>
                            <span className="sa-row-cell">{b.currency} · {b.languages.map((l) => l.toUpperCase()).join(" ")}</span>
                        </li>
                    ))}
                </ul>
            </div>

            <div className="sa-block">
                <p className="sa-kicker"><span>{String(employees.length).padStart(2, "0")}</span> / Personal</p>
                <ul className="sa-list">
                    {employees.map((e) => (
                        <li key={e.id} className="sa-list-row">
                            <span className="sa-row-name">{e.name}</span>
                            <span className="sa-row-cell">{e.role}</span>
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
//  Sección: Alta de restaurante (restaurante + primer local + dueño)
// ═════════════════════════════════════════════════════════════════════════════
function CreateTenantSection({ go, ctx }: { go: Go; ctx: Ctx }) {
    const [country, setCountry] = useState<Country>("ES");
    const [name, setName] = useState("");
    const [legalName, setLegalName] = useState("");
    const [contactEmail, setContactEmail] = useState("");
    const [plan, setPlan] = useState<Plan>("web");
    const [modules, setModules] = useState<string[]>(["sala", "cocina"]);
    const [branch, setBranch] = useState<BranchForm>(emptyBranch("ES"));
    const [ownerName, setOwnerName] = useState("");
    const [ownerEmail, setOwnerEmail] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    // Al cambiar de país se ajustan zona horaria, moneda e idiomas
    const changeCountry = (c: Country) => {
        setCountry(c);
        setBranch((b) => ({ ...b, timezone: COUNTRY_DEFAULTS[c].timezones[0], currency: COUNTRY_DEFAULTS[c].currency, languages: COUNTRY_DEFAULTS[c].languages }));
    };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (busy) return;
        if (!PIN_RE.test(pin)) { setError("La clave de firma tiene 4 dígitos."); return; }

        setBusy(true);
        setError(null);
        try {
            const { data } = await http.post("/superadmin/tenants", {
                tenant: {
                    name: name.trim(),
                    ...(legalName.trim() ? { legalName: legalName.trim() } : {}),
                    country,
                    contactEmail: contactEmail.trim(),
                    plan,
                    modules,
                },
                branch: branchPayload(branch),
                owner: { name: ownerName.trim(), email: ownerEmail.trim() },
                pin,
            });
            // Abre la ficha del restaurante recién creado
            ctx.setOpenTenantId(typeof data?.tenantId === "string" ? data.tenantId : null);
            go("restaurantes");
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
                    <p className="sa-kicker"><span>02</span> / Alta</p>
                    <h1 id="sa-create-title" className="sa-title">Nuevo restaurante</h1>
                </div>
            </header>

            <form className="sa-form" onSubmit={submit}>
                <div className="sa-block">
                    <p className="sa-kicker"><span>01</span> / Restaurante</p>
                    <div className="sa-grid">
                        <label className="sa-field"><span className="sa-label">Nombre comercial</span>
                            <input className="sa-input" maxLength={120} value={name} onChange={(e) => setName(e.target.value)} required />
                        </label>
                        <label className="sa-field"><span className="sa-label">Razón social</span>
                            <input className="sa-input" maxLength={160} value={legalName} onChange={(e) => setLegalName(e.target.value)} />
                        </label>
                        <label className="sa-field"><span className="sa-label">Mail de contacto</span>
                            <input className="sa-input" type="email" maxLength={254} value={contactEmail} onChange={(e) => setContactEmail(e.target.value)} required />
                        </label>
                        <label className="sa-field"><span className="sa-label">País</span>
                            <select className="sa-input" value={country} onChange={(e) => changeCountry(e.target.value as Country)}>
                                {(Object.keys(COUNTRY_DEFAULTS) as Country[]).map((c) => <option key={c} value={c}>{COUNTRY_DEFAULTS[c].label}</option>)}
                            </select>
                        </label>
                        <fieldset className="sa-field sa-choices">
                            <legend className="sa-label">Plan</legend>
                            {PLANS.map((p) => (
                                <label key={p.id} className="sa-choice">
                                    <input type="radio" name="sa-new-plan" checked={plan === p.id} onChange={() => setPlan(p.id)} />
                                    <span>{p.label}</span>
                                </label>
                            ))}
                        </fieldset>
                        <fieldset className="sa-field sa-field--wide sa-choices">
                            <legend className="sa-label">Módulos</legend>
                            {MODULES.map((m) => (
                                <label key={m.id} className="sa-choice">
                                    <input type="checkbox" checked={modules.includes(m.id)} onChange={() => setModules((cur) => toggle(cur, m.id))} />
                                    <span>{m.label}</span>
                                </label>
                            ))}
                        </fieldset>
                    </div>
                </div>

                <div className="sa-block">
                    <p className="sa-kicker"><span>02</span> / Primer local</p>
                    <BranchFields value={branch} onChange={setBranch} country={country} prefix="sa-create" />
                </div>

                <div className="sa-block">
                    <p className="sa-kicker"><span>03</span> / Dueño</p>
                    <p className="sa-text">
                        Se crea su cuenta con un mail que no esté registrado. Le llega un enlace para elegir su contraseña;
                        nadie más la conoce.
                    </p>
                    <div className="sa-grid">
                        <label className="sa-field"><span className="sa-label">Nombre</span>
                            <input className="sa-input" maxLength={80} value={ownerName} onChange={(e) => setOwnerName(e.target.value)} required />
                        </label>
                        <label className="sa-field"><span className="sa-label">Mail</span>
                            <input className="sa-input" type="email" maxLength={254} value={ownerEmail} onChange={(e) => setOwnerEmail(e.target.value)} required />
                        </label>
                    </div>
                </div>

                {error && <Notice kind="error">{error}</Notice>}

                <div className="sa-sign-bar">
                    <PinField id="sa-create-pin" value={pin} onChange={setPin} />
                    <button type="submit" className="sa-line sa-line--main" disabled={busy}>{busy ? "Creando…" : "Firmar y crear"}</button>
                </div>
            </form>
        </section>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Panel
// ═════════════════════════════════════════════════════════════════════════════
const SECTIONS = [
    { id: "restaurantes", label: "Restaurantes", render: (go: Go, ctx: Ctx) => <TenantsSection go={go} ctx={ctx} /> },
    { id: "alta", label: "Alta de restaurante", render: (go: Go, ctx: Ctx) => <CreateTenantSection go={go} ctx={ctx} /> },
] as const satisfies ReadonlyArray<{ id: string; label: string; render: (go: Go, ctx: Ctx) => ReactNode }>;

type SectionId = (typeof SECTIONS)[number]["id"];

// Clave propia: no se pisa con la sección guardada del otro panel
const STORAGE_KEY = "dd_superadmin_section";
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
    const [openTenantId, setOpenTenantId] = useState<string | null>(null);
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

    const ctx: Ctx = { onSessionLost, openTenantId, setOpenTenantId };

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
                                    onClick={() => { if (section.id === "restaurantes") setOpenTenantId(null); selectSection(section.id); }}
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
                {current.render(selectSection, ctx)}
            </div>
        </div>
    );
}