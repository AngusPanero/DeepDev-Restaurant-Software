import { useCallback, useEffect, useId, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import axios from "axios";
import Loader from "../loader/Loader";
import { UseTheme } from "../contexts/ThemeContext";
import {
    UseLanguage,
    pickOnboarding,
    type OnbFieldKey,
    type OnbReview,
    type OnbSectionKey,
    type OnbStage,
    type OnboardingTexts,
} from "../contexts/LanguageContext";
import { TERMS_VERSION } from "../PoliticasGenerales/TerminosCondiciones";
import { PRIVACY_VERSION } from "../PoliticasGenerales/PoliticasPrivacidad";
import { COOKIES_VERSION } from "../PoliticasGenerales/PoliticaCookies";
import { RUTA_PRIVACIDAD, RUTA_TERMINOS } from "../PoliticasGenerales/legalInfo";
import "./projectOnboarding.css";

// ═══════════════════════════════════════════════════════════════════════════════
//  INICIO DE PROYECTO — panel del cliente (/dashboard → pestaña Proyecto)
// ═══════════════════════════════════════════════════════════════════════════════
// - El borrador se guarda solo en el servidor (no en el navegador): el cliente
//   puede cargar una parte hoy y el resto otro día, desde cualquier equipo.
// - "Enviar" exige aceptar las condiciones en cada envío; el back guarda versión,
//   fecha, IP y navegador de cada aceptación.
// - Todo lo que el front muestra o calcula acá es solo UX: el back vuelve a
//   validar cada campo con su propia lista blanca.

const API = import.meta.env.VITE_API_URL;
// Versiones vigentes de los documentos legales: salen de cada página legal.
// Si cambiás un texto legal, subís la versión ahí y en LEGAL_DOCUMENTS del back.
export const LEGAL_VERSIONS = { terms: TERMS_VERSION, privacy: PRIVACY_VERSION, cookies: COOKIES_VERSION };
const POLL_MS = 60000;
const SAVE_DEBOUNCE_MS = 1200;

// ─── Tipos compartidos con el panel de admin ─────────────────────────────────
export type OnbValue = string | string[];
export type OnbData = Partial<Record<OnbFieldKey, OnbValue>>;
type FieldType = "text" | "long" | "url" | "select" | "multi" | "palette";
type OptionGroup = keyof OnboardingTexts["options"];

export interface FieldDef {
    key: OnbFieldKey;
    type: FieldType;
    max?: number;
    group?: OptionGroup;
    wide?: boolean;
    when?: (d: OnbData) => boolean;
}

export const OPTIONS: Record<OptionGroup, readonly string[]> = {
    tone: ["formal", "close", "modern", "classic"],
    mainAction: ["book", "buy", "whatsapp", "quote", "other"],
    translations: ["client", "deepdev", "single"],
    textsMode: ["deepdev", "client"],
    yesNo: ["yes", "no"],
    integrations: ["maps", "analytics", "pixel", "mercadopago", "stripe", "newsletter", "whatsapp", "none"],
    country: ["AR", "ES", "CH", "other"],
};

const hasSite = (d: OnbData) => d.existingSite === "yes";

// Mismo orden y campos que el manual. El back tiene la misma lista blanca.
export const SECTION_DEFS: { id: OnbSectionKey; fields: FieldDef[] }[] = [
    {
        id: "business",
        fields: [
            { key: "tradeName", type: "text", max: 160 },
            { key: "legalName", type: "text", max: 160 },
            { key: "taxId", type: "text", max: 40 },
            { key: "description", type: "long", max: 2000, wide: true },
            { key: "address", type: "text", max: 300 },
            { key: "hours", type: "long", max: 500 },
            { key: "phones", type: "text", max: 300 },
            { key: "email", type: "text", max: 200 },
            { key: "socials", type: "long", max: 1000, wide: true },
            { key: "refLikes", type: "long", max: 1000 },
            { key: "refDislike", type: "long", max: 500 },
        ],
    },
    {
        id: "identity",
        fields: [
            { key: "logoLink", type: "url", max: 500, wide: true },
            { key: "brandAssets", type: "long", max: 1000 },
            { key: "tone", type: "select", group: "tone" },
            { key: "paletteId", type: "palette", wide: true },
        ],
    },
    {
        id: "structure",
        fields: [
            { key: "siteSections", type: "text", max: 500, wide: true },
            { key: "mainAction", type: "select", group: "mainAction", wide: true },
            { key: "mainActionOther", type: "text", max: 200, when: (d) => d.mainAction === "other" },
            { key: "languages", type: "text", max: 200 },
            { key: "translations", type: "select", group: "translations" },
            { key: "forms", type: "long", max: 1500, wide: true },
        ],
    },
    {
        id: "content",
        fields: [
            { key: "textsMode", type: "select", group: "textsMode", wide: true },
            { key: "textsLink", type: "url", max: 500, wide: true, when: (d) => d.textsMode === "client" },
            { key: "mediaLink", type: "url", max: 500 },
            { key: "mediaLater", type: "select", group: "yesNo" },
            { key: "extraInfo", type: "long", max: 2000, wide: true },
            { key: "ecommerce", type: "select", group: "yesNo" },
            { key: "productsLink", type: "url", max: 500, when: (d) => d.ecommerce === "yes" },
            { key: "productLoad", type: "select", group: "yesNo", when: (d) => d.ecommerce === "yes" },
        ],
    },
    {
        id: "integrations",
        fields: [
            { key: "integrations", type: "multi", group: "integrations", wide: true },
            { key: "integrationNotes", type: "long", max: 1000, wide: true },
        ],
    },
    {
        id: "infra",
        fields: [
            { key: "existingSite", type: "select", group: "yesNo", wide: true },
            { key: "domainProvider", type: "text", max: 200, when: hasSite },
            { key: "hosting", type: "text", max: 200, when: hasSite },
            { key: "corporateEmail", type: "text", max: 300, when: hasSite },
            { key: "accessNotes", type: "long", max: 1000, wide: true, when: hasSite },
        ],
    },
    {
        id: "legal",
        fields: [
            { key: "country", type: "select", group: "country", wide: true },
            { key: "legalNotes", type: "long", max: 1000, wide: true },
        ],
    },
    {
        id: "approvals",
        fields: [
            { key: "approverName", type: "text", max: 160 },
            { key: "approverContact", type: "text", max: 200 },
        ],
    },
];

export const ALL_KEYS: OnbFieldKey[] = [...SECTION_DEFS.flatMap((s) => s.fields.map((f) => f.key)), "customPalette"];
const FIELD_TYPE: Partial<Record<OnbFieldKey, FieldType>> = Object.fromEntries(
    SECTION_DEFS.flatMap((s) => s.fields.map((f) => [f.key, f.type]))
);
const URL_KEYS: OnbFieldKey[] = ["logoLink", "textsLink", "mediaLink", "productsLink"];

export const isHttpsUrl = (v: unknown): v is string => typeof v === "string" && /^https:\/\/[^\s<>"'`]+$/i.test(v);
const filled = (v: unknown) => typeof v === "string" && v.trim().length > 0;

// Objeto completo y en orden fijo: sirve para comparar borrador vs enviado
export function normalize(d: OnbData | null | undefined): OnbData {
    const src = d ?? {};
    const out: OnbData = {};
    for (const key of ALL_KEYS) {
        const type = FIELD_TYPE[key];
        const v = src[key];
        if (type === "multi") out[key] = Array.isArray(v) ? v : [];
        else out[key] = typeof v === "string" ? v : "";
    }
    return out;
}

const isEmptyData = (d: OnbData) =>
    ALL_KEYS.every((k) => {
        const v = d[k];
        return v === "" || v === undefined || (Array.isArray(v) && v.length === 0);
    });

// Checklist del manual (10 puntos). Misma lógica que el back.
export function checklist(d: OnbData = {}): boolean[] {
    return [
        filled(d.tradeName) && filled(d.description) && (filled(d.phones) || filled(d.email)),
        filled(d.logoLink),
        filled(d.paletteId) || filled(d.customPalette),
        filled(d.siteSections),
        filled(d.textsMode),
        filled(d.mediaLink) || d.mediaLater === "yes",
        d.ecommerce !== "yes" || filled(d.productsLink),
        d.existingSite === "no" || (d.existingSite === "yes" && (filled(d.domainProvider) || filled(d.accessNotes))),
        (Array.isArray(d.integrations) && d.integrations.length > 0) || filled(d.integrationNotes),
        filled(d.approverName) && filled(d.approverContact),
    ];
}

export const fill = (tpl: string, vars: Record<string, string | number>) =>
    tpl.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

export const formatDate = (value: string | null | undefined, language: string, withTime = true) => {
    if (!value) return "";
    try {
        return new Intl.DateTimeFormat(language, withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium" }).format(new Date(value));
    } catch {
        return new Date(value).toLocaleString();
    }
};

// Texto partido en letras para el botón tipo línea (firma del sitio)
export const lineLabel = (label: string, cls: string) => (
    <span className={cls} aria-hidden="true">
        {[...label].map((ch, i) => (
            <span key={i} style={{ "--i": i } as CSSProperties}>{ch === " " ? " " : ch}</span>
        ))}
    </span>
);

// ═══════════════════════════════════════════════════════════════════════════════
//  PALETAS — 8 del manual + 16 nuevas. Orden: principal, secundario, acento.
// ═══════════════════════════════════════════════════════════════════════════════
export const PALETTES: { id: string; colors: [string, string, string] }[] = [
    { id: "mono", colors: ["#0E0E0E", "#F4F1EC", "#B89B6A"] },
    { id: "gastro", colors: ["#7A2E1D", "#E9C46A", "#FBF4E4"] },
    { id: "rural", colors: ["#3A5A40", "#A3B18A", "#F2E8CF"] },
    { id: "corporate", colors: ["#0B2545", "#3E7CB1", "#EEF2F6"] },
    { id: "tech", colors: ["#111827", "#22D3EE", "#F1F5F9"] },
    { id: "mediterranean", colors: ["#1F4E79", "#E07A5F", "#F4F1DE"] },
    { id: "wine", colors: ["#4A0E2E", "#C9A96E", "#F7F2EA"] },
    { id: "fresh", colors: ["#2B2D42", "#EF476F", "#FFD166"] },
    { id: "nordic", colors: ["#2E3440", "#88C0D0", "#ECEFF4"] },
    { id: "terracotta", colors: ["#8C3B2A", "#D9A273", "#F5EBDD"] },
    { id: "forest", colors: ["#1B3A2F", "#6BA368", "#EAF2E3"] },
    { id: "health", colors: ["#0F4C5C", "#5FB3B3", "#F2FAF9"] },
    { id: "gold", colors: ["#111111", "#D4AF37", "#FAF7F0"] },
    { id: "ocean", colors: ["#023047", "#219EBC", "#E8F6FB"] },
    { id: "pastel", colors: ["#6D597A", "#E8C1C5", "#FFF5F3"] },
    { id: "industrial", colors: ["#1F1F1F", "#F2A900", "#E6E6E6"] },
    { id: "coffee", colors: ["#3E2723", "#C69C72", "#F6EFE6"] },
    { id: "editorial", colors: ["#141414", "#B23A48", "#EFE6DD"] },
    { id: "fintech", colors: ["#0A2540", "#635BFF", "#F6F9FC"] },
    { id: "sport", colors: ["#0D0D0D", "#C6F432", "#F4F4F4"] },
    { id: "playful", colors: ["#3D348B", "#F7B801", "#FFF8E7"] },
    { id: "spa", colors: ["#5E6B5C", "#C9B8A3", "#F7F3EE"] },
    { id: "realestate", colors: ["#1E2A38", "#B08D57", "#F3F1EC"] },
    { id: "alpine", colors: ["#C8102E", "#1C1917", "#F5F5F4"] },
];

// ─── Color: derivar un tema claro y uno oscuro de 3 colores ──────────────────
const hexRgb = (h: string): [number, number, number] => {
    const n = parseInt(h.replace("#", ""), 16);
    return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const rgbHex = (r: number, g: number, b: number) =>
    "#" + [r, g, b].map((x) => Math.round(Math.max(0, Math.min(255, x))).toString(16).padStart(2, "0")).join("");
const lum = (h: string) => {
    const [r, g, b] = hexRgb(h).map((v) => {
        const c = v / 255;
        return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const sat = (h: string) => {
    const [r, g, b] = hexRgb(h).map((v) => v / 255);
    const max = Math.max(r, g, b), min = Math.min(r, g, b);
    return max === 0 ? 0 : (max - min) / max;
};
const mix = (a: string, b: string, t: number) => {
    const A = hexRgb(a), B = hexRgb(b);
    return rgbHex(A[0] + (B[0] - A[0]) * t, A[1] + (B[1] - A[1]) * t, A[2] + (B[2] - A[2]) * t);
};
const contrast = (a: string, b: string) => {
    const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m);
    return (x + 0.05) / (y + 0.05);
};

export function previewTheme(colors: [string, string, string], mode: "light" | "dark") {
    const byLum = [...colors].sort((a, b) => lum(a) - lum(b));
    const darkest = byLum[0], middle = byLum[1], lightest = byLum[2];
    const bg = mode === "light"
        ? (lum(lightest) > 0.82 ? lightest : mix(lightest, "#FFFFFF", 0.82))
        : (lum(darkest) < 0.04 ? darkest : mix(darkest, "#000000", 0.55));
    const fg = mode === "light"
        ? (lum(darkest) < 0.12 ? darkest : mix(darkest, "#000000", 0.5))
        : (lum(lightest) > 0.75 ? lightest : mix(lightest, "#FFFFFF", 0.7));
    // Acento: el más saturado que se lea sobre el fondo; si ninguno, el texto
    const candidates = [...colors].sort((a, b) => sat(b) - sat(a));
    const accent = candidates.find((c) => contrast(c, bg) >= 2.2) ?? fg;
    return {
        bg,
        fg,
        accent,
        muted: mix(bg, fg, 0.55),
        line: mix(bg, fg, 0.14),
        surface: mix(bg, middle, mode === "light" ? 0.22 : 0.3),
        onAccent: lum(accent) > 0.45 ? "#111111" : "#FFFFFF",
    };
}

export function PalettePreview({ colors, mode, mock, title }: {
    colors: [string, string, string];
    mode: "light" | "dark";
    mock: OnboardingTexts["palettes"]["mock"];
    title: string;
}) {
    const p = previewTheme(colors, mode);
    const font = "Geist, system-ui, sans-serif";
    const display = "'Funnel Display', Geist, system-ui, sans-serif";
    const words = mock.title.split(" ");
    const half = Math.ceil(words.length / 2);
    const titleLines = [words.slice(0, half).join(" "), words.slice(half).join(" ")].filter(Boolean);
    return (
        <svg className="po-preview-svg" viewBox="0 0 480 300" role="img" aria-label={title} preserveAspectRatio="xMidYMid meet">
            <rect width="480" height="300" fill={p.bg} />
            {/* navegación */}
            <rect x="24" y="22" width="14" height="14" fill={p.accent} />
            <rect x="44" y="26" width="58" height="6" fill={p.fg} opacity="0.9" />
            {mock.links.map((l, i) => (
                <text key={l} x={456 - (mock.links.length - 1 - i) * 66} y="33" textAnchor="end" fontFamily={font} fontSize="9" fill={p.muted}>{l}</text>
            ))}
            <line x1="24" y1="52" x2="456" y2="52" stroke={p.line} />
            {/* hero: el título se parte en dos líneas para no pisar la imagen */}
            <text fontFamily={display} fontSize="22" fontWeight="500" letterSpacing="-0.7" fill={p.fg}>
                {titleLines.map((line, i) => <tspan key={i} x="24" y={88 + i * 24}>{line}</tspan>)}
            </text>
            <text x="24" y="136" fontFamily={font} fontSize="9.5" fill={p.muted}>{mock.text}</text>
            <rect x="24" y="148" width="92" height="26" fill={p.accent} />
            <text x="70" y="165" textAnchor="middle" fontFamily={font} fontSize="10" fontWeight="600" fill={p.onAccent}>{mock.cta}</text>
            <line x1="128" y1="170" x2="190" y2="170" stroke={p.fg} strokeWidth="1" opacity="0.6" />
            {/* imagen */}
            <rect x="300" y="72" width="156" height="96" fill={p.surface} />
            <path d="M300 168 L352 120 L384 146 L412 124 L456 162 L456 168 Z" fill={p.accent} opacity="0.85" />
            <circle cx="420" cy="96" r="9" fill={p.bg} opacity="0.75" />
            {/* tres columnas separadas por líneas */}
            <line x1="24" y1="196" x2="456" y2="196" stroke={p.line} />
            {mock.cards.map((c, i) => {
                const x = 24 + i * 148;
                return (
                    <g key={c}>
                        {i > 0 && <line x1={x - 10} y1="208" x2={x - 10} y2="276" stroke={p.line} />}
                        <text x={x} y="222" fontFamily={font} fontSize="9" fill={p.accent}>{`0${i + 1}`}</text>
                        <text x={x} y="240" fontFamily={display} fontSize="13" fontWeight="500" fill={p.fg}>{c}</text>
                        <rect x={x} y="252" width="112" height="4" fill={p.muted} opacity="0.5" />
                        <rect x={x} y="262" width="84" height="4" fill={p.muted} opacity="0.35" />
                    </g>
                );
            })}
        </svg>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  DATOS DEL SERVIDOR
// ═══════════════════════════════════════════════════════════════════════════════
interface InboxItem {
    id: string;
    type: "accepted" | "rejected" | "message" | "stage";
    at: string;
    readAt: string | null;
    payload: { reason: string | null; stage: string | null };
}
interface ClientProject {
    id: string;
    projectName: string;
    clientName: string;
    stage: OnbStage;
    draft: OnbData;
    draftUpdatedAt: string | null;
    submitted: OnbData | null;
    submittedAt: string | null;
    reviewStatus: OnbReview;
    lastReview: { status: "pending" | "accepted" | "rejected"; reason: string | null; message: string | null; at: string | null } | null;
    messages: { id: string; text: string; at: string }[];
    inbox: InboxItem[];
}

type SaveState = { state: "idle" } | { state: "saving" } | { state: "saved"; at: string } | { state: "error" };
type SubmitState = { state: "idle" | "sending" | "ok" | "error"; msg?: string };

export const STAGE_ORDER: OnbStage[] = ["deposit", "development", "final", "done"];

// ═══════════════════════════════════════════════════════════════════════════════
//  CAMPOS
// ═══════════════════════════════════════════════════════════════════════════════
function Choice({ name, options, labels, value, multi, onChange }: {
    name: string;
    options: readonly string[];
    labels: Record<string, string>;
    value: OnbValue | undefined;
    multi?: boolean;
    onChange: (v: OnbValue) => void;
}) {
    const selected = (opt: string) => (multi ? Array.isArray(value) && value.includes(opt) : value === opt);
    const toggle = (opt: string) => {
        if (!multi) return onChange(value === opt ? "" : opt);
        const cur = Array.isArray(value) ? value : [];
        // "Ninguna" excluye al resto y al revés
        if (opt === "none") return onChange(cur.includes("none") ? [] : ["none"]);
        const base = cur.filter((x) => x !== "none");
        onChange(base.includes(opt) ? base.filter((x) => x !== opt) : [...base, opt]);
    };
    return (
        <div className="po-choice" role={multi ? "group" : "radiogroup"} aria-labelledby={name}>
            {options.map((opt, i) => (
                <button
                    key={opt}
                    type="button"
                    role={multi ? "checkbox" : "radio"}
                    aria-checked={selected(opt)}
                    className={`po-choice-opt ${selected(opt) ? "is-on" : ""}`}
                    onClick={() => toggle(opt)}
                >
                    <span className="po-choice-num">{String(i + 1).padStart(2, "0")}</span>
                    <span className="po-choice-txt">{labels[opt] ?? opt}</span>
                </button>
            ))}
        </div>
    );
}

function PalettePicker({ t, value, custom, onPick, onCustom }: {
    t: OnboardingTexts;
    value: string;
    custom: string;
    onPick: (id: string) => void;
    onCustom: (v: string) => void;
}) {
    const [mode, setMode] = useState<"light" | "dark">("light");
    const active = PALETTES.find((p) => p.id === value) ?? null;
    const customId = useId();
    return (
        <div className="po-palette">
            <div className="po-palette-grid" role="radiogroup" aria-label={t.fields.paletteId.label}>
                {PALETTES.map((p, i) => {
                    const on = p.id === value;
                    return (
                        <button
                            key={p.id}
                            type="button"
                            role="radio"
                            aria-checked={on}
                            className={`po-palette-row ${on ? "is-on" : ""}`}
                            onClick={() => onPick(on ? "" : p.id)}
                        >
                            <span className="po-palette-num">{String(i + 1).padStart(2, "0")}</span>
                            <span className="po-palette-name">{t.palettes.names[i] ?? p.id}</span>
                            <span className="po-palette-sw" aria-hidden="true">
                                {p.colors.map((c) => <span key={c} style={{ background: c }} />)}
                            </span>
                        </button>
                    );
                })}
            </div>

            {active && (
                <div className="po-preview">
                    <div className="po-preview-bar">
                        <p className="po-preview-title">
                            <span className="po-dash" aria-hidden="true" />
                            {t.palettes.preview} · {t.palettes.names[PALETTES.indexOf(active)]}
                        </p>
                        <div className="po-preview-modes" role="radiogroup" aria-label={t.palettes.preview}>
                            {(["light", "dark"] as const).map((m) => (
                                <button key={m} type="button" role="radio" aria-checked={mode === m} className={`po-mode ${mode === m ? "is-on" : ""}`} onClick={() => setMode(m)}>
                                    {m === "light" ? t.palettes.light : t.palettes.dark}
                                </button>
                            ))}
                        </div>
                    </div>
                    <PalettePreview colors={active.colors} mode={mode} mock={t.palettes.mock} title={`${t.palettes.preview}: ${t.palettes.names[PALETTES.indexOf(active)]}`} />
                    <p className="po-preview-hex">
                        {active.colors.map((c) => <span key={c}><i style={{ background: c }} aria-hidden="true" />{c}</span>)}
                    </p>
                </div>
            )}

            <label className="po-field po-field--wide" htmlFor={customId}>
                <span className="po-field-label">{t.palettes.custom}</span>
                <span className="po-field-hint">{t.fields.customPalette.hint}</span>
                <input id={customId} className="po-input" type="text" maxLength={300} value={custom} onChange={(e) => onCustom(e.target.value)} />
            </label>
        </div>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  CAMPANA DE AVISOS — vive en la barra del UserDashboard, se ve en todas las
//  secciones. Consulta cada 60 s y cuando la pestaña vuelve a estar visible.
// ═══════════════════════════════════════════════════════════════════════════════
export const BELL_REFRESH_EVENT = "dd:onboarding-refresh";

export const BellIcon = () => (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M6 16.5V11a6 6 0 0 1 12 0v5.5l1.5 2h-15Z" />
        <path d="M10 21a2 2 0 0 0 4 0" />
    </svg>
);

// Posición del panel (portal a <body>) pegada al botón, sin salirse de la pantalla
export const bellPanelPos = (btn: HTMLElement | null) => {
    const r = btn?.getBoundingClientRect();
    if (!r) return { top: 0, right: 12 };
    return { top: Math.round(r.bottom + 10), right: Math.max(12, Math.round(window.innerWidth - r.right)) };
};

type BellItem = InboxItem & { projectName: string };

export function ClientBell({ onOpen }: { onOpen?: () => void }) {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const t = pickOnboarding(texts, language);
    const [items, setItems] = useState<BellItem[]>([]);
    const [multi, setMulti] = useState(false);
    const [open, setOpen] = useState(false);
    const [pos, setPos] = useState({ top: 0, right: 12 });
    const [ring, setRing] = useState(false);
    const btnRef = useRef<HTMLButtonElement | null>(null);
    const panelRef = useRef<HTMLDivElement | null>(null);
    const prevUnread = useRef(0);
    const panelId = useId();

    const load = useCallback(async () => {
        try {
            const res = await axios.get(`${API}/onboarding/projects`, { withCredentials: true, timeout: 60000 });
            const list: ClientProject[] = Array.isArray(res.data?.projects) ? res.data.projects : [];
            setMulti(list.length > 1);
            setItems(
                list
                    .flatMap((p) => p.inbox.map((e) => ({ ...e, projectName: p.projectName })))
                    .sort((a, b) => new Date(b.at).getTime() - new Date(a.at).getTime())
                    .slice(0, 30)
            );
        } catch {
            /* silencioso: se reintenta en el próximo ciclo */
        }
    }, []);

    useEffect(() => {
        load();
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, POLL_MS);
        const onVisible = () => { if (document.visibilityState === "visible") load(); };
        document.addEventListener("visibilitychange", onVisible);
        window.addEventListener(BELL_REFRESH_EVENT, load);
        return () => {
            window.clearInterval(id);
            document.removeEventListener("visibilitychange", onVisible);
            window.removeEventListener(BELL_REFRESH_EVENT, load);
        };
    }, [load]);

    const unread = items.filter((e) => !e.readAt).length;

    // La campana se mueve cuando llega un aviso nuevo
    useEffect(() => {
        if (unread > prevUnread.current) {
            setRing(true);
            const id = window.setTimeout(() => setRing(false), 1200);
            prevUnread.current = unread;
            return () => window.clearTimeout(id);
        }
        prevUnread.current = unread;
    }, [unread]);

    // Click afuera, Escape y redimensionar
    useEffect(() => {
        if (!open) return;
        const onDown = (e: PointerEvent) => {
            const target = e.target as Node;
            if (btnRef.current?.contains(target) || panelRef.current?.contains(target)) return;
            setOpen(false);
        };
        const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); btnRef.current?.focus(); } };
        const onMove = () => setPos(bellPanelPos(btnRef.current));
        document.addEventListener("pointerdown", onDown);
        window.addEventListener("keydown", onKey);
        window.addEventListener("resize", onMove);
        window.addEventListener("scroll", onMove, { passive: true });
        return () => {
            document.removeEventListener("pointerdown", onDown);
            window.removeEventListener("keydown", onKey);
            window.removeEventListener("resize", onMove);
            window.removeEventListener("scroll", onMove);
        };
    }, [open]);

    const markRead = async () => {
        try {
            await axios.post(`${API}/onboarding/inbox/read`, {}, { withCredentials: true, timeout: 20000 });
            const now = new Date().toISOString();
            setItems((list) => list.map((e) => (e.readAt ? e : { ...e, readAt: now })));
        } catch {
            /* se vuelve a intentar con el próximo click */
        }
    };

    const text = (e: BellItem) =>
        e.type === "stage"
            ? fill(t.client.inboxTypes.stage, { stage: t.stages[(e.payload.stage as OnbStage) ?? "deposit"] ?? "" })
            : t.client.inboxTypes[e.type];

    const themeClass = theme === "light" ? "is-light" : "is-dark";
    const label = unread > 0 ? `${t.client.inbox} (${unread})` : t.client.inbox;

    return (
        <>
            <button
                ref={btnRef}
                type="button"
                className={`po-bell ${themeClass} ${ring ? "is-ringing" : ""} ${unread > 0 ? "has-new" : ""}`}
                aria-label={label}
                aria-expanded={open}
                aria-controls={panelId}
                onClick={() => { setPos(bellPanelPos(btnRef.current)); setOpen((o) => !o); }}
            >
                <BellIcon />
                {unread > 0 && <span className="po-bell-count" aria-hidden="true">{unread > 9 ? "9+" : unread}</span>}
            </button>
            {open && typeof document !== "undefined" && createPortal(
                <div ref={panelRef} id={panelId} className={`po-bell-panel ${themeClass}`} style={{ top: pos.top, right: pos.right }} role="region" aria-label={t.client.inbox}>
                    <p className="po-bell-title">{t.client.inbox}{unread > 0 && <sup>{unread}</sup>}</p>
                    {items.length === 0 ? (
                        <p className="po-bell-empty">{t.client.inboxEmpty}</p>
                    ) : (
                        <ul className="po-bell-list">
                            {items.map((e) => (
                                <li key={e.id}>
                                    <button type="button" className={`po-bell-item ${e.readAt ? "" : "is-new"}`} onClick={() => { setOpen(false); onOpen?.(); }}>
                                        <span className="po-bell-txt">{text(e)}</span>
                                        <span className="po-bell-meta">{multi ? `${e.projectName} · ` : ""}{formatDate(e.at, language)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    )}
                    {unread > 0 && (
                        <button type="button" className="po-bell-read" onClick={markRead}>{t.client.markRead}</button>
                    )}
                </div>,
                document.body
            )}
        </>
    );
}

// ═══════════════════════════════════════════════════════════════════════════════
//  COMPONENTE
// ═══════════════════════════════════════════════════════════════════════════════
export default function ProjectOnboarding() {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const t = pickOnboarding(texts, language);

    const [status, setStatus] = useState<"loading" | "ok" | "error">("loading");
    const [projects, setProjects] = useState<ClientProject[]>([]);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [drafts, setDrafts] = useState<Record<string, OnbData>>({});
    const [save, setSave] = useState<SaveState>({ state: "idle" });
    const [submitState, setSubmitState] = useState<SubmitState>({ state: "idle" });
    const [accepted, setAccepted] = useState(false);
    const [invalid, setInvalid] = useState<OnbFieldKey[]>([]);

    const pending = useRef<{ id: string; data: OnbData } | null>(null);
    const timer = useRef<number | null>(null);
    const baseId = useId();

    // ── Carga y refresco (el refresco nunca pisa lo que el cliente está escribiendo)
    const load = useCallback(async (first: boolean) => {
        try {
            const res = await axios.get(`${API}/onboarding/projects`, { withCredentials: true, timeout: 60000 });
            const list: ClientProject[] = Array.isArray(res.data?.projects) ? res.data.projects : [];
            setProjects(list);
            setDrafts((prev) => {
                const next = { ...prev };
                for (const p of list) if (!(p.id in next)) next[p.id] = normalize(p.draft);
                return next;
            });
            setActiveId((cur) => (cur && list.some((p) => p.id === cur) ? cur : list[0]?.id ?? null));
            setStatus("ok");
        } catch {
            if (first) setStatus("error");
        }
    }, []);

    useEffect(() => {
        load(true);
        const id = window.setInterval(() => {
            if (document.visibilityState === "visible") load(false);
        }, POLL_MS);
        return () => window.clearInterval(id);
    }, [load]);

    // ── Guardado del borrador ────────────────────────────────────────────────
    const flush = useCallback(async () => {
        const job = pending.current;
        if (!job) return;
        pending.current = null;
        setSave({ state: "saving" });
        try {
            const res = await axios.put(
                `${API}/onboarding/projects/${job.id}/draft`,
                { data: job.data },
                { withCredentials: true, timeout: 20000 }
            );
            setSave({ state: "saved", at: res.data?.savedAt ?? new Date().toISOString() });
        } catch {
            if (!pending.current) pending.current = job; // se reintenta con el próximo cambio
            setSave({ state: "error" });
        }
    }, []);

    // Al salir de la pestaña se manda lo pendiente con keepalive
    useEffect(() => {
        const onVisibility = () => {
            if (document.visibilityState === "visible") {
                load(false);
                return;
            }
            const job = pending.current;
            if (!job) return;
            pending.current = null;
            if (timer.current) window.clearTimeout(timer.current);
            fetch(`${API}/onboarding/projects/${job.id}/draft`, {
                method: "PUT",
                credentials: "include",
                keepalive: true,
                headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ data: job.data }),
            }).catch(() => undefined);
        };
        document.addEventListener("visibilitychange", onVisibility);
        return () => {
            document.removeEventListener("visibilitychange", onVisibility);
            if (timer.current) window.clearTimeout(timer.current);
        };
    }, [load]);

    const project = projects.find((p) => p.id === activeId) ?? null;
    const draft = useMemo(() => (project ? drafts[project.id] ?? normalize(project.draft) : {}), [project, drafts]);

    const setField = (key: OnbFieldKey, value: OnbValue) => {
        if (!project) return;
        const next = { ...draft, [key]: value };
        setDrafts((d) => ({ ...d, [project.id]: next }));
        if (invalid.includes(key)) setInvalid((list) => list.filter((k) => k !== key));
        if (submitState.state !== "idle" && submitState.state !== "sending") setSubmitState({ state: "idle" });
        pending.current = { id: project.id, data: next };
        if (timer.current) window.clearTimeout(timer.current);
        timer.current = window.setTimeout(flush, SAVE_DEBOUNCE_MS);
    };

    const checks = useMemo(() => checklist(draft), [draft]);
    const doneCount = checks.filter(Boolean).length;
    const hasChanges = useMemo(() => {
        if (!project) return false;
        const a = JSON.stringify(normalize(draft));
        return project.submitted ? a !== JSON.stringify(normalize(project.submitted)) : !isEmptyData(normalize(draft));
    }, [project, draft]);

    // ── Envío ────────────────────────────────────────────────────────────────
    const submit = async () => {
        if (!project) return;
        const data = normalize(draft);
        const bad = URL_KEYS.filter((k) => filled(data[k]) && !isHttpsUrl(data[k]));
        setInvalid(bad);
        if (bad.length) {
            setSubmitState({ state: "error", msg: t.client.invalid });
            document.getElementById(`${baseId}-${bad[0]}`)?.focus();
            return;
        }
        if (!hasChanges) return setSubmitState({ state: "error", msg: t.client.noChanges });
        if (!accepted) return setSubmitState({ state: "error", msg: t.client.termsRequired });

        if (timer.current) window.clearTimeout(timer.current);
        pending.current = null;
        setSubmitState({ state: "sending" });
        try {
            const res = await axios.post(
                `${API}/onboarding/projects/${project.id}/submit`,
                { data, acceptTerms: true, legal: LEGAL_VERSIONS, language },
                { withCredentials: true, timeout: 30000 }
            );
            const updated: ClientProject = res.data.project;
            setProjects((list) => list.map((p) => (p.id === updated.id ? updated : p)));
            setDrafts((d) => ({ ...d, [updated.id]: normalize(updated.draft) }));
            setAccepted(false);
            setSave({ state: "idle" });
            setSubmitState({ state: "ok", msg: t.client.submitOk });
        } catch (err) {
            const code = axios.isAxiosError(err) ? err.response?.data?.code : null;
            const status = axios.isAxiosError(err) ? err.response?.status : null;
            if (code === "INVALID_FIELDS") {
                const fields = (axios.isAxiosError(err) ? err.response?.data?.fields : []) as OnbFieldKey[];
                setInvalid(Array.isArray(fields) ? fields : []);
                setSubmitState({ state: "error", msg: t.client.invalid });
            } else if (code === "NO_CHANGES" || code === "EMPTY") setSubmitState({ state: "error", msg: t.client.noChanges });
            else if (code === "TERMS_REQUIRED") setSubmitState({ state: "error", msg: t.client.termsRequired });
            else if (code === "LEGAL_OUTDATED") setSubmitState({ state: "error", msg: t.client.legalOutdated });
            else if (status === 429) setSubmitState({ state: "error", msg: t.client.tooMany });
            else setSubmitState({ state: "error", msg: t.client.submitError });
            if (code === "CONFLICT") load(false);
        }
    };

    const themeClass = theme === "light" ? "po--light" : "po--dark";

    if (status === "loading") return <Loader />;

    if (status === "error") return (
        <section className={`po ${themeClass}`}>
            <p className="po-label"><span className="po-label-num">01</span><span className="po-label-slash" aria-hidden="true">/</span>{t.client.kicker}</p>
            <p className="po-lead">{t.client.loadError}</p>
            <button type="button" className="po-line" aria-label={t.client.retry} onClick={() => { setStatus("loading"); load(true); }}>
                {lineLabel(t.client.retry, "po-line-txt")}
            </button>
        </section>
    );

    if (!project) return (
        <section className={`po ${themeClass}`}>
            <p className="po-label"><span className="po-label-num">01</span><span className="po-label-slash" aria-hidden="true">/</span>{t.client.kicker}</p>
            <h1 className="po-title po-title--empty">{t.client.empty}</h1>
            <p className="po-lead">{t.client.emptyText}</p>
        </section>
    );

    const stageIndex = STAGE_ORDER.indexOf(project.stage);
    const review = project.lastReview;

    const saveText =
        save.state === "saving" ? t.client.saving
            : save.state === "saved" ? fill(t.client.saved, { time: formatDate(save.at, language) })
                : save.state === "error" ? t.client.saveError
                    : hasChanges ? t.client.unsent : project.submitted ? t.client.upToDate : "";

    const renderField = (f: FieldDef): ReactNode => {
        if (f.when && !f.when(draft)) return null;
        const id = `${baseId}-${f.key}`;
        const labelId = `${id}-label`;
        const tx = t.fields[f.key];
        const value = draft[f.key];
        const isBad = invalid.includes(f.key);
        const cls = `po-field ${f.wide ? "po-field--wide" : ""} ${isBad ? "is-bad" : ""}`;

        if (f.type === "palette") {
            return (
                <div key={f.key} className={cls}>
                    <span className="po-field-label" id={labelId}>{tx.label}</span>
                    {tx.hint && <span className="po-field-hint">{tx.hint}</span>}
                    <PalettePicker
                        t={t}
                        value={typeof value === "string" ? value : ""}
                        custom={typeof draft.customPalette === "string" ? draft.customPalette : ""}
                        onPick={(v) => setField("paletteId", v)}
                        onCustom={(v) => setField("customPalette", v)}
                    />
                </div>
            );
        }

        if ((f.type === "select" || f.type === "multi") && f.group) {
            const labels = t.options[f.group] as Record<string, string>;
            return (
                <div key={f.key} className={cls}>
                    <span className="po-field-label" id={labelId}>{tx.label}</span>
                    {tx.hint && <span className="po-field-hint">{tx.hint}</span>}
                    <Choice
                        name={labelId}
                        options={OPTIONS[f.group]}
                        labels={labels}
                        value={value}
                        multi={f.type === "multi"}
                        onChange={(v) => setField(f.key, v)}
                    />
                </div>
            );
        }

        const str = typeof value === "string" ? value : "";
        return (
            <label key={f.key} className={cls} htmlFor={id}>
                <span className="po-field-label">{tx.label}</span>
                {tx.hint && <span className="po-field-hint">{tx.hint}</span>}
                {f.type === "long" ? (
                    <textarea id={id} className="po-input po-input--area" rows={3} maxLength={f.max} value={str} onChange={(e) => setField(f.key, e.target.value)} />
                ) : (
                    <input
                        id={id}
                        className="po-input"
                        type={f.type === "url" ? "url" : "text"}
                        inputMode={f.type === "url" ? "url" : undefined}
                        placeholder={f.type === "url" ? "https://" : undefined}
                        maxLength={f.max}
                        value={str}
                        aria-invalid={isBad || undefined}
                        onChange={(e) => setField(f.key, e.target.value)}
                    />
                )}
                {isBad && <span className="po-field-error" role="alert">{t.client.invalidUrl}</span>}
            </label>
        );
    };

    const [termsBefore, termsAfter] = t.client.termsAccept.split("{terms}");
    const [privBefore, privAfter] = (termsAfter ?? "").split("{privacy}");

    return (
        <section className={`po ${themeClass}`}>
            {/* ── Cabecera ─────────────────────────────────────────────────── */}
            <header className="po-head">
                <div className="po-head-top">
                    <p className="po-label">
                        <span className="po-label-num">01</span>
                        <span className="po-label-slash" aria-hidden="true">/</span>
                        {t.client.kicker}
                    </p>
                </div>

                {projects.length > 1 && (
                    <nav className="po-switch" aria-label={t.client.projects}>
                        {projects.map((p) => (
                            <button key={p.id} type="button" className={`po-switch-btn ${p.id === activeId ? "is-on" : ""}`} aria-current={p.id === activeId || undefined} onClick={() => setActiveId(p.id)}>
                                {p.projectName}
                            </button>
                        ))}
                    </nav>
                )}

                <h1 className="po-title">{project.projectName}</h1>

                <div className="po-meta">
                    <div className="po-stages" aria-label={t.client.stage}>
                        {STAGE_ORDER.map((s, i) => (
                            <span key={s} className={`po-stage ${i < stageIndex ? "is-past" : ""} ${i === stageIndex ? "is-now" : ""}`} aria-current={i === stageIndex ? "step" : undefined}>
                                <span className="po-stage-num">{String(i + 1).padStart(2, "0")}</span>
                                {t.stages[s]}
                            </span>
                        ))}
                    </div>
                    <p className="po-progress">
                        <span className="po-progress-n">{doneCount}</span>
                        <span className="po-progress-of">/10</span>
                        <span className="po-progress-txt">{fill(t.client.progress, { n: doneCount, total: 10 })}</span>
                    </p>
                </div>
                <div className="po-progress-bar" aria-hidden="true"><span style={{ transform: `scaleX(${doneCount / 10})` }} /></div>
                <p className={`po-save ${save.state === "error" ? "is-error" : ""}`} role="status" aria-live="polite">{saveText}</p>
            </header>

            {/* ── Revisión y mensajes ──────────────────────────────────────── */}
            <div className="po-status">
                <div className={`po-review is-${project.reviewStatus}`}>
                    <p className="po-review-kicker"><span className="po-dash" aria-hidden="true" />{t.client.statusTitle}</p>
                    <p className="po-review-state">{t.review[project.reviewStatus]}</p>
                    <p className="po-review-text">
                        {project.reviewStatus === "none" ? t.client.never
                            : project.reviewStatus === "pending" ? t.client.pending
                                : project.reviewStatus === "accepted" ? t.client.accepted : t.client.rejected}
                    </p>
                    {review?.status === "rejected" && review.reason && (
                        <p className="po-review-reason"><span>{t.client.reason}</span>{t.reasons[review.reason as keyof OnboardingTexts["reasons"]] ?? review.reason}</p>
                    )}
                    {review && review.status !== "pending" && review.message && <p className="po-review-msg">{review.message}</p>}
                    {review?.at && review.status !== "pending" && <p className="po-review-date">{formatDate(review.at, language)}</p>}
                </div>

                {project.messages.length > 0 && (
                    <div className="po-messages">
                        <p className="po-review-kicker"><span className="po-dash" aria-hidden="true" />{t.client.messages}</p>
                        <ul>
                            {project.messages.map((m) => (
                                <li key={m.id}>
                                    <p className="po-msg-text">{m.text}</p>
                                    <p className="po-msg-date">{formatDate(m.at, language)}</p>
                                </li>
                            ))}
                        </ul>
                    </div>
                )}
            </div>

            <p className="po-warning"><span className="po-dash" aria-hidden="true" />{t.client.secretWarning}</p>

            {/* ── Formulario ───────────────────────────────────────────────── */}
            <form className="po-form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
                {SECTION_DEFS.map((sec, i) => (
                    <section key={sec.id} className="po-sec" aria-labelledby={`${baseId}-sec-${sec.id}`}>
                        <div className="po-sec-head">
                            <span className="po-sec-num">{String(i + 1).padStart(2, "0")}</span>
                            <h2 className="po-sec-title" id={`${baseId}-sec-${sec.id}`}>{t.sections[sec.id].title}</h2>
                            <p className="po-sec-text">{t.sections[sec.id].text}</p>
                        </div>
                        <div className="po-fields">{sec.fields.map(renderField)}</div>
                    </section>
                ))}

                {/* Checklist + condiciones + envío */}
                <section className="po-sec po-sec--final" aria-labelledby={`${baseId}-final`}>
                    <div className="po-sec-head">
                        <span className="po-sec-num">09</span>
                        <h2 className="po-sec-title" id={`${baseId}-final`}>{t.client.checklistTitle}</h2>
                        <p className="po-sec-text">{fill(t.client.progress, { n: doneCount, total: 10 })}</p>
                    </div>
                    <div className="po-fields">
                        <ol className="po-check">
                            {t.checklist.map((item, i) => (
                                <li key={item} className={checks[i] ? "is-done" : ""}>
                                    <span className="po-check-num">{String(i + 1).padStart(2, "0")}</span>
                                    <span className="po-check-txt">{item}</span>
                                    <span className="po-check-mark" aria-hidden="true" />
                                    <span className="po-sr">{checks[i] ? "✓" : ""}</span>
                                </li>
                            ))}
                        </ol>

                        <div className="po-terms">
                            <p className="po-terms-title">{t.client.termsTitle}</p>
                            <ol className="po-terms-list">
                                {t.client.termsItems.map((item, i) => (
                                    <li key={i}><span className="po-terms-num">{String(i + 1).padStart(2, "0")}</span>{item}</li>
                                ))}
                            </ol>
                            <label className={`po-accept ${accepted ? "is-on" : ""}`}>
                                <input type="checkbox" checked={accepted} onChange={(e) => setAccepted(e.target.checked)} />
                                <span className="po-accept-box" aria-hidden="true" />
                                <span className="po-accept-txt">
                                    {termsBefore}
                                    <a href={RUTA_TERMINOS} target="_blank" rel="noopener noreferrer">{t.client.termsLink}</a>
                                    {privBefore}
                                    <a href={RUTA_PRIVACIDAD} target="_blank" rel="noopener noreferrer">{t.client.privacyLink}</a>
                                    {privAfter}
                                </span>
                            </label>
                        </div>

                        <div className="po-submit">
                            <button
                                type="submit"
                                className="po-line po-line--xl"
                                aria-label={submitState.state === "sending" ? t.client.submitting : t.client.submit}
                                disabled={submitState.state === "sending"}
                            >
                                {lineLabel(submitState.state === "sending" ? t.client.submitting : t.client.submit, "po-line-txt")}
                                <svg className="po-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
                            </button>
                            {submitState.msg && (
                                <p className={`po-submit-msg ${submitState.state === "error" ? "is-error" : ""}`} role={submitState.state === "error" ? "alert" : "status"}>
                                    {submitState.msg}
                                </p>
                            )}
                        </div>
                    </div>
                </section>
            </form>
        </section>
    );
}