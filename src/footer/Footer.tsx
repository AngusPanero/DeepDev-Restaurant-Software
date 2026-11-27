import { useEffect, useRef, useState, type CSSProperties } from "react";
import { NavLink } from "react-router-dom";
import { motion, MotionConfig } from "framer-motion";
import { UseTheme } from "../contexts/ThemeContext";
import { UseLanguage, LANDING, type LandingLocale, type LandingTexts, type TextsConfig } from "../contexts/LanguageContext";
import "./footer.css";

/**
 * Footer — DeepDev
 * ---------------------------------------------------------
 * El centro del footer es una pared de relojes en vivo: una columna por
 * sede, con la hora en dígitos que ruedan, si están atendiendo ahora y
 * sus teléfonos. Debajo, una franja de 24 h muestra el horario de cada
 * sede traducido a la hora de quien visita.
 * Todos los textos salen del contexto de idioma.
 */

const CONTACT = {
    web: "https://www.deepdev.com.ar",
    webLabel: "deepdev.com.ar",
    email: "contact@deepdevstudio.com",
};

// TODO (Angus): horario de atención de cada sede, en su hora local (lunes a viernes).
// Si lo cambiás, actualizá también landing.footer.hours en el contexto de idioma.
const HOURS = { from: 9, to: 18 };

/* el orden coincide con landing.footer.countries */
const OFFICES = [
    { tag: "AR", city: "Buenos Aires", coords: "34.60° S · 58.38° W", tz: "America/Argentina/Buenos_Aires", phone: "+54 9 11 7118 7463", tel: "tel:+5491171187463", wa: "https://wa.me/5491171187463" },
    { tag: "ES", city: "Madrid", coords: "40.42° N · 3.70° W", tz: "Europe/Madrid", phone: "+34 622 777 426", tel: "tel:+34622777426", wa: "https://wa.me/34622777426" },
    { tag: "CH", city: "Zürich", coords: "47.37° N · 8.54° E", tz: "Europe/Zurich", phone: "+41 77 928 10 82", tel: "tel:+41779281082", wa: "https://wa.me/41779281082" },
];

type NavKey = "products" | "lab" | "company" | "contact";
// TODO (Angus): ajustá las rutas a las páginas reales del proyecto.
const NAV_LINKS: { key: NavKey; to: string }[] = [
    { key: "products", to: "/products" },
    { key: "company", to: "/company" },
    { key: "lab", to: "/lab" },
    { key: "contact", to: "/contact" },
];
// TODO (Angus): rutas reales de privacidad y términos.
const LEGAL = { privacy: "/policy-privacy", terms: "/policy-terms" };

// TODO (Angus): completá las URLs de las redes de DeepDev; las que queden vacías no se muestran.
const SOCIALS = [
    { name: "Instagram", href: "" },
    { name: "LinkedIn", href: "" },
    { name: "GitHub", href: "" },
    { name: "WhatsApp", href: "https://wa.me/5491171187463" },
].filter((s) => s.href);

