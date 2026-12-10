import { useCallback, useEffect, useMemo, useRef, useState, type KeyboardEvent, type ReactNode } from "react";
import axios from "axios";
import Loader from "../loader/Loader";
import Error from "../processMessages/Error";
import "./adminDashboard.css";
import { UseTheme } from "../contexts/ThemeContext";
import { API, http, readApiError, type ApiError, type Ctx, type Overview } from "./shared/adminShared";
import { SummarySection } from "./resumen/SummarySection";
import { BranchesSection } from "./locales/BranchesSection";
import { PlanSection } from "./plano/PlanSection";
import { DevicesSection } from "./equipos/DevicesSection";
import { PrintersSection } from "./impresoras/PrintersSection";
import { StaffSection } from "./personal/StaffSection";
import { CartaSection } from "./carta/CartaSection";
import { MenusSection } from "./menus/MenusSection";
import { ReservasSection } from "./reservas/ReservasSection";
import { FidelizacionSection } from "./fidelizacion/FidelizacionSection";
import { MetricasSection } from "./metricas/MetricasSection";
import { HorariosSection } from "./horarios/HorariosSection";
import { TareasSection } from "./tareas/TareasSection";
import { CajaSection } from "./caja/CajaSection";
import { OnlineSection } from "./online/OnlineSection";

// ─────────────────────────────────────────────────────────────────────────────
// Panel del DUEÑO del restaurante (ruta /admin, rol "admin").
//
// Igual que el panel de DeepDev: NO se renderiza ni pide datos hasta que el
// servidor confirme con el token firmado que la cuenta es el dueño. Si alguien
// llega rompiendo el PrivateRoute (Burp), el servidor registra el incidente y
// banea. Lo sensible (locales, plano, equipos, impresoras, personal, precios) se firma con la clave del
// dueño, y el back la vuelve a exigir: esto es solo la interfaz.
//
// Este archivo es solo el armazón: verificación de acceso, pestañas y carga del
// resumen. Cada sección vive en su carpeta, con su .tsx y su .css.
// ─────────────────────────────────────────────────────────────────────────────

// ═════════════════════════════════════════════════════════════════════════════
//  Panel
// ═════════════════════════════════════════════════════════════════════════════
const SECTIONS = [
    { id: "resumen", label: "Resumen", render: (ctx: Ctx) => <SummarySection ctx={ctx} /> },
    { id: "metricas", label: "Métricas", render: (ctx: Ctx) => <MetricasSection ctx={ctx} /> },
    { id: "locales", label: "Locales", render: (ctx: Ctx) => <BranchesSection ctx={ctx} /> },
    { id: "plano", label: "Plano", render: (ctx: Ctx) => <PlanSection ctx={ctx} /> },
    { id: "equipos", label: "Equipos", render: (ctx: Ctx) => <DevicesSection ctx={ctx} /> },
    { id: "impresoras", label: "Impresoras", render: (ctx: Ctx) => <PrintersSection ctx={ctx} /> },
    { id: "personal", label: "Personal", render: (ctx: Ctx) => <StaffSection ctx={ctx} /> },
    { id: "horarios", label: "Horarios", render: (ctx: Ctx) => <HorariosSection ctx={ctx} /> },
    { id: "tareas", label: "Tareas", render: (ctx: Ctx) => <TareasSection ctx={ctx} /> },
    { id: "caja", label: "Caja", render: (ctx: Ctx) => <CajaSection ctx={ctx} /> },
    { id: "carta", label: "Carta", render: (ctx: Ctx) => <CartaSection ctx={ctx} /> },
    { id: "menus", label: "Menús", render: (ctx: Ctx) => <MenusSection ctx={ctx} /> },
    { id: "reservas", label: "Reservas", render: (ctx: Ctx) => <ReservasSection ctx={ctx} /> },
    // Solo si el restaurante compró el pack de fidelización (el back lo vuelve a exigir)
    { id: "fidelizacion", label: "Fidelización", module: "fidelizacion", render: (ctx: Ctx) => <FidelizacionSection ctx={ctx} /> },
    // Solo con el módulo de pedidos online (el back lo vuelve a exigir)
    { id: "online", label: "Pedidos online", module: "pedidos_online", render: (ctx: Ctx) => <OnlineSection ctx={ctx} /> },
] as const satisfies ReadonlyArray<{ id: string; label: string; module?: string; render: (ctx: Ctx) => ReactNode }>;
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
        const last = visible.length - 1;
        let next: number | null = null;
        if (e.key === "ArrowRight") next = index === last ? 0 : index + 1;
        if (e.key === "ArrowLeft") next = index === 0 ? last : index - 1;
        if (e.key === "Home") next = 0;
        if (e.key === "End") next = last;
        if (next === null) return;
        e.preventDefault();
        selectSection(visible[next].id);
        tabRefs.current[next]?.focus();
    };
    // Pestañas de módulos que el restaurante no compró: no se muestran
    const modules = data?.restaurant.modules ?? [];
    const visible = SECTIONS.filter((s) => !("module" in s) || modules.includes(s.module));
    const current = visible.find((s) => s.id === active) ?? visible[0];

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
                        {visible.map((s, i) => {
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