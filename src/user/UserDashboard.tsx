import { useCallback, useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from "react";
import axios from "axios";
import QRCode from "qrcode";
import { useNavigate } from "react-router-dom";
import { UseTheme } from "../contexts/ThemeContext";
import { UseSession } from "../contexts/SessionContext";
import "./userDashboard.css";
import { OnlineHistory } from "../online/OnlineHistory";

// ─────────────────────────────────────────────────────────────────────────────
// Cuenta del cliente (ruta /dashboard, rol "cliente"). Todo en un solo componente:
// menú horizontal arriba y abajo se dibuja solo la sección elegida.
//
//   Mis datos  → el formulario del club (si hay pack) y la cuenta: cambiar la
//                contraseña, dejar de recibir mails y borrar la cuenta (piden la contraseña)
//   Club       → solo si el restaurante compró el pack (el back responde available:false)
//   Cupones    → solo si ya es socio del club
//   Pedidos    → historial de pedidos online (detalle, lo pagado y repetir pedido)
//
// El QR del club dura 2 minutos y sirve una sola vez. Nada de esto decide nada:
// el back vuelve a validar cada regla (formulario completo, socio, saldos).
// TODO (Angus): pasar los textos a UseLanguage() en los 4 idiomas.
// ─────────────────────────────────────────────────────────────────────────────
const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const http = axios.create({ baseURL: API, withCredentials: true, timeout: 20000 });

type Reward = { type: "percent" | "fixed" | "item"; percent: number; capCents: number | null; fixedCents: number; itemName: string };
interface Coupon {
    id: string; source: "welcome" | "birthday" | "winback" | "stamps"; type: Reward["type"]; percent: number | null; capCents: number | null;
    fixedCents: number | null; itemName: string; minSpendCents: number; status: "active" | "reserved" | "redeemed" | "expired" | "revoked";
    code: string; expiresAt: string | null; redeemedAt: string | null;
}
interface ClubMe {
    available: boolean;
    currency?: string;
    club?: {
        name: string;
        stamps: { target: number; minSpendCents: number; reward: Reward; rewardValidDays: number | null } | null;
        points: { earnPerUnit: number; pointValueCents: number; minRedeemPoints: number; maxDiscountPercent: number; maxDiscountCents: number | null } | null;
        coupons: { welcome: boolean; birthday: boolean; winback: boolean };
    };
    profile?: { email: string; firstName: string; lastName: string; phone: string; birthday: { day: number; month: number } | null; birthdayLocked: boolean; complete: boolean };
    member?: { joined: boolean; joinedAt: string | null; stamps: number; points: number; pointsValueCents: number; visits: number; lastVisitAt: string | null; marketing: "none" | "confirmed" | "unsubscribed" };
    coupons?: Coupon[];
}
// Documentos legales que se aceptan para entrar al club (las mismas rutas que AppRouter)
const LEGAL_LINKS = { cookies: "/policy-cookies", privacy: "/policy-privacy", terms: "/policy-terms" };
// Misma regla que valida el back (registro y cambio de contraseña)
const PASSWORD_RE = /^(?=.*[A-Z])(?=.*\d)(?=.*[@$!%*?&])[A-Za-z\d@$!%*?&]{10,}$/;
type Confirm = "mails" | "delete" | null;
interface QrData { qr: string; code: string; expiresAt: string; ttlSeconds: number }
type Tab = "datos" | "club" | "cupones" | "pedidos";

const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
const DAYS_IN = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const SOURCES: Record<Coupon["source"], string> = { welcome: "Bienvenida", birthday: "Cumpleaños", winback: "Te echamos de menos", stamps: "Premio de visitas" };
const STATUS: Record<Coupon["status"], string> = { active: "Disponible", reserved: "Aplicado en tu mesa", redeemed: "Usado", expired: "Vencido", revoked: "Anulado" };
const TAB_KEY = "dd_dashboard_tab";

const money = (c: number, currency = "EUR") => new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(c / 100);
const benefit = (r: { type: Reward["type"]; percent: number | null; capCents: number | null; fixedCents: number | null; itemName: string }, cur: string) =>
    r.type === "item" ? `${r.itemName || "Un producto"} de regalo`
        : r.type === "fixed" ? `${money(r.fixedCents ?? 0, cur)} de descuento`
            : `${r.percent ?? 0}% de descuento${r.capCents ? ` (hasta ${money(r.capCents, cur)})` : ""}`;
const fmtDate = (iso: string | null) => (iso ? new Intl.DateTimeFormat("es-ES", { dateStyle: "long" }).format(new Date(iso)) : "");
const readTab = (): Tab => {
    try { const v = sessionStorage.getItem(TAB_KEY); return v === "club" || v === "cupones" || v === "pedidos" ? v : "datos"; }
    catch { return "datos"; }
};

// Errores del back → texto (nunca se loguea el error entero de axios)
function errorText(err: unknown): string {
    const e = err as { response?: { status?: number; data?: { code?: string; attemptsLeft?: number; retryAfterMinutes?: number } } };
    const code = e?.response?.data?.code;
    const d = e?.response?.data;
    console.error("Cuenta:", e?.response?.status, code);
    switch (code) {
        case "PHONE_IN_USE": return "Ese teléfono ya está en otra cuenta.";
        case "BIRTHDAY_LOCKED": return "El cumpleaños ya está cargado y no se puede cambiar. Si hay un error, escríbenos.";
        case "PROFILE_INCOMPLETE": return "Completa nombre, apellido y teléfono para entrar al club.";
        case "TERMS_REQUIRED": return "Para entrar al club tienes que aceptar la Política de Cookies, la Política de Privacidad y los Términos y Condiciones.";
        case "auth/wrong-password": return typeof d?.attemptsLeft === "number" && d.attemptsLeft > 0 ? `Contraseña incorrecta. Te quedan ${d.attemptsLeft} ${d.attemptsLeft === 1 ? "intento" : "intentos"}.` : "Contraseña incorrecta.";
        case "auth/too-many-attempts": return `Demasiados intentos. Prueba de nuevo en ${d?.retryAfterMinutes ?? 15} min.`;
        case "auth/password-required": return "Escribe tu contraseña.";
        case "auth/weak-password": return "La contraseña nueva necesita 10 caracteres o más, una mayúscula, un número y un símbolo (@ $ ! % * ? &).";
        case "auth/same-password": return "La contraseña nueva tiene que ser distinta de la actual.";
        case "ALREADY_MEMBER": return "Ya eres parte del club.";
        case "NOT_MEMBER": return "Primero únete al club.";
        case "COUPON_IN_USE": return "Tienes un cupón aplicado en una mesa abierta. Espera a que se cierre la cuenta.";
        case "CLUB_NOT_CONFIGURED": return "El club todavía no está disponible. Prueba más adelante.";
        case "CLUB_UNAVAILABLE": return "El club no está disponible.";
        case "TOO_MANY_REQUESTS": return "Demasiados intentos. Espera unos minutos.";
        case "VALIDATION_ERROR": return "Revisa los datos: el teléfono va con el prefijo del país (por ejemplo +41 79 123 45 67).";
    }
    if (e?.response?.status === 401 || e?.response?.status === 403) return "Tu sesión terminó. Vuelve a iniciar sesión.";
    return "No se pudo completar. Prueba de nuevo.";
}

export default function UserDashboard() {
    const { theme } = UseTheme();
    const { setUser } = UseSession();
    const navigate = useNavigate();
    const [data, setData] = useState<ClubMe | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [tab, setTab] = useState<Tab>(readTab);
    const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

    // Mensajes de cada acción (se limpian al cambiar de sección)
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);

    // Formulario de datos
    const [firstName, setFirstName] = useState("");
    const [lastName, setLastName] = useState("");
    const [phone, setPhone] = useState("");
    const [day, setDay] = useState("");
    const [month, setMonth] = useState("");
    const formLoaded = useRef(false);

    // Alta al club
    const [terms, setTerms] = useState(false);
    const [leaving, setLeaving] = useState(false);

    // Cuenta: cambiar contraseña, mails y borrar (todo pide la contraseña)
    const [curPass, setCurPass] = useState("");
    const [newPass, setNewPass] = useState("");
    const [newPass2, setNewPass2] = useState("");
    const [confirm, setConfirm] = useState<Confirm>(null);
    const [confirmPass, setConfirmPass] = useState("");

    // QR de 2 minutos
    const [qr, setQr] = useState<QrData | null>(null);
    const [qrImg, setQrImg] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<ClubMe>("/club/me");
            setData(data);
            setLoadError(null);
            // El formulario se llena una sola vez con lo guardado (no pisa lo que se está escribiendo)
            if (data.profile && !formLoaded.current) {
                formLoaded.current = true;
                setFirstName(data.profile.firstName);
                setLastName(data.profile.lastName);
                setPhone(data.profile.phone);
                setDay(data.profile.birthday ? String(data.profile.birthday.day) : "");
                setMonth(data.profile.birthday ? String(data.profile.birthday.month) : "");
            }
        } catch (err) { setLoadError(errorText(err)); }
    }, []);
    useEffect(() => { load(); }, [load]);

    // Cuenta regresiva del QR
    useEffect(() => {
        if (!qr) return;
        const id = window.setInterval(() => setNow(Date.now()), 1000);
        return () => window.clearInterval(id);
    }, [qr]);

    // ── Menú: solo las secciones que existen para este cliente ───────────────
    const available = !!data?.available && !!data.profile && !!data.member && !!data.club;
    const joined = available && !!data?.member?.joined;
    const tabs: { id: Tab; label: string }[] = [
        { id: "datos" as Tab, label: "Mis datos" },
        ...(available ? [{ id: "club" as Tab, label: data?.club?.name || "Club" }] : []),
        ...(joined ? [{ id: "cupones" as Tab, label: `Cupones${(data?.coupons ?? []).filter((c) => c.status === "active").length ? ` (${(data?.coupons ?? []).filter((c) => c.status === "active").length})` : ""}` }] : []),
        { id: "pedidos", label: "Pedidos" },
    ];
    const current: Tab = tabs.some((t) => t.id === tab) ? tab : tabs[0].id;
    const select = (id: Tab) => {
        setTab(id);
        setError(null); setOk(null); setLeaving(false); setConfirm(null); setConfirmPass("");
        try { sessionStorage.setItem(TAB_KEY, id); } catch { /* sin storage: no se recuerda */ }
    };
    const onTabKey = (e: KeyboardEvent<HTMLButtonElement>, i: number) => {
        const last = tabs.length - 1;
        const next = e.key === "ArrowRight" ? (i === last ? 0 : i + 1) : e.key === "ArrowLeft" ? (i === 0 ? last : i - 1) : e.key === "Home" ? 0 : e.key === "End" ? last : null;
        if (next === null) return;
        e.preventDefault();
        select(tabs[next].id);
        tabRefs.current[next]?.focus();
    };

    // ── Acciones ──────────────────────────────────────────────────────────────
    const run = async (fn: () => Promise<string | void>) => {
        if (busy) return;
        setBusy(true); setError(null); setOk(null);
        try { const msg = await fn(); if (msg) setOk(msg); await load(); }
        catch (err) { setError(errorText(err)); }
        finally { setBusy(false); }
    };
    const saveProfile = (e: FormEvent) => {
        e.preventDefault();
        setError(null); setOk(null);
        if (!firstName.trim() || !lastName.trim()) return setError("Completa nombre y apellido.");
        if (!/^\+[1-9][\d\s().-]{6,20}$/.test(phone.trim())) return setError("El teléfono va con el prefijo del país, por ejemplo +41 79 123 45 67.");
        if ((day && !month) || (!day && month)) return setError("Elige día y mes del cumpleaños, o deja los dos vacíos.");
        const locked = !!data?.profile?.birthdayLocked;
        return run(async () => {
            await http.put("/club/profile", {
                firstName: firstName.trim(), lastName: lastName.trim(), phone: phone.trim(),
                ...(day && month && !locked ? { birthday: { day: Number(day), month: Number(month) } } : {}),
            });
            return "Datos guardados.";
        });
    };
    const join = () => run(async () => {
        if (!terms) throw { response: { data: { code: "TERMS_REQUIRED" } } };
        await http.post("/club/join", { acceptLegal: true });
        return "¡Ya eres parte del club! Te llegarán por mail tus cupones (puedes darte de baja cuando quieras).";
    });
    // La sesión se cerró en el servidor (borrar cuenta o cambio de contraseña): afuera
    const signOut = (delayMs: number) => window.setTimeout(() => { setUser(null); navigate("/"); }, delayMs);
    const changePassword = (e: FormEvent) => {
        e.preventDefault();
        setError(null); setOk(null);
        if (!curPass) return setError("Escribe tu contraseña actual.");
        if (!PASSWORD_RE.test(newPass)) return setError(errorText({ response: { data: { code: "auth/weak-password" } } }));
        if (newPass !== newPass2) return setError("Las contraseñas nuevas no coinciden.");
        const body = { currentPassword: curPass, newPassword: newPass };
        setCurPass(""); setNewPass(""); setNewPass2("");
        return run(async () => {
            await http.post("/account/change-password", body);
            signOut(2500);
            return "Contraseña cambiada. Por seguridad se cerraron tus sesiones: vuelve a iniciar sesión.";
        });
    };
    const confirmAction = (e: FormEvent) => {
        e.preventDefault();
        if (!confirmPass) return setError("Escribe tu contraseña.");
        const password = confirmPass;
        setConfirmPass("");
        if (confirm === "mails") {
            const subscribe = member?.marketing !== "confirmed";
            return run(async () => {
                await http.post("/club/marketing", { subscribe, password });
                setConfirm(null);
                return subscribe ? "Vuelves a recibir los cupones por mail." : "Ya no recibirás mails del club. Tus cupones siguen en tu cuenta.";
            });
        }
        if (confirm === "delete") {
            return run(async () => {
                await http.post("/account/delete", { password, confirm: true });
                setConfirm(null);
                signOut(2500);
                return "Tu cuenta se borró. Gracias por haber sido parte.";
            });
        }
    };
    const leave = () => run(async () => {
        await http.post("/club/leave", { confirm: true });
        setLeaving(false);
        setQr(null); setQrImg(null);
        return "Saliste del club. Tus cupones sin usar quedaron anulados.";
    });
    const generateQr = async () => {
        if (busy) return;
        setBusy(true); setError(null); setOk(null);
        try {
            const { data } = await http.post<QrData>("/club/qr");
            // Solo se dibuja un QR del club (nunca un link ni otra cosa que mande el server)
            if (!/^DDCLUB1\.[A-Za-z0-9_-]{43}$/.test(data.qr)) throw new Error("QR inválido");
            setQrImg(await QRCode.toDataURL(data.qr, { errorCorrectionLevel: "M", margin: 1, width: 520, color: { dark: "#0A1421", light: "#FFFFFF" } }));
            setQr(data);
            setNow(Date.now());
        } catch (err) { setError(errorText(err)); setQr(null); setQrImg(null); }
        finally { setBusy(false); }
    };

    // ── Datos derivados ───────────────────────────────────────────────────────
    const cur = data?.currency ?? "EUR";
    const club = data?.club;
    const member = data?.member;
    const profile = data?.profile;
    const coupons = data?.coupons ?? [];
    const liveCoupons = coupons.filter((c) => c.status === "active" || c.status === "reserved");
    const pastCoupons = coupons.filter((c) => !(c.status === "active" || c.status === "reserved"));
    const maxDay = month ? DAYS_IN[Number(month) - 1] : 31;
    const qrLeft = qr ? Math.max(0, Math.round((new Date(qr.expiresAt).getTime() - now) / 1000)) : 0;
    const qrExpired = !!qr && qrLeft === 0;
    const perks: string[] = [];
    if (club?.stamps) perks.push(`Cada ${club.stamps.target} visitas: ${benefit(club.stamps.reward, cur)}${club.stamps.minSpendCents ? ` (visitas desde ${money(club.stamps.minSpendCents, cur)})` : ""}.`);
    if (club?.points) perks.push(`${club.points.earnPerUnit.toLocaleString("es-ES")} ${club.points.earnPerUnit === 1 ? "punto" : "puntos"} por cada ${cur} pagado, canjeables en la cuenta.`);
    if (club?.coupons.welcome) perks.push("Un regalo de bienvenida al unirte.");
    if (club?.coupons.birthday) perks.push("Un regalo por tu cumpleaños.");
    if (club?.coupons.winback) perks.push("Un cupón si hace tiempo que no vienes.");
    const couponRow = (c: Coupon) => (
        <li key={c.id} className={`ud-coupon ud-coupon--${c.status}`}>
            <div>
                <p className="ud-coupon-benefit">{benefit(c, cur)}</p>
                <p className="ud-meta">
                    {SOURCES[c.source]}
                    {c.minSpendCents ? ` · consumo mínimo ${money(c.minSpendCents, cur)}` : ""}
                    {c.status === "active" ? (c.expiresAt ? ` · válido hasta el ${fmtDate(c.expiresAt)}` : " · sin vencimiento") : ""}
                    {c.status === "redeemed" && c.redeemedAt ? ` · usado el ${fmtDate(c.redeemedAt)}` : ""}
                </p>
            </div>
            <p className="ud-coupon-status">{STATUS[c.status]}</p>
        </li>
    );
    // Aviso que deja el link del mail del club (?club=...)
    const linkNotice = (() => {
        const v = new URLSearchParams(window.location.search).get("club");
        return v === "ok" ? "Suscripción confirmada." : v === "baja" ? "Te diste de baja de los mails del club." : null;
    })();

    return (
        <main className={`ud-root ${theme === "light" ? "theme-light" : "theme-dark"}`}>
            <header className="ud-head">
                <p className="ud-kicker"><span>01</span> / Mi cuenta</p>
                <h1 className="ud-title">{profile?.firstName ? `Hola, ${profile.firstName}` : "Tu cuenta"}</h1>
                {profile?.email && <p className="ud-meta">{profile.email}</p>}
            </header>

            {/* ── Menú horizontal ── */}
            {data && (
                <nav className="ud-tabs" role="tablist" aria-label="Secciones de tu cuenta">
                    {tabs.map((t, i) => (
                        <button key={t.id} ref={(el) => { tabRefs.current[i] = el; }} id={`ud-tab-${t.id}`} type="button" role="tab"
                            aria-selected={current === t.id} aria-controls="ud-panel" tabIndex={current === t.id ? 0 : -1}
                            className={`ud-tab ${current === t.id ? "ud-tab--on" : ""}`} onClick={() => select(t.id)} onKeyDown={(e) => onTabKey(e, i)}>
                            <span className="ud-tab-num">{String(i + 1).padStart(2, "0")}</span>{t.label}
                        </button>
                    ))}
                </nav>
            )}

            {linkNotice && <p className="ud-notice ud-notice--ok" role="status">{linkNotice}</p>}
            {loadError && <p className="ud-notice" role="alert">{loadError}</p>}
            {!data && !loadError && <p className="ud-meta">Cargando…</p>}

            {data && (
                <section className="ud-block" id="ud-panel" role="tabpanel" aria-labelledby={`ud-tab-${current}`}>

                    {/* ── Mis datos ── */}
                    {current === "datos" && (
                        <>
                        {profile && (
                        <>
                            <h2 className="ud-subtitle">{profile.complete ? "Tus datos" : "Completa tus datos para entrar al club"}</h2>
                            <form className="ud-form" onSubmit={saveProfile} noValidate>
                                <label className="ud-field"><span className="ud-label">Nombre</span>
                                    <input className="ud-input" value={firstName} maxLength={60} autoComplete="given-name" onChange={(e) => setFirstName(e.target.value)} /></label>
                                <label className="ud-field"><span className="ud-label">Apellido</span>
                                    <input className="ud-input" value={lastName} maxLength={80} autoComplete="family-name" onChange={(e) => setLastName(e.target.value)} /></label>
                                <label className="ud-field"><span className="ud-label">Teléfono (con prefijo del país)</span>
                                    <input className="ud-input" value={phone} maxLength={24} type="tel" inputMode="tel" autoComplete="tel" placeholder="+41 79 123 45 67" onChange={(e) => setPhone(e.target.value)} /></label>
                                <fieldset className="ud-field ud-birthday">
                                    <legend className="ud-label">Cumpleaños (opcional, para tu regalo){profile.birthdayLocked ? " · ya no se puede cambiar" : ""}</legend>
                                    <select className="ud-input" value={day} disabled={profile.birthdayLocked} aria-label="Día" onChange={(e) => setDay(e.target.value)}>
                                        <option value="">Día</option>
                                        {Array.from({ length: maxDay }, (_, i) => <option key={i + 1} value={i + 1}>{i + 1}</option>)}
                                    </select>
                                    <select className="ud-input" value={month} disabled={profile.birthdayLocked} aria-label="Mes"
                                        onChange={(e) => { setMonth(e.target.value); if (Number(day) > DAYS_IN[Number(e.target.value) - 1]) setDay(""); }}>
                                        <option value="">Mes</option>
                                        {MONTHS.map((m, i) => <option key={m} value={i + 1}>{m}</option>)}
                                    </select>
                                </fieldset>
                                {!profile.birthdayLocked && <p className="ud-meta ud-wide">El cumpleaños se guarda una sola vez (sin el año).</p>}
                                <div className="ud-actions ud-wide">
                                    <button type="submit" className="ud-line ud-line--main" disabled={busy}>{busy ? "Guardando…" : "Guardar datos"}</button>
                                    {profile.complete && club && !member?.joined && <button type="button" className="ud-line" onClick={() => select("club")}>Unirme a {club.name}</button>}
                                </div>
                            </form>
                        </>
                        )}

                        {/* ── Tu cuenta: contraseña, mails y borrar ── */}
                        <div className="ud-account">
                            <h3 className="ud-subtitle ud-subtitle--small">Cambiar contraseña</h3>
                            <form className="ud-form" onSubmit={changePassword} noValidate>
                                <label className="ud-field"><span className="ud-label">Contraseña actual</span>
                                    <input className="ud-input" type="password" autoComplete="current-password" value={curPass} maxLength={200} onChange={(e) => setCurPass(e.target.value)} /></label>
                                <label className="ud-field"><span className="ud-label">Contraseña nueva</span>
                                    <input className="ud-input" type="password" autoComplete="new-password" value={newPass} maxLength={200} onChange={(e) => setNewPass(e.target.value)} /></label>
                                <label className="ud-field"><span className="ud-label">Repite la nueva</span>
                                    <input className="ud-input" type="password" autoComplete="new-password" value={newPass2} maxLength={200} onChange={(e) => setNewPass2(e.target.value)} /></label>
                                <p className="ud-meta ud-wide">Mínimo 10 caracteres, una mayúscula, un número y un símbolo (@ $ ! % * ? &). Al cambiarla se cierran tus sesiones.</p>
                                <div className="ud-actions ud-wide">
                                    <button type="submit" className="ud-line ud-line--main" disabled={busy || !curPass || !newPass || !newPass2}>Cambiar contraseña</button>
                                </div>
                            </form>

                            <div className="ud-danger-zone">
                                <div className="ud-actions">
                                    {member?.joined && (
                                        <button type="button" className="ud-line" onClick={() => { setConfirm(confirm === "mails" ? null : "mails"); setConfirmPass(""); setError(null); setOk(null); }}>
                                            {member.marketing === "confirmed" ? "Dejar de recibir mails" : "Volver a recibir mails"}
                                        </button>
                                    )}
                                    <button type="button" className="ud-line ud-line--danger" onClick={() => { setConfirm(confirm === "delete" ? null : "delete"); setConfirmPass(""); setError(null); setOk(null); }}>Borrar mi cuenta</button>
                                </div>
                                {confirm && (
                                    <form className="ud-confirm" onSubmit={confirmAction} role="alertdialog" aria-label={confirm === "delete" ? "Confirmar borrado de la cuenta" : "Confirmar cambio de mails"}>
                                        <p className="ud-meta">
                                            {confirm === "delete"
                                                ? "Se borran tu cuenta y tus datos personales, y se anulan tus cupones, visitas y puntos. No se puede deshacer."
                                                : member?.marketing === "confirmed" ? "Dejarás de recibir los cupones por mail (siguen apareciendo en tu cuenta)." : "Volverás a recibir los cupones del club por mail."}
                                        </p>
                                        <label className="ud-field"><span className="ud-label">Tu contraseña</span>
                                            <input className="ud-input" type="password" autoComplete="current-password" value={confirmPass} maxLength={200} autoFocus onChange={(e) => setConfirmPass(e.target.value)} /></label>
                                        <div className="ud-actions">
                                            <button type="submit" className={`ud-line ${confirm === "delete" ? "ud-line--danger" : "ud-line--main"}`} disabled={busy || !confirmPass}>
                                                {confirm === "delete" ? "Sí, borrar mi cuenta" : "Confirmar"}
                                            </button>
                                            <button type="button" className="ud-line" onClick={() => { setConfirm(null); setConfirmPass(""); }}>Cancelar</button>
                                        </div>
                                    </form>
                                )}
                            </div>
                        </div>
                        </>
                    )}

                    {/* ── Club: alta, tarjeta, QR y mails ── */}
                    {current === "club" && club && member && profile && (
                        <>
                            <h2 className="ud-subtitle">{member.joined ? "Tu tarjeta" : `Únete a ${club.name}`}</h2>

                            {!member.joined && (
                                <div className="ud-join">
                                    {perks.length > 0 && <ul className="ud-perks">{perks.map((t) => <li key={t}>{t}</li>)}</ul>}
                                    {!profile.complete && (
                                        <p className="ud-notice" role="status">
                                            Primero completa nombre, apellido y teléfono en <button type="button" className="ud-link" onClick={() => select("datos")}>Mis datos</button>.
                                        </p>
                                    )}
                                    <label className="ud-check"><input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                                        <span>
                                            Acepto la <a href={LEGAL_LINKS.cookies} target="_blank" rel="noopener noreferrer">Política de Cookies</a>,
                                            la <a href={LEGAL_LINKS.privacy} target="_blank" rel="noopener noreferrer">Política de Privacidad</a> y
                                            los <a href={LEGAL_LINKS.terms} target="_blank" rel="noopener noreferrer">Términos y Condiciones</a>.
                                            Al unirme recibo por mail los cupones del club; me puedo dar de baja cuando quiera.
                                        </span></label>
                                    <button type="button" className="ud-line ud-line--main" disabled={busy || !profile.complete || !terms} onClick={join}>Unirme al club</button>
                                </div>
                            )}

                            {member.joined && (
                                <>
                                    <div className="ud-card">
                                        {club.stamps && (
                                            <div className="ud-card-row">
                                                <p className="ud-label">Visitas · {member.stamps} de {club.stamps.target}</p>
                                                <ol className="ud-stamps" aria-label={`${member.stamps} de ${club.stamps.target} visitas`}>
                                                    {Array.from({ length: club.stamps.target }, (_, i) => <li key={i} className={i < member.stamps ? "ud-stamp ud-stamp--on" : "ud-stamp"} />)}
                                                </ol>
                                                <p className="ud-meta">Premio: {benefit(club.stamps.reward, cur)}. Una visita por día, se suma al pagar la mesa.</p>
                                            </div>
                                        )}
                                        {club.points && (
                                            <div className="ud-card-row">
                                                <p className="ud-label">Puntos</p>
                                                <p className="ud-big">{member.points.toLocaleString("es-ES")}</p>
                                                <p className="ud-meta">Valen {money(member.pointsValueCents, cur)}. Se canjean desde {club.points.minRedeemPoints} puntos, hasta el {club.points.maxDiscountPercent}% de la cuenta{club.points.maxDiscountCents ? ` (máximo ${money(club.points.maxDiscountCents, cur)})` : ""}.</p>
                                            </div>
                                        )}
                                    </div>

                                    <div className="ud-qr">
                                        <p className="ud-label">Tu QR del club</p>
                                        {!qr && <p className="ud-meta">Muéstralo al camarero antes de pagar. Dura 2 minutos y sirve una sola vez.</p>}
                                        {qr && !qrExpired && qrImg && (
                                            <>
                                                <img className="ud-qr-img" src={qrImg} alt="QR del club para mostrar al camarero" width={260} height={260} />
                                                <p className="ud-qr-code" aria-label={`Código ${qr.code.split("").join(" ")}`}>{qr.code}</p>
                                                <p className="ud-meta" role="status" aria-live="polite">Vence en {Math.floor(qrLeft / 60)}:{String(qrLeft % 60).padStart(2, "0")}</p>
                                            </>
                                        )}
                                        {qrExpired && <p className="ud-notice" role="status">El QR venció. Genera otro.</p>}
                                        <button type="button" className="ud-line ud-line--main" disabled={busy || (!!qr && !qrExpired)} onClick={generateQr}>
                                            {busy ? "Generando…" : qr ? "Generar otro QR" : "Mostrar mi QR"}
                                        </button>
                                    </div>

                                    <div className="ud-leave">
                                        {!leaving
                                            ? <button type="button" className="ud-link" onClick={() => setLeaving(true)}>Salir del club</button>
                                            : (
                                                <div className="ud-confirm" role="alertdialog" aria-label="Confirmar salida del club">
                                                    <p className="ud-meta">Si sales, pierdes tus visitas y puntos, y tus cupones sin usar se anulan. El regalo de bienvenida no se vuelve a dar.</p>
                                                    <div className="ud-actions">
                                                        <button type="button" className="ud-line ud-line--danger" disabled={busy} onClick={leave}>Sí, salir del club</button>
                                                        <button type="button" className="ud-line" onClick={() => setLeaving(false)}>Cancelar</button>
                                                    </div>
                                                </div>
                                            )}
                                    </div>
                                </>
                            )}
                        </>
                    )}

                    {/* ── Cupones ── */}
                    {current === "cupones" && (
                        <>
                            <h2 className="ud-subtitle">Tus cupones</h2>
                            <p className="ud-meta">Muestra tu QR en la mesa y el camarero aplica el cupón antes de cobrar. Uno por cuenta, no acumulable.</p>
                            {!liveCoupons.length && <p className="ud-meta">Ahora no tienes cupones disponibles.</p>}
                            {liveCoupons.length > 0 && <ul className="ud-coupons">{liveCoupons.map(couponRow)}</ul>}
                            {pastCoupons.length > 0 && (
                                <details className="ud-past">
                                    <summary className="ud-link">Usados y vencidos ({pastCoupons.length})</summary>
                                    <ul className="ud-coupons">{pastCoupons.map(couponRow)}</ul>
                                </details>
                            )}
                            {liveCoupons.some((c) => c.status === "active") && <button type="button" className="ud-line ud-line--main ud-gap" onClick={() => select("club")}>Mostrar mi QR</button>}
                        </>
                    )}

                    {/* ── Pedidos online ── */}
                    {current === "pedidos" && (
                        <>
                            <h2 className="ud-subtitle">Historial de pedidos online</h2>
                            <OnlineHistory />
                        </>
                    )}

                    {error && <p className="ud-notice" role="alert">{error}</p>}
                    {ok && <p className="ud-notice ud-notice--ok" role="status">{ok}</p>}
                </section>
            )}
        </main>
    );
}