const LOGO_PATHS: string[] = [
    "M0.37 -2.86L0.49 -2.97L0.62 -3.05L0.77 -3.11L0.92 -3.15L1.08 -3.16L1.24 -3.15L1.39 -3.11L1.53 -3.05L1.67 -2.97L1.79 -2.86L1.89 -2.75L1.97 -2.61L2.03 -2.47L2.07 -2.31L2.08 -2.16L2.07 -2.00L2.03 -1.85L1.97 -1.70L1.89 -1.57L1.79 -1.45L-0.37 0.71L-0.49 0.81L-0.62 0.89L-0.77 0.95L-0.92 0.99L-1.08 1.00L-1.24 0.99L-1.39 0.95L-1.53 0.89L-1.67 0.81L-1.79 0.71L-1.89 0.59L-1.97 0.45L-2.03 0.31L-2.07 0.16L-2.08 0.00L-2.07 -0.16L-2.03 -0.31L-1.97 -0.45L-1.89 -0.59L-1.79 -0.71ZM-0.65 -0.43L-0.56 -0.32L-0.50 -0.20L-0.47 -0.07L-0.47 0.07L-0.50 0.20L-0.56 0.32L-0.65 0.43L-0.75 0.52L-0.88 0.57L-1.01 0.60L-1.15 0.60L-1.28 0.57L-1.40 0.52L-1.51 0.43L-1.59 0.32L-1.65 0.20L-1.68 0.07L-1.68 -0.07L-1.65 -0.20L-1.59 -0.32L-1.51 -0.43L-1.40 -0.52L-1.28 -0.57L-1.15 -0.60L-1.01 -0.60L-0.88 -0.57L-0.75 -0.52ZM1.51 -2.59L1.59 -2.48L1.65 -2.36L1.68 -2.23L1.68 -2.09L1.65 -1.96L1.59 -1.83L1.51 -1.73L1.40 -1.64L1.28 -1.58L1.15 -1.55L1.01 -1.55L0.88 -1.58L0.75 -1.64L0.65 -1.73L0.56 -1.83L0.50 -1.96L0.47 -2.09L0.47 -2.23L0.50 -2.36L0.56 -2.48L0.65 -2.59L0.75 -2.67L0.88 -2.73L1.01 -2.76L1.15 -2.76L1.28 -2.73L1.40 -2.67ZM0.93 -1.17L0.81 -1.19L0.69 -1.24L0.57 -1.29L0.47 -1.37L0.37 -1.45L0.29 -1.55L0.22 -1.65L0.16 -1.77L0.12 -1.89L0.09 -2.01L-0.93 -0.99L-0.81 -0.96L-0.69 -0.92L-0.57 -0.86L-0.47 -0.79L-0.37 -0.71L-0.29 -0.61L-0.22 -0.50L-0.16 -0.39L-0.12 -0.27L-0.09 -0.14Z",
    "M1.79 1.45L1.89 1.57L1.97 1.70L2.03 1.85L2.07 2.00L2.08 2.16L2.07 2.31L2.03 2.47L1.97 2.61L1.89 2.75L1.79 2.86L1.67 2.97L1.53 3.05L1.39 3.11L1.24 3.15L1.08 3.16L0.92 3.15L0.77 3.11L0.62 3.05L0.49 2.97L0.37 2.86L-1.79 0.71L-1.89 0.59L-1.97 0.45L-2.03 0.31L-2.07 0.16L-2.08 0.00L-2.07 -0.16L-2.03 -0.31L-1.97 -0.45L-1.89 -0.59L-1.79 -0.71L-1.67 -0.81L-1.53 -0.89L-1.39 -0.95L-1.24 -0.99L-1.08 -1.00L-0.92 -0.99L-0.77 -0.95L-0.62 -0.89L-0.49 -0.81L-0.37 -0.71ZM-0.65 0.43L-0.75 0.52L-0.88 0.57L-1.01 0.60L-1.15 0.60L-1.28 0.57L-1.40 0.52L-1.51 0.43L-1.59 0.32L-1.65 0.20L-1.68 0.07L-1.68 -0.07L-1.65 -0.20L-1.59 -0.32L-1.51 -0.43L-1.40 -0.52L-1.28 -0.57L-1.15 -0.60L-1.01 -0.60L-0.88 -0.57L-0.75 -0.52L-0.65 -0.43L-0.56 -0.32L-0.50 -0.20L-0.47 -0.07L-0.47 0.07L-0.50 0.20L-0.56 0.32ZM1.51 2.59L1.40 2.67L1.28 2.73L1.15 2.76L1.01 2.76L0.88 2.73L0.75 2.67L0.65 2.59L0.56 2.48L0.50 2.36L0.47 2.23L0.47 2.09L0.50 1.96L0.56 1.83L0.65 1.73L0.75 1.64L0.88 1.58L1.01 1.55L1.15 1.55L1.28 1.58L1.40 1.64L1.51 1.73L1.59 1.83L1.65 1.96L1.68 2.09L1.68 2.23L1.65 2.36L1.59 2.48ZM0.09 2.01L0.12 1.89L0.16 1.77L0.22 1.65L0.29 1.55L0.37 1.45L0.47 1.37L0.57 1.29L0.69 1.24L0.81 1.19L0.93 1.17L-0.09 0.14L-0.12 0.27L-0.16 0.39L-0.22 0.50L-0.29 0.61L-0.37 0.71L-0.47 0.79L-0.57 0.86L-0.69 0.92L-0.81 0.96L-0.93 0.99Z",
];
const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const DIGITS = "0123456789".split("");
const AXIS = [0, 3, 6, 9, 12, 15, 18, 21, 24];
const DAY = 1440;

