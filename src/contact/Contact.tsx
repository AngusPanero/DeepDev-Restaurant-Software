import { useEffect, useMemo, useRef, useState, type ChangeEvent, type CSSProperties, type FormEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import axios from "axios";
import { AnimatePresence, motion, MotionConfig } from "framer-motion";
import { UseTheme } from "../contexts/ThemeContext";
import { UseLanguage, LANDING, type LandingLocale, type LandingTexts, type TextsConfig } from "../contexts/LanguageContext";
import "./contact.css";

/**
 * Contact — DeepDev
 * ---------------------------------------------------------
 * Brief de contacto en siete datos. Cada campo bien completado suma un
 * ladrillo a un muro que se arma en la barra de envío (la misma idea del
 * manifiesto del Home: construir pieza por pieza).
 * El presupuesto se muestra en dólares para Argentina y en euros para Europa.
 * Todos los textos salen del contexto de idioma (landing.contact).
 */

// TODO (Angus): pediste la ruta "/contacr"; la dejé como "/contact" porque parece un error de tipeo.
// Si en el back se llama distinto, cambiala acá. La base sale de VITE_API_URL (vacía = mismo dominio).
const API_URL = String(import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "");
const CONTACT_ENDPOINT = `${API_URL}/contact`;

const EMAIL = "contact@deepdevstudio.com";

/* páginas legales que se abren en otra pestaña para no perder lo escrito */
const LEGAL = { privacy: "/policy-privacy", terms: "/policy-terms" };

/* Argentina primero y después los países europeos con los que se trabaja */
const COUNTRIES: { code: string; dial: string }[] = [
    { code: "AR", dial: "+54" },
    { code: "ES", dial: "+34" },
    { code: "CH", dial: "+41" },
    { code: "DE", dial: "+49" },
    { code: "AT", dial: "+43" },
    { code: "FR", dial: "+33" },
    { code: "IT", dial: "+39" },
    { code: "PT", dial: "+351" },
    { code: "NL", dial: "+31" },
    { code: "BE", dial: "+32" },
    { code: "LU", dial: "+352" },
    { code: "LI", dial: "+423" },
    { code: "MC", dial: "+377" },
    { code: "AD", dial: "+376" },
    { code: "GB", dial: "+44" },
    { code: "IE", dial: "+353" },
    { code: "DK", dial: "+45" },
    { code: "SE", dial: "+46" },
    { code: "NO", dial: "+47" },
    { code: "FI", dial: "+358" },
    { code: "PL", dial: "+48" },
    { code: "CZ", dial: "+420" },
    { code: "GR", dial: "+30" },
];
const FIXED_TOP = 3; // AR, ES y CH quedan arriba; el resto se ordena alfabéticamente en cada idioma

type Currency = "USD" | "EUR";
const currencyOf = (country: string, language: string): Currency => (country ? (country === "AR" ? "USD" : "EUR") : language === "es-AR" ? "USD" : "EUR");

const BUDGETS: { id: string; a: number | null; b: number | null }[] = [
    { id: "lt500", a: null, b: 500 },
    { id: "500-1000", a: 500, b: 1000 },
    { id: "1000-2000", a: 1000, b: 2000 },
    { id: "2000-3000", a: 2000, b: 3000 },
    { id: "gt3000", a: 3000, b: null },
];

type Key = "name" | "lastName" | "email" | "country" | "phone" | "budget" | "message";
const KEYS: Key[] = ["name", "lastName", "email", "country", "phone", "budget", "message"];
type Form = Record<Key, string>;
const EMPTY: Form = { name: "", lastName: "", email: "", country: "", phone: "", budget: "", message: "" };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MIN_MESSAGE = 20;

const EASE: [number, number, number, number] = [0.16, 1, 0.3, 1];
const pad = (n: number) => String(n).padStart(2, "0");
const fill = (str: string, vars: Record<string, string | number>) => str.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? ""));

const landingOf = (texts: TextsConfig, language: string): LandingTexts => {
    const own = texts[language]?.landing;
    if (own) return own;
    const fb: LandingLocale = language.startsWith("de") ? "de-CH" : language === "es" ? "es-AR" : "en";
    return LANDING[fb];
};

