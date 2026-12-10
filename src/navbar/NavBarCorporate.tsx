import { useEffect, useRef, useState, type CSSProperties, type MouseEvent as ReactMouseEvent } from "react";
import { createPortal } from "react-dom";
import { NavLink } from "react-router-dom";
import { UseTheme } from "../contexts/ThemeContext";
import { UseSession } from "../contexts/SessionContext";
import { UseLanguage, LANDING, LANDING_LOCALES, type LandingLocale, type LandingTexts, type TextsConfig } from "../contexts/LanguageContext";
// TODO (Angus): confirmá el path real de tu modal de login.
import LoginCorporate from "./LoginCorporate";
// TODO (Angus): confirmá el path real del registro.
import RegisterMinimal from "./RegisterMinimal";
import "./navBarCorporate.css";

/**
 * NavBarCorporate — DeepDev
 * ---------------------------------------------------------
 * Se monta por fuera, en el layout: <NavBarCorporate /> <Home /> <Footer />
 *
 * - Sin cajas ni botones redondos: tipografía, líneas finas y aire.
 * - Toma el color de la sección del Home que tiene debajo (fondo, texto y acento).
 * - Se esconde al bajar y reaparece al subir; la línea inferior marca el avance del scroll.
 * - Links tipo línea: las letras suben en ola y el subrayado se completa.
 * - Selector de idioma (es-AR / es-ES / de-CH / en / fr / it) en desktop y en el menú mobile.
 * - Menú mobile a pantalla completa.
 */

type NavKey = "company" | "reservations" | "shows" | "menuPage" | "onlineOrders";

// TODO (Angus): ajustá las rutas a las páginas reales del proyecto.
const NAV_LINKS: { key: NavKey; to: string }[] = [
    { key: "company", to: "/company" },
    { key: "reservations", to: "/reservations" },
    { key: "shows", to: "/shows" },
    { key: "menuPage", to: "/menu" },
    { key: "onlineOrders", to: "/onlineOrders" },
];

const LANG_KEY = "dd_lang_chosen"; // misma clave que usa el selector del Home