const landingOf = (texts: TextsConfig, language: string): LandingTexts => {
    const own = texts[language]?.landing;
    if (own) return own;
    const fb: LandingLocale = language.startsWith("de") ? "de-CH" : language === "es" ? "es-AR" : "en";
    return LANDING[fb];
};

/* ---------- husos horarios (sin librerías) ---------- */
const fmtCache = new Map<string, Intl.DateTimeFormat>();
const partsOf = (tz: string, d: Date) => {
    let fmt = fmtCache.get(tz);
    if (!fmt) {
        fmt = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", weekday: "short", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", second: "numeric" });
        fmtCache.set(tz, fmt);
    }
    const o: Record<string, string> = {};
    for (const p of fmt.formatToParts(d)) o[p.type] = p.value;
    return { y: +o.year, mo: +o.month, d: +o.day, h: +o.hour % 24, mi: +o.minute, s: +o.second, wd: o.weekday };
};
/* minutos de diferencia con UTC de un huso en un instante dado (respeta horario de verano) */
const tzOffsetMin = (tz: string, d: Date) => {
    const p = partsOf(tz, d);
    return Math.round((Date.UTC(p.y, p.mo - 1, p.d, p.h, p.mi, p.s) - d.getTime()) / 60000);
};
const pad = (n: number) => String(n).padStart(2, "0");
const hhmm = (min: number) => `${pad(Math.floor((((min % DAY) + DAY) % DAY) / 60))}:${pad((((min % DAY) + DAY) % DAY) % 60)}`;
const utcLabel = (off: number) => {
    const a = Math.abs(off);
    return `UTC${off < 0 ? "−" : "+"}${Math.floor(a / 60)}${a % 60 ? `:${pad(a % 60)}` : ""}`;
};