/* país sugerido según el idioma elegido o, en inglés, según la zona horaria (sin llamadas externas) */
const guessCountry = (language: string) => {
    if (language === "es-AR") return "AR";
    if (language === "es-ES") return "ES";
    if (language === "de-CH") return "CH";
    try {
        const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
        if (tz.startsWith("America/Argentina") || tz === "America/Buenos_Aires") return "AR";
        if (tz === "Europe/Madrid" || tz === "Atlantic/Canary" || tz === "Africa/Ceuta") return "ES";
        if (tz === "Europe/Zurich") return "CH";
        const byTz: Record<string, string> = {
            "Europe/Berlin": "DE",
            "Europe/Vienna": "AT",
            "Europe/Paris": "FR",
            "Europe/Rome": "IT",
            "Europe/Lisbon": "PT",
            "Europe/Amsterdam": "NL",
            "Europe/Brussels": "BE",
            "Europe/Luxembourg": "LU",
            "Europe/London": "GB",
            "Europe/Dublin": "IE",
        };
        return byTz[tz] ?? "";
    } catch {
        return "";
    }
};

const validate = (f: Form): Record<Key, keyof LandingTexts["contact"]["errors"] | ""> => {
    const digits = f.phone.replace(/\D/g, "");
    return {
        name: f.name.trim().length >= 2 ? "" : "required",
        lastName: f.lastName.trim().length >= 2 ? "" : "required",
        email: !f.email.trim() ? "required" : EMAIL_RE.test(f.email.trim()) ? "" : "email",
        country: f.country ? "" : "country",
        phone: !digits ? "required" : digits.length >= 6 && digits.length <= 15 ? "" : "phone",
        budget: f.budget ? "" : "budget",
        message: f.message.trim().length >= MIN_MESSAGE ? "" : f.message.trim() ? "message" : "required",
    };
};

/* =====================================================================
   MURO DE LADRILLOS (canvas propio, liviano: un ladrillo por campo)
   ===================================================================== */
type RGB = [number, number, number];
const hexRgb = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const tone = (c: RGB, k: number, a = 1) => `rgba(${Math.min(255, c[0] * k) | 0},${Math.min(255, c[1] * k) | 0},${Math.min(255, c[2] * k) | 0},${a})`;
const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
const DEG = Math.PI / 180;
const LIGHT = (() => {
    const v = [-0.45, 0.7];
    const m = Math.hypot(v[0], v[1]);
    return [v[0] / m, v[1] / m];
})();

class Spring {
    x: number;
    v = 0;
    t: number;
    k: number;
    c: number;
    constructor(x: number, k = 120, c = 20) {
        this.x = x;
        this.t = x;
        this.k = k;
        this.c = c;
    }
    step(dt: number) {
        const a = this.k * (this.t - this.x) - this.c * this.v;
        this.v += a * dt;
        this.x += this.v * dt;
    }
    snap() {
        this.x = this.t;
        this.v = 0;
    }
}
/* altura sobre su apoyo: con t>0 sube con resorte; con t=0 cae con gravedad, rebota y registra el impacto */
class Drop {
    x: number;
    v = 0;
    t: number;
    imp = 0;
    constructor(x: number) {
        this.x = x;
        this.t = x;
    }
    step(dt: number) {
        if (this.t > 0) {
            const a = 70 * (this.t - this.x) - 11 * this.v;
            this.v += a * dt;
            this.x += this.v * dt;
        } else {
            this.v -= 34 * dt;
            this.x += this.v * dt;
            if (this.x < 0) {
                if (this.v < -1.6) {
                    this.imp = Math.min(1, -this.v / 13);
                    this.v = -this.v * 0.32;
                } else this.v = 0;
                this.x = 0;
            }
        }
        this.imp *= Math.exp(-dt * 9);
    }
    snap() {
        this.x = this.t;
        this.v = 0;
        this.imp = 0;
    }
}

const WALL = {
    dark: { plate: hexRgb("#13243A"), bricks: ["#E7F3F7", "#4B92F4", "#91BEF6", "#2A4468", "#E7F3F7", "#91BEF6", "#4B92F4"].map(hexRgb), stud: hexRgb("#E7F3F7") },
    light: { plate: hexRgb("#D6E5F1"), bricks: ["#0A1421", "#4B92F4", "#91BEF6", "#FFFFFF", "#0A1421", "#91BEF6", "#4B92F4"].map(hexRgb), stud: hexRgb("#FFFFFF") },
};

/* =====================================================================
   COMPONENTE
   ===================================================================== */
