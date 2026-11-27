import { useEffect, useId, useState, type CSSProperties } from "react";
import { Link } from "react-router-dom";
import { UseTheme } from "../contexts/ThemeContext";
import { UseLanguage } from "../contexts/LanguageContext";
import { legalLang, type LegalLang } from "../PoliticasGenerales/LegalPage";
import { COOKIES_VERSION, COOKIE_CONSENT_KEY, COOKIE_RESET_EVENT } from "../PoliticasGenerales/PoliticaCookies";
import { RUTA_COOKIES } from "../PoliticasGenerales/legalInfo";
import "./cookies.css";

/* ═══════════════════════════════════════════════════════════════════════════
   AVISO DE COOKIES
   - Guarda la elección en localStorage junto con la versión de la política:
     { version, choice, at }. Si COOKIES_VERSION cambia, el aviso vuelve solo.
   - Hoy todo es técnico: "Aceptar" y "Solo necesarias" funcionan igual. Si se
     suma analítica, cargala solo cuando hasCookieConsent("all") sea true.
   ═══════════════════════════════════════════════════════════════════════════ */
type Choice = "all" | "necessary";
interface Consent { version: string; choice: Choice; at: string }

const SHOW_DELAY_MS = 1800;
const EXIT_MS = 600;
const LEGACY_KEY = "cookiesAccepted"; // clave del aviso anterior: se limpia

export function getCookieConsent(): Consent | null {
    try {
        const raw = localStorage.getItem(COOKIE_CONSENT_KEY);
        if (!raw) return null;
        const parsed = JSON.parse(raw) as Partial<Consent>;
        if (parsed.version !== COOKIES_VERSION || (parsed.choice !== "all" && parsed.choice !== "necessary")) return null;
        return parsed as Consent;
    } catch {
        return null;
    }
}

// Para scripts opcionales del futuro (analítica, píxeles): solo con "all"
export const hasCookieConsent = (level: Choice) => {
    const c = getCookieConsent();
    return !!c && (level === "necessary" || c.choice === "all");
};

const TEXTS: Record<LegalLang, { label: string; title: string; text: string; policy: string; accept: string; necessary: string }> = {
    es: {
        label: "Aviso de cookies",
        title: "Solo lo necesario.",
        text: "Usamos cookies y almacenamiento técnicos para mantener la sesión y recordar tus preferencias. No usamos analítica ni publicidad.",
        policy: "Ver política de cookies",
        accept: "Aceptar",
        necessary: "Solo necesarias",
    },
    en: {
        label: "Cookie notice",
        title: "Only what's needed.",
        text: "We use technical cookies and storage to keep you signed in and remember your preferences. No analytics, no advertising.",
        policy: "Read the cookie policy",
        accept: "Accept",
        necessary: "Necessary only",
    },
    de: {
        label: "Cookie-Hinweis",
        title: "Nur das Nötige.",
        text: "Wir verwenden technische Cookies und lokalen Speicher, um Sie angemeldet zu halten und Ihre Einstellungen zu speichern. Keine Analyse, keine Werbung.",
        policy: "Cookie-Richtlinie lesen",
        accept: "Akzeptieren",
        necessary: "Nur notwendige",
    },
};

const roll = (label: string) => (
    <span className="ck-line-txt" aria-hidden="true">
        {[...label].map((ch, i) => (
            <span key={i} style={{ "--i": i } as CSSProperties}>{ch === " " ? " " : ch}</span>
        ))}
    </span>
);

const Cookies = () => {
    const { theme } = UseTheme();
    const { language } = UseLanguage();
    const t = TEXTS[legalLang(language)];
    const [visible, setVisible] = useState(false);
    const [exit, setExit] = useState(false);
    const id = useId();

    useEffect(() => {
        try { localStorage.removeItem(LEGACY_KEY); } catch { /* sin storage */ }
        let timer: number | undefined;
        if (!getCookieConsent()) timer = window.setTimeout(() => setVisible(true), SHOW_DELAY_MS);
        // La política de cookies puede pedir que se vuelva a mostrar
        const onReset = () => { setExit(false); setVisible(true); };
        window.addEventListener(COOKIE_RESET_EVENT, onReset);
        return () => {
            window.clearTimeout(timer);
            window.removeEventListener(COOKIE_RESET_EVENT, onReset);
        };
    }, []);

    const save = (choice: Choice) => {
        const consent: Consent = { version: COOKIES_VERSION, choice, at: new Date().toISOString() };
        try {
            localStorage.setItem(COOKIE_CONSENT_KEY, JSON.stringify(consent));
        } catch {
            /* modo privado: no se guarda, pero se cierra igual */
        }
        setExit(true);
        window.setTimeout(() => setVisible(false), EXIT_MS);
    };

    if (!visible) return null;

    return (
        <div
            className={`ck ${theme === "light" ? "ck--light" : "ck--dark"} ${exit ? "is-exit" : ""}`}
            role="dialog"
            aria-labelledby={`${id}-t`}
            aria-describedby={`${id}-d`}
        >
            <p className="ck-label">
                <span className="ck-label-num">{COOKIES_VERSION}</span>
                <span className="ck-label-slash" aria-hidden="true">/</span>
                {t.label}
            </p>
            <p className="ck-title" id={`${id}-t`}>{t.title}</p>
            <p className="ck-text" id={`${id}-d`}>
                {t.text} <Link to={RUTA_COOKIES} className="ck-link">{t.policy}</Link>
            </p>
            <div className="ck-actions">
                <button type="button" className="ck-line" aria-label={t.accept} onClick={() => save("all")}>
                    {roll(t.accept)}
                    <svg className="ck-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
                </button>
                <button type="button" className="ck-ghost" onClick={() => save("necessary")}>{t.necessary}</button>
            </div>
        </div>
    );
};

export default Cookies;