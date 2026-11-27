import { Fragment, useEffect, useId, useMemo, useState, type CSSProperties, type ReactNode } from "react";
import { Link, useSearchParams } from "react-router-dom";
import axios from "axios";
import { UseTheme } from "../contexts/ThemeContext";
import { UseLanguage, detectLocale } from "../contexts/LanguageContext";
import { PLACEHOLDERS, RUTA_COOKIES, RUTA_PRIVACIDAD, RUTA_TERMINOS, esPendiente } from "./legalInfo";
import "./politicasPrivacidad.css";

/* ═══════════════════════════════════════════════════════════════════════════
   LEGAL PAGE — layout común de Términos, Privacidad y Cookies
   - Selector de país (Argentina · España · Suiza) dentro de cada página.
     Se recuerda en el navegador y se puede linkear con ?pais=ES.
   - Cada documento trae su versión y su fecha; se muestran arriba.
   - Los textos viven en cada documento, en es / en / de. es-AR y es-ES
     comparten el texto (está redactado en forma impersonal).
   - Dentro de los textos: **negrita**, [texto](/ruta o https://…) y {clave}
     para los datos de legalInfo.ts (si siguen PENDIENTE, se resaltan).
   ═══════════════════════════════════════════════════════════════════════════ */

export type Country = "AR" | "ES" | "CH";
export type LegalLang = "es" | "en" | "de";
export type LegalDocKey = "terms" | "privacy" | "cookies";

export type Block =
    | { p: string }
    | { h: string }
    | { ul: string[] }
    | { ol: string[] }
    | { dl: [string, string][] }
    | { table: { head: string[]; rows: string[][] } }
    | { note: string };

export interface LegalSection {
    id: string;
    title: string;
    all?: Block[];       // se muestra en los tres países
    AR?: Block[];        // solo Argentina
    ES?: Block[];        // solo España
    CH?: Block[];        // solo Suiza
}

export interface LegalDoc {
    eyebrow: string;
    title: string;
    intro: string;
    sections: LegalSection[];
}

export const COUNTRIES: Country[] = ["AR", "ES", "CH"];
const COUNTRY_KEY = "dd_legal_country";

export const legalLang = (language: string): LegalLang =>
    language.toLowerCase().startsWith("de") ? "de" : language.toLowerCase().startsWith("es") ? "es" : "en";

