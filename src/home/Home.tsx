import { useEffect, useMemo, useRef, useState, type CSSProperties, type PointerEvent as ReactPointerEvent, type ReactNode } from "react";
import { Link } from "react-router-dom";
import {
    UseLanguage,
    LANDING,
    LANDING_LOCALES,
    detectLocale,
    isLandingLocale,
    type LandingLocale,
    type LandingTexts,
    type TextsConfig,
} from "../contexts/LanguageContext";
import { UseTheme } from "../contexts/ThemeContext";
import "./home.css";

/* =====================================================================
   MOTOR ISOMÉTRICO 3D (canvas)
   Cámara con yaw/pitch, prismas extruidos con huecos, cilindros,
   sombras suaves, texto sobre las caras y física de resortes/gravedad.
   ===================================================================== */
type RGB = [number, number, number];
type P2 = [number, number];
type P3 = [number, number, number];

const DEG = Math.PI / 180;
const TAU = Math.PI * 2;
const clamp = (v: number, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const smooth = (t: number) => t * t * (3 - 2 * t);
const hex = (h: string): RGB => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const mix = (a: RGB, b: RGB, t: number): RGB => [lerp(a[0], b[0], t), lerp(a[1], b[1], t), lerp(a[2], b[2], t)];
const rgba = (c: RGB, a = 1) => `rgba(${c[0] | 0},${c[1] | 0},${c[2] | 0},${a})`;
const lum = (c: RGB) => (0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]) / 255;

const PAL = {
    navy: hex("#0A1421"),
    deep: hex("#060C15"),
    blue: hex("#4B92F4"),
    sky: hex("#91BEF6"),
    grey: hex("#424D58"),
    white: hex("#E7F3F7"),
    pure: [255, 255, 255] as RGB,
};
const FONT = '"Funnel Display","Geist",system-ui,sans-serif';
const MONO = '"Geist",system-ui,sans-serif';