const Footer = () => {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const L = landingOf(texts, language);
    const f = L.footer;
    const nb = L.navbar;
    const base = texts[language] ?? texts.es;

    const clockRefs = useRef<(HTMLDivElement | null)[]>([]);
    const [minute, setMinute] = useState(() => Math.floor(Date.now() / 60000));
    const [copied, setCopied] = useState(false);

    /* relojes: los dígitos ruedan por CSS, acá solo se les dice a qué número ir */
    useEffect(() => {
        const tick = () => {
            const d = new Date();
            OFFICES.forEach((o, i) => {
                const host = clockRefs.current[i];
                if (!host) return;
                const p = partsOf(o.tz, d);
                const nums = [Math.floor(p.h / 10), p.h % 10, Math.floor(p.mi / 10), p.mi % 10, Math.floor(p.s / 10), p.s % 10];
                host.querySelectorAll<HTMLElement>("[data-d]").forEach((el, k) => el.style.setProperty("--d", String(nums[k])));
            });
            setMinute(Math.floor(d.getTime() / 60000));
        };
        tick();
        const id = window.setInterval(tick, 1000);
        return () => window.clearInterval(id);
    }, []);

    useEffect(() => {
        if (!copied) return;
        const id = window.setTimeout(() => setCopied(false), 1800);
        return () => window.clearTimeout(id);
    }, [copied]);

    const copyMail = async () => {
        try {
            await navigator.clipboard.writeText(CONTACT.email);
            setCopied(true);
        } catch {
            window.location.href = `mailto:${CONTACT.email}`;
        }
    };

    const scrollTop = () => {
        const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        window.scrollTo({ top: 0, behavior: reduce ? "auto" : "smooth" });
    };

    /* ---------- estado de cada sede, recalculado una vez por minuto ---------- */
    const now = new Date(minute * 60000);
    const localOff = -now.getTimezoneOffset();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    const zones = OFFICES.map((o) => {
        const p = partsOf(o.tz, now);
        const off = tzOffsetMin(o.tz, now);
        const open = p.wd !== "Sat" && p.wd !== "Sun" && p.h >= HOURS.from && p.h < HOURS.to;
        /* su horario de atención, expresado en la hora de quien visita */
        const start = (((HOURS.from * 60 + localOff - off) % DAY) + DAY) % DAY;
        const end = start + (HOURS.to - HOURS.from) * 60;
        const segs = end <= DAY ? [[start, end]] : [[start, DAY], [0, end - DAY]];
        return { ...o, off, open, mine: off === localOff, segs, range: `${hhmm(start)} – ${hhmm(end)}`, time: `${pad(p.h)}:${pad(p.mi)}` };
    });

    /* enlace tipo línea: las letras suben en ola y el subrayado se completa */
    const line = (label: string) => (
        <span className="footer-corporate-line-txt" aria-hidden="true">
            {[...label].map((ch, i) => (
                <span key={i} style={{ "--i": i } as CSSProperties}>
                    {ch === " " ? "\u00A0" : ch}
                </span>
            ))}
        </span>
    );

    const reveal = (delay = 0) => ({
        initial: { opacity: 0, y: 24 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: "-60px" },
        transition: { duration: 0.9, ease: EASE, delay },
    });

    const words = f.statement.split(" ");

    return (
        <MotionConfig reducedMotion="user">
            <footer className={`footer-corporate ${theme === "dark" ? "theme-dark" : "theme-light"}`}>
                {/* ---------- frase + mail ---------- */}
                <div className="footer-corporate-head">
                    <p className="footer-corporate-statement" aria-label={f.statement} key={language}>
                        {words.map((w, i) => (
                            <span className="footer-corporate-word" key={i} aria-hidden="true">
                                <motion.span
                                    className={i === words.length - 1 ? "is-accent" : undefined}
                                    initial={{ y: "112%" }}
                                    whileInView={{ y: "0%" }}
                                    viewport={{ once: true, margin: "-40px" }}
                                    transition={{ duration: 1.1, ease: EASE, delay: i * 0.07 }}
                                >
                                    {w}
                                </motion.span>
                            </span>
                        ))}
                    </p>

                    <div className="footer-corporate-lead">
                        <motion.div {...reveal(0.1)}>
                            <p className="footer-corporate-tagline">{f.tagline}</p>
                            <p className="footer-corporate-description">{f.description}</p>
                        </motion.div>
                        <motion.div className="footer-corporate-mail" {...reveal(0.18)}>
                            <span className="footer-corporate-label">{f.email}</span>
                            <a className="footer-corporate-line footer-corporate-line--xl" href={`mailto:${CONTACT.email}`} aria-label={`${f.email}: ${CONTACT.email}`}>
                                {line(CONTACT.email)}
                            </a>
                            <button type="button" className={`footer-corporate-copy-btn${copied ? " is-done" : ""}`} onClick={copyMail} aria-live="polite">
                                <svg viewBox="0 0 16 16" aria-hidden="true">
                                    <path className="footer-corporate-copy-a" d="M5.5 5.5v-3h8v8h-3M2.5 5.5h8v8h-8z" />
                                    <path className="footer-corporate-copy-b" d="M3 8.5l3.2 3.2L13 4.8" />
                                </svg>
                                {copied ? f.copied : f.copy}
                            </button>
                        </motion.div>
                    </div>
                </div>

                {/* ---------- pared de relojes ---------- */}
                <section className="footer-corporate-wall" aria-label={f.presenceTitle}>
                    <div className="footer-corporate-wall-head">
                        <h4 className="footer-corporate-label">{f.presenceTitle}</h4>
                        <span className="footer-corporate-label">{f.localTime}</span>
                    </div>
                    <motion.span className="footer-corporate-rule" aria-hidden="true" initial={{ scaleX: 0 }} whileInView={{ scaleX: 1 }} viewport={{ once: true }} transition={{ duration: 1.4, ease: EASE }} />

                    <div className="footer-corporate-zones-wrap">
                    <ul className="footer-corporate-zones">
                        {zones.map((z, i) => (
                            <motion.li className={`footer-corporate-zone${z.open ? " is-open" : ""}${z.mine ? " is-mine" : ""}`} key={z.tag} {...reveal(0.08 * i)}>
                                <div className="footer-corporate-zone-top">
                                    <span className="footer-corporate-zone-tag">{z.tag}</span>
                                    <span className="footer-corporate-zone-country">{f.countries[i]}</span>
                                    <span className="footer-corporate-zone-status">
                                        <i aria-hidden="true" />
                                        {z.open ? f.available : f.away}
                                    </span>
                                </div>

                                <div className="footer-corporate-zone-clock">
                                    <div className="footer-corporate-clock" aria-hidden="true" ref={(el) => { clockRefs.current[i] = el; }}>
                                        {[0, 1, 2, 3, 4, 5].map((k) => (
                                            <span className={k > 3 ? "footer-corporate-digit footer-corporate-digit--sec" : "footer-corporate-digit"} data-d="" key={k}>
                                                <span>
                                                    {DIGITS.map((n) => (
                                                        <span key={n}>{n}</span>
                                                    ))}
                                                </span>
                                            </span>
                                        ))}
                                        <span className="footer-corporate-colon">:</span>
                                    </div>
                                    <time className="footer-corporate-sr" dateTime={z.time}>
                                        {f.localTime} {z.city}: {z.time}
                                    </time>
                                </div>

                                <p className="footer-corporate-zone-meta">
                                    <span>{z.city}</span>
                                    <span>{utcLabel(z.off)}</span>
                                    <span>{z.coords}</span>
                                    {z.mine && <b>{f.yourZone}</b>}
                                </p>

                                <div className="footer-corporate-zone-links">
                                    <a className="footer-corporate-line" href={z.tel} aria-label={`${f.call} ${f.countries[i]}: ${z.phone}`}>
                                        {line(z.phone)}
                                    </a>
                                    <a className="footer-corporate-line footer-corporate-line--ext" href={z.wa} target="_blank" rel="noopener noreferrer" aria-label={`WhatsApp ${f.countries[i]}`}>
                                        {line("WhatsApp")}
                                    </a>
                                </div>
                            </motion.li>
                        ))}
                    </ul>
                    </div>

                    {/* ---------- franja de 24 h en la hora de quien visita ---------- */}
                    <motion.div className="footer-corporate-cover" {...reveal()}>
                        <div className="footer-corporate-cover-head">
                            <h4 className="footer-corporate-cover-title">{f.coverage}</h4>
                            <span className="footer-corporate-label">{f.hours}</span>
                        </div>
                        <div className="footer-corporate-chart" role="img" aria-label={`${f.coverage}. ${zones.map((z, i) => `${f.countries[i]}: ${z.range}`).join(". ")}.`}>
                            <div className="footer-corporate-chart-plot" aria-hidden="true">
                                <span className="footer-corporate-now" style={{ "--p": nowMin / DAY } as CSSProperties}>
                                    <b>
                                        {f.now} {hhmm(nowMin)}
                                    </b>
                                </span>
                            </div>
                            {zones.map((z, i) => (
                                <div className={`footer-corporate-row${z.open ? " is-open" : ""}`} key={z.tag} aria-hidden="true">
                                    <span className="footer-corporate-row-tag">{z.tag}</span>
                                    <span className="footer-corporate-track">
                                        {z.segs.map(([a, b], k) => (
                                            <motion.span
                                                key={k}
                                                style={{ left: `${(a / DAY) * 100}%`, width: `${((b - a) / DAY) * 100}%` }}
                                                initial={{ scaleX: 0 }}
                                                whileInView={{ scaleX: 1 }}
                                                viewport={{ once: true }}
                                                transition={{ duration: 1.2, ease: EASE, delay: 0.15 + i * 0.12 + k * 0.25 }}
                                            />
                                        ))}
                                    </span>
                                    <span className="footer-corporate-row-range">{z.range}</span>
                                </div>
                            ))}
                            <div className="footer-corporate-axis" aria-hidden="true">
                                {AXIS.map((h) => (
                                    <span key={h} style={{ left: `${(h / 24) * 100}%` }}>
                                        {pad(h)}
                                    </span>
                                ))}
                            </div>
                        </div>
                    </motion.div>
                </section>

                {/* ---------- navegación ---------- */}
                <div className="footer-corporate-base">
                    <motion.nav className="footer-corporate-nav" aria-label={base.footer.navigationTitle} {...reveal()}>
                        <span className="footer-corporate-label">{base.footer.navigationTitle}</span>
                        <ul>
                            {[{ to: "/", label: nb.home }, ...NAV_LINKS.map((l) => ({ to: l.to, label: (l.key === "lab" ? nb.lab : base.nav[l.key]) ?? "" }))].map((l, i) => (
                                <li key={l.to}>
                                    <NavLink to={l.to} end={l.to === "/"} className="footer-corporate-line footer-corporate-line--nav" aria-label={l.label}>
                                        <sup aria-hidden="true">{pad(i + 1)}</sup>
                                        {line(l.label)}
                                    </NavLink>
                                </li>
                            ))}
                        </ul>
                    </motion.nav>

                    <motion.div className="footer-corporate-side" {...reveal(0.1)}>
                        <div>
                            <span className="footer-corporate-label">{base.footer.connectTitle}</span>
                            <ul>
                                <li>
                                    <a className="footer-corporate-line footer-corporate-line--ext" href={CONTACT.web} target="_blank" rel="noopener noreferrer" aria-label={CONTACT.webLabel}>
                                        {line(CONTACT.webLabel)}
                                    </a>
                                </li>
                                {SOCIALS.map((s) => (
                                    <li key={s.name}>
                                        <a className="footer-corporate-line footer-corporate-line--ext" href={s.href} target="_blank" rel="noopener noreferrer" aria-label={`DeepDev — ${s.name}`}>
                                            {line(s.name)}
                                        </a>
                                    </li>
                                ))}
                            </ul>
                        </div>
                        <NavLink to="/contact" className="footer-corporate-line footer-corporate-line--cta" aria-label={nb.cta}>
                            {line(nb.cta)}
                            <svg viewBox="0 0 26 26" aria-hidden="true">
                                <path d="M4 13h18M15 6l7 7-7 7" />
                            </svg>
                        </NavLink>
                    </motion.div>
                </div>

                {/* ---------- cierre ---------- */}
                <div className="footer-corporate-bottom">
                    <NavLink to="/" className="footer-corporate-logo" aria-label={`DeepDev — ${nb.home}`}>
                        <svg className="footer-corporate-mark" viewBox="-2.12 -3.2 4.24 6.4" aria-hidden="true">
                            {LOGO_PATHS.map((d, i) => (
                                <path key={i} d={d} fillRule="evenodd" />
                            ))}
                        </svg>
                        <span className="footer-corporate-wordmark" aria-hidden="true">
                            Deep<span>Dev</span>
                        </span>
                    </NavLink>

                    <p className="footer-corporate-copy">
                        <span>
                            © {new Date().getFullYear()} DeepDev Studio · {base.footer.rights}
                        </span>
                        <span>{f.madeIn}</span>
                    </p>

                    <nav className="footer-corporate-legal">
                        <NavLink to={LEGAL.privacy}>{base.footer.privacy}</NavLink>
                        <NavLink to={LEGAL.terms}>{base.footer.terms}</NavLink>
                    </nav>

                    <button type="button" className="footer-corporate-top" onClick={scrollTop} aria-label={f.backTop}>
                        <span>{f.backTop}</span>
                        <svg viewBox="0 0 26 26" aria-hidden="true">
                            <path d="M13 22V4M6 11l7-7 7 7" />
                        </svg>
                    </button>
                </div>
            </footer>
        </MotionConfig>
    );
};

export default Footer;