/* ── Textos de la interfaz (no del documento) ──────────────────────────────── */
const CHROME: Record<LegalLang, {
    countryLabel: string;
    countries: Record<Country, string>;
    showing: string;
    fiscal: string;
    toc: string;
    updated: string;
    version: string;
    pending: string;
    related: string;
    docs: Record<LegalDocKey, string>;
    notice: { title: string; text: string; accept: string; button: string; sending: string; error: string; outdated: string; required: string };
}> = {
    es: {
        countryLabel: "Normativa aplicable",
        countries: { AR: "Argentina", ES: "España", CH: "Suiza" },
        showing: "Estás viendo la versión para {country}. Las cláusulas comunes rigen en los tres países.",
        fiscal: "Sede fiscal y tributaria de DeepDev Studio: España",
        toc: "Índice",
        updated: "Última actualización",
        version: "Versión",
        pending: "Dato pendiente",
        related: "Documentos relacionados",
        docs: { terms: "Términos y condiciones", privacy: "Política de privacidad", cookies: "Política de cookies" },
        notice: {
            title: "Actualizamos nuestros documentos legales",
            text: "Para seguir usando tu cuenta, revisá y aceptá las versiones nuevas:",
            accept: "Leí y acepto las nuevas versiones.",
            button: "Aceptar y continuar",
            sending: "Guardando…",
            error: "No pudimos guardar tu aceptación. Probá de nuevo.",
            outdated: "Hay una versión más nueva. Recargá la página para verla.",
            required: "Marcá la casilla para continuar.",
        },
    },
    en: {
        countryLabel: "Applicable law",
        countries: { AR: "Argentina", ES: "Spain", CH: "Switzerland" },
        showing: "You're viewing the version for {country}. Common clauses apply in all three countries.",
        fiscal: "DeepDev Studio's tax residence: Spain",
        toc: "Contents",
        updated: "Last updated",
        version: "Version",
        pending: "Pending detail",
        related: "Related documents",
        docs: { terms: "Terms and conditions", privacy: "Privacy policy", cookies: "Cookie policy" },
        notice: {
            title: "We've updated our legal documents",
            text: "To keep using your account, please review and accept the new versions:",
            accept: "I have read and accept the new versions.",
            button: "Accept and continue",
            sending: "Saving…",
            error: "We couldn't save your acceptance. Please try again.",
            outdated: "There's a newer version. Reload the page to see it.",
            required: "Tick the box to continue.",
        },
    },
    de: {
        countryLabel: "Anwendbares Recht",
        countries: { AR: "Argentinien", ES: "Spanien", CH: "Schweiz" },
        showing: "Sie sehen die Fassung für {country}. Die allgemeinen Bestimmungen gelten in allen drei Ländern.",
        fiscal: "Steuersitz von DeepDev Studio: Spanien",
        toc: "Inhalt",
        updated: "Letzte Aktualisierung",
        version: "Version",
        pending: "Angabe ausstehend",
        related: "Weitere Dokumente",
        docs: { terms: "Allgemeine Geschäftsbedingungen", privacy: "Datenschutzerklärung", cookies: "Cookie-Richtlinie" },
        notice: {
            title: "Wir haben unsere rechtlichen Dokumente aktualisiert",
            text: "Um Ihr Konto weiter zu nutzen, prüfen und akzeptieren Sie bitte die neuen Fassungen:",
            accept: "Ich habe die neuen Fassungen gelesen und akzeptiere sie.",
            button: "Akzeptieren und weiter",
            sending: "Wird gespeichert …",
            error: "Ihre Zustimmung konnte nicht gespeichert werden. Bitte versuchen Sie es erneut.",
            outdated: "Es gibt eine neuere Fassung. Bitte laden Sie die Seite neu.",
            required: "Bitte setzen Sie das Häkchen, um fortzufahren.",
        },
    },
};

const DOC_ROUTES: Record<LegalDocKey, string> = { terms: RUTA_TERMINOS, privacy: RUTA_PRIVACIDAD, cookies: RUTA_COOKIES };

/* ── Texto en línea: **negrita**, [link](url), {dato} ──────────────────────── */
function Inline({ text, pendingLabel }: { text: string; pendingLabel: string }) {
    const parts = text.split(/(\*\*[^*]+\*\*|\[[^\]]+\]\([^)\s]+\)|\{\w+\})/g).filter(Boolean);
    return (
        <>
            {parts.map((part, i) => {
                if (part.startsWith("**") && part.endsWith("**")) {
                    return <strong key={i}><Inline text={part.slice(2, -2)} pendingLabel={pendingLabel} /></strong>;
                }
                const link = part.match(/^\[([^\]]+)\]\(([^)\s]+)\)$/);
                if (link) {
                    const [, label, rawHref] = link;
                    const href = rawHref.replace(/^\{(\w+)\}$/, (_, k: string) => PLACEHOLDERS[k] ?? "");
                    if (href.startsWith("/")) return <Link key={i} to={href}>{label}</Link>;
                    if (/^(https:\/\/|mailto:|tel:)/.test(href)) {
                        return <a key={i} href={href} target={href.startsWith("https") ? "_blank" : undefined} rel="noopener noreferrer">{label}</a>;
                    }
                    return <Fragment key={i}>{label}</Fragment>;
                }
                const ph = part.match(/^\{(\w+)\}$/);
                if (ph && ph[1] in PLACEHOLDERS) {
                    const value = PLACEHOLDERS[ph[1]];
                    return esPendiente(value)
                        ? <mark key={i} className="lp-pending" title={pendingLabel}>{value}</mark>
                        : <Fragment key={i}>{value}</Fragment>;
                }
                return <Fragment key={i}>{part}</Fragment>;
            })}
        </>
    );
}