const Contact = () => {
    const { theme } = UseTheme();
    const { texts, language } = UseLanguage();
    const c = landingOf(texts, language).contact;
    const isDark = theme === "dark";

    const [form, setForm] = useState<Form>(() => ({ ...EMPTY, country: guessCountry(language) }));
    const [touched, setTouched] = useState<Partial<Record<Key, boolean>>>({});
    const [tried, setTried] = useState(false);
    const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
    const [sentName, setSentName] = useState("");
    const [honey, setHoney] = useState("");
    const [accepted, setAccepted] = useState(false);
    const countryChosen = useRef(false);

    /* useEffect(() => {
        window.scrollTo(0, 0);
    }) */

    /* si cambia el idioma y la persona todavía no eligió país, se actualiza la sugerencia */
    useEffect(() => {
        if (countryChosen.current) return;
        const g = guessCountry(language);
        setForm((f) => (f.country === g ? f : { ...f, country: g }));
    }, [language]);

    const errors = validate(form);
    const valid = KEYS.map((k) => !errors[k]);
    const done = valid.filter(Boolean).length;
    const showErr = (k: Key) => !!errors[k] && (tried || !!touched[k]);

    const langCode = language.split("-")[0];
    const currency = currencyOf(form.country, language);
    const dial = COUNTRIES.find((x) => x.code === form.country)?.dial ?? "+";

    const countryOptions = useMemo(() => {
        let names: Intl.DisplayNames | null = null;
        try {
            names = new Intl.DisplayNames([langCode], { type: "region" });
        } catch {
            names = null;
        }
        const list = COUNTRIES.map((x) => ({ ...x, name: names?.of(x.code) ?? x.code }));
        const top = list.slice(0, FIXED_TOP);
        const rest = list.slice(FIXED_TOP).sort((a, b) => a.name.localeCompare(b.name, langCode));
        return [...top, ...rest];
    }, [langCode]);

    const budgetLabels = useMemo(() => {
        // "always": en español también agrupa los miles de 4 cifras (1.000 y no 1000)
        const grouping = { useGrouping: "always" } as unknown as Intl.NumberFormatOptions;
        const num = new Intl.NumberFormat(language, { maximumFractionDigits: 0, ...grouping });
        const money = new Intl.NumberFormat(language, { style: "currency", currency, maximumFractionDigits: 0, ...grouping });
        return BUDGETS.map((b) => {
            const short = b.a === null ? fill(c.upTo, { v: num.format(b.b ?? 0) }) : b.b === null ? fill(c.from, { v: num.format(b.a) }) : `${num.format(b.a)}–${num.format(b.b)}`;
            const full = b.a === null ? fill(c.upTo, { v: money.format(b.b ?? 0) }) : b.b === null ? fill(c.from, { v: money.format(b.a) }) : `${money.format(b.a)} – ${money.format(b.b)}`;
            return { ...b, short, full };
        });
    }, [language, currency, c.upTo, c.from]);

    const set = (k: Key) => (e: ChangeEvent<HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement>) => {
        const v = e.target.value;
        if (k === "country") countryChosen.current = true;
        setForm((f) => ({ ...f, [k]: v }));
        if (status === "error") setStatus("idle");
    };
    const blur = (k: Key) => () => setTouched((t) => (t[k] ? t : { ...t, [k]: true }));

    const onSubmit = async (e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        if (status === "sending") return;
        setTried(true);
        const first = KEYS.find((k) => errors[k]);
        if (first) {
            document.getElementById(first === "budget" ? "contact-budget-0" : `contact-${first}`)?.focus();
            return;
        }
        // aceptar la política de privacidad y los términos es obligatorio
        if (!accepted) {
            document.getElementById("contact-consent")?.focus();
            return;
        }
        // campo trampa para bots: si viene completo, se simula el envío y no se manda nada
        if (honey) {
            setSentName(form.name.trim());
            setStatus("sent");
            return;
        }
        const country = countryOptions.find((x) => x.code === form.country);
        const budget = budgetLabels.find((b) => b.id === form.budget);
        setStatus("sending");
        try {
            await axios.post(
                CONTACT_ENDPOINT,
                {
                    name: form.name.trim(),
                    lastName: form.lastName.trim(),
                    email: form.email.trim(),
                    country: form.country,
                    countryName: country?.name ?? form.country,
                    phone: `${dial} ${form.phone.trim()}`,
                    budget: { range: form.budget, label: budget?.full ?? form.budget, currency },
                    message: form.message.trim(),
                    language,
                    source: "deepdev-web",
                    acceptedTerms: true,
                    acceptedAt: new Date().toISOString(),
                },
                { timeout: 15000, headers: { "Content-Type": "application/json" } }
            );
            setSentName(form.name.trim());
            setStatus("sent");
        } catch {
            setStatus("error");
        }
    };

    const reset = () => {
        setForm({ ...EMPTY, country: form.country });
        setTouched({});
        setTried(false);
        setAccepted(false);
        setStatus("idle");
    };

    /* ---------- muro: un ladrillo por campo válido ---------- */
    const wallRef = useRef<HTMLCanvasElement>(null);
    const validRef = useRef<boolean[]>(valid);
    validRef.current = status === "sent" ? KEYS.map(() => true) : valid;
    const themeRef = useRef(isDark);
    themeRef.current = isDark;
    const pokeRef = useRef<() => void>(() => {});

    useEffect(() => {
        const cv = wallRef.current;
        const ctx = cv?.getContext("2d");
        if (!cv || !ctx) return;
        const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const N = KEYS.length;
        const bricks = Array.from({ length: N }, () => ({ z: new Drop(4), v: new Spring(0) }));
        const mx = new Spring(0, 30, 10);
        let W = 1;
        let H = 1;
        let dpr = 1;
        let hop = 0;
        let px = 0;
        const resize = () => {
            const r = cv.getBoundingClientRect();
            dpr = Math.min(window.devicePixelRatio || 1, 2);
            W = Math.max(1, r.width);
            H = Math.max(1, r.height);
            cv.width = Math.round(W * dpr);
            cv.height = Math.round(H * dpr);
        };
        resize();
        const ro = new ResizeObserver(resize);
        ro.observe(cv);
        const onMove = (e: PointerEvent) => {
            if (e.pointerType === "mouse") px = (e.clientX / window.innerWidth - 0.5) * 2;
        };
        window.addEventListener("pointermove", onMove, { passive: true });
        pokeRef.current = () => bricks.forEach((b, i) => b.z.t === 0 && b.z.x < 0.05 && (b.z.v = 3 + (i % 3) * 1.5));

        /* cámara */
        let cy = 1;
        let sy = 0;
        let cp = 1;
        let sp = 0;
        let S = 10;
        let ox = 0;
        let oy = 0;
        const setCam = (yaw: number, pitch: number) => {
            cy = Math.cos(yaw * DEG);
            sy = Math.sin(yaw * DEG);
            cp = Math.cos(pitch * DEG);
            sp = Math.sin(pitch * DEG);
        };
        const P = (x: number, y: number, z: number): [number, number, number] => {
            const xr = x * cy - y * sy;
            const yr = x * sy + y * cy;
            return [ox + xr * S, oy + (yr * sp - z * cp) * S, yr * cp + z * sp];
        };
        const quad = (pts: [number, number, number][], col: string) => {
            ctx.beginPath();
            ctx.moveTo(pts[0][0], pts[0][1]);
            for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
            ctx.closePath();
            ctx.fillStyle = col;
            ctx.fill();
        };
        const box = (cx: number, cyy: number, z: number, w: number, d: number, h: number, col: RGB, a: number) => {
            const x0 = cx - w / 2;
            const x1 = cx + w / 2;
            const y0 = cyy - d / 2;
            const y1 = cyy + d / 2;
            const faces: { n: [number, number]; p: [number, number][] }[] = [
                { n: [1, 0], p: [[x1, y0], [x1, y1]] },
                { n: [-1, 0], p: [[x0, y1], [x0, y0]] },
                { n: [0, 1], p: [[x1, y1], [x0, y1]] },
                { n: [0, -1], p: [[x0, y0], [x1, y0]] },
            ];
            for (const f of faces) {
                if (f.n[0] * sy + f.n[1] * cy <= 0.001) continue;
                const k = 0.5 + 0.45 * Math.max(0, f.n[0] * LIGHT[0] + f.n[1] * LIGHT[1]);
                const [p0, p1] = f.p;
                quad([P(p0[0], p0[1], z), P(p1[0], p1[1], z), P(p1[0], p1[1], z + h), P(p0[0], p0[1], z + h)], tone(col, k, a));
            }
            quad([P(x0, y0, z + h), P(x1, y0, z + h), P(x1, y1, z + h), P(x0, y1, z + h)], tone(col, 1.04, a));
        };
        const stud = (x: number, y: number, z: number, r: number, h: number, col: RGB, a: number) => {
            const b = P(x, y, z);
            const t = P(x, y, z + h);
            const rx = r * S;
            const ry = Math.max(0.5, r * S * sp);
            ctx.beginPath();
            ctx.moveTo(t[0] - rx, t[1]);
            ctx.lineTo(b[0] - rx, b[1]);
            ctx.ellipse(b[0], b[1], rx, ry, 0, Math.PI, 0, true);
            ctx.lineTo(t[0] + rx, t[1]);
            ctx.closePath();
            ctx.fillStyle = tone(col, 0.72, a);
            ctx.fill();
            ctx.beginPath();
            ctx.ellipse(t[0], t[1], rx, ry, 0, 0, Math.PI * 2);
            ctx.fillStyle = tone(col, 1.08, a);
            ctx.fill();
        };
        const studsOn = (cx: number, z: number, col: RGB, a: number) => {
            const pts: [number, number][] = [
                [cx - 0.5, -0.5],
                [cx + 0.5, -0.5],
                [cx - 0.5, 0.5],
                [cx + 0.5, 0.5],
            ];
            pts.sort((p1, p2) => P(p1[0], p1[1], 0)[2] - P(p2[0], p2[1], 0)[2]);
            for (const [x, y] of pts) stud(x, y, z, 0.27, 0.14, col, a);
        };

        let raf = 0;
        let last = performance.now();
        let acc = 0;
        const t0 = last;
        const frame = (now: number) => {
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            const t = (now - t0) / 1000;
            const vs = validRef.current;
            const all = vs.every(Boolean);
            bricks.forEach((b, i) => {
                b.z.t = vs[i] ? 0 : 4;
                b.v.t = vs[i] ? 1 : 0;
            });
            /* sola: con el muro completo, la pieza azul del final da un saltito cada tanto */
            const k = Math.floor(t / 3.2);
            const key = bricks[N - 1];
            if (all && k !== hop && key.z.x < 0.01 && Math.abs(key.z.v) < 0.01) {
                hop = k;
                key.z.v = 5;
            }
            mx.t = px;
            if (rm) {
                bricks.forEach((b) => (b.z.snap(), b.v.snap()));
                mx.snap();
            } else {
                acc += dt;
                while (acc > 1 / 240) {
                    bricks.forEach((b) => (b.z.step(1 / 240), b.v.step(1 / 240)));
                    mx.step(1 / 240);
                    acc -= 1 / 240;
                }
            }

            const pal = themeRef.current ? WALL.dark : WALL.light;
            const top = 0.25;
            const bh = 0.72;
            const pw = 2 * N + 0.6;
            const pd = 2.6;
            /* encuadre: la placa y la hilera entera siempre caben en el lienzo */
            setCam(12 + mx.x * 4, 38);
            S = 1;
            ox = 0;
            oy = 0;
            let x0 = Infinity;
            let x1 = -Infinity;
            let y0 = Infinity;
            let y1 = -Infinity;
            for (const bx of [-pw / 2, pw / 2])
                for (const by of [-pd / 2, pd / 2])
                    for (const bz of [0, top + bh + 0.16]) {
                        const q = P(bx, by, bz);
                        x0 = Math.min(x0, q[0]);
                        x1 = Math.max(x1, q[0]);
                        y0 = Math.min(y0, q[1]);
                        y1 = Math.max(y1, q[1]);
                    }
            S = Math.max(4, Math.min((W * 0.98) / (x1 - x0), (H * 0.86) / (y1 - y0)));
            ox = W / 2 - ((x0 + x1) / 2) * S;
            oy = H * 0.56 - ((y0 + y1) / 2) * S;

            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            ctx.clearRect(0, 0, W, H);
            /* placa con sus studs */
            box(0, 0, 0, pw, pd, top, pal.plate, 1);
            const plateStuds: [number, number][] = [];
            for (let i = 0; i < 2 * N; i++) for (const y of [-0.5, 0.5]) plateStuds.push([-N + 0.5 + i, y]);
            plateStuds.sort((p1, p2) => P(p1[0], p1[1], 0)[2] - P(p2[0], p2[1], 0)[2]);
            for (const [x, y] of plateStuds) stud(x, y, top, 0.25, 0.12, pal.plate, 1);
            /* ladrillos, del más lejano al más cercano */
            const order = bricks.map((b, i) => ({ b, i, cx: -N + 1 + 2 * i })).sort((p1, p2) => P(p1.cx, 0, 0)[2] - P(p2.cx, 0, 0)[2]);
            for (const { b, i, cx } of order) {
                const a = clamp01(b.v.x);
                if (a < 0.01) continue;
                const z = top + b.z.x;
                const h = bh * (1 - 0.2 * b.z.imp);
                const col = pal.bricks[i];
                /* sombra sobre la placa, más suave cuanto más alto */
                ctx.save();
                ctx.globalAlpha = (0.28 * a) / (1 + b.z.x * 0.8);
                quad([P(cx - 0.9, -0.9, top), P(cx + 1, -0.9, top), P(cx + 1, 1, top), P(cx - 0.9, 1, top)], "rgb(2,6,14)");
                ctx.restore();
                box(cx, 0, z, 1.9, 1.9, h, col, a);
                studsOn(cx, z + h, i === N - 1 ? pal.stud : col, a);
            }
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);
        return () => {
            cancelAnimationFrame(raf);
            ro.disconnect();
            window.removeEventListener("pointermove", onMove);
        };
    }, []);

    /* ---------- piezas de interfaz ---------- */
    const line = (label: string) => (
        <span className="contact-line__txt" aria-hidden="true">
            {[...label].map((ch, i) => (
                <span key={i} style={{ "--i": i } as CSSProperties}>
                    {ch === " " ? " " : ch}
                </span>
            ))}
        </span>
    );
    const arrow = (
        <svg className="contact-line__arrow" viewBox="0 0 26 26" aria-hidden="true">
            <path d="M4 13h18M15 6l7 7-7 7" />
        </svg>
    );
    const reveal = (delay = 0) => ({
        initial: { opacity: 0, y: 24 },
        whileInView: { opacity: 1, y: 0 },
        viewport: { once: true, margin: "-40px" },
        transition: { duration: 0.9, ease: EASE, delay },
    });

    const field = (k: Key, label: string, control: ReactNode, cls = "") => {
        const i = KEYS.indexOf(k);
        return (
            <motion.div className={`contact-field contact-field--${k}${cls}${showErr(k) ? " is-invalid" : ""}${valid[i] ? " is-valid" : ""}`} {...reveal(0.04 * i)}>
                <label className="contact-field__label" htmlFor={`contact-${k}`}>
                    <span>{pad(i + 1)}</span>
                    {label}
                </label>
                <div className="contact-field__control">{control}</div>
                <p className="contact-field__error" id={`contact-${k}-err`} aria-live="polite">
                    {showErr(k) && errors[k] ? c.errors[errors[k] as keyof typeof c.errors] : ""}
                </p>
            </motion.div>
        );
    };
    const aria = (k: Key) => ({
        "aria-invalid": showErr(k) || undefined,
        "aria-describedby": `contact-${k}-err`,
        onBlur: blur(k),
    });

    const words = c.title.split(" ");
    const budgetIdx = KEYS.indexOf("budget");

    return (
        <MotionConfig reducedMotion="user">
            <main className={`contact-page ${isDark ? "theme-dark" : "theme-light"}`}>
                <div className="contact-wrap">
                    {/* ---------- encabezado ---------- */}
                    <header className="contact-head">
                        <motion.p className="contact-kicker" {...reveal()}>
                            <i aria-hidden="true" />
                            {c.kicker}
                        </motion.p>
                        <h1 className="contact-title" aria-label={c.title} key={language}>
                            {words.map((w, i) => (
                                <span className="contact-title__w" key={i} aria-hidden="true">
                                    <motion.span
                                        className={i === words.length - 1 ? "is-accent" : undefined}
                                        initial={{ y: "112%" }}
                                        animate={{ y: "0%" }}
                                        transition={{ duration: 1.15, ease: EASE, delay: 0.15 + i * 0.065 }}
                                    >
                                        {w}
                                    </motion.span>
                                </span>
                            ))}
                        </h1>
                        <div className="contact-lead">
                            <motion.p className="contact-text" {...reveal(0.2)}>
                                {c.text}
                            </motion.p>
                            <motion.div className="contact-direct" {...reveal(0.28)}>
                                <span className="contact-label">{c.mailLabel}</span>
                                <a className="contact-line contact-line--mail" href={`mailto:${EMAIL}`} aria-label={EMAIL}>
                                    {line(EMAIL)}
                                </a>
                            </motion.div>
                        </div>
                    </header>

                    {/* ---------- formulario o agradecimiento ---------- */}
                    <form className="contact-form" onSubmit={onSubmit} noValidate aria-busy={status === "sending"}>
                        <AnimatePresence mode="wait" initial={false}>
                            {status !== "sent" ? (
                                <motion.div key="fields" className="contact-grid" exit={{ opacity: 0, y: -24, transition: { duration: 0.45, ease: EASE } }}>
                                    {field(
                                        "name",
                                        c.fields.name,
                                        <input id="contact-name" name="name" type="text" autoComplete="given-name" placeholder={c.placeholders.name} value={form.name} onChange={set("name")} maxLength={60} {...aria("name")} />
                                    )}
                                    {field(
                                        "lastName",
                                        c.fields.lastName,
                                        <input id="contact-lastName" name="lastName" type="text" autoComplete="family-name" placeholder={c.placeholders.lastName} value={form.lastName} onChange={set("lastName")} maxLength={80} {...aria("lastName")} />
                                    )}
                                    {field(
                                        "email",
                                        c.fields.email,
                                        <input id="contact-email" name="email" type="email" inputMode="email" autoComplete="email" placeholder={c.placeholders.email} value={form.email} onChange={set("email")} maxLength={120} {...aria("email")} />
                                    )}
                                    {field(
                                        "country",
                                        c.fields.country,
                                        <>
                                            <select id="contact-country" name="country" autoComplete="country" value={form.country} onChange={set("country")} {...aria("country")} className={form.country ? "" : "is-empty"}>
                                                <option value="" disabled>
                                                    {c.placeholders.country}
                                                </option>
                                                {countryOptions.map((o, i) => (
                                                    <option key={o.code} value={o.code} data-sep={i === FIXED_TOP - 1 || undefined}>
                                                        {o.name}
                                                    </option>
                                                ))}
                                            </select>
                                            <svg className="contact-field__caret" viewBox="0 0 12 12" aria-hidden="true">
                                                <path d="M2.5 4.5 6 8l3.5-3.5" />
                                            </svg>
                                        </>
                                    )}
                                    {field(
                                        "phone",
                                        c.fields.phone,
                                        <>
                                            <span className="contact-field__prefix" aria-hidden="true">
                                                {dial}
                                            </span>
                                            <input id="contact-phone" name="phone" type="tel" inputMode="tel" autoComplete="tel-national" placeholder={c.placeholders.phone} value={form.phone} onChange={set("phone")} maxLength={24} {...aria("phone")} />
                                        </>
                                    )}

                                    {/* presupuesto: una regla de cinco tramos, en USD o EUR según el país */}
                                    <motion.fieldset
                                        className={`contact-field contact-field--budget contact-budget${showErr("budget") ? " is-invalid" : ""}${valid[budgetIdx] ? " is-valid" : ""}`}
                                        aria-describedby="contact-budget-err contact-budget-note"
                                        {...reveal(0.04 * budgetIdx)}
                                    >
                                        <legend className="contact-field__label">
                                            <span>{pad(budgetIdx + 1)}</span>
                                            {c.fields.budget}
                                            <b className="contact-budget__cur">{currency}</b>
                                        </legend>
                                        <div className="contact-budget__scale" role="radiogroup" aria-label={c.fields.budget}>
                                            {budgetLabels.map((b, i) => (
                                                <label key={b.id} className={`contact-budget__opt${form.budget === b.id ? " is-on" : ""}`}>
                                                    <input
                                                        id={`contact-budget-${i}`}
                                                        type="radio"
                                                        name="budget"
                                                        value={b.id}
                                                        checked={form.budget === b.id}
                                                        onChange={set("budget")}
                                                        onBlur={blur("budget")}
                                                        aria-label={b.full}
                                                    />
                                                    <span className="contact-budget__v" aria-hidden="true">
                                                        {b.short}
                                                    </span>
                                                    <span className="contact-budget__c" aria-hidden="true">
                                                        {currency}
                                                    </span>
                                                </label>
                                            ))}
                                        </div>
                                        <p className="contact-budget__note" id="contact-budget-note">
                                            {fill(c.budgetNote, { currency })}
                                        </p>
                                        <p className="contact-field__error" id="contact-budget-err" aria-live="polite">
                                            {showErr("budget") ? c.errors.budget : ""}
                                        </p>
                                    </motion.fieldset>

                                    {field(
                                        "message",
                                        c.fields.message,
                                        <textarea id="contact-message" name="message" rows={4} placeholder={c.placeholders.message} value={form.message} onChange={set("message")} maxLength={2000} {...aria("message")} />
                                    )}

                                    {/* trampa para bots: invisible para personas y lectores de pantalla */}
                                    <div className="contact-hp" aria-hidden="true">
                                        <label htmlFor="contact-company">Company</label>
                                        <input id="contact-company" name="company" type="text" tabIndex={-1} autoComplete="off" value={honey} onChange={(e) => setHoney(e.target.value)} />
                                    </div>

                                    {/* aceptación obligatoria: la raya se convierte en un tilde al aceptar */}
                                    <motion.div className={`contact-consent${tried && !accepted ? " is-invalid" : ""}`} {...reveal()}>
                                        <label className="contact-consent__row" htmlFor="contact-consent">
                                            <input
                                                id="contact-consent"
                                                name="acceptedTerms"
                                                type="checkbox"
                                                required
                                                checked={accepted}
                                                onChange={(e) => setAccepted(e.target.checked)}
                                                aria-invalid={(tried && !accepted) || undefined}
                                                aria-describedby="contact-consent-err"
                                            />
                                            <svg className="contact-consent__mark" viewBox="0 0 26 26" aria-hidden="true">
                                                <path className="contact-consent__dash" d="M4 13h18" />
                                                <path className="contact-consent__tick" d="M5 13.5l5.2 5.2L21.5 7" />
                                            </svg>
                                            <span className="contact-consent__text">
                                                {c.consent.split(/(\{privacy\}|\{terms\})/).map((part, i) =>
                                                    part === "{privacy}" ? (
                                                        <Link key={i} to={LEGAL.privacy} target="_blank" rel="noopener noreferrer">
                                                            {c.privacyLink}
                                                        </Link>
                                                    ) : part === "{terms}" ? (
                                                        <Link key={i} to={LEGAL.terms} target="_blank" rel="noopener noreferrer">
                                                            {c.termsLink}
                                                        </Link>
                                                    ) : (
                                                        <span key={i}>{part}</span>
                                                    )
                                                )}
                                            </span>
                                        </label>
                                        <p className="contact-field__error" id="contact-consent-err" aria-live="polite">
                                            {tried && !accepted ? c.errors.consent : ""}
                                        </p>
                                    </motion.div>

                                    <p className="contact-privacy">{c.privacy}</p>
                                </motion.div>
                            ) : (
                                <motion.div
                                    key="sent"
                                    className="contact-sent"
                                    role="status"
                                    initial={{ opacity: 0, y: 30 }}
                                    animate={{ opacity: 1, y: 0 }}
                                    transition={{ duration: 0.9, ease: EASE }}
                                >
                                    <h2 className="contact-sent__title">{fill(c.successTitle, { name: sentName })}</h2>
                                    <p className="contact-text">{c.successText}</p>
                                    <button type="button" className="contact-line contact-line--primary" onClick={reset} aria-label={c.again}>
                                        {line(c.again)}
                                        {arrow}
                                    </button>
                                </motion.div>
                            )}
                        </AnimatePresence>

                        {/* ---------- barra de envío: el muro, el avance y el botón ---------- */}
                        <div className={`contact-bar${status === "sent" ? " is-sent" : ""}`}>
                            <canvas ref={wallRef} className="contact-wall" role="img" aria-label={c.aria} onClick={() => pokeRef.current()} />
                            <p className="contact-progress" aria-live="polite">
                                <span>{c.progress}</span>
                                <b>{fill(c.progressOf, { n: status === "sent" ? KEYS.length : done, total: KEYS.length })}</b>
                            </p>
                            {status !== "sent" && (
                                <button type="submit" className="contact-line contact-line--primary contact-line--submit" disabled={status === "sending"} aria-label={status === "sending" ? c.sending : c.submit}>
                                    {line(status === "sending" ? c.sending : c.submit)}
                                    {arrow}
                                </button>
                            )}
                            {status === "error" && (
                                <p className="contact-bar__error" role="alert">
                                    {c.errorSend}{" "}
                                    <a href={`mailto:${EMAIL}`}>{EMAIL}</a>
                                </p>
                            )}
                        </div>
                    </form>
                </div>
            </main>
        </MotionConfig>
    );
};

export default Contact;