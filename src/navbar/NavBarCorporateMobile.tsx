import { forwardRef, type MouseEvent as ReactMouseEvent } from "react";
import { NavLink } from "react-router-dom";
import { UseSession } from "../contexts/SessionContext";
import { LANDING, LANDING_LOCALES, type LandingLocale, type LandingTexts, type TextsConfig } from "../contexts/LanguageContext";
import "./navBarCorporate.css";

interface NavBarMobileProps {
    closeMenu: () => void;
    texts: TextsConfig;
    language: string;
    theme: string;
    toggleThemeWithAnimation: (e: ReactMouseEvent<HTMLButtonElement>) => void;
    handleLanguage: (e: string) => void;
    openLogin: () => void;
}

type NavKey = "company" | "reservations" | "shows" | "menuPage" | "onlineOrders";

// TODO (Angus): ajustá las rutas a las páginas reales del proyecto.
const LINKS: { key: NavKey | "home"; to: string }[] = [
    { key: "home", to: "/" },
    { key: "company", to: "/company" },
    { key: "reservations", to: "/reservations" },
    { key: "shows", to: "/shows" },
    { key: "menuPage", to: "/menu" },
    { key: "onlineOrders", to: "/onlineOrders" },
];

const LANG_KEY = "dd_lang_chosen";

const pad = (n: number) => String(n).padStart(2, "0");

const navbarTexts = (texts: TextsConfig, language: string): LandingTexts["navbar"] => {
    const own = texts[language]?.landing?.navbar;
    if (own) return own;
    const fb: LandingLocale = language.startsWith("de") ? "de-CH" : language === "es" ? "es-AR" : language.startsWith("fr") ? "fr" : language.startsWith("it") ? "it" : "en";
    return LANDING[fb].navbar;
};

const NavBarCorporateMobile = forwardRef<HTMLDivElement, NavBarMobileProps>(
    ({ closeMenu, texts, language, theme, toggleThemeWithAnimation, handleLanguage, openLogin }, ref) => {
        const { user, handleLogout } = UseSession();
        const nb = navbarTexts(texts, language);
        const nav = texts[language]?.nav ?? texts.es.nav;

        const items = [
            ...LINKS.map((l) => ({ label: (l.key === "home" ? nb.home : nb[l.key]) ?? "", to: l.to })),
            // Con sesión: el admin ve su panel y el cliente su dashboard
            ...(user ? [user.admin === true ? { label: nb.admin, to: "/admin" } : { label: nb.dashboard, to: "/dashboard" }] : []),
        ];

        const chooseLanguage = (code: LandingLocale) => {
            handleLanguage(code);
            try {
                localStorage.setItem(LANG_KEY, "1");
            } catch {
                /* sin storage disponible */
            }
        };

        return (
            <div className={`mobile-menu-container ${theme} corporate-mobile-panel`} ref={ref}>
                <div className="mobile-panel-header">
                    <span className="panel-title">{nb.menu} · DeepDev</span>
                    <button className="close-panel-btn" onClick={closeMenu} aria-label={nb.close}>
                        <span />
                        <span />
                    </button>
                </div>

                <nav className="mobile-nav-links">
                    {items.map((link, i) => (
                        <NavLink
                            key={link.to}
                            to={link.to}
                            end={link.to === "/"}
                            onClick={closeMenu}
                            className={({ isActive }) => [link.to === "/admin" || link.to === "/dashboard" ? "mobile-dash-link" : "", isActive ? "is-active" : ""].filter(Boolean).join(" ")}
                            style={{ animationDelay: `${120 + i * 70}ms` }}
                        >
                            <span className="link-number">{pad(i + 1)}</span>
                            <span className="link-label">
                                <span>{link.label}</span>
                            </span>
                            <svg className="link-arrow" viewBox="0 0 26 26" aria-hidden="true">
                                <path d="M4 13h18M15 6l7 7-7 7" />
                            </svg>
                        </NavLink>
                    ))}
                </nav>

                <div className="mobile-extra-actions">
                    <NavLink to="/contact" onClick={closeMenu} className="mobile-start-block">
                        <span>{nb.startTitle}</span>
                        <strong>
                            {nb.cta} <i aria-hidden="true">→</i>
                        </strong>
                    </NavLink>

                    <div className="action-label">{nb.language}</div>
                    <div className="mobile-langs" role="radiogroup" aria-label={nb.language}>
                        {LANDING_LOCALES.map((l) => (
                            <button
                                key={l.code}
                                type="button"
                                role="radio"
                                aria-checked={language === l.code}
                                className={`mobile-lang ${language === l.code ? "is-on" : ""}`}
                                onClick={() => chooseLanguage(l.code)}
                            >
                                <b>{l.tag}</b>
                                <span>{l.name}</span>
                            </button>
                        ))}
                    </div>

                    <div className="mobile-selectors">
                        <button className="theme-toggle-mobile" onClick={toggleThemeWithAnimation}>
                            <svg viewBox="0 0 24 24" fill="none" className={`nav-corporate-theme-icon ${theme === "dark" ? "is-dark" : "is-light"}`} aria-hidden="true">
                                <circle cx="12" cy="12" r="8.25" stroke="currentColor" strokeWidth="1.5" />
                                <path d="M12 3.75a8.25 8.25 0 0 1 0 16.5Z" fill="currentColor" />
                            </svg>
                            <span>{theme === "dark" ? nb.themeLight : nb.themeDark}</span>
                        </button>

                        {user ? (
                            <button
                                onClick={() => {
                                    handleLogout();
                                    closeMenu();
                                }}
                                className="corporate-auth-btn logout"
                            >
                                {nb.logout}
                            </button>
                        ) : (
                            <button
                                onClick={() => {
                                    openLogin();
                                    closeMenu();
                                }}
                                className="corporate-auth-btn login"
                            >
                                {nav.login}
                            </button>
                        )}
                    </div>

                    <span className="mobile-panel-address">{nb.regions}</span>
                </div>
            </div>
        );
    }
);

NavBarCorporateMobile.displayName = "NavBarCorporateMobile";

export default NavBarCorporateMobile;