/* ---------- física ---------- */
class Spring {
    x: number;
    v = 0;
    t: number;
    k: number;
    c: number;
    constructor(x: number, k = 120, c = 14) {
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
/* altura sobre su apoyo: con t>0 sube con resorte; con t=0 cae con gravedad y rebota */
class Drop {
    x: number;
    v = 0;
    t: number;
    imp = 0;
    g: number;
    constructor(x: number, g = 34) {
        this.x = x;
        this.t = x;
        this.g = g;
    }
    step(dt: number) {
        if (this.t > 0) {
            const a = 70 * (this.t - this.x) - 11 * this.v;
            this.v += a * dt;
            this.x += this.v * dt;
        } else {
            this.v -= this.g * dt;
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
type Body = Spring | Drop;

/* ---------- cámara ---------- */
class Cam {
    S = 60;
    ox = 0;
    oy = 0;
    cy = 1;
    sy = 0;
    cp = 1;
    sp = 0;
    set(yaw: number, pitch: number, S: number, ox: number, oy: number) {
        this.cy = Math.cos(yaw * DEG);
        this.sy = Math.sin(yaw * DEG);
        this.cp = Math.cos(pitch * DEG);
        this.sp = Math.sin(pitch * DEG);
        this.S = S;
        this.ox = ox;
        this.oy = oy;
    }
    /* [x pantalla, y pantalla, profundidad (mayor = más cerca)] */
    p(x: number, y: number, z: number): P3 {
        const xr = x * this.cy - y * this.sy;
        const yr = x * this.sy + y * this.cy;
        return [this.ox + xr * this.S, this.oy + (yr * this.sp - z * this.cp) * this.S, yr * this.cp + z * this.sp];
    }
    facing(nx: number, ny: number) {
        return (nx * this.sy + ny * this.cy) * this.cp > 2e-3;
    }
}

interface Rend {
    ctx: CanvasRenderingContext2D;
    cam: Cam;
    dpr: number;
    W: number;
    H: number;
}

/* ---------- luz y materiales ---------- */
const LW = (() => {
    const v = [-0.45, 0.7, 0.55];
    const m = Math.hypot(v[0], v[1], v[2]);
    return v.map((c) => c / m);
})();
interface Mat {
    top: RGB;
    side: RGB;
    dark: RGB;
    hi: RGB;
}
const mkMat = (top: RGB, side: RGB, dark: RGB, hi: RGB): Mat => ({ top, side, dark, hi });
const sideCol = (m: Mat, nx: number, ny: number, inner = false) => {
    let k = 0.22 + 0.92 * Math.max(0, nx * LW[0] + ny * LW[1]);
    if (inner) k *= 0.62;
    return rgba(k < 1 ? mix(m.dark, m.side, k) : mix(m.side, m.hi, clamp((k - 1) * 2.5)));
};
const tintMat = (c: RGB): Mat => mkMat(c, mix(c, PAL.navy, 0.18), mix(c, PAL.navy, 0.68), mix(c, PAL.pure, 0.35));

/* ---------- contornos (con normales hacia afuera del material) ---------- */
interface Cont {
    pts: P2[];
    nrm: P2[];
    open: boolean;
}
function contour(pts: P2[], open: boolean): Cont {
    const n = pts.length;
    let cx = 0;
    let cy = 0;
    for (const p of pts) {
        cx += p[0];
        cy += p[1];
    }
    cx /= n;
    cy /= n;
    const nrm = pts.map((p, i): P2 => {
        const q = pts[(i + 1) % n];
        let nx = q[1] - p[1];
        let ny = -(q[0] - p[0]);
        const m = Math.hypot(nx, ny) || 1;
        nx /= m;
        ny /= m;
        const s = nx * ((p[0] + q[0]) / 2 - cx) + ny * ((p[1] + q[1]) / 2 - cy);
        const out = open ? s < 0 : s > 0;
        return out ? [nx, ny] : [-nx, -ny];
    });
    return { pts, nrm, open };
}
function xf(c: Cont, tx: number, ty: number, rot = 0, sc = 1): Cont {
    const co = Math.cos(rot);
    const si = Math.sin(rot);
    return {
        open: c.open,
        pts: c.pts.map(([u, v]): P2 => [tx + (u * co - v * si) * sc, ty + (u * si + v * co) * sc]),
        nrm: c.nrm.map(([a, b]): P2 => [a * co - b * si, a * si + b * co]),
    };
}
const arcPts = (cx: number, cy: number, r: number, a0: number, a1: number, n: number): P2[] => {
    const o: P2[] = [];
    for (let i = 0; i <= n; i++) {
        const a = a0 + ((a1 - a0) * i) / n;
        o.push([cx + Math.cos(a) * r, cy + Math.sin(a) * r]);
    }
    return o;
};
const rrCache = new Map<string, Cont>();
function rr(w: number, h: number, r: number): Cont {
    const key = `${w}|${h}|${r}`;
    const hit = rrCache.get(key);
    if (hit) return hit;
    const pts: P2[] = [];
    const corners: [number, number, number][] = [
        [w / 2 - r, h / 2 - r, 0],
        [-w / 2 + r, h / 2 - r, 90],
        [-w / 2 + r, -h / 2 + r, 180],
        [w / 2 - r, -h / 2 + r, 270],
    ];
    for (const [cx, cy, a0] of corners) pts.push(...arcPts(cx, cy, r, a0 * DEG, (a0 + 90) * DEG, 5));
    const c = contour(pts, false);
    rrCache.set(key, c);
    return c;
}

/* ---------- logo DeepDev (medido del original; radio externo = 1) ---------- */
const LR = 1;
const LRH = 28 / 46;
const LRI = 27.5 / 46;
const LLEN = Math.hypot(99.5, 99) / 46;
const LS0 = Math.sqrt(LR * LR - LRI * LRI);
const LA0 = Math.atan2(LRI, -LS0);
const LB0 = Math.atan2(LRI, LS0);
const LINK: Cont[] = [
    contour([...arcPts(LLEN, 0, LR, -Math.PI / 2, Math.PI / 2, 26), ...arcPts(0, 0, LR, Math.PI / 2, Math.PI * 1.5, 26)], false),
    contour(arcPts(0, 0, LRH, 0, TAU, 40).slice(0, -1), true),
    contour(arcPts(LLEN, 0, LRH, 0, TAU, 40).slice(0, -1), true),
    contour([...arcPts(LLEN, 0, LR, LA0, TAU - LA0, 14), ...arcPts(0, 0, LR, -LB0, LB0, 14)], true),
];
const LCX = (LLEN * Math.SQRT1_2) / 2; // centro horizontal del logo respecto del vértice
function logoConts(cx: number, cy: number, sc: number, rot: number, ang2: number) {
    const co = Math.cos(rot);
    const si = Math.sin(rot);
    const mx = cx - LCX * sc * co;
    const my = cy - LCX * sc * si;
    return {
        a: LINK.map((c) => xf(c, mx, my, rot - Math.PI / 4, sc)),
        b: LINK.map((c) => xf(c, mx, my, rot + Math.PI / 4 + ang2 * DEG, sc)),
    };
}
/* SVG exacto del logo (para el selector de idioma) */
const LOGO_PATHS = (() => {
    const { a, b } = logoConts(0, 0, 1, 0, 0);
    const d = (cs: Cont[]) => cs.map((c) => "M" + c.pts.map((p) => `${p[0].toFixed(3)} ${p[1].toFixed(3)}`).join("L") + "Z").join("");
    return [d(a), d(b)];
})();

/* ---------- primitivas de dibujo ---------- */
const proj = (R: Rend, c: Cont, z: number) => c.pts.map((p) => R.cam.p(p[0], p[1], z));
function poly(ctx: CanvasRenderingContext2D, pts: (P2 | P3)[]) {
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
}
interface Quad {
    d: number;
    q: P3[];
    c: string;
}
function walls(R: Rend, c: Cont, z0: number, z1: number, m: Mat, inner: boolean, out: Quad[]) {
    const n = c.pts.length;
    for (let i = 0; i < n; i++) {
        const nn = c.nrm[i];
        if (!R.cam.facing(nn[0], nn[1])) continue;
        const a = c.pts[i];
        const b = c.pts[(i + 1) % n];
        const A = R.cam.p(a[0], a[1], z0);
        const B = R.cam.p(b[0], b[1], z0);
        out.push({ d: (A[2] + B[2]) / 2, q: [A, B, R.cam.p(b[0], b[1], z1), R.cam.p(a[0], a[1], z1)], c: sideCol(m, nn[0], nn[1], inner) });
    }
}
function fillQuads(ctx: CanvasRenderingContext2D, qs: Quad[]) {
    qs.sort((a, b) => a.d - b.d);
    ctx.lineWidth = 0.75;
    for (const Q of qs) {
        ctx.beginPath();
        poly(ctx, Q.q);
        ctx.fillStyle = Q.c;
        ctx.strokeStyle = Q.c;
        ctx.fill();
        ctx.stroke();
    }
}
interface PrismOpt {
    topFill?: string | CanvasGradient;
    rim?: string;
    alpha?: number;
}
/* prisma extruido: paredes exteriores, paredes interiores de los huecos (recortadas) y cara superior */
function prism(R: Rend, cs: Cont[], z0: number, z1: number, m: Mat, o: PrismOpt = {}) {
    const { ctx } = R;
    ctx.save();
    if (o.alpha !== undefined) ctx.globalAlpha = clamp(o.alpha);
    if (z1 - z0 > 0.003) {
        const qs: Quad[] = [];
        for (const c of cs) if (!c.open) walls(R, c, z0, z1, m, false, qs);
        fillQuads(ctx, qs);
        for (const c of cs) {
            if (!c.open) continue;
            const iq: Quad[] = [];
            walls(R, c, z0, z1, m, true, iq);
            if (!iq.length) continue;
            ctx.save();
            ctx.beginPath();
            poly(ctx, proj(R, c, z1));
            ctx.clip();
            fillQuads(ctx, iq);
            ctx.restore();
        }
    }
    ctx.beginPath();
    for (const c of cs) poly(ctx, proj(R, c, z1));
    ctx.fillStyle = o.topFill ?? rgba(m.top);
    ctx.fill("evenodd");
    if (o.rim) {
        ctx.strokeStyle = o.rim;
        ctx.lineWidth = 1;
        ctx.stroke();
    }
    ctx.restore();
}
/* los dos eslabones del logo: separados se apilan; juntos se dibujan como un solo sólido */
function logoPair(R: Rend, A: Cont[], B: Cont[], za: number, zb: number, th: number, m: Mat, topFill: string | CanvasGradient, rim?: string, alpha = 1) {
    if (zb - za > th * 0.95) {
        prism(R, A, za, za + th, m, { topFill, rim, alpha });
        prism(R, B, zb, zb + th, m, { topFill, rim, alpha });
        return;
    }
    const { ctx } = R;
    const parts: [Cont[], number][] = [
        [A, za],
        [B, zb],
    ];
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    if (th > 0.003) {
        const qs: Quad[] = [];
        for (const [cs, z0] of parts) for (const c of cs) if (!c.open) walls(R, c, z0, z0 + th, m, false, qs);
        fillQuads(ctx, qs);
        for (const [cs, z0] of parts)
            for (const c of cs) {
                if (!c.open) continue;
                const iq: Quad[] = [];
                walls(R, c, z0, z0 + th, m, true, iq);
                if (!iq.length) continue;
                ctx.save();
                ctx.beginPath();
                poly(ctx, proj(R, c, z0 + th));
                ctx.clip();
                fillQuads(ctx, iq);
                ctx.restore();
            }
    }
    for (const [cs, z0] of parts) {
        ctx.beginPath();
        for (const c of cs) poly(ctx, proj(R, c, z0 + th));
        ctx.fillStyle = topFill;
        ctx.fill("evenodd");
        if (rim) {
            ctx.strokeStyle = rim;
            ctx.lineWidth = 1;
            ctx.stroke();
        }
    }
    ctx.restore();
}
function cyl(R: Rend, x: number, y: number, z: number, r: number, h: number, m: Mat, alpha = 1) {
    const { ctx, cam } = R;
    const b = cam.p(x, y, z);
    const t = cam.p(x, y, z + h);
    const rx = r * cam.S;
    const ry = Math.max(0.01, r * cam.S * cam.sp);
    if (rx < 0.3) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha);
    if (h > 0.003) {
        const g = ctx.createLinearGradient(b[0] - rx, 0, b[0] + rx, 0);
        for (let i = 0; i <= 6; i++) {
            const u = -1 + i / 3;
            const w = Math.sqrt(Math.max(0, 1 - u * u));
            g.addColorStop(i / 6, sideCol(m, u * cam.cy + w * cam.sy, -u * cam.sy + w * cam.cy));
        }
        ctx.beginPath();
        ctx.moveTo(t[0] - rx, t[1]);
        ctx.lineTo(b[0] - rx, b[1]);
        ctx.ellipse(b[0], b[1], rx, ry, 0, Math.PI, 0, true);
        ctx.lineTo(t[0] + rx, t[1]);
        ctx.closePath();
        ctx.fillStyle = g;
        ctx.fill();
    }
    ctx.beginPath();
    ctx.ellipse(t[0], t[1], rx, ry, 0, 0, TAU);
    ctx.fillStyle = rgba(m.top);
    ctx.fill();
    ctx.restore();
}
/* sombra suave: se dibuja fuera de pantalla y solo queda su sombra desplazada */
const OFF = 30000;
function shadow(R: Rend, cs: Cont[], z: number, blur: number, alpha: number, col: RGB) {
    if (alpha < 0.01) return;
    const { ctx, dpr } = R;
    ctx.save();
    ctx.shadowColor = rgba(col, alpha);
    ctx.shadowBlur = Math.max(0, blur) * dpr;
    ctx.shadowOffsetX = OFF * dpr;
    ctx.translate(-OFF, 0);
    ctx.beginPath();
    for (const c of cs) poly(ctx, proj(R, c, z));
    ctx.fillStyle = "#000";
    ctx.fill("evenodd");
    ctx.restore();
}
/* dibuja en coordenadas del mundo sobre el plano horizontal z (texto, íconos, grillas) */
function onPlane(R: Rend, z: number, fn: (c: CanvasRenderingContext2D) => void) {
    const { ctx, cam, dpr } = R;
    const S = cam.S * dpr;
    ctx.save();
    ctx.setTransform(S * cam.cy, S * cam.sy * cam.sp, -S * cam.sy, S * cam.cy * cam.sp, dpr * cam.ox, dpr * (cam.oy - z * cam.S * cam.cp));
    fn(ctx);
    ctx.restore();
}
function planeText(c: CanvasRenderingContext2D, str: string, x: number, y: number, size: number, font: string, align: CanvasTextAlign = "left") {
    c.save();
    c.translate(x, y);
    const k = size / 100;
    c.scale(k, k);
    c.font = font.replace("{s}", "100px");
    c.textAlign = align;
    c.textBaseline = "alphabetic";
    c.fillText(str, 0, 0);
    c.restore();
}
function rrPath(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
    c.beginPath();
    c.moveTo(x + r, y);
    c.arcTo(x + w, y, x + w, y + h, r);
    c.arcTo(x + w, y + h, x, y + h, r);
    c.arcTo(x, y + h, x, y, r);
    c.arcTo(x, y, x + w, y, r);
    c.closePath();
}
function flatLogo(c: CanvasRenderingContext2D, cx: number, cy: number, sc: number, fill: string) {
    const { a, b } = logoConts(cx, cy, sc, 0, 0);
    c.fillStyle = fill;
    for (const cs of [a, b]) {
        c.beginPath();
        for (const k of cs) poly(c, k.pts);
        c.fill("evenodd");
    }
}
function groundGrid(R: Rend, z: number, col: RGB, alpha: number, ext = 8) {
    if (alpha < 0.01) return;
    onPlane(R, z, (c) => {
        c.lineWidth = 0.012;
        for (let i = -ext; i <= ext; i++) {
            c.strokeStyle = rgba(col, alpha * (1 - Math.abs(i) / (ext + 1)));
            c.beginPath();
            c.moveTo(i, -ext);
            c.lineTo(i, ext);
            c.moveTo(-ext, i);
            c.lineTo(ext, i);
            c.stroke();
        }
    });
}
function glow(R: Rend, z: number, col: RGB, alpha: number, r: number) {
    if (alpha < 0.01) return;
    onPlane(R, z, (c) => {
        const g = c.createRadialGradient(0, 0, 0, 0, 0, r);
        g.addColorStop(0, rgba(col, alpha));
        g.addColorStop(1, rgba(col, 0));
        c.fillStyle = g;
        c.beginPath();
        c.arc(0, 0, r, 0, TAU);
        c.fill();
    });
}
interface Item {
    l: number;
    d: number;
    f: () => void;
}
const run = (q: Item[]) => {
    q.sort((a, b) => a.l - b.l || a.d - b.d);
    for (const it of q) it.f();
};

/* =====================================================================
   ESCENAS
   ===================================================================== */
interface Area {
    x: number;
    y: number;
    w: number;
    h: number;
}
interface Env {
    t: number;
    mx: number;
    my: number;
    rm: boolean;
    light: boolean;
    /* zona libre que el layout le deja a la escena (medida del DOM, en px del canvas) */
    area: Area;
    /* medio ancho máximo permitido para no pisar el texto de los pasos */
    limit: number;
    /* huecos del layout donde va cada bloque chico (sección de números) */
    slots?: Area[];
}
interface Scene {
    bodies: Body[];
    targets: (p: number, t: number, rm: boolean) => void;
    draw: (R: Rend, env: Env) => void;
    poke?: () => void;
    anchors?: P2[];
}
const BLUE_SIDE = mkMat(PAL.white, PAL.blue, PAL.navy, PAL.sky);
const NAVY_M = mkMat(hex("#12223A"), hex("#0F1D31"), hex("#03070D"), hex("#2B4670"));
const WHITE_M = mkMat(PAL.pure, hex("#CFE2FB"), hex("#3A6FC4"), PAL.pure);
const SH_DARK: RGB = [1, 4, 10];

function topGradient(R: Rend, light: boolean, t: number, rm: boolean, span: number) {
    const { ctx, cam } = R;
    const g = ctx.createLinearGradient(cam.ox - span, cam.oy - span * 0.75, cam.ox + span, cam.oy + span * 0.75);
    const sh = rm ? 0.5 : ((t * 0.11) % 1.5) - 0.25;
    const st = light ? ["#0A1421", "#13243B", "#2C4A72", "#13243B", "#0A1421"] : ["#D5E6F8", "#E7F3F7", "#FFFFFF", "#E7F3F7", "#C4DBF5"];
    g.addColorStop(0, st[0]);
    g.addColorStop(clamp(sh - 0.18), st[1]);
    g.addColorStop(clamp(sh), st[2]);
    g.addColorStop(clamp(sh + 0.18), st[3]);
    g.addColorStop(1, st[4]);
    return g;
}

/* ---------- 1. HERO: logo que se dibuja, se extruye y flota ---------- */
function heroScene(): Scene {
    const yaw = new Spring(0, 26, 9);
    const pitch = new Spring(90, 26, 9);
    const thick = new Spring(0, 90, 9);
    const lift = new Spring(0, 70, 10);
    const ang = new Spring(0, 90, 8);
    let intro = false;
    let kicked = false;
    return {
        bodies: [yaw, pitch, thick, lift, ang],
        targets(p, t, rm) {
            if (rm || t > 1.5) intro = true;
            if (!intro) {
                yaw.t = 0;
                pitch.t = 90;
                thick.t = 0;
                lift.t = 0;
                ang.t = 0;
                return;
            }
            if (!kicked && !rm && t > 2.3) {
                kicked = true;
                ang.v += 95;
            }
            const q = clamp(p);
            yaw.t = 16 + q * 30;
            pitch.t = 46 - q * 14;
            thick.t = 0.52;
            lift.t = q * 1.6;
            ang.t = q * 26;
        },
        poke() {
            ang.v += 120;
            lift.v += 4;
        },
        draw(R, env) {
            const { ctx } = R;
            const A = env.area;
            const S = Math.max(14, Math.min(A.h / 5.6, A.w / 6.2));
            const wc = 1 - clamp((pitch.x - 46) / 44);
            R.cam.set(yaw.x + env.mx * 11 * wc, clamp(pitch.x - env.my * 6 * wc, 8, 90), S, A.x + A.w / 2, A.y + A.h / 2 + 0.25 * S);
            const { t, rm, light } = env;
            const drawK = rm ? 1 : clamp(t / 1.25);
            const fillK = rm ? 1 : clamp((t - 0.95) / 0.5);
            const bob = rm ? 0 : Math.sin(t * 1.25) * 0.11 * wc;
            const G = -1.7;
            groundGrid(R, G, light ? PAL.navy : PAL.sky, 0.1 * wc);
            glow(R, G, PAL.blue, (light ? 0.16 : 0.28) * wc, 5);
            const th = Math.max(0.0001, thick.x);
            const { a, b } = logoConts(0, 0, 1, 0, ang.x);
            const za = bob;
            const zb = bob + lift.x;
            const shc = light ? PAL.navy : SH_DARK;
            for (const [cs, z, k] of [
                [a, za, 0.22],
                [b, zb, 0.26],
            ] as [Cont[], number, number][])
                shadow(R, cs, G, (z - G) * S * k, (light ? 0.22 : 0.55) * wc * fillK, shc);
            if (lift.x > th * 0.5) shadow(R, b, za + th, (zb - za - th) * S * 0.3 + 4, 0.4 * clamp(lift.x / 0.6) / (1 + (zb - za) * 0.6), shc);
            if (drawK < 1 || fillK < 1) {
                ctx.save();
                ctx.strokeStyle = rgba(light ? PAL.blue : PAL.sky, 1 - fillK * 0.6);
                ctx.lineWidth = 1.5;
                for (const cs of [a, b])
                    for (const c of cs) {
                        const P = proj(R, c, 0);
                        let L = 0;
                        for (let i = 0; i < P.length; i++) {
                            const q = P[(i + 1) % P.length];
                            L += Math.hypot(q[0] - P[i][0], q[1] - P[i][1]);
                        }
                        ctx.setLineDash([L * drawK, L]);
                        ctx.beginPath();
                        poly(ctx, P);
                        ctx.stroke();
                    }
                ctx.restore();
            }
            if (fillK > 0) {
                const rim = light ? "rgba(75,146,244,.45)" : `rgba(255,255,255,${0.5 * wc})`;
                logoPair(R, a, b, za, zb, th, BLUE_SIDE, topGradient(R, light, t, rm, S * 4), rim, fillK);
            }
        },
    };
}

/* ---------- 2. IDENTIDAD: se arma un sistema de marca ---------- */
const TILE_COLS: RGB[] = [PAL.navy, PAL.blue, PAL.sky, PAL.grey, PAL.white];
const TILE_HEX = ["#0A1421", "#4B92F4", "#91BEF6", "#424D58", "#E7F3F7"];
function identityScene(): Scene {
    const ring = new Spring(1, 60, 14);
    const lx = new Spring(0, 90, 13);
    const ly = new Spring(0, 90, 13);
    const lz = new Drop(1.3, 30);
    const tiles = TILE_COLS.map((_c, i) => ({
        x: new Spring(-2.4 + i * 1.2, 110, 14),
        y: new Spring(1.35, 110, 14),
        s: new Spring(0.92, 110, 14),
        z: new Drop(7),
        v: new Spring(0, 120, 20),
    }));
    const typeH = new Spring(0, 140, 11);
    const typeV = new Spring(0, 120, 20);
    const grid = new Spring(0, 40, 12);
    const card = { z: new Drop(7), v: new Spring(0, 120, 20) };
    const phone = { z: new Drop(7), v: new Spring(0, 120, 20) };
    return {
        bodies: [ring, lx, ly, lz, typeH, typeV, grid, card.z, card.v, phone.z, phone.v, ...tiles.flatMap((T) => [T.x, T.y, T.s, T.z, T.v])],
        targets(p) {
            ring.t = p < 0.25 ? 1 : 0;
            const landed = p >= 0.27;
            lz.t = landed ? 0 : 1.3;
            lx.t = landed ? 0.85 : 0;
            ly.t = landed ? -1.15 : 0;
            tiles.forEach((T, i) => {
                const on = p > 0.28 + i * 0.025;
                const sys = p > 0.5;
                T.v.t = on ? 1 : 0;
                T.z.t = on ? 0 : 7;
                T.x.t = sys ? -2.62 : -2.4 + i * 1.2;
                T.y.t = sys ? -1.72 + i * 0.86 : 1.35;
                T.s.t = sys ? 0.74 : 0.92;
            });
            typeH.t = p > 0.33 ? 0.26 : 0;
            typeV.t = p > 0.32 ? 1 : 0;
            grid.t = p > 0.52 ? 1 : 0;
            card.v.t = p > 0.74 ? 1 : 0;
            card.z.t = p > 0.76 ? 0 : 7;
            phone.v.t = p > 0.78 ? 1 : 0;
            phone.z.t = p > 0.8 ? 0 : 7;
        },
        poke() {
            if (lz.t > 0) lz.v += 5;
            else {
                lz.v = 7;
                phone.z.v = phone.z.x < 0.05 ? 6 : phone.z.v;
            }
        },
        draw(R, env) {
            const { W } = R;
            const A = env.area;
            const S = Math.max(16, Math.min(A.h / 5.9, A.w / 7.8, env.limit / 3.9));
            R.cam.set(24 + env.mx * 9, 44 - env.my * 5, S, W * 0.5, A.y + A.h / 2 + 0.6 * S);
            const { light, t } = env;
            const top = 0.35;
            const plateM = light ? mkMat(PAL.pure, mix(PAL.sky, PAL.white, 0.45), mix(PAL.sky, PAL.navy, 0.35), PAL.pure) : mkMat(hex("#14243A"), hex("#1B3150"), PAL.deep, hex("#2A4468"));
            const inv = light ? NAVY_M : WHITE_M; // piezas que contrastan con la placa
            const invTxt = light ? "#E7F3F7" : "#0A1421";
            const shc = light ? PAL.navy : SH_DARK;
            const shA = light ? 0.2 : 0.5;
            const Q: Item[] = [];
            const P = rr(6.4, 4.6, 0.4);

            groundGrid(R, 0, light ? PAL.navy : PAL.sky, 0.07);
            shadow(R, [xf(P, 0.12, 0.12)], 0, S * 0.45, shA * 1.1, shc);
            Q.push({ l: 0, d: 0, f: () => prism(R, [P], 0, top, plateM) });

            if (ring.x > 0.01)
                Q.push({
                    l: 0.5,
                    d: 0,
                    f: () =>
                        onPlane(R, top, (c) => {
                            c.lineWidth = 0.025;
                            for (let k = 0; k < 3; k++) {
                                const ph = (t * 0.45 + k / 3) % 1;
                                c.strokeStyle = rgba(PAL.blue, (1 - ph) * 0.7 * clamp(ring.x));
                                c.beginPath();
                                c.arc(0, 0, 0.6 + ph * 2, 0, TAU);
                                c.stroke();
                            }
                        }),
                });
            if (grid.x > 0.01)
                Q.push({
                    l: 0.5,
                    d: 0,
                    f: () =>
                        onPlane(R, top, (c) => {
                            const k = clamp(grid.x);
                            c.strokeStyle = rgba(PAL.blue, 0.55);
                            c.lineWidth = 0.014;
                            c.setLineDash([0.08, 0.07]);
                            for (let i = 0; i < 9; i++) {
                                const x = -2.8 + i * 0.7;
                                c.beginPath();
                                c.moveTo(x, -2.05);
                                c.lineTo(x, -2.05 + 4.1 * k);
                                c.stroke();
                            }
                            c.setLineDash([]);
                            c.fillStyle = rgba(PAL.blue, 0.9 * k);
                            planeText(c, "GRID · 8PT", -2.8, -2.12, 0.13, `500 {s} ${MONO}`);
                        }),
                });

            /* paleta */
            tiles.forEach((T, i) => {
                const v = clamp(T.v.x);
                if (v < 0.01) return;
                const s = T.s.x;
                const x = T.x.x;
                const y = T.y.x;
                const z = top + T.z.x;
                const h = 0.22 * (1 - 0.2 * T.z.imp);
                const col = TILE_COLS[i];
                const rot = T.z.x * 0.25;
                const cont = xf(rr(1, 1, 0.16), x, y, rot, s);
                Q.push({ l: 0.6, d: 0, f: () => shadow(R, [xf(rr(1, 1, 0.16), x + 0.06, y + 0.06, rot, s)], top, (z - top) * S * 0.35 + S * 0.06, (shA * v) / (1 + (z - top) * 0.5), shc) });
                Q.push({
                    l: z > top + 0.3 ? 2 : 1,
                    d: R.cam.p(x, y, z)[2],
                    f: () => {
                        prism(R, [cont], z, z + h, tintMat(col), { alpha: v });
                        onPlane(R, z + h, (c) => {
                            c.globalAlpha = v;
                            c.translate(x, y);
                            c.rotate(rot);
                            c.fillStyle = lum(col) > 0.5 ? "rgba(10,20,33,.8)" : "rgba(231,243,247,.88)";
                            planeText(c, TILE_HEX[i], -0.37 * s, 0.36 * s, 0.13 * s, `500 {s} ${MONO}`);
                        });
                    },
                });
            });

            /* tipografía */
            const tv = clamp(typeV.x);
            if (tv > 0.01) {
                const h = Math.max(0.002, typeH.x);
                const x = -1.0;
                const y = -1.1;
                const c0 = xf(rr(2, 1.3, 0.16), x, y);
                Q.push({ l: 0.6, d: 0, f: () => shadow(R, [xf(rr(2, 1.3, 0.16), x + 0.05, y + 0.05)], top, S * 0.08, shA * tv, shc) });
                Q.push({
                    l: 1,
                    d: R.cam.p(x, y, top)[2],
                    f: () => {
                        prism(R, [c0], top, top + h, inv, { alpha: tv });
                        onPlane(R, top + h, (c) => {
                            c.globalAlpha = tv;
                            c.fillStyle = invTxt;
                            planeText(c, "Aa", x - 0.82, y + 0.22, 0.8, `600 {s} ${FONT}`);
                            c.fillStyle = rgba(PAL.blue, 1);
                            planeText(c, "NEUE MONTREAL", x - 0.8, y + 0.5, 0.11, `500 {s} ${MONO}`);
                            planeText(c, "500 / 400", x + 0.82, y + 0.5, 0.11, `500 {s} ${MONO}`, "right");
                        });
                    },
                });
            }

            /* logo */
            {
                const z = top + lz.x + (lz.t > 0 && !env.rm ? Math.sin(t * 1.6) * 0.12 : 0);
                const { a, b } = logoConts(lx.x, ly.x, 0.3, 0, 0);
                const th = 0.14 * (1 - 0.25 * lz.imp);
                const hh = z - top;
                Q.push({
                    l: 0.6,
                    d: 0,
                    f: () => {
                        shadow(R, a, top, hh * S * 0.4 + S * 0.05, (shA * 0.9) / (1 + hh * 0.8), shc);
                        shadow(R, b, top, hh * S * 0.4 + S * 0.05, (shA * 0.9) / (1 + hh * 0.8), shc);
                    },
                });
                Q.push({ l: hh > 0.3 ? 2 : 1, d: R.cam.p(lx.x, ly.x, z)[2], f: () => logoPair(R, a, b, z, z, th, BLUE_SIDE, topGradient(R, light, t, env.rm, S * 1.2)) });
            }

            /* tarjeta */
            const cv = clamp(card.v.x);
            if (cv > 0.01) {
                const x = -0.6;
                const y = 1.2;
                const rz = 8 * DEG + card.z.x * 0.3;
                const z = top + card.z.x;
                const c1 = xf(rr(1.7, 1, 0.07), x, y, rz);
                Q.push({ l: 0.6, d: 0, f: () => shadow(R, [xf(rr(1.7, 1, 0.07), x + 0.05, y + 0.05, rz)], top, (z - top) * S * 0.35 + S * 0.05, (shA * cv) / (1 + (z - top) * 0.5), shc) });
                Q.push({
                    l: z > top + 0.3 ? 2 : 1,
                    d: R.cam.p(x, y, z)[2],
                    f: () => {
                        prism(R, [c1], z, z + 0.05, inv, { alpha: cv });
                        onPlane(R, z + 0.05, (c) => {
                            c.globalAlpha = cv;
                            c.translate(x, y);
                            c.rotate(rz);
                            flatLogo(c, -0.56, 0, 0.12, invTxt);
                            c.fillStyle = invTxt;
                            planeText(c, "Deep", -0.24, 0.07, 0.22, `500 {s} ${FONT}`);
                            c.fillStyle = "#4B92F4";
                            planeText(c, "Dev", 0.27, 0.07, 0.22, `500 {s} ${FONT}`);
                            c.fillRect(-0.24, 0.2, 0.42, 0.022);
                        });
                    },
                });
            }

            /* celular */
            const pv = clamp(phone.v.x);
            if (pv > 0.01) {
                const x = 2.15;
                const y = 0.7;
                const rz = -6 * DEG + phone.z.x * 0.25;
                const z = top + phone.z.x;
                const h = 0.16 * (1 - 0.2 * phone.z.imp);
                const c1 = xf(rr(1.3, 2.4, 0.2), x, y, rz);
                Q.push({ l: 0.6, d: 0, f: () => shadow(R, [xf(rr(1.3, 2.4, 0.2), x + 0.06, y + 0.06, rz)], top, (z - top) * S * 0.35 + S * 0.06, (shA * pv) / (1 + (z - top) * 0.5), shc) });
                Q.push({
                    l: z > top + 0.3 ? 2 : 1,
                    d: R.cam.p(x, y, z)[2],
                    f: () => {
                        prism(R, [c1], z, z + h, NAVY_M, { alpha: pv });
                        onPlane(R, z + h, (c) => {
                            c.globalAlpha = pv;
                            c.translate(x, y);
                            c.rotate(rz);
                            rrPath(c, -0.57, -1.12, 1.14, 2.24, 0.14);
                            c.fillStyle = "#E7F3F7";
                            c.fill();
                            c.save();
                            c.clip();
                            c.fillStyle = "#4B92F4";
                            c.fillRect(-0.6, -1.15, 1.2, 0.5);
                            c.restore();
                            flatLogo(c, -0.33, -0.9, 0.06, "#FFFFFF");
                            c.fillStyle = "#FFFFFF";
                            planeText(c, "DeepDev", -0.2, -0.85, 0.13, `500 {s} ${FONT}`);
                            c.fillStyle = "#0A1421";
                            planeText(c, "Hola.", -0.45, -0.38, 0.2, `600 {s} ${FONT}`);
                            for (let k = 0; k < 3; k++) {
                                rrPath(c, -0.45, -0.22 + k * 0.36, 0.9, 0.28, 0.06);
                                c.fillStyle = k === 0 ? "#91BEF6" : "rgba(66,77,88,.18)";
                                c.fill();
                            }
                            rrPath(c, -0.45, 0.82, 0.9, 0.18, 0.09);
                            c.fillStyle = "#0A1421";
                            c.fill();
                        });
                    },
                });
            }
            run(Q);
        },
    };
}

/* ---------- 3. POR QUÉ: cuatro módulos que se unen, se abren y crecen ---------- */
const C4: P2[] = [
    [-1, -1],
    [1, -1],
    [-1, 1],
    [1, 1],
];
function iconOn(c: CanvasRenderingContext2D, i: number, col: string) {
    c.strokeStyle = col;
    c.fillStyle = col;
    c.lineWidth = 0.05;
    c.lineCap = "round";
    if (i === 0) {
        for (const r of [0.5, 0.32, 0.14]) {
            c.beginPath();
            c.arc(0, 0, r, 0, TAU);
            c.stroke();
        }
    } else if (i === 1) {
        c.beginPath();
        c.moveTo(-0.5, 0.35);
        c.bezierCurveTo(-0.2, -0.65, 0.2, 0.65, 0.5, -0.35);
        c.stroke();
        c.lineWidth = 0.025;
        c.beginPath();
        c.moveTo(-0.5, 0.35);
        c.lineTo(-0.2, -0.65);
        c.moveTo(0.5, -0.35);
        c.lineTo(0.2, 0.65);
        c.stroke();
        for (const [x, y] of [
            [-0.2, -0.65],
            [0.2, 0.65],
        ])
            c.fillRect(x - 0.05, y - 0.05, 0.1, 0.1);
    } else if (i === 2) {
        planeText(c, "</>", 0, 0.18, 0.56, `500 {s} ${MONO}`, "center");
    } else {
        for (const s of [0, Math.PI]) {
            c.beginPath();
            c.arc(0, 0, 0.4, s + 0.35, s + Math.PI - 0.35);
            c.stroke();
            const a = s + Math.PI - 0.35;
            const ax = Math.cos(a) * 0.4;
            const ay = Math.sin(a) * 0.4;
            c.beginPath();
            c.moveTo(ax, ay);
            c.lineTo(ax + Math.cos(a - 1.1) * 0.16, ay + Math.sin(a - 1.1) * 0.16);
            c.moveTo(ax, ay);
            c.lineTo(ax + Math.cos(a + 0.5) * 0.16, ay + Math.sin(a + 0.5) * 0.16);
            c.stroke();
        }
    }
}
function powerScene(): Scene {
    const mods = C4.map(([x, y]) => ({ x, y, ox: new Spring(x * 7, 70, 12), oy: new Spring(y * 7, 70, 12), z: new Drop(4), v: new Spring(0, 120, 20) }));
    const gap = new Spring(0, 120, 12);
    const l2 = C4.map(() => ({ z: new Drop(6), v: new Spring(0, 120, 20) }));
    const l3 = { z: new Drop(8), v: new Spring(0, 120, 20) };
    const sat = new Spring(0, 60, 14);
    const KIND = [WHITE_M, NAVY_M, NAVY_M, WHITE_M];
    return {
        bodies: [gap, sat, l3.z, l3.v, ...mods.flatMap((m) => [m.ox, m.oy, m.z, m.v]), ...l2.flatMap((m) => [m.z, m.v])],
        targets(p) {
            mods.forEach((m, i) => {
                const on = p > -0.2 + i * 0.03;
                m.v.t = on ? 1 : 0;
                m.ox.t = on ? 0 : m.x * 7;
                m.oy.t = on ? 0 : m.y * 7;
                m.z.t = on ? 0 : 4;
            });
            gap.t = p > 0.27 && p < 0.5 ? 0.42 : 0;
            l2.forEach((m, i) => {
                const on = p > 0.52 + i * 0.03;
                m.v.t = on ? 1 : 0;
                m.z.t = on ? 0 : 6;
            });
            l3.v.t = p > 0.62 ? 1 : 0;
            l3.z.t = p > 0.63 ? 0 : 8;
            sat.t = p > 0.76 ? 1 : 0;
        },
        poke() {
            if (l3.z.x < 0.05 && l3.v.t > 0) l3.z.v = 8;
            else gap.v += 3;
        },
        draw(R, env) {
            const { W } = R;
            const A = env.area;
            const S = Math.max(16, Math.min(A.h / 5.3, A.w / 7.3, env.limit / 3.65));
            R.cam.set(32 + env.mx * 10, 38 - env.my * 5, S, W * 0.5, A.y + A.h / 2 + 0.58 * S);
            const { t } = env;
            const top = 0.3;
            const shc = PAL.navy;
            const Q: Item[] = [];
            const P = rr(4.8, 4.8, 0.35);
            groundGrid(R, 0, PAL.navy, 0.12);
            shadow(R, [xf(P, 0.15, 0.15)], 0, S * 0.5, 0.35, shc);
            Q.push({ l: 0, d: 0, f: () => prism(R, [P], 0, top, NAVY_M) });

            mods.forEach((m, i) => {
                const v = clamp(m.v.x);
                if (v < 0.01) return;
                const cx = m.x + m.ox.x;
                const cy = m.y + m.oy.x;
                const z = top + m.z.x;
                const cont = xf(rr(1.86, 1.86, 0.12), cx, cy);
                const g = gap.x;
                Q.push({ l: 0.6, d: 0, f: () => shadow(R, [xf(rr(1.86, 1.86, 0.12), cx + 0.08, cy + 0.08)], top, (z - top) * S * 0.3 + S * 0.08, (0.3 * v) / (1 + (z - top) * 0.5), shc) });
                Q.push({
                    l: 1,
                    d: R.cam.p(cx, cy, z + 0.5)[2],
                    f: () => {
                        for (let k = 0; k < 3; k++) {
                            const zs = z + k * (1 / 3 + g);
                            prism(R, [cont], zs, zs + 1 / 3, KIND[i], { alpha: v });
                            const zt = zs + 1 / 3;
                            if (k < 2 && g > 0.02)
                                onPlane(R, zt, (c) => {
                                    c.globalAlpha = v * clamp(g / 0.3);
                                    c.translate(cx, cy);
                                    c.strokeStyle = "#4B92F4";
                                    c.fillStyle = "#4B92F4";
                                    c.lineWidth = 0.03;
                                    const off = (i + k) % 3;
                                    for (let n = 0; n < 3; n++) {
                                        const yy = -0.55 + n * 0.55;
                                        c.beginPath();
                                        c.moveTo(-0.7, yy);
                                        c.lineTo(-0.15 + off * 0.1, yy);
                                        c.lineTo(0.1 + off * 0.1, yy + 0.25);
                                        c.lineTo(0.7, yy + 0.25);
                                        c.stroke();
                                        c.beginPath();
                                        c.arc(0.7, yy + 0.25, 0.05, 0, TAU);
                                        c.fill();
                                    }
                                });
                            if (k === 2)
                                onPlane(R, zt, (c) => {
                                    c.globalAlpha = v;
                                    c.translate(cx, cy);
                                    iconOn(c, i, KIND[i] === WHITE_M ? "#0A1421" : "#91BEF6");
                                });
                        }
                    },
                });
            });

            const base2 = top + 1;
            l2.forEach((m, i) => {
                const v = clamp(m.v.x);
                if (v < 0.01) return;
                const [cx, cy] = C4[i];
                const z = base2 + m.z.x;
                const cont = xf(rr(1.4, 1.4, 0.12), cx, cy);
                const mat = KIND[i] === WHITE_M ? NAVY_M : WHITE_M;
                Q.push({ l: 1.6, d: 0, f: () => shadow(R, [xf(rr(1.4, 1.4, 0.12), cx + 0.06, cy + 0.06)], base2, (z - base2) * S * 0.3 + S * 0.06, (0.3 * v) / (1 + (z - base2) * 0.5), shc) });
                Q.push({ l: 2, d: R.cam.p(cx, cy, z)[2], f: () => prism(R, [cont], z, z + 0.8, mat, { alpha: v }) });
            });

            const v3 = clamp(l3.v.x);
            if (v3 > 0.01) {
                const base3 = base2 + 0.8;
                const z = base3 + l3.z.x;
                const sq = 1 - 0.2 * l3.z.imp;
                const cont = xf(rr(2.2, 2.2, 0.14), 0, 0, l3.z.x * 0.3);
                Q.push({ l: 2.6, d: 0, f: () => shadow(R, [xf(rr(2.2, 2.2, 0.14), 0.06, 0.06, l3.z.x * 0.3)], base3, (z - base3) * S * 0.3 + S * 0.06, (0.32 * v3) / (1 + (z - base3) * 0.5), shc) });
                Q.push({
                    l: 3,
                    d: 0,
                    f: () => {
                        const h = 0.6 * sq;
                        prism(R, [cont], z, z + h, WHITE_M, { alpha: v3 });
                        const rot = l3.z.x * 0.3;
                        const studs = C4.map(([sx, sy]): P2 => [(sx * 0.55) * Math.cos(rot) - sy * 0.55 * Math.sin(rot), sx * 0.55 * Math.sin(rot) + sy * 0.55 * Math.cos(rot)]);
                        studs.sort((p1, p2) => R.cam.p(p1[0], p1[1], 0)[2] - R.cam.p(p2[0], p2[1], 0)[2]);
                        for (const [sx, sy] of studs) cyl(R, sx, sy, z + h, 0.3, 0.16, mkMat(PAL.blue, PAL.blue, hex("#1E4FA8"), PAL.sky), v3);
                    },
                });
            }

            const sv = clamp(sat.x);
            if (sv > 0.01) {
                const zc = top + 1.1;
                const dc = R.cam.p(0, 0, zc)[2];
                Q.push({
                    l: 0.9,
                    d: 0,
                    f: () =>
                        onPlane(R, zc, (c) => {
                            c.globalAlpha = 0.45 * sv;
                            c.strokeStyle = "#0A1421";
                            c.lineWidth = 0.02;
                            c.setLineDash([0.12, 0.1]);
                            c.beginPath();
                            c.arc(0, 0, 3.4, 0, TAU);
                            c.stroke();
                        }),
                });
                for (let i = 0; i < 10; i++) {
                    const a = (env.rm ? 0 : t * 0.55) + (i * TAU) / 10;
                    const x = Math.cos(a) * 3.4;
                    const y = Math.sin(a) * 3.4;
                    const z = zc - 0.15 + Math.sin(a * 2 + i) * 0.3;
                    const d = R.cam.p(x, y, z)[2];
                    Q.push({ l: d < dc ? 0.95 : 8, d, f: () => prism(R, [xf(rr(0.3, 0.3, 0.05), x, y, a)], z, z + 0.3, i % 3 === 0 ? NAVY_M : WHITE_M, { alpha: sv }) });
                }
            }
            run(Q);
        },
    };
}

/* =====================================================================
   BLOQUES DE ENCASTRE (ladrillos con studs, columnas, capas, monedas)
   ===================================================================== */
const BLUE_M = mkMat(PAL.blue, hex("#3F82E6"), hex("#17408C"), PAL.sky);
const SKY_M = mkMat(hex("#B9D6FA"), PAL.sky, hex("#3A6FC4"), PAL.pure);
const SLATE_M = mkMat(hex("#1E3354"), hex("#1A2D4B"), hex("#070E1A"), hex("#3A5A8C"));

/* ladrillo nx×ny: los studs se dibujan con el ladrillo, ordenados por profundidad */
function brick(R: Rend, cx: number, cy: number, z: number, w: number, d: number, h: number, m: Mat, sm: Mat, nx: number, ny: number, rot = 0, alpha = 1) {
    prism(R, [xf(rr(w, d, 0.1), cx, cy, rot)], z, z + h, m, { alpha });
    if (!nx || !ny) return;
    const ux = w / nx;
    const uy = d / ny;
    const c = Math.cos(rot);
    const sn = Math.sin(rot);
    const st: P2[] = [];
    for (let i = 0; i < nx; i++)
        for (let j = 0; j < ny; j++) {
            const a = -w / 2 + ux * (i + 0.5);
            const b = -d / 2 + uy * (j + 0.5);
            st.push([cx + a * c - b * sn, cy + a * sn + b * c]);
        }
    st.sort((p1, p2) => R.cam.p(p1[0], p1[1], 0)[2] - R.cam.p(p2[0], p2[1], 0)[2]);
    for (const [x, y] of st) cyl(R, x, y, z + h, 0.29 * Math.min(ux, uy), 0.15, sm, alpha);
}

/* ---------- MANIFIESTO: un muro que se arma ladrillo a ladrillo mientras se lee ---------- */
function manifestoScene(): Scene {
    const MAXN = 8;
    const mk = (h: number) => ({ z: new Drop(h), v: new Spring(0, 120, 20) });
    const l1 = Array.from({ length: MAXN }, () => mk(8));
    const l2 = Array.from({ length: MAXN - 1 }, () => mk(8));
    const key = mk(9);
    let n = MAXN;
    let hop = 0;
    return {
        bodies: [key.z, key.v, ...l1.flatMap((b) => [b.z, b.v]), ...l2.flatMap((b) => [b.z, b.v])],
        targets(p, t) {
            const pc = clamp(p);
            l1.forEach((b, i) => {
                const on = i < n && pc > 0.03 + (i / n) * 0.45;
                b.v.t = on ? 1 : 0;
                b.z.t = on ? 0 : 8;
            });
            l2.forEach((b, i) => {
                const on = i < n - 1 && pc > 0.5 + (i / (n - 1)) * 0.3;
                b.v.t = on ? 1 : 0;
                b.z.t = on ? 0 : 8;
            });
            const on = pc > 0.86;
            key.v.t = on ? 1 : 0;
            key.z.t = on ? 0 : 9;
            /* sola: con el muro completo, la pieza azul da un saltito cada tanto */
            const k = Math.floor(t / 3.4);
            if (on && k !== hop && key.z.x < 0.01 && Math.abs(key.z.v) < 0.01) {
                hop = k;
                key.z.v = 5.5;
            }
        },
        poke() {
            l1.forEach((b, i) => {
                if (b.z.t === 0 && b.z.x < 0.05) b.z.v = 3 + (i % 3);
            });
            l2.forEach((b, i) => {
                if (b.z.t === 0 && b.z.x < 0.05) b.z.v = 4 + (i % 2) * 2;
            });
            if (key.z.t === 0 && key.z.x < 0.05) key.z.v = 8;
        },
        draw(R, env) {
            const { W } = R;
            const A = env.area;
            const { light } = env;
            n = W < 560 ? 4 : W < 1000 ? 6 : MAXN;
            const pw = 2 * n + 0.7;
            const pd = 2.7;
            const yaw = 9 + env.mx * 4;
            const pitch = 36 - env.my * 3;
            const top = 0.25;
            const bh = 0.75;
            /* encuadre: se proyecta la caja completa (placa + tres hileras) y se escala para que entre entera en el hueco */
            R.cam.set(yaw, pitch, 1, 0, 0);
            let x0 = Infinity;
            let x1 = -Infinity;
            let y0 = Infinity;
            let y1 = -Infinity;
            for (const bx of [-pw / 2, pw / 2])
                for (const by of [-pd / 2, pd / 2])
                    for (const bz of [0, top + bh * 3 + 0.2]) {
                        const q = R.cam.p(bx, by, bz);
                        x0 = Math.min(x0, q[0]);
                        x1 = Math.max(x1, q[0]);
                        y0 = Math.min(y0, q[1]);
                        y1 = Math.max(y1, q[1]);
                    }
            const S = Math.max(12, Math.min((W * 0.92) / (x1 - x0), (A.h * 0.96) / (y1 - y0), 120));
            R.cam.set(yaw, pitch, S, W * 0.5 - ((x0 + x1) / 2) * S, A.y + A.h * 0.5 - ((y0 + y1) / 2) * S);
            const shc = light ? PAL.navy : SH_DARK;
            const sha = light ? 0.2 : 0.5;
            const plateM = light ? WHITE_M : SLATE_M;
            const mats = light ? [NAVY_M, WHITE_M, BLUE_M, SKY_M] : [WHITE_M, SLATE_M, BLUE_M, SKY_M];
            const P = rr(pw, pd, 0.22);
            const Q: Item[] = [];
            shadow(R, [xf(P, 0.1, 0.14)], 0, S * 0.4, sha * 0.7, shc);
            Q.push({
                l: 0,
                d: 0,
                f: () => {
                    prism(R, [P], 0, top, plateM);
                    for (const y of [-0.5, 0.5]) for (let i = 0; i < 2 * n; i++) cyl(R, -n + 0.5 + i, y, top, 0.27, 0.14, plateM);
                },
            });
            const put = (b: { z: Drop; v: Spring }, cx: number, base: number, layer: number, m: Mat, sm: Mat, spin: number) => {
                const v = clamp(b.v.x);
                if (v < 0.01) return;
                const z = base + b.z.x;
                const rot = b.z.x * spin;
                const h = bh * (1 - 0.2 * b.z.imp);
                Q.push({ l: layer - 0.4, d: 0, f: () => shadow(R, [xf(rr(1.9, 1.9, 0.1), cx + 0.06, 0.08, rot)], base, (z - base) * S * 0.3 + S * 0.05, (sha * v) / (1 + (z - base) * 0.6), shc) });
                Q.push({ l: layer, d: R.cam.p(cx, 0, z)[2], f: () => brick(R, cx, 0, z, 1.9, 1.9, h, m, sm, 2, 2, rot, v) });
            };
            l1.forEach((b, i) => {
                if (i < n) put(b, -n + 1 + 2 * i, top, 1, mats[i % mats.length], mats[i % mats.length], 0);
            });
            l2.forEach((b, i) => {
                if (i < n - 1) put(b, -n + 2 + 2 * i, top + bh, 2, mats[(i + 2) % mats.length], mats[(i + 2) % mats.length], 0);
            });
            const ki = Math.floor((n - 1) / 2);
            put(key, -n + 2 + 2 * ki, top + bh * 2, 3, BLUE_M, WHITE_M, 0.32);
            run(Q);
        },
    };
}

/* ---------- NÚMEROS: un bloque chico por dato ---------- */
function statsScene(): Scene {
    const on = [0, 1, 2, 3].map(() => new Spring(0, 120, 20));
    const cols = [1.0, 1.9, 1.45].map(() => new Spring(0, 150, 10));
    const one = new Drop(5);
    const gap = new Spring(0.55, 120, 9);
    const coins = [0, 1, 2, 3].map(() => new Drop(5));
    const COLH = [1.0, 1.9, 1.45];
    const COLP: P2[] = [
        [-0.72, 0.5],
        [0.05, -0.62],
        [0.74, 0.55],
    ];
    let hop = 0;
    return {
        bodies: [...on, ...cols, one, gap, ...coins],
        targets(p, t) {
            const a = [0, 1, 2, 3].map((i) => p > 0.16 + i * 0.07);
            on.forEach((s, i) => (s.t = a[i] ? 1 : 0));
            cols.forEach((s, i) => (s.t = p > 0.18 + i * 0.03 ? COLH[i] : 0));
            one.t = p > 0.26 ? 0 : 5;
            gap.t = p > 0.36 ? 0 : 0.55;
            coins.forEach((c, i) => (c.t = p > 0.4 + i * 0.03 ? 0 : 5));
            const k = Math.floor(t / 3.8);
            if (k !== hop && one.t === 0 && one.x < 0.01 && Math.abs(one.v) < 0.01) {
                hop = k;
                one.v = 5;
            }
        },
        draw(R, env) {
            const sl = env.slots;
            if (!sl || sl.length < 4) return;
            const { light, t, rm } = env;
            const { ctx } = R;
            const baseM = light ? WHITE_M : BLUE_M;
            const bodyM = light ? NAVY_M : WHITE_M;
            const shc = light ? PAL.navy : SH_DARK;
            const sha = light ? 0.18 : 0.45;
            const mini = (i: number, fn: (S: number, v: number) => void) => {
                const v = clamp(on[i].x);
                if (v < 0.01) return;
                const a = sl[i];
                const S = Math.max(13, Math.min(a.h / 3.5, a.w / 4.6, 54));
                R.cam.set(45 + env.mx * 9, 35.264 - env.my * 4, S, a.x + a.w / 2, a.y + a.h * 0.72);
                fn(S, v);
            };

            /* 01 · tres columnas sobre una base */
            mini(0, (S, v) => {
                const P = rr(3, 3, 0.22);
                shadow(R, [xf(P, 0.1, 0.1)], 0, S * 0.35, sha * v, shc);
                prism(R, [P], 0, 0.22, baseM, { alpha: v });
                COLP.map((c, i) => ({ c, i }))
                    .sort((p1, p2) => R.cam.p(p1.c[0], p1.c[1], 0)[2] - R.cam.p(p2.c[0], p2.c[1], 0)[2])
                    .forEach(({ c, i }) => {
                        const h = Math.max(0, cols[i].x) * (1 + (rm ? 0 : 0.05 * Math.sin(t * 1.3 + i * 2)));
                        if (h < 0.02) return;
                        cyl(R, c[0], c[1], 0.22, 0.46, h, bodyM, v);
                        cyl(R, c[0], c[1], 0.22 + h, 0.3, 0.001, BLUE_M, v);
                    });
            });

            /* 02 · una pieza que encastra sobre otra */
            mini(1, (S, v) => {
                const z = 0.7 + one.x;
                const rot = one.x * 0.32;
                shadow(R, [xf(rr(2.2, 2.2, 0.1), 0.1, 0.1)], 0, S * 0.3, sha * v, shc);
                brick(R, 0, 0, 0, 2.2, 2.2, 0.7, bodyM, bodyM, 2, 2, 0, v);
                shadow(R, [xf(rr(2.2, 2.2, 0.1), 0.05, 0.05, rot)], 0.7, one.x * S * 0.3 + S * 0.04, (sha * v) / (1 + one.x * 0.6), shc);
                brick(R, 0, 0, z, 2.2, 2.2, 0.7 * (1 - 0.2 * one.imp), BLUE_M, WHITE_M, 2, 2, rot, v);
            });

            /* 03 · capas que se cierran hasta quedar completas */
            mini(2, (S, v) => {
                const g = Math.max(0, gap.x + (rm ? 0 : 0.035 * (1 + Math.sin(t * 1.5))));
                const P = rr(2.5, 2.5, 0.2);
                shadow(R, [xf(P, 0.1, 0.1)], 0, S * 0.35, sha * v, shc);
                const M = [baseM, bodyM, baseM, light ? BLUE_M : SKY_M];
                for (let k = 0; k < 4; k++) {
                    const z = k * (0.34 + g);
                    prism(R, [P], z, z + 0.34, M[k], { alpha: v });
                    if (k < 3 && g > 0.04)
                        onPlane(R, z + 0.34, (c) => {
                            c.globalAlpha = v * clamp(g / 0.3) * 0.7;
                            c.fillStyle = k % 2 ? "#0A1421" : "#4B92F4";
                            for (let n2 = 0; n2 < 3; n2++) c.fillRect(-0.85, -0.7 + n2 * 0.5, 1.1 - n2 * 0.25, 0.12);
                        });
                }
            });

            /* 04 · monedas apiladas y una que nunca deja de girar */
            mini(3, (S, v) => {
                shadow(R, [xf(rr(1.9, 1.9, 0.95), 0.1, 0.1)], 0, S * 0.3, sha * v, shc);
                coins.forEach((c, i) => {
                    const z = i * 0.24 + c.x;
                    if (c.x > 4.5) return;
                    cyl(R, 0, 0, z, 0.95, 0.2 * (1 - 0.2 * c.imp), i % 2 ? baseM : bodyM, v);
                });
                const zc = 4 * 0.24 + 0.95 + (rm ? 0 : 0.08 * Math.sin(t * 2));
                const pc = R.cam.p(0, 0, zc);
                const sp = rm ? 0.8 : Math.cos(t * 2.1);
                const r = 0.62 * S;
                ctx.save();
                ctx.globalAlpha = v * clamp(1 - coins[3].x);
                ctx.beginPath();
                ctx.ellipse(pc[0] + 0.05 * S * Math.sign(sp || 1), pc[1], Math.max(0.5, r * Math.abs(sp)), r, 0, 0, TAU);
                ctx.fillStyle = "#17408C";
                ctx.fill();
                ctx.beginPath();
                ctx.ellipse(pc[0], pc[1], Math.max(0.5, r * Math.abs(sp)), r, 0, 0, TAU);
                ctx.fillStyle = "#4B92F4";
                ctx.fill();
                ctx.beginPath();
                ctx.ellipse(pc[0], pc[1], Math.max(0.3, r * 0.62 * Math.abs(sp)), r * 0.62, 0, 0, TAU);
                ctx.strokeStyle = "#E7F3F7";
                ctx.lineWidth = Math.max(1, S * 0.05);
                ctx.stroke();
                ctx.restore();
            });
        },
    };
}

/* ---------- 4. PRESENCIA: tres torres conectadas ---------- */
const TOWERS = [
    { x: -2.3, y: 0.75, h: 1.5 },
    { x: 0, y: -0.6, h: 2.3 },
    { x: 2.3, y: 0.55, h: 1.85 },
];
function globalScene(): Scene {
    const hs = TOWERS.map(() => new Spring(0, 120, 10));
    const arc = new Spring(0, 40, 12);
    const plate = new Spring(0, 90, 12);
    const scene: Scene = {
        anchors: TOWERS.map((): P2 => [0, 0]),
        bodies: [...hs, arc, plate],
        targets(p) {
            plate.t = p > 0.06 ? 1 : 0;
            hs.forEach((s, i) => (s.t = p > 0.14 + i * 0.06 ? TOWERS[i].h : 0));
            arc.t = p > 0.32 ? 1 : 0;
        },
        poke() {
            hs.forEach((s, i) => (s.v += 5 + i * 2));
        },
        draw(R, env) {
            const { W, H, ctx } = R;
            const S = Math.min(W / 9.4, H / 5.4);
            R.cam.set(20 + env.mx * 9, 40 - env.my * 5, S, W * 0.5, H * 0.6);
            const { light, t } = env;
            const pk = clamp(plate.x);
            const top = 0.3 * Math.max(0.02, pk);
            const plateM = light ? mkMat(PAL.pure, mix(PAL.sky, PAL.white, 0.45), mix(PAL.sky, PAL.navy, 0.35), PAL.pure) : mkMat(hex("#14243A"), hex("#1B3150"), PAL.deep, hex("#2A4468"));
            const towerM = light ? NAVY_M : WHITE_M;
            const shc = light ? PAL.navy : SH_DARK;
            const P = rr(6.6, 3.8, 0.4);
            const Q: Item[] = [];
            groundGrid(R, 0, light ? PAL.navy : PAL.sky, 0.07);
            glow(R, 0, PAL.blue, light ? 0.1 : 0.2, 4.5);
            shadow(R, [xf(P, 0.12, 0.12)], 0, S * 0.45, (light ? 0.2 : 0.5) * pk, shc);
            Q.push({ l: 0, d: 0, f: () => prism(R, [P], 0, top, plateM, { alpha: pk }) });
            Q.push({
                l: 0.5,
                d: 0,
                f: () =>
                    onPlane(R, top, (c) => {
                        c.fillStyle = rgba(light ? PAL.navy : PAL.sky, 0.22 * pk);
                        for (let x = -3; x <= 3.01; x += 0.4) for (let y = -1.6; y <= 1.61; y += 0.4) c.fillRect(x - 0.012, y - 0.012, 0.024, 0.024);
                        c.lineWidth = 0.02;
                        TOWERS.forEach((tw, i) => {
                            for (let k = 0; k < 2; k++) {
                                const ph = (t * 0.5 + k * 0.5 + i * 0.2) % 1;
                                c.strokeStyle = rgba(PAL.blue, (1 - ph) * 0.8 * clamp(hs[i].x / tw.h));
                                c.beginPath();
                                c.arc(tw.x, tw.y, 0.55 + ph * 1.1, 0, TAU);
                                c.stroke();
                            }
                        });
                    }),
            });
            TOWERS.forEach((tw, i) => {
                const h = Math.max(0, hs[i].x);
                Q.push({ l: 0.6, d: 0, f: () => shadow(R, [xf(rr(1, 1, 0.5), tw.x + 0.12, tw.y + 0.12)], top, S * 0.12 + h * S * 0.05, light ? 0.18 : 0.45, shc) });
                Q.push({
                    l: 1,
                    d: R.cam.p(tw.x, tw.y, top)[2],
                    f: () => {
                        cyl(R, tw.x, tw.y, top, 0.5, h, towerM);
                        onPlane(R, top + h, (c) => {
                            c.fillStyle = "#4B92F4";
                            c.beginPath();
                            c.arc(tw.x, tw.y, 0.3, 0, TAU);
                            c.fill();
                        });
                    },
                });
                const a = R.cam.p(tw.x, tw.y, top + h);
                if (scene.anchors) scene.anchors[i] = [a[0], a[1]];
            });
            Q.push({
                l: 9,
                d: 0,
                f: () => {
                    const pairs: [number, number][] = [
                        [0, 1],
                        [1, 2],
                        [0, 2],
                    ];
                    pairs.forEach(([i, j], n) => {
                        const A = TOWERS[i];
                        const B = TOWERS[j];
                        const za = top + hs[i].x;
                        const zb = top + hs[j].x;
                        const liftH = 1.1 + Math.hypot(B.x - A.x, B.y - A.y) * 0.28;
                        const N = 48;
                        const pts: P3[] = [];
                        for (let k = 0; k <= N; k++) {
                            const u = k / N;
                            pts.push(R.cam.p(lerp(A.x, B.x, u), lerp(A.y, B.y, u), lerp(za, zb, u) + Math.sin(u * Math.PI) * liftH));
                        }
                        const m = Math.floor(N * clamp(arc.x));
                        if (m < 1) return;
                        ctx.save();
                        ctx.strokeStyle = rgba(PAL.blue, 0.9);
                        ctx.lineWidth = 1.4;
                        ctx.setLineDash([6, 8]);
                        ctx.lineDashOffset = env.rm ? 0 : -t * 28;
                        ctx.beginPath();
                        ctx.moveTo(pts[0][0], pts[0][1]);
                        for (let k = 1; k <= m; k++) ctx.lineTo(pts[k][0], pts[k][1]);
                        ctx.stroke();
                        if (arc.x > 0.97 && !env.rm) {
                            const q = pts[Math.round((((t * 0.32 + n * 0.33) % 1) * N))];
                            const gr = ctx.createRadialGradient(q[0], q[1], 0, q[0], q[1], 12);
                            gr.addColorStop(0, "rgba(145,190,246,.9)");
                            gr.addColorStop(1, "rgba(145,190,246,0)");
                            ctx.fillStyle = gr;
                            ctx.beginPath();
                            ctx.arc(q[0], q[1], 12, 0, TAU);
                            ctx.fill();
                            ctx.fillStyle = light ? "#0A1421" : "#FFFFFF";
                            ctx.beginPath();
                            ctx.arc(q[0], q[1], 2.6, 0, TAU);
                            ctx.fill();
                        }
                        ctx.restore();
                    });
                },
            });
            run(Q);
        },
    };
    return scene;
}

/* ---------- barras del cierre (2D) ---------- */
function drawBars(R: Rend, t: number, k: number, col: RGB, rm: boolean) {
    const { ctx, W, H } = R;
    const step = W < 600 ? 8 : 11;
    for (let x = 3, i = 0; x < W; x += step, i++) {
        const edge = Math.pow(Math.abs(x / W - 0.5) * 2, 1.7);
        const wave = rm ? 0.5 : (Math.sin(i * 0.33 + t * 1.2) * 0.5 + 0.5) * (Math.sin(i * 0.09 - t * 0.6) * 0.5 + 0.5);
        const h = H * (0.06 + edge * 0.62 + wave * 0.16) * k;
        if (h < 1) continue;
        const g = ctx.createLinearGradient(0, H, 0, H - h);
        g.addColorStop(0, rgba(col, 0.9));
        g.addColorStop(1, rgba(col, 0));
        ctx.fillStyle = g;
        ctx.fillRect(x, H - h, 2, h);
    }
}

/* =====================================================================
   PALETA POR SECCIÓN (el fondo y el texto se funden con el scroll)
   ===================================================================== */
type SecKey = "hero" | "manifesto" | "identity" | "power" | "global" | "stats" | "cta";
interface SecPal {
    bg: RGB;
    fg: RGB;
    accent: RGB;
}
const SEC_PAL: Record<"dark" | "light", Record<SecKey, SecPal>> = {
    dark: {
        hero: { bg: PAL.navy, fg: PAL.white, accent: PAL.blue },
        manifesto: { bg: PAL.deep, fg: PAL.white, accent: PAL.blue },
        identity: { bg: PAL.white, fg: PAL.navy, accent: hex("#2F78E8") },
        power: { bg: PAL.blue, fg: PAL.navy, accent: PAL.navy },
        global: { bg: PAL.navy, fg: PAL.white, accent: PAL.blue },
        stats: { bg: PAL.deep, fg: PAL.white, accent: PAL.sky },
        cta: { bg: PAL.navy, fg: PAL.white, accent: PAL.blue },
    },
    light: {
        hero: { bg: PAL.white, fg: PAL.navy, accent: hex("#2F78E8") },
        manifesto: { bg: hex("#F4F9FB"), fg: PAL.navy, accent: hex("#2F78E8") },
        identity: { bg: PAL.navy, fg: PAL.white, accent: PAL.blue },
        power: { bg: PAL.blue, fg: PAL.navy, accent: PAL.navy },
        global: { bg: PAL.white, fg: PAL.navy, accent: hex("#2F78E8") },
        stats: { bg: hex("#F4F9FB"), fg: PAL.navy, accent: hex("#2F78E8") },
        cta: { bg: PAL.navy, fg: PAL.white, accent: PAL.blue },
    },
};
const CITY_TZ = ["America/Argentina/Buenos_Aires", "Europe/Madrid", "Europe/Zurich"];
const LANG_KEY = "dd_lang_chosen";

/* =====================================================================
   HELPERS DE TEXTO
   ===================================================================== */
const splitChars = (text: string, offset = 0): ReactNode[] => {
    let n = offset;
    return text.split(" ").flatMap((word, wi, arr) => {
        const w = (
            <span className="home-wd" key={`w${wi}`}>
                {[...word].map((ch, ci) => (
                    <span className="home-ch" key={ci} style={{ "--i": n++ } as CSSProperties}>
                        {ch}
                    </span>
                ))}
            </span>
        );
        return wi < arr.length - 1 ? [w, " "] : [w];
    });
};
const splitWords = (text: string): ReactNode[] =>
    text.split(" ").flatMap((word, i, arr) => {
        const w = (
            <span className="home-w" key={i}>
                <span className="home-w__in" style={{ "--i": i } as CSSProperties}>
                    {word}
                </span>
            </span>
        );
        return i < arr.length - 1 ? [w, " "] : [w];
    });
const resolveLanding = (texts: TextsConfig, language: string): LandingTexts => {
    const own = texts[language]?.landing;
    if (own) return own;
    const fb: LandingLocale = language.startsWith("de") ? "de-CH" : language === "es" ? "es-AR" : "en";
    return LANDING[fb];
};
interface ThemeShape {
    theme?: string;
    isDark?: boolean;
    darkMode?: boolean;
    dark?: boolean;
}

/* =====================================================================
   COMPONENTE
   ===================================================================== */
const Home = () => {
    const { texts, language, handleLanguage } = UseLanguage();
    const themeCtx = UseTheme() as unknown as ThemeShape;
    const isDark = typeof themeCtx?.theme === "string" ? themeCtx.theme !== "light" : (themeCtx?.isDark ?? themeCtx?.darkMode ?? themeCtx?.dark ?? true);
    const t = useMemo(() => resolveLanding(texts, language), [texts, language]);

    useEffect(() => {
        window.scrollTo(0, 0);
    }, [])

    const rootRef = useRef<HTMLElement>(null);
    const heroRef = useRef<HTMLElement>(null);
    const heroCv = useRef<HTMLCanvasElement>(null);
    const manRef = useRef<HTMLElement>(null);
    const manCv = useRef<HTMLCanvasElement>(null);
    const statsCv = useRef<HTMLCanvasElement>(null);
    const idRef = useRef<HTMLElement>(null);
    const idCv = useRef<HTMLCanvasElement>(null);
    const powRef = useRef<HTMLElement>(null);
    const powCv = useRef<HTMLCanvasElement>(null);
    const globRef = useRef<HTMLElement>(null);
    const globCv = useRef<HTMLCanvasElement>(null);
    const statsRef = useRef<HTMLElement>(null);
    const ctaRef = useRef<HTMLElement>(null);
    const ctaCv = useRef<HTMLCanvasElement>(null);
    const cityRefs = useRef<(HTMLDivElement | null)[]>([]);
    const timeRefs = useRef<(HTMLSpanElement | null)[]>([]);
    const themeRef = useRef<"dark" | "light">(isDark ? "dark" : "light");
    themeRef.current = isDark ? "dark" : "light";

    /* ---------- selector de idioma ---------- */
    const detected = useMemo(() => detectLocale(), []);
    const [langOpen, setLangOpen] = useState<boolean>(() => {
        try {
            return !localStorage.getItem(LANG_KEY);
        } catch {
            return true;
        }
    });
    const [langClosing, setLangClosing] = useState(false);
    const [pick, setPick] = useState<LandingLocale>(isLandingLocale(language) ? language : detected.locale);
    const sheetRef = useRef<HTMLDivElement>(null);
    const drag = useRef<{ y: number; dy: number } | null>(null);
    const lt = LANDING[pick].lang;
    const countryName = useMemo(() => {
        if (!detected.country) return null;
        try {
            return new Intl.DisplayNames([pick], { type: "region" }).of(detected.country) ?? detected.country;
        } catch {
            return detected.country;
        }
    }, [pick, detected.country]);

    useEffect(() => {
        if (langOpen && !isLandingLocale(language)) handleLanguage(detected.locale);
        // solo al montar
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    useEffect(() => {
        if (!langOpen) return;
        const prev = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        const onKey = (e: KeyboardEvent) => {
            if (e.key === "Escape") closeLang();
        };
        window.addEventListener("keydown", onKey);
        sheetRef.current?.querySelector<HTMLButtonElement>('[aria-checked="true"]')?.focus();
        return () => {
            document.body.style.overflow = prev;
            window.removeEventListener("keydown", onKey);
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [langOpen]);

    const choose = (code: LandingLocale) => {
        setPick(code);
        handleLanguage(code);
    };
    function closeLang() {
        try {
            localStorage.setItem(LANG_KEY, "1");
        } catch {
            /* sin storage: el selector volverá a mostrarse en la próxima visita */
        }
        if (!isLandingLocale(language)) handleLanguage(pick);
        setLangClosing(true);
        window.setTimeout(() => {
            setLangOpen(false);
            setLangClosing(false);
        }, 420);
    }
    const onGrabDown = (e: ReactPointerEvent<HTMLDivElement>) => {
        drag.current = { y: e.clientY, dy: 0 };
        e.currentTarget.setPointerCapture(e.pointerId);
    };
    const onGrabMove = (e: ReactPointerEvent<HTMLDivElement>) => {
        if (!drag.current || !sheetRef.current) return;
        const dy = Math.max(0, e.clientY - drag.current.y);
        drag.current.dy = dy;
        sheetRef.current.style.transform = `translateY(${dy}px)`;
        sheetRef.current.style.transition = "none";
    };
    const onGrabUp = () => {
        if (!drag.current || !sheetRef.current) return;
        const dy = drag.current.dy;
        drag.current = null;
        sheetRef.current.style.transition = "";
        sheetRef.current.style.transform = "";
        if (dy > 110) closeLang();
    };

    /* ---------- motor: escenas, colores por scroll, texto scrubbeado ---------- */
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const touch = window.matchMedia("(hover: none), (pointer: coarse)").matches;

        interface Host {
            cv: HTMLCanvasElement;
            sec: HTMLElement;
            scene: Scene | null;
            mode: "hero" | "pin" | "pass";
            key: SecKey;
            R: Rend;
            vis: boolean;
            acc: number;
        }
        const hosts: Host[] = [];
        const add = (cv: HTMLCanvasElement | null, sec: HTMLElement | null, scene: Scene | null, mode: Host["mode"], key: SecKey) => {
            if (!cv || !sec) return;
            const ctx = cv.getContext("2d");
            if (!ctx) return;
            hosts.push({ cv, sec, scene, mode, key, R: { ctx, cam: new Cam(), dpr: 1, W: 1, H: 1 }, vis: false, acc: 0 });
        };
        add(heroCv.current, heroRef.current, heroScene(), "hero", "hero");
        add(manCv.current, manRef.current, manifestoScene(), "pin", "manifesto");
        add(idCv.current, idRef.current, identityScene(), "pin", "identity");
        add(powCv.current, powRef.current, powerScene(), "pin", "power");
        const glob = globalScene();
        add(globCv.current, globRef.current, glob, "pass", "global");
        add(statsCv.current, statsRef.current, statsScene(), "pass", "stats");
        add(ctaCv.current, ctaRef.current, null, "pass", "cta");

        const resize = (h: Host) => {
            const r = h.cv.getBoundingClientRect();
            const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.75 : 2);
            h.R.W = Math.max(1, r.width);
            h.R.H = Math.max(1, r.height);
            h.R.dpr = dpr;
            h.cv.width = Math.round(h.R.W * dpr);
            h.cv.height = Math.round(h.R.H * dpr);
        };
        const ro = new ResizeObserver((entries) => {
            for (const e of entries) {
                const h = hosts.find((x) => x.cv === e.target);
                if (h) resize(h);
            }
        });
        hosts.forEach((h) => {
            resize(h);
            ro.observe(h.cv);
        });
        const io = new IntersectionObserver(
            (entries) => {
                for (const e of entries) {
                    const h = hosts.find((x) => x.sec === e.target);
                    if (h) h.vis = e.isIntersecting;
                }
            },
            { rootMargin: "15% 0px" }
        );
        hosts.forEach((h) => io.observe(h.sec));

        /* cursor (en touch: deriva suave automática) */
        const mx = new Spring(0, 30, 10);
        const my = new Spring(0, 30, 10);
        let px = 0;
        let py = 0;
        let hasPointer = false;
        const onMove = (e: PointerEvent) => {
            if (e.pointerType !== "mouse") return;
            px = (e.clientX / window.innerWidth - 0.5) * 2;
            py = (e.clientY / window.innerHeight - 0.5) * 2;
            hasPointer = true;
        };
        const onLeave = () => (hasPointer = false);
        window.addEventListener("pointermove", onMove, { passive: true });
        document.addEventListener("pointerleave", onLeave);
        const pokers = hosts.map((h) => {
            const fn = () => h.scene?.poke?.();
            h.cv.addEventListener("click", fn);
            return fn;
        });

        /* cada escena se acomoda en el hueco real que deja el texto, a cualquier tamaño de pantalla */
        const areaFor = (h: Host): { area: Area; limit: number; slots?: Area[] } => {
            const W = h.R.W;
            const H = h.R.H;
            const full = { area: { x: 0, y: 0, w: W, h: H }, limit: Infinity };
            const cr = h.cv.getBoundingClientRect();
            const rel = (el: Element | null) => {
                if (!el) return null;
                const r = el.getBoundingClientRect();
                return { top: r.top - cr.top, bottom: r.bottom - cr.top, left: r.left - cr.left, right: r.right - cr.left };
            };
            if (h.key === "hero") {
                const eb = h.sec.querySelector<HTMLElement>(".home-eyebrow");
                const tt = h.sec.querySelector<HTMLElement>(".home-hero__title");
                if (!eb || !tt) return full;
                const wide = (W >= 880 && W / H > 1.05) || (H <= 560 && W > H);
                const top = eb.offsetTop + eb.offsetHeight + 12;
                let bottom = tt.offsetTop - 10;
                const x0 = wide ? W * 0.48 : 0;
                if (wide) {
                    // si la primera línea del título no llega a la mitad derecha, el logo puede bajar hasta la segunda
                    const l1 = rel(tt.querySelector(".home-line__in"));
                    const l2 = tt.children[1] as HTMLElement | undefined;
                    if (l1 && l2 && l1.right < x0 + 30) bottom = tt.offsetTop + l2.offsetTop - 10;
                }
                return { area: { x: x0, y: top, w: W - x0, h: Math.max(90, bottom - top) }, limit: Infinity };
            }
            if (h.key === "manifesto") {
                // el muro se arma en la franja que queda libre debajo del texto
                const tx = rel(h.sec.querySelector(".home-manifesto__text"));
                const sk = rel(h.sec.querySelector(".home-manifesto__sticky"));
                if (!tx) return full;
                // el lienzo sobresale por debajo (para la sombra); el muro se encuadra dentro de la pantalla fija
                const bottom = sk ? Math.min(H, sk.bottom) : H;
                const top = Math.min(tx.bottom + 10, bottom - 96);
                return { area: { x: 0, y: top, w: W, h: bottom - top }, limit: Infinity };
            }
            if (h.key === "stats") {
                const slots = Array.from(h.sec.querySelectorAll(".home-stat__slot")).map((el) => {
                    const r = el.getBoundingClientRect();
                    return { x: r.left - cr.left, y: r.top - cr.top, w: r.width, h: r.height };
                });
                return { ...full, slots };
            }
            if (h.mode === "pin") {
                const tt = h.sec.querySelector<HTMLElement>(".home-pin__title");
                const tl = rel(h.sec.querySelector(".home-pin__timeline"));
                const st = rel(h.sec.querySelector(".home-steps"));
                const ix = rel(h.sec.querySelector(".home-pin__index"));
                if (!tt || !tl || !st || !ix) return full;
                const tTop = tt.offsetTop;
                const tH = tt.offsetHeight;
                let top: number;
                let bottom: number;
                let limit = Infinity;
                if (tTop > H * 0.4) {
                    // título abajo (Por qué DeepDev en desktop): la escena va arriba, sin pisar los pasos de la derecha
                    top = ix.bottom + 12;
                    bottom = tTop + tH * 0.12;
                    if (st.left > W / 2) limit = st.left - W / 2 - 24;
                } else {
                    // título arriba: la escena ocupa desde la mitad del título hasta la línea de tiempo
                    top = tTop + tH * 0.5;
                    bottom = tl.top - 14;
                    if (st.right < W / 2) limit = W / 2 - st.right - 24;
                    else bottom = Math.min(bottom, st.top - 10);
                }
                return { area: { x: 0, y: top, w: W, h: Math.max(90, bottom - top) }, limit: Math.max(60, limit) };
            }
            return full;
        };

        let raf = 0;
        let last = performance.now();
        const t0 = last;
        let lastVars = "";
        const step = 1 / 240;

        const frame = (now: number) => {
            const dt = Math.min(0.05, (now - last) / 1000);
            last = now;
            const time = (now - t0) / 1000;
            const vh = window.innerHeight;
            const pal = SEC_PAL[themeRef.current];

            /* color de fondo/texto mezclado entre secciones */
            const secs = Array.from(root.querySelectorAll<HTMLElement>("[data-sec]"));
            let bg = pal.hero.bg;
            let fg = pal.hero.fg;
            let ac = pal.hero.accent;
            const mid = vh * 0.5;
            for (let i = 0; i < secs.length; i++) {
                const r = secs[i].getBoundingClientRect();
                if (r.top <= mid && r.bottom > mid) {
                    const a = pal[secs[i].dataset.sec as SecKey] ?? pal.hero;
                    const nxt = secs[i + 1] ? (pal[secs[i + 1].dataset.sec as SecKey] ?? a) : a;
                    const zone = Math.min(vh * 0.55, r.height * 0.5);
                    const k = smooth(clamp((mid - (r.bottom - zone)) / zone));
                    bg = mix(a.bg, nxt.bg, k);
                    fg = mix(a.fg, nxt.fg, k);
                    ac = mix(a.accent, nxt.accent, k);
                    break;
                }
            }
            const vars = `${bg.map((v) => v | 0)}|${fg.map((v) => v | 0)}|${ac.map((v) => v | 0)}`;
            if (vars !== lastVars) {
                lastVars = vars;
                root.style.setProperty("--bg", rgba(bg));
                root.style.setProperty("--fg", rgba(fg));
                root.style.setProperty("--fg-rgb", `${fg[0] | 0},${fg[1] | 0},${fg[2] | 0}`);
                root.style.setProperty("--accent", rgba(ac));
            }

            /* cursor */
            mx.t = hasPointer ? px : Math.sin(time * 0.4) * 0.35;
            my.t = hasPointer ? py : Math.cos(time * 0.3) * 0.2;
            if (rm) {
                mx.snap();
                my.snap();
            } else {
                mx.step(dt);
                my.step(dt);
            }

            for (const h of hosts) {
                const r = h.sec.getBoundingClientRect();
                let p = 0;
                if (h.mode === "hero") p = clamp(-r.top / Math.max(1, r.height));
                else if (h.mode === "pin") p = clamp(-r.top / Math.max(1, r.height - vh), -1, 1);
                else p = clamp((vh - r.top) / (vh + r.height));

                if (h.mode === "hero") root.style.setProperty("--hero-p", p.toFixed(3));
                if (h.mode === "pin" && h.key !== "manifesto") {
                    const pc = clamp(p);
                    const idx = pc < 0.25 ? 0 : pc < 0.5 ? 1 : pc < 0.75 ? 2 : 3;
                    h.sec.querySelectorAll(".home-step").forEach((el, i) => {
                        if (el.classList.contains("is-active") !== (i === idx)) el.classList.toggle("is-active", i === idx);
                    });
                    h.sec.querySelectorAll<HTMLElement>(".home-pin__timeline li").forEach((el, i) => {
                        if (el.classList.contains("is-on") !== (i <= idx)) el.classList.toggle("is-on", i <= idx);
                        const fill = el.querySelector<HTMLElement>("b");
                        if (fill) fill.style.transform = `scaleX(${clamp(pc * 4 - i).toFixed(3)})`;
                    });
                    const cnt = h.sec.querySelector(".home-pin__index b");
                    const label = `0${idx + 1}`;
                    if (cnt && cnt.textContent !== label) cnt.textContent = label;
                }
                if (!h.vis) continue;

                const sc = h.scene;
                if (sc) {
                    sc.targets(p, time, rm);
                    if (rm) sc.bodies.forEach((b) => b.snap());
                    else {
                        h.acc += dt;
                        while (h.acc > step) {
                            for (const b of sc.bodies) b.step(step);
                            h.acc -= step;
                        }
                    }
                }
                const { ctx, dpr, W, H } = h.R;
                ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                ctx.clearRect(0, 0, W, H);
                const spal = pal[h.key];
                const lay = areaFor(h);
                if (sc) sc.draw(h.R, { t: time, mx: mx.x, my: my.x, rm, light: lum(spal.bg) > 0.5, area: lay.area, limit: lay.limit, slots: lay.slots });
                else drawBars(h.R, time, smooth(clamp(p * 1.6)), spal.accent, rm);

                if (sc === glob && glob.anchors) {
                    glob.anchors.forEach((a, i) => {
                        const el = cityRefs.current[i];
                        if (el) el.style.transform = `translate(${a[0].toFixed(1)}px, ${a[1].toFixed(1)}px)`;
                    });
                }
            }

            /* manifiesto: las palabras se encienden con el scroll */
            const man = manRef.current;
            if (man) {
                const r = man.getBoundingClientRect();
                if (r.bottom > 0 && r.top < vh) {
                    const p = clamp(-r.top / Math.max(1, r.height - vh));
                    const words = man.querySelectorAll<HTMLElement>(".home-word");
                    const n = words.length;
                    words.forEach((w, i) => {
                        const o = rm ? 1 : 0.14 + 0.86 * clamp((p * 1.15 * n - i) / 2.5);
                        const s = o.toFixed(2);
                        if (w.style.opacity !== s) w.style.opacity = s;
                    });
                }
            }
            raf = requestAnimationFrame(frame);
        };
        raf = requestAnimationFrame(frame);

        return () => {
            cancelAnimationFrame(raf);
            ro.disconnect();
            io.disconnect();
            window.removeEventListener("pointermove", onMove);
            document.removeEventListener("pointerleave", onLeave);
            hosts.forEach((h, i) => h.cv.removeEventListener("click", pokers[i]));
        };
    }, []);

    /* ---------- títulos que entran al aparecer ---------- */
    useEffect(() => {
        const root = rootRef.current;
        if (!root) return;
        const els = root.querySelectorAll(".home-reveal");
        const io = new IntersectionObserver(
            (entries) =>
                entries.forEach((e) => {
                    if (e.isIntersecting) e.target.classList.add("is-in");
                }),
            { threshold: 0.25 }
        );
        els.forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, [language]);

    /* ---------- relojes en vivo ---------- */
    useEffect(() => {
        const fmts = CITY_TZ.map((tz) => {
            try {
                return new Intl.DateTimeFormat(language, { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
            } catch {
                return new Intl.DateTimeFormat("es", { hour: "2-digit", minute: "2-digit", hour12: false, timeZone: tz });
            }
        });
        const tick = () => {
            const d = new Date();
            fmts.forEach((f, i) => {
                const el = timeRefs.current[i];
                if (el) el.textContent = f.format(d);
            });
        };
        tick();
        const id = window.setInterval(tick, 1000);
        return () => window.clearInterval(id);
    }, [language]);

    /* ---------- números que se desordenan al entrar ---------- */
    useEffect(() => {
        const sec = statsRef.current;
        if (!sec) return;
        const rm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
        const timers: number[] = [];
        const scramble = (el: HTMLElement, delay: number) => {
            const v = el.dataset.v ?? "";
            if (rm) {
                el.textContent = v;
                return;
            }
            const start = performance.now() + delay;
            const run = (now: number) => {
                const k = clamp((now - start) / 900);
                let out = "";
                for (let i = 0; i < v.length; i++) out += /\d/.test(v[i]) && i / v.length >= k ? String((Math.random() * 10) | 0) : v[i];
                el.textContent = out;
                if (k < 1) timers.push(requestAnimationFrame(run));
                else el.textContent = v;
            };
            timers.push(requestAnimationFrame(run));
        };
        const io = new IntersectionObserver(
            (entries) => {
                if (entries.some((e) => e.isIntersecting)) {
                    sec.querySelectorAll<HTMLElement>(".home-stat__v").forEach((el, i) => scramble(el, i * 120));
                    io.disconnect();
                }
            },
            { threshold: 0.4 }
        );
        io.observe(sec);
        return () => {
            io.disconnect();
            timers.forEach((id) => cancelAnimationFrame(id));
        };
    }, [language]);

    /* ---------- render ---------- */
    /* botón tipo línea: letras en ola, subrayado que se completa y flecha que se redibuja */
    const lineLabel = (label: string) => (
        <>
            <span className="home-link__txt" aria-hidden="true">
                {[...label].map((ch, i) => (
                    <span key={i} style={{ "--i": i } as CSSProperties}>
                        {ch === " " ? " " : ch}
                    </span>
                ))}
            </span>
            <svg className="home-link__arrow" viewBox="0 0 26 26" aria-hidden="true">
                <path d="M4 13h18M15 6l7 7-7 7" />
            </svg>
        </>
    );

    const renderPin = (key: "identity" | "power", secRef: typeof idRef, cvRef: typeof idCv, data: LandingTexts["identity"], num: string, aria: string) => (
        <section className={`home-pin home-pin--${key}`} ref={secRef} data-sec={key}>
            <div className="home-pin__sticky">
                <h2 className="home-pin__title home-reveal">{splitWords(data.title)}</h2>
                <canvas ref={cvRef} className="home-pin__canvas" role="img" aria-label={aria} />
                <div className="home-pin__hud">
                    <p className="home-kicker">
                        <span>{num}</span>
                        {data.kicker}
                    </p>
                    <p className="home-pin__index" aria-hidden="true">
                        <b>01</b>
                        <span>/0{data.steps.length}</span>
                    </p>
                    <div className="home-steps">
                        {data.steps.map((s, i) => (
                            <div className={`home-step${i === 0 ? " is-active" : ""}`} key={`${language}-${i}`}>
                                <h3 className="home-step__title">{splitChars(s.title)}</h3>
                                <p className="home-step__text">{s.text}</p>
                            </div>
                        ))}
                    </div>
                    <ol className="home-pin__timeline">
                        {data.steps.map((s, i) => (
                            <li key={i} className={i === 0 ? "is-on" : ""}>
                                <i aria-hidden="true">
                                    <b />
                                </i>
                                <span>{s.title}</span>
                            </li>
                        ))}
                    </ol>
                </div>
            </div>
        </section>
    );

    let charOffset = 0;
    return (
        <main className={`home ${isDark ? "home--dark" : "home--light"}`} ref={rootRef}>
            {/* HERO */}
            <section className="home-hero" ref={heroRef} data-sec="hero">
                <div className="home-arc" aria-hidden="true" />
                <canvas ref={heroCv} className="home-hero__canvas" role="img" aria-label={t.aria.hero} />
                <div className="home-wrap home-hero__inner">
                    <p className="home-eyebrow">
                        <span className="home-pulse" aria-hidden="true" />
                        {t.hero.eyebrow}
                    </p>
                    <h1 className="home-hero__title" key={language}>
                        {t.hero.title.map((line, li) => {
                            const node = (
                                <span className={`home-line${li === t.hero.title.length - 1 ? " home-line--accent" : ""}`} key={li}>
                                    <span className="home-line__in">{splitChars(line, charOffset)}</span>
                                </span>
                            );
                            charOffset += line.length;
                            return node;
                        })}
                    </h1>
                    <div className="home-hero__foot">
                        <p className="home-hero__text">{t.hero.text}</p>
                        <div className="home-hero__ctas">
                            <Link to="/contact" className="home-link home-link--primary" aria-label={t.hero.cta}>
                                {lineLabel(t.hero.cta)}
                            </Link>
                            <a href="#home-manifesto" className="home-link" aria-label={t.hero.ctaSecondary}>
                                {lineLabel(t.hero.ctaSecondary)}
                            </a>
                        </div>
                        <div className="home-hero__scroll" aria-hidden="true">
                            <i />
                            <span>{t.hero.scroll}</span>
                        </div>
                    </div>
                </div>
            </section>

            {/* MANIFIESTO */}
            <section className="home-manifesto" id="home-manifesto" ref={manRef} data-sec="manifesto">
                <div className="home-manifesto__sticky">
                    <canvas ref={manCv} className="home-manifesto__canvas" aria-hidden="true" />
                    <div className="home-wrap">
                        <p className="home-kicker">
                            <span>01</span>
                            {t.manifesto.kicker}
                        </p>
                        <p className="home-manifesto__text">
                            {t.manifesto.text.split(" ").map((w, i) => (
                                <span key={`${language}-${i}`} className={`home-word${w.includes("*") ? " is-hl" : ""}`}>
                                    {w.replace(/\*/g, "")}{" "}
                                </span>
                            ))}
                        </p>
                    </div>
                </div>
            </section>

            {renderPin("identity", idRef, idCv, t.identity, "02", t.aria.identity)}
            {renderPin("power", powRef, powCv, t.power, "03", t.aria.power)}

            {/* PRESENCIA */}
            <section className="home-global" ref={globRef} data-sec="global">
                <div className="home-wrap home-global__head">
                    <p className="home-kicker">
                        <span>04</span>
                        {t.global.kicker}
                    </p>
                    <h2 className="home-title home-reveal">{splitWords(t.global.title)}</h2>
                </div>
                <div className="home-global__stage">
                    <canvas ref={globCv} role="img" aria-label={t.aria.global} />
                    {t.global.cities.map((c, i) => (
                        <div className="home-city" key={i} ref={(el) => { cityRefs.current[i] = el; }}>
                            <span className="home-city__card">
                                <span className="home-city__name">{c}</span>
                                <span className="home-city__time" ref={(el) => { timeRefs.current[i] = el; }}>
                                    --:--
                                </span>
                                <span className="home-city__live">{t.global.live}</span>
                            </span>
                        </div>
                    ))}
                </div>
                <div className="home-wrap home-global__foot">
                    <p className="home-body">{t.global.text}</p>
                    <Link to="/contact" className="home-link" aria-label={t.hero.cta}>
                        {lineLabel(t.hero.cta)}
                    </Link>
                </div>
            </section>

            {/* NÚMEROS */}
            <section className="home-stats" ref={statsRef} data-sec="stats">
                <div className="home-wrap">
                    <p className="home-kicker">
                        <span>05</span>
                        {t.stats.kicker}
                    </p>
                    <div className="home-stats__grid">
                        <canvas ref={statsCv} className="home-stats__canvas" aria-hidden="true" />
                        {t.stats.items.map((s, i) => (
                            <div className="home-stat" key={`${language}-${i}`}>
                                <span className="home-stat__i" aria-hidden="true">
                                    0{i + 1}
                                </span>
                                <span className="home-stat__v" data-v={s.value}>
                                    {s.value}
                                </span>
                                <span className="home-stat__slot" aria-hidden="true" />
                                <span className="home-stat__l">{s.label}</span>
                            </div>
                        ))}
                    </div>
                </div>
            </section>

            {/* CIERRE */}
            <section className="home-cta" ref={ctaRef} data-sec="cta">
                <canvas ref={ctaCv} className="home-cta__canvas" aria-hidden="true" />
                <div className="home-wrap home-cta__inner">
                    <p className="home-kicker">
                        <span>06</span>
                        {t.cta.kicker}
                    </p>
                    <h2 className="home-cta__title home-reveal">{splitWords(t.cta.title)}</h2>
                    <p className="home-body">{t.cta.text}</p>
                    <Link to="/contact" className="home-link home-link--primary home-link--xl" aria-label={t.cta.button}>
                        {lineLabel(t.cta.button)}
                    </Link>
                </div>
            </section>

            {/* SELECTOR DE IDIOMA (modal en desktop, sheet en mobile) */}
            {langOpen && (
                <div className={`home-lang${langClosing ? " is-closing" : ""}`} role="dialog" aria-modal="true" aria-labelledby="home-lang-title">
                    <div className="home-lang__backdrop" onClick={closeLang} />
                    <div className="home-lang__panel" ref={sheetRef}>
                        <div className="home-lang__grab" onPointerDown={onGrabDown} onPointerMove={onGrabMove} onPointerUp={onGrabUp} onPointerCancel={onGrabUp}>
                            <span />
                        </div>
                        <svg className="home-lang__mark" viewBox="-2.25 -3.25 4.5 6.5" aria-hidden="true">
                            {LOGO_PATHS.map((d, i) => (
                                <path key={i} d={d} fillRule="evenodd" />
                            ))}
                        </svg>
                        <h2 id="home-lang-title" className="home-lang__title">
                            {lt.title}
                        </h2>
                        <p className="home-lang__detected">{countryName ? lt.detected.replace("{country}", countryName) : lt.detectedUnknown}</p>
                        <div className="home-lang__list" role="radiogroup" aria-labelledby="home-lang-title">
                            {LANDING_LOCALES.map((l) => (
                                <button
                                    key={l.code}
                                    type="button"
                                    role="radio"
                                    aria-checked={pick === l.code}
                                    className={`home-lang__opt${pick === l.code ? " is-on" : ""}`}
                                    onClick={() => choose(l.code)}
                                >
                                    <span className="home-lang__tag">{l.tag}</span>
                                    <span className="home-lang__name">
                                        {l.name}
                                        <small>{l.region}</small>
                                    </span>
                                    {detected.locale === l.code && <span className="home-lang__sug">{lt.suggested}</span>}
                                    <span className="home-lang__radio" aria-hidden="true" />
                                </button>
                            ))}
                        </div>
                        <button type="button" className="home-link home-link--primary home-lang__confirm" onClick={closeLang} aria-label={lt.confirm}>
                            {lineLabel(lt.confirm)}
                        </button>
                        <p className="home-lang__note">{lt.note}</p>
                    </div>
                </div>
            )}
        </main>
    );
};

export default Home;