/* trazado exacto del logo (dos eslabones) */
const LOGO_PATHS: string[] = [
    "M0.37 -2.86L0.49 -2.97L0.62 -3.05L0.77 -3.11L0.92 -3.15L1.08 -3.16L1.24 -3.15L1.39 -3.11L1.53 -3.05L1.67 -2.97L1.79 -2.86L1.89 -2.75L1.97 -2.61L2.03 -2.47L2.07 -2.31L2.08 -2.16L2.07 -2.00L2.03 -1.85L1.97 -1.70L1.89 -1.57L1.79 -1.45L-0.37 0.71L-0.49 0.81L-0.62 0.89L-0.77 0.95L-0.92 0.99L-1.08 1.00L-1.24 0.99L-1.39 0.95L-1.53 0.89L-1.67 0.81L-1.79 0.71L-1.89 0.59L-1.97 0.45L-2.03 0.31L-2.07 0.16L-2.08 0.00L-2.07 -0.16L-2.03 -0.31L-1.97 -0.45L-1.89 -0.59L-1.79 -0.71ZM-0.65 -0.43L-0.56 -0.32L-0.50 -0.20L-0.47 -0.07L-0.47 0.07L-0.50 0.20L-0.56 0.32L-0.65 0.43L-0.75 0.52L-0.88 0.57L-1.01 0.60L-1.15 0.60L-1.28 0.57L-1.40 0.52L-1.51 0.43L-1.59 0.32L-1.65 0.20L-1.68 0.07L-1.68 -0.07L-1.65 -0.20L-1.59 -0.32L-1.51 -0.43L-1.40 -0.52L-1.28 -0.57L-1.15 -0.60L-1.01 -0.60L-0.88 -0.57L-0.75 -0.52ZM1.51 -2.59L1.59 -2.48L1.65 -2.36L1.68 -2.23L1.68 -2.09L1.65 -1.96L1.59 -1.83L1.51 -1.73L1.40 -1.64L1.28 -1.58L1.15 -1.55L1.01 -1.55L0.88 -1.58L0.75 -1.64L0.65 -1.73L0.56 -1.83L0.50 -1.96L0.47 -2.09L0.47 -2.23L0.50 -2.36L0.56 -2.48L0.65 -2.59L0.75 -2.67L0.88 -2.73L1.01 -2.76L1.15 -2.76L1.28 -2.73L1.40 -2.67ZM0.93 -1.17L0.81 -1.19L0.69 -1.24L0.57 -1.29L0.47 -1.37L0.37 -1.45L0.29 -1.55L0.22 -1.65L0.16 -1.77L0.12 -1.89L0.09 -2.01L-0.93 -0.99L-0.81 -0.96L-0.69 -0.92L-0.57 -0.86L-0.47 -0.79L-0.37 -0.71L-0.29 -0.61L-0.22 -0.50L-0.16 -0.39L-0.12 -0.27L-0.09 -0.14Z",
    "M1.79 1.45L1.89 1.57L1.97 1.70L2.03 1.85L2.07 2.00L2.08 2.16L2.07 2.31L2.03 2.47L1.97 2.61L1.89 2.75L1.79 2.86L1.67 2.97L1.53 3.05L1.39 3.11L1.24 3.15L1.08 3.16L0.92 3.15L0.77 3.11L0.62 3.05L0.49 2.97L0.37 2.86L-1.79 0.71L-1.89 0.59L-1.97 0.45L-2.03 0.31L-2.07 0.16L-2.08 0.00L-2.07 -0.16L-2.03 -0.31L-1.97 -0.45L-1.89 -0.59L-1.79 -0.71L-1.67 -0.81L-1.53 -0.89L-1.39 -0.95L-1.24 -0.99L-1.08 -1.00L-0.92 -0.99L-0.77 -0.95L-0.62 -0.89L-0.49 -0.81L-0.37 -0.71ZM-0.65 0.43L-0.75 0.52L-0.88 0.57L-1.01 0.60L-1.15 0.60L-1.28 0.57L-1.40 0.52L-1.51 0.43L-1.59 0.32L-1.65 0.20L-1.68 0.07L-1.68 -0.07L-1.65 -0.20L-1.59 -0.32L-1.51 -0.43L-1.40 -0.52L-1.28 -0.57L-1.15 -0.60L-1.01 -0.60L-0.88 -0.57L-0.75 -0.52L-0.65 -0.43L-0.56 -0.32L-0.50 -0.20L-0.47 -0.07L-0.47 0.07L-0.50 0.20L-0.56 0.32ZM1.51 2.59L1.40 2.67L1.28 2.73L1.15 2.76L1.01 2.76L0.88 2.73L0.75 2.67L0.65 2.59L0.56 2.48L0.50 2.36L0.47 2.23L0.47 2.09L0.50 1.96L0.56 1.83L0.65 1.73L0.75 1.64L0.88 1.58L1.01 1.55L1.15 1.55L1.28 1.58L1.40 1.64L1.51 1.73L1.59 1.83L1.65 1.96L1.68 2.09L1.68 2.23L1.65 2.36L1.59 2.48ZM0.09 2.01L0.12 1.89L0.16 1.77L0.22 1.65L0.29 1.55L0.37 1.45L0.47 1.37L0.57 1.29L0.69 1.24L0.81 1.19L0.93 1.17L-0.09 0.14L-0.12 0.27L-0.16 0.39L-0.22 0.50L-0.29 0.61L-0.37 0.71L-0.47 0.79L-0.57 0.86L-0.69 0.92L-0.81 0.96L-0.93 0.99Z",
];

const pad = (n: number) => String(n).padStart(2, "0");

/* textos del navbar con el mismo criterio de respaldo que el Home */
const navbarTexts = (texts: TextsConfig, language: string): LandingTexts["navbar"] => {
    const own = texts[language]?.landing?.navbar;
    if (own) return own;
    const fb: LandingLocale = language.startsWith("de") ? "de-CH" : language === "es" ? "es-AR" : language.startsWith("fr") ? "fr" : language.startsWith("it") ? "it" : "en";
    return LANDING[fb].navbar;
};

/* Texto tipo línea: cada letra sube con un pequeño retraso y deja ver su copia en color de acento */
const Roll = ({ text }: { text?: string }) => (
    <span className="nav-corporate-roll" aria-hidden="true">
        {[...(text ?? "")].map((ch, i) => (
            <span key={i} style={{ "--i": i } as CSSProperties}>
                {ch === " " ? "\u00A0" : ch}
            </span>
        ))}
    </span>
);

const LogoMark = ({ className = "" }: { className?: string }) => (
    <svg className={`nav-corporate-mark ${className}`} viewBox="-2.12 -3.2 4.24 6.4" aria-hidden="true">
        {LOGO_PATHS.map((d, i) => (
            <path key={i} d={d} fillRule="evenodd" />
        ))}
    </svg>
);

/* contraste: un círculo mitad lleno que gira media vuelta al cambiar de tema */
const ThemeIcon = ({ theme }: { theme: string }) => (
    <svg viewBox="0 0 24 24" fill="none" className={`nav-corporate-theme-icon ${theme === "dark" ? "is-dark" : "is-light"}`} aria-hidden="true">
        <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.5" />
        <path d="M12 3.75a8.25 8.25 0 0 1 0 16.5Z" fill="currentColor" />
    </svg>
);

const NavBarCorporate = () => {
    const { theme, handleTheme } = UseTheme();
    const { user, handleLogout } = UseSession();
    const { texts, language, handleLanguage } = UseLanguage();

    const nb = navbarTexts(texts, language);
    const nav = texts[language]?.nav ?? texts.es.nav;
    const current = LANDING_LOCALES.find((l) => l.code === language) ?? LANDING_LOCALES[0];

    const [scrolled, setScrolled] = useState(false);
    const [hidden, setHidden] = useState(false);
    const [mobileOpen, setMobileOpen] = useState(false);
    const [langOpen, setLangOpen] = useState(false);
    const [loginOpen, setLoginOpen] = useState(false);
    const [registerOpen, setRegisterOpen] = useState(false);
    const lastY = useRef(0);
    const headerRef = useRef<HTMLElement>(null);
    const langRef = useRef<HTMLDivElement>(null);
    const langBtnRef = useRef<HTMLButtonElement>(null);
    const langMenuRef = useRef<HTMLDivElement>(null);
    const [menuPos, setMenuPos] = useState({ top: 0, right: 0 });

    // El menú se renderiza en <body> (portal) para que ningún otro elemento lo tape;
    // acá se calcula su posición pegada al botón.
    const placeLangMenu = () => {
        const r = langBtnRef.current?.getBoundingClientRect();
        if (r) setMenuPos({ top: r.bottom + 12, right: Math.max(12, window.innerWidth - r.right) });
    };

    // Round-morph con view-transition, igual que en el resto de tus proyectos:
    // el círculo nace desde el punto exacto donde se hizo click.
    const toggleThemeWithAnimation = (e: ReactMouseEvent<HTMLButtonElement>) => {
        document.documentElement.style.setProperty("--x", `${e.clientX}px`);
        document.documentElement.style.setProperty("--y", `${e.clientY}px`);
        const nextTheme = theme === "dark" ? "light" : "dark";
        if (!document.startViewTransition) {
            handleTheme(nextTheme);
            return;
        }
        document.startViewTransition(() => handleTheme(nextTheme));
    };

    const chooseLanguage = (code: LandingLocale) => {
        handleLanguage(code);
        try {
            localStorage.setItem(LANG_KEY, "1");
        } catch {
            /* sin storage disponible */
        }
        setLangOpen(false);
    };

    useEffect(() => {
        const onScroll = () => {
            const y = window.scrollY;
            setScrolled(y > 40);
            // Se esconde al bajar, aparece al subir
            if (y > 160 && y > lastY.current + 4) {
                setHidden(true);
                setLangOpen(false);
            } else if (y < lastY.current - 4 || y <= 160) setHidden(false);
            lastY.current = y;

            const header = headerRef.current;
            if (!header) return;
            /* avance del scroll para la línea inferior */
            const max = document.documentElement.scrollHeight - window.innerHeight;
            header.style.setProperty("--nv-p", max > 0 ? Math.min(1, y / max).toFixed(4) : "0");
            /* color de la sección: el Home publica --bg / --fg / --accent en .home; se leen un frame después */
            cancelAnimationFrame(raf);
            raf = requestAnimationFrame(() => {
                const home = document.querySelector<HTMLElement>(".home");
                const r = home?.getBoundingClientRect();
                const over = !!home && !!r && r.top < 40 && r.bottom > 40;
                (["bg", "fg", "accent"] as const).forEach((k) => {
                    const v = over && home ? home.style.getPropertyValue(`--${k}`) : "";
                    if (v) header.style.setProperty(`--nv-${k}`, v);
                    else header.style.removeProperty(`--nv-${k}`);
                });
            });
        };
        let raf = 0;
        onScroll();
        const t = window.setTimeout(onScroll, 120); // al cambiar de tema el Home recalcula sus colores
        window.addEventListener("scroll", onScroll, { passive: true });
        window.addEventListener("resize", onScroll);
        return () => {
            window.removeEventListener("scroll", onScroll);
            window.removeEventListener("resize", onScroll);
            window.clearTimeout(t);
            cancelAnimationFrame(raf);
        };
    }, [theme, language]);

    // Bloquea el scroll del body mientras el menú mobile está abierto.
    useEffect(() => {
        document.body.style.overflow = mobileOpen ? "hidden" : "";
        return () => {
            document.body.style.overflow = "";
        };
    }, [mobileOpen]);

    // Escape cierra el menú mobile y el selector de idioma
    useEffect(() => {
        if (!mobileOpen && !langOpen) return;
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") {
                setMobileOpen(false);
                setLangOpen(false);
            }
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    }, [mobileOpen, langOpen]);

    // Click afuera cierra el selector de idioma; al redimensionar o scrollear se reubica
    useEffect(() => {
        if (!langOpen) return;
        const onDown = (e: PointerEvent) => {
            const t = e.target as Node;
            if (langRef.current?.contains(t) || langMenuRef.current?.contains(t)) return;
            setLangOpen(false);
        };
        const onMove = () => placeLangMenu();
        document.addEventListener("pointerdown", onDown);
        window.addEventListener("resize", onMove);
        window.addEventListener("scroll", onMove, { passive: true });
        const id = window.setTimeout(placeLangMenu, 520); // la barra cambia de alto al scrollear
        return () => {
            document.removeEventListener("pointerdown", onDown);
            window.removeEventListener("resize", onMove);
            window.removeEventListener("scroll", onMove);
            window.clearTimeout(id);
        };
    }, [langOpen]);

    const closeMobile = () => setMobileOpen(false);

    // Las etiquetas de los links salen de landing.navbar (están en todos los idiomas)
    const labelOf = (key: NavKey) => nb[key] ?? "";
    const desktopLinks = NAV_LINKS.map((l) => ({ label: labelOf(l.key), to: l.to }));
    // Link de la sesión: admin → /admin · cualquier otra cuenta → /dashboard
    const sessionLink = user
        ? user.admin === true
            ? { label: nb.admin, to: "/admin" }
            : { label: nb.dashboard, to: "/dashboard" }
        : null;
    const mobileItems = [
        { label: nb.home, to: "/" },
        ...desktopLinks,
        ...(sessionLink ? [sessionLink] : []),
    ];

    return (
        <>
            <header
                ref={headerRef}
                className={[
                    "nav-corporate",
                    scrolled ? "is-scrolled" : "",
                    hidden && !mobileOpen ? "is-hidden" : "",
                    mobileOpen ? "is-menu-open" : "",
                    theme === "dark" ? "theme-dark" : "theme-light",
                ]
                    .filter(Boolean)
                    .join(" ")}
            >
                <nav className="nav-corporate-bar">
                    <NavLink to="/" className="nav-corporate-logo" onClick={closeMobile} aria-label={`DeepDev — ${nb.home}`}>
                        <LogoMark />
                        <span className="nav-corporate-wordmark" aria-hidden="true">
                            Deep<span>Dev</span>
                        </span>
                    </NavLink>

                    {/* ---------- Links desktop ---------- */}
                    <ul className="nav-corporate-links">
                        {desktopLinks.map((link, i) => (
                            <li key={link.to}>
                                <NavLink to={link.to} className={({ isActive }) => `nav-corporate-link ${isActive ? "is-active" : ""}`}>
                                    <span className="nav-corporate-link-index">{pad(i + 1)}</span>
                                    <span className="nav-corporate-sr">{link.label}</span>
                                    <Roll text={link.label} />
                                </NavLink>
                            </li>
                        ))}

                        {/* Con sesión: el admin ve su panel y el cliente su dashboard */}
                        {sessionLink && (
                            <li>
                                <NavLink to={sessionLink.to} className={({ isActive }) => `nav-corporate-link ${isActive ? "is-active" : ""}`}>
                                    <span className="nav-corporate-link-index">{pad(NAV_LINKS.length + 1)}</span>
                                    <span className="nav-corporate-sr">{sessionLink.label}</span>
                                    <Roll text={sessionLink.label} />
                                </NavLink>
                            </li>
                        )}
                    </ul>

                    <div className="nav-corporate-actions">
                        {/* ---------- Selector de idioma ---------- */}
                        <div className={`nav-corporate-lang ${langOpen ? "is-open" : ""}`} ref={langRef}>
                            <button
                                ref={langBtnRef}
                                type="button"
                                className="nav-corporate-lang-btn"
                                aria-haspopup="menu"
                                aria-expanded={langOpen}
                                aria-label={`${nb.language}: ${current.name} (${current.region})`}
                                onClick={() => {
                                    placeLangMenu();
                                    setLangOpen((o) => !o);
                                }}
                            >
                                <span className="nav-corporate-lang-tag">
                                    <Roll text={current.tag} />
                                </span>
                                <svg viewBox="0 0 12 12" className="nav-corporate-lang-caret" aria-hidden="true">
                                    <path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" />
                                </svg>
                            </button>
                        </div>

                        <button
                            type="button"
                            className="nav-corporate-theme-toggle"
                            onClick={toggleThemeWithAnimation}
                            aria-label={theme === "dark" ? nb.themeLight : nb.themeDark}
                        >
                            <ThemeIcon theme={theme} />
                        </button>

                        {user ? (
                            <button type="button" className="nav-corporate-ghost" onClick={handleLogout}>
                                <span className="nav-corporate-sr">{nb.logout}</span>
                                <Roll text={nb.logout} />
                            </button>
                        ) : (
                            <button type="button" className="nav-corporate-ghost" onClick={() => setLoginOpen(true)}>
                                <span className="nav-corporate-sr">{nav.login}</span>
                                <Roll text={nav.login} />
                            </button>
                        )}

                        {/* <NavLink to="/contact" className="nav-corporate-cta" onClick={closeMobile}>
                            <span className="nav-corporate-sr">{nb.cta}</span>
                            <Roll text={nb.cta} />
                            <span className="nav-corporate-cta-dot" />
                        </NavLink> */}

                        {/* ---------- Botón hamburguesa (mobile) ---------- */}
                        <button
                            type="button"
                            className="nav-corporate-burger"
                            aria-label={mobileOpen ? nb.close : nb.open}
                            aria-expanded={mobileOpen}
                            onClick={() => setMobileOpen((o) => !o)}
                        >
                            <span className="nav-corporate-burger-label" aria-hidden="true">
                                {mobileOpen ? nb.close : nb.menu}
                            </span>
                            <span className="nav-corporate-burger-lines" aria-hidden="true">
                                <span />
                                <span />
                            </span>
                        </button>
                    </div>
                </nav>

                <span className="nav-corporate-line" aria-hidden="true" />
            </header>

            {/* ---------- Menú de idioma en portal: siempre por encima de todo ---------- */}
            {typeof document !== "undefined" &&
                createPortal(
                    <div
                        ref={langMenuRef}
                        className={`nav-corporate-lang-menu ${langOpen ? "is-open" : ""} ${theme === "dark" ? "theme-dark" : "theme-light"}`}
                        style={{ top: menuPos.top, right: menuPos.right }}
                        role="menu"
                        aria-label={nb.language}
                    >
                        <span className="nav-corporate-lang-title">{nb.language}</span>
                        {LANDING_LOCALES.map((l) => (
                            <button
                                key={l.code}
                                type="button"
                                role="menuitemradio"
                                aria-checked={language === l.code}
                                className={`nav-corporate-lang-opt ${language === l.code ? "is-on" : ""}`}
                                onClick={() => chooseLanguage(l.code)}
                                tabIndex={langOpen ? 0 : -1}
                            >
                                <span className="nav-corporate-lang-opt-tag">{l.tag}</span>
                                <span className="nav-corporate-lang-opt-name">
                                    {l.name}
                                    <small>{l.region}</small>
                                </span>
                                <span className="nav-corporate-lang-opt-check" aria-hidden="true" />
                            </button>
                        ))}
                    </div>,
                    document.body
                )}

            {/* ---------- Overlay mobile (fuera del header para no heredar el hide) ---------- */}
            <div
                className={`nav-corporate-mobile-overlay ${mobileOpen ? "is-open" : ""} ${theme === "dark" ? "theme-dark" : "theme-light"}`}
                aria-hidden={!mobileOpen}
                inert={!mobileOpen}
            >
                <div className="nav-corporate-mobile-top">
                    <span className="nav-corporate-mobile-kicker">{nb.menu} · DeepDev</span>
                </div>

                <ul className="nav-corporate-mobile-links">
                    {mobileItems.map((link, index) => (
                        <li key={link.to} className="nav-corporate-mobile-item" style={{ transitionDelay: mobileOpen ? `${180 + index * 70}ms` : "0ms" }}>
                            <NavLink to={link.to} end={link.to === "/"} className={({ isActive }) => `nav-corporate-mobile-link ${isActive ? "is-active" : ""}`} onClick={closeMobile}>
                                <span className="nav-corporate-mobile-index">{pad(index + 1)}</span>
                                <span className="nav-corporate-mobile-label">
                                    <span>{link.label}</span>
                                </span>
                                <svg className="nav-corporate-mobile-arrow" viewBox="0 0 26 26" aria-hidden="true">
                                    <path d="M4 13h18M15 6l7 7-7 7" />
                                </svg>
                            </NavLink>
                        </li>
                    ))}
                </ul>

                <div className="nav-corporate-mobile-footer" style={{ transitionDelay: mobileOpen ? `${260 + mobileItems.length * 70}ms` : "0ms" }}>
                    {/* <NavLink to="/contact" onClick={closeMobile} className="nav-corporate-mobile-start">
                        <span>{nb.startTitle}</span>
                        <strong>
                            {nb.cta} <i aria-hidden="true">→</i>
                        </strong>
                    </NavLink> */}

                    <div className="nav-corporate-mobile-label-sm">{nb.language}</div>
                    <div className="nav-corporate-mobile-langs" role="radiogroup" aria-label={nb.language}>
                        {LANDING_LOCALES.map((l) => (
                            <button
                                key={l.code}
                                type="button"
                                role="radio"
                                aria-checked={language === l.code}
                                className={`nav-corporate-mobile-lang ${language === l.code ? "is-on" : ""}`}
                                onClick={() => chooseLanguage(l.code)}
                            >
                                <b>{l.tag}</b>
                                <span>{l.name}</span>
                            </button>
                        ))}
                    </div>

                    <div className="nav-corporate-mobile-row">
                        <button
                            type="button"
                            className="nav-corporate-theme-toggle nav-corporate-theme-toggle--mobile"
                            onClick={toggleThemeWithAnimation}
                            aria-label={theme === "dark" ? nb.themeLight : nb.themeDark}
                        >
                            <ThemeIcon theme={theme} />
                            <span>{theme === "dark" ? nb.themeLight : nb.themeDark}</span>
                        </button>

                        {user ? (
                            <button
                                type="button"
                                className="nav-corporate-mobile-auth"
                                onClick={() => {
                                    handleLogout();
                                    closeMobile();
                                }}
                            >
                                {nb.logout}
                            </button>
                        ) : (
                            <button
                                type="button"
                                className="nav-corporate-mobile-auth"
                                onClick={() => {
                                    setLoginOpen(true);
                                    closeMobile();
                                }}
                            >
                                {nav.login}
                            </button>
                        )}
                    </div>

                    <span className="nav-corporate-mobile-address">{nb.regions}</span>
                </div>
            </div>

            {loginOpen && (
                <LoginCorporate
                    closeLogin={() => setLoginOpen(false)}
                    openRegister={() => {
                        setLoginOpen(false);
                        setRegisterOpen(true);
                    }}
                />
            )}

            {registerOpen && <RegisterMinimal closeRegister={() => setRegisterOpen(false)} openLogin={() => setLoginOpen(true)} />}
        </>
    );
};

export default NavBarCorporate;