function Blocks({ blocks, pendingLabel }: { blocks: Block[]; pendingLabel: string }) {
    return (
        <>
            {blocks.map((b, i) => {
                if ("p" in b) return <p key={i} className="lp-p"><Inline text={b.p} pendingLabel={pendingLabel} /></p>;
                if ("h" in b) return <h3 key={i} className="lp-h3"><Inline text={b.h} pendingLabel={pendingLabel} /></h3>;
                if ("note" in b) return <p key={i} className="lp-note"><span className="lp-dash" aria-hidden="true" /><span><Inline text={b.note} pendingLabel={pendingLabel} /></span></p>;
                if ("ul" in b || "ol" in b) {
                    const items = "ul" in b ? b.ul : b.ol;
                    const Tag = "ul" in b ? "ul" : "ol";
                    return (
                        <Tag key={i} className={`lp-list ${"ol" in b ? "lp-list--ol" : ""}`}>
                            {items.map((it, j) => (
                                <li key={j}>
                                    {"ol" in b && <span className="lp-list-num">{String(j + 1).padStart(2, "0")}</span>}
                                    <span><Inline text={it} pendingLabel={pendingLabel} /></span>
                                </li>
                            ))}
                        </Tag>
                    );
                }
                if ("dl" in b) return (
                    <dl key={i} className="lp-dl">
                        {b.dl.map(([k, v], j) => (
                            <div key={j} className="lp-dl-row">
                                <dt>{k}</dt>
                                <dd><Inline text={v} pendingLabel={pendingLabel} /></dd>
                            </div>
                        ))}
                    </dl>
                );
                return (
                    <div key={i} className="lp-table-wrap" role="region" tabIndex={0}>
                        <table className="lp-table">
                            <thead><tr>{b.table.head.map((h) => <th key={h} scope="col">{h}</th>)}</tr></thead>
                            <tbody>
                                {b.table.rows.map((row, j) => (
                                    <tr key={j}>
                                        {row.map((cell, k) => k === 0
                                            ? <th key={k} scope="row"><Inline text={cell} pendingLabel={pendingLabel} /></th>
                                            : <td key={k}><Inline text={cell} pendingLabel={pendingLabel} /></td>)}
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                );
            })}
        </>
    );
}

// País inicial: ?pais= → elegido antes → zona horaria / idioma del navegador
function initialCountry(param: string | null, language: string): Country {
    const up = (param || "").toUpperCase();
    if (COUNTRIES.includes(up as Country)) return up as Country;
    try {
        const stored = localStorage.getItem(COUNTRY_KEY);
        if (COUNTRIES.includes(stored as Country)) return stored as Country;
    } catch {
        /* sin storage */
    }
    const detected = detectLocale().country;
    if (COUNTRIES.includes(detected as Country)) return detected as Country;
    if (language === "es-AR") return "AR";
    if (language.startsWith("de")) return "CH";
    return "ES";
}

const formatDay = (iso: string, language: string) => {
    try {
        return new Intl.DateTimeFormat(language, { dateStyle: "long" }).format(new Date(`${iso}T12:00:00`));
    } catch {
        return iso;
    }
};

/* ═══════════════════════════════════════════════════════════════════════════
   PÁGINA
   ═══════════════════════════════════════════════════════════════════════════ */
export default function LegalPage({ docKey, docs, version, updated, footer }: {
    docKey: LegalDocKey;
    docs: Record<LegalLang, LegalDoc>;
    version: string;
    updated: string; // AAAA-MM-DD
    footer?: ReactNode; // contenido extra al final (ej. botón del aviso de cookies)
}) {
    const { theme } = UseTheme();
    const { language } = UseLanguage();
    const [params, setParams] = useSearchParams();
    const lang = legalLang(language);
    const doc = docs[lang];
    const ui = CHROME[lang];
    const [country, setCountry] = useState<Country>(() => initialCountry(params.get("pais"), language));
    const groupId = useId();

    useEffect(() => {
        if (!window.location.hash) window.scrollTo(0, 0);
    }, []);

    const choose = (c: Country) => {
        setCountry(c);
        try { localStorage.setItem(COUNTRY_KEY, c); } catch { /* sin storage */ }
        const next = new URLSearchParams(params);
        next.set("pais", c);
        setParams(next, { replace: true });
    };

    // Solo las secciones con contenido para el país elegido
    const sections = useMemo(
        () => doc.sections
            .map((s) => ({ ...s, blocks: [...(s.all ?? []), ...(s[country] ?? [])] }))
            .filter((s) => s.blocks.length > 0),
        [doc, country]
    );

    const pad = (n: number) => String(n).padStart(2, "0");

    return (
        <div className={`lp ${theme === "light" ? "lp--light" : "lp--dark"}`}>
            <header className="lp-hero">
                <p className="lp-label">
                    <span className="lp-label-num">{docKey === "terms" ? "01" : docKey === "privacy" ? "02" : "03"}</span>
                    <span className="lp-label-slash" aria-hidden="true">/</span>
                    {doc.eyebrow}
                </p>
                <h1 className="lp-title">{doc.title}</h1>
                <p className="lp-intro"><Inline text={doc.intro} pendingLabel={ui.pending} /></p>
                <p className="lp-meta">
                    <span>{ui.updated}: {formatDay(updated, language)}</span>
                    <span>{ui.version} {version}</span>
                    <span className="lp-meta-fiscal">{ui.fiscal}</span>
                </p>

                <div className="lp-country">
                    <span className="lp-country-label" id={`${groupId}-c`}>{ui.countryLabel}</span>
                    <div className="lp-country-row" role="radiogroup" aria-labelledby={`${groupId}-c`}>
                        {COUNTRIES.map((c) => (
                            <button
                                key={c}
                                type="button"
                                role="radio"
                                aria-checked={country === c}
                                className={`lp-country-opt ${country === c ? "is-on" : ""}`}
                                onClick={() => choose(c)}
                            >
                                <span className="lp-country-tag">{c}</span>
                                {ui.countries[c]}
                            </button>
                        ))}
                    </div>
                    <p className="lp-country-note" aria-live="polite">{ui.showing.replace("{country}", ui.countries[country])}</p>
                </div>
            </header>

            <div className="lp-layout">
                <nav className="lp-toc" aria-label={ui.toc}>
                    <span className="lp-toc-title">{ui.toc}</span>
                    <ol className="lp-toc-list">
                        {sections.map((s, i) => (
                            <li key={s.id}>
                                <a href={`#${s.id}`} className="lp-toc-link">
                                    <span className="lp-toc-num">{pad(i + 1)}</span>
                                    <span>{s.title}</span>
                                </a>
                            </li>
                        ))}
                    </ol>
                    <span className="lp-toc-title lp-toc-title--rel">{ui.related}</span>
                    <ul className="lp-toc-list">
                        {(Object.keys(DOC_ROUTES) as LegalDocKey[]).filter((k) => k !== docKey).map((k) => (
                            <li key={k}>
                                <Link to={`${DOC_ROUTES[k]}?pais=${country}`} className="lp-toc-link">
                                    <span className="lp-toc-num">↗</span>
                                    <span>{ui.docs[k]}</span>
                                </Link>
                            </li>
                        ))}
                    </ul>
                </nav>

                <article className="lp-content" key={country}>
                    {sections.map((s, i) => (
                        <section key={s.id} id={s.id} className="lp-section" aria-labelledby={`${s.id}-t`} style={{ "--d": `${Math.min(i, 6) * 40}ms` } as CSSProperties}>
                            <h2 id={`${s.id}-t`} className="lp-section-title">
                                <span className="lp-section-num">{pad(i + 1)}</span>
                                {s.title}
                            </h2>
                            <div className="lp-section-body">
                                <Blocks blocks={s.blocks} pendingLabel={ui.pending} />
                            </div>
                        </section>
                    ))}
                    {footer && <section className="lp-section lp-section--footer">{footer}</section>}
                </article>
            </div>
        </div>
    );
}

/* ═══════════════════════════════════════════════════════════════════════════
   AVISO DE RE-ACEPTACIÓN — para usuarios logueados cuando cambia una versión.
   Se monta en el UserDashboard. Las versiones las pasa quien lo usa (importadas
   de cada documento), así este archivo no depende de los documentos.
   ═══════════════════════════════════════════════════════════════════════════ */
export type LegalVersions = Record<LegalDocKey, string>;

export function LegalUpdateNotice({ versions }: { versions: LegalVersions }) {
    const { theme } = UseTheme();
    const { language } = UseLanguage();
    const ui = CHROME[legalLang(language)];
    const [outdated, setOutdated] = useState<LegalDocKey[]>([]);
    const [checked, setChecked] = useState(false);
    const [state, setState] = useState<"idle" | "sending" | "error" | "stale" | "required">("idle");
    const id = useId();

    useEffect(() => {
        let cancelled = false;
        axios
            .get(`${import.meta.env.VITE_API_URL}/legal/status`, { withCredentials: true, timeout: 60000 })
            .then((res) => {
                if (cancelled) return;
                const list = Array.isArray(res.data?.outdated) ? (res.data.outdated as LegalDocKey[]) : [];
                setOutdated(list.filter((k) => k in DOC_ROUTES));
            })
            .catch(() => undefined);
        return () => { cancelled = true; };
    }, []);

    if (outdated.length === 0) return null;

    const accept = async () => {
        if (!checked) return setState("required");
        setState("sending");
        try {
            await axios.post(`${import.meta.env.VITE_API_URL}/legal/accept`, { legal: versions, accepted: true }, { withCredentials: true, timeout: 30000 });
            setOutdated([]);
        } catch (err) {
            setState(axios.isAxiosError(err) && err.response?.data?.code === "LEGAL_OUTDATED" ? "stale" : "error");
        }
    };

    return (
        <div className={`lp-notice-layer ${theme === "light" ? "lp--light" : "lp--dark"}`} role="dialog" aria-modal="true" aria-labelledby={`${id}-t`}>
            <div className="lp-notice">
                <p className="lp-notice-title" id={`${id}-t`}>{ui.notice.title}</p>
                <p className="lp-notice-text">{ui.notice.text}</p>
                <ul className="lp-notice-list">
                    {outdated.map((k) => (
                        <li key={k}>
                            <a href={DOC_ROUTES[k]} target="_blank" rel="noopener noreferrer">{ui.docs[k]} ↗</a>
                            <span>{ui.version} {versions[k]}</span>
                        </li>
                    ))}
                </ul>
                <label className={`lp-notice-check ${checked ? "is-on" : ""}`}>
                    <input type="checkbox" checked={checked} onChange={(e) => { setChecked(e.target.checked); setState("idle"); }} />
                    <span className="lp-notice-box" aria-hidden="true" />
                    <span>{ui.notice.accept}</span>
                </label>
                {(state === "error" || state === "stale" || state === "required") && (
                    <p className="lp-notice-error" role="alert">{state === "stale" ? ui.notice.outdated : state === "required" ? ui.notice.required : ui.notice.error}</p>
                )}
                <button type="button" className="lp-line" aria-label={ui.notice.button} disabled={state === "sending"} onClick={accept}>
                    {lineText(state === "sending" ? ui.notice.sending : ui.notice.button)}
                    <svg className="lp-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
                </button>
            </div>
        </div>
    );
}

export const lineText = (label: string): ReactNode => (
    <span className="lp-line-txt" aria-hidden="true">
        {[...label].map((ch, i) => (
            <span key={i} style={{ "--i": i } as CSSProperties}>{ch === " " ? " " : ch}</span>
        ))}
    </span>
);