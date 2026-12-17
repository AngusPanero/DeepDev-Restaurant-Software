import { useEffect, useMemo, useRef, useState } from "react";
import type { CSSProperties, PointerEvent, ReactNode, Ref } from "react";
import { UseTheme } from "../contexts/ThemeContext"; // TODO (Angus): ajustá la ruta si tu contexto está en otro lado
import { PalettePicker, usePalette } from "./Drive";
import "./mindfulness.css";

// ─────────────────────────────────────────────────────────────────────────────
// Mindfulness: espacio para pintar y bajar un cambio.
// - Dibujos que se generan solos a partir de una semilla (mandalas, flores,
//   patrones y animales): cada forma cerrada es una zona que se puede pintar.
// - Relleno por zona, pincel que no se sale de la zona, pincel libre y borrar.
// - Se guarda solo (semilla + colores + trazos) para seguir pintando después.
// - Frases para calmar la mente y una guía de respiración.
// Todo vive en el navegador: no se manda nada al servidor.
// ─────────────────────────────────────────────────────────────────────────────

// ── Generadores ──────────────────────────────────────────────────────
type Kind = "mandala" | "flor" | "patron" | "animal";
interface Region {
  d: string;
  clip?: number; // zona que la recorta (escamas dentro del cuerpo, etc.)
}
interface Art {
  regions: Region[];
  lines: string[]; // trazos decorativos (no se pintan)
  title: string;
}

const KINDS: { id: Kind; label: string }[] = [
  { id: "mandala", label: "Mandala" },
  { id: "flor", label: "Flor" },
  { id: "patron", label: "Patrón" },
  { id: "animal", label: "Animal" },
];

const SIZE = 1000;
const C = SIZE / 2;
const TAU = Math.PI * 2;
const f = (n: number) => Math.round(n * 10) / 10;

function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const polar = (r: number, a: number, cx = C, cy = C) => [f(cx + r * Math.cos(a)), f(cy + r * Math.sin(a))] as const;
const P = (p: readonly [number, number]) => `${p[0]} ${p[1]}`;

const circle = (cx: number, cy: number, r: number) =>
  `M ${f(cx - r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 0 ${f(cx + r)} ${f(cy)} A ${f(r)} ${f(r)} 0 1 0 ${f(cx - r)} ${f(cy)} Z`;

const ellipse = (cx: number, cy: number, rx: number, ry: number, rot = 0) => {
  const a = (rot * Math.PI) / 180;
  const dx = rx * Math.cos(a);
  const dy = rx * Math.sin(a);
  return `M ${f(cx - dx)} ${f(cy - dy)} A ${f(rx)} ${f(ry)} ${rot} 1 0 ${f(cx + dx)} ${f(cy + dy)} A ${f(rx)} ${f(ry)} ${rot} 1 0 ${f(cx - dx)} ${f(cy - dy)} Z`;
};

const poly = (pts: (readonly [number, number])[]) => `M ${pts.map(P).join(" L ")} Z`;

// Espejo horizontal de un path con solo M/L/C/Q/Z absolutos (pares x y)
const mirror = (d: string) => d.replace(/(-?\d+(?:\.\d+)?) (-?\d+(?:\.\d+)?)/g, (_m, x: string, y: string) => `${f(SIZE - Number(x))} ${y}`);

// Motivo de un anillo del mandala, entre el radio interno y el externo
function motif(type: number, inner: number, outer: number, a: number, w: number): string {
  const mid = (inner + outer) / 2;
  switch (type) {
    case 0: // pétalo
      return `M ${P(polar(inner, a - w * 0.85))} C ${P(polar(mid, a - w * 1.15))} ${P(polar(outer * 0.92, a - w * 0.45))} ${P(polar(outer, a))} C ${P(polar(outer * 0.92, a + w * 0.45))} ${P(polar(mid, a + w * 1.15))} ${P(polar(inner, a + w * 0.85))} Z`;
    case 1: // gota hacia adentro
      return `M ${P(polar(outer, a - w * 0.85))} C ${P(polar(mid, a - w * 1.1))} ${P(polar(inner * 1.08, a - w * 0.4))} ${P(polar(inner, a))} C ${P(polar(inner * 1.08, a + w * 0.4))} ${P(polar(mid, a + w * 1.1))} ${P(polar(outer, a + w * 0.85))} Z`;
    case 2: // rombo
      return poly([polar(inner, a), polar(mid, a - w * 0.9), polar(outer, a), polar(mid, a + w * 0.9)]);
    case 3: { // círculo
      const r = Math.min((outer - inner) / 2, mid * Math.sin(w)) * 0.86;
      const [x, y] = polar(mid, a);
      return circle(x, y, r);
    }
    default: // arco (pétalo ancho y redondeado)
      return `M ${P(polar(inner, a - w * 0.95))} Q ${P(polar(outer * 1.05, a - w * 1.05))} ${P(polar(outer, a))} Q ${P(polar(outer * 1.05, a + w * 1.05))} ${P(polar(inner, a + w * 0.95))} Z`;
  }
}

function genMandala(seed: number): Art {
  const R = rng(seed);
  const sym = [8, 10, 12, 14, 16][Math.floor(R() * 5)];
  const rings = 4 + Math.floor(R() * 3);
  const radii: number[] = [];
  let r = 470;
  const step = (470 - 70) / rings;
  for (let i = 0; i < rings; i++) {
    radii.push(r);
    r -= step * (0.8 + R() * 0.4);
  }
  radii.push(Math.max(r, 45));
  const regions: Region[] = radii.map((rr) => ({ d: circle(C, C, rr) }));
  for (let i = 0; i < rings; i++) {
    const outer = radii[i];
    const inner = radii[i + 1];
    const count = sym * (R() < 0.35 && i < 2 ? 2 : 1);
    const w = Math.PI / count;
    const off = i % 2 ? w : 0;
    const type = Math.floor(R() * 5);
    const nested = R() < 0.5 && type !== 3;
    for (let k = 0; k < count; k++) {
      const a = off + k * 2 * w - Math.PI / 2;
      regions.push({ d: motif(type, inner, outer, a, w) });
      if (nested) regions.push({ d: motif(type, inner + (outer - inner) * 0.25, outer - (outer - inner) * 0.2, a, w * 0.5) });
    }
  }
  const core = radii[radii.length - 1];
  for (let k = 0; k < sym; k++) {
    const a = (k / sym) * TAU;
    const [x, y] = polar(core * 0.62, a);
    regions.push({ d: circle(x, y, core * 0.22) });
  }
  regions.push({ d: circle(C, C, core * 0.32) });
  return { regions, lines: [], title: "Mandala" };
}

function genFlor(seed: number): Art {
  const R = rng(seed);
  const layers = 3 + Math.floor(R() * 2);
  const regions: Region[] = [{ d: circle(C, C, 480) }];
  // Hojas de fondo
  const leaves = 4 + Math.floor(R() * 3);
  for (let k = 0; k < leaves; k++) {
    const a = (k / leaves) * TAU + R() * 0.2;
    regions.push({ d: motif(0, 300, 475, a, 0.32) });
    regions.push({ d: motif(0, 330, 440, a, 0.12) });
  }
  let outer = 400;
  for (let l = 0; l < layers; l++) {
    const count = 6 + Math.floor(R() * 7);
    const w = Math.PI / count;
    const off = (l % 2) * w + R() * 0.2;
    const inner = outer * (0.18 + R() * 0.1);
    for (let k = 0; k < count; k++) {
      const a = off + k * 2 * w;
      regions.push({ d: motif(R() < 0.7 ? 0 : 4, inner, outer, a, w * 1.05) });
    }
    outer *= 0.68;
  }
  const center = outer * 0.75 + 30;
  regions.push({ d: circle(C, C, center) });
  const seeds = 10 + Math.floor(R() * 8);
  for (let k = 0; k < seeds; k++) {
    const [x, y] = polar(center * 0.62, (k / seeds) * TAU);
    regions.push({ d: circle(x, y, center * 0.13) });
  }
  regions.push({ d: circle(C, C, center * 0.35) });
  return { regions, lines: [], title: "Flor" };
}

function genPatron(seed: number): Art {
  const R = rng(seed);
  const variant = Math.floor(R() * 3);
  const regions: Region[] = [];
  if (variant === 0) {
    // Hexágonos partidos en 6 triángulos + hexágono interno
    const s = 70 + Math.floor(R() * 40);
    const h = Math.sqrt(3) * s;
    for (let row = -1; row * (1.5 * s) < SIZE + s; row++) {
      for (let col = -1; col * h < SIZE + h; col++) {
        const cx = col * h + (row % 2 ? h / 2 : 0);
        const cy = row * 1.5 * s;
        const pts = Array.from({ length: 6 }, (_, k) => polar(s, (k / 6) * TAU + Math.PI / 6, cx, cy));
        for (let k = 0; k < 6; k++) regions.push({ d: poly([[f(cx), f(cy)], pts[k], pts[(k + 1) % 6]]) });
        if (R() < 0.6) regions.push({ d: poly(Array.from({ length: 6 }, (_, k) => polar(s * 0.42, (k / 6) * TAU, cx, cy))) });
      }
    }
  } else if (variant === 1) {
    // Cuadros con diagonales + rombo central
    const s = 110 + Math.floor(R() * 60);
    for (let y = 0; y < SIZE; y += s) {
      for (let x = 0; x < SIZE; x += s) {
        const c: [number, number] = [f(x + s / 2), f(y + s / 2)];
        const tl: [number, number] = [x, y], tr: [number, number] = [x + s, y], br: [number, number] = [x + s, y + s], bl: [number, number] = [x, y + s];
        regions.push({ d: poly([tl, tr, c]) }, { d: poly([tr, br, c]) }, { d: poly([br, bl, c]) }, { d: poly([bl, tl, c]) });
        regions.push({ d: poly([[c[0], f(y + s * 0.2)], [f(x + s * 0.8), c[1]], [c[0], f(y + s * 0.8)], [f(x + s * 0.2), c[1]]]) });
        if (R() < 0.5) regions.push({ d: circle(c[0], c[1], s * 0.12) });
      }
    }
  } else {
    // Ondas concéntricas en cuadrícula (escamas)
    const s = 120 + Math.floor(R() * 50);
    for (let y = -s; y < SIZE + s; y += s / 2) {
      const shift = Math.round(y / (s / 2)) % 2 ? s / 2 : 0;
      for (let x = -s; x < SIZE + s; x += s) {
        const cx = x + shift;
        for (const k of [1, 0.66, 0.33]) regions.push({ d: `M ${f(cx - (s / 2) * k)} ${f(y + s / 2)} A ${f((s / 2) * k)} ${f((s / 2) * k)} 0 0 1 ${f(cx + (s / 2) * k)} ${f(y + s / 2)} Z` });
      }
    }
  }
  return { regions, lines: [], title: "Patrón" };
}

// Animales: siluetas hechas con formas cerradas + decoración según la semilla
function genAnimal(seed: number): Art {
  const R = rng(seed);
  const which = seed % 5;
  const regions: Region[] = [];
  const lines: string[] = [];
  const add = (d: string, clip?: number) => regions.push(clip === undefined ? { d } : { d, clip }) - 1;
  const both = (d: string) => {
    add(d);
    add(mirror(d));
  };

  if (which === 0) {
    // Mariposa
    const upper = "M 488 440 C 380 250 160 150 120 300 C 90 420 230 520 488 500 Z";
    const lower = "M 488 520 C 380 540 220 600 240 740 C 260 860 420 820 490 600 Z";
    both(upper);
    both("M 470 448 C 390 330 240 260 205 335 C 180 400 290 470 470 482 Z");
    both(lower);
    both("M 472 545 C 395 575 305 630 312 715 C 322 785 420 760 470 615 Z");
    const spots: [number, number, number][] = [[300, 365, 32], [385, 400, 20], [238, 325, 18], [360, 680, 26], [300, 718, 16], [420, 455, 14]];
    spots.forEach(([x, y, r]) => {
      if (R() < 0.75) {
        add(circle(x, y, r));
        add(circle(SIZE - x, y, r));
      }
    });
    add(ellipse(500, 560, 20, 175));
    add(circle(500, 370, 30));
    lines.push("M 492 345 C 470 280 430 240 400 228", "M 508 345 C 530 280 570 240 600 228");
    add(circle(398, 226, 10));
    add(circle(602, 226, 10));
    return { regions, lines, title: "Mariposa" };
  }

  if (which === 1) {
    // Pez
    add("M 730 500 C 800 420 860 360 905 335 C 880 450 880 550 905 665 C 860 640 800 580 730 500 Z");
    add("M 380 365 C 430 245 545 235 610 335 C 530 335 455 345 380 365 Z");
    add("M 430 640 C 470 730 545 735 570 655 Z");
    const body = add("M 200 500 C 300 320 600 300 745 500 C 600 700 300 680 200 500 Z");
    const s = 22 + Math.floor(R() * 12);
    if (R() < 0.6) {
      for (let y = 340, row = 0; y < 680; y += s * 0.9, row++) {
        for (let x = 330 + (row % 2) * s; x < 740; x += s * 2) add(`M ${f(x - s)} ${f(y)} A ${s} ${s} 0 0 0 ${f(x + s)} ${f(y)} Z`, body);
      }
    } else {
      for (let x = 340; x < 720; x += 70) add(`M ${x} 280 C ${x + 40} 420 ${x + 40} 580 ${x} 720 L ${x + 30} 720 C ${x + 70} 580 ${x + 70} 420 ${x + 30} 280 Z`, body);
    }
    add("M 330 395 C 295 450 295 550 330 605 C 268 560 262 440 330 395 Z");
    add(circle(283, 470, 27));
    add(circle(288, 470, 11));
    lines.push("M 205 500 L 238 507");
    [[150, 400, 18], [118, 330, 12], [168, 268, 22]].forEach(([x, y, r]) => R() < 0.8 && add(circle(x, y, r)));
    return { regions, lines, title: "Pez" };
  }

  if (which === 2) {
    // Búho
    both("M 345 330 L 312 200 L 425 290 Z");
    add("M 150 875 L 850 875 L 850 915 L 150 915 Z");
    add(ellipse(500, 580, 230, 300));
    both("M 300 470 C 228 560 228 720 330 820 C 362 700 362 560 300 470 Z");
    const belly = add(ellipse(500, 650, 140, 190));
    const s = 20 + Math.floor(R() * 10);
    for (let y = 480, row = 0; y < 860; y += s * 1.1, row++) {
      for (let x = 360 + (row % 2) * s; x < 650; x += s * 2) add(`M ${f(x - s)} ${f(y)} A ${s} ${s} 0 0 0 ${f(x + s)} ${f(y)} Z`, belly);
    }
    [420, 580].forEach((x) => {
      add(circle(x, 420, 78));
      add(circle(x, 420, 46));
      add(circle(x, 420, 17));
    });
    add("M 478 478 L 522 478 L 500 535 Z");
    add(ellipse(445, 878, 34, 16));
    add(ellipse(555, 878, 34, 16));
    return { regions, lines, title: "Búho" };
  }

  if (which === 3) {
    // Gato
    add("M 640 830 C 805 810 865 685 805 600 C 783 642 793 722 640 770 Z");
    both("M 385 290 L 372 158 L 462 232 Z");
    both("M 395 272 L 387 190 L 443 236 Z");
    const body = add(ellipse(500, 690, 195, 225));
    if (R() < 0.6) {
      for (let k = 0; k < 6; k++) add(circle(360 + R() * 280, 560 + R() * 260, 18 + R() * 26), body);
    }
    add(ellipse(500, 725, 100, 140));
    add(circle(500, 360, 152));
    add(ellipse(445, 350, 27, 35));
    add(ellipse(555, 350, 27, 35));
    add(ellipse(445, 352, 8, 24));
    add(ellipse(555, 352, 8, 24));
    add("M 484 408 L 516 408 L 500 428 Z");
    lines.push(
      "M 500 428 C 495 452 474 456 463 445", "M 500 428 C 505 452 526 456 537 445",
      "M 420 420 L 330 405", "M 420 432 L 332 445", "M 580 420 L 670 405", "M 580 432 L 668 445"
    );
    if (R() < 0.6) lines.push("M 470 232 L 478 280", "M 500 225 L 500 282", "M 530 232 L 522 280");
    add(ellipse(430, 885, 58, 30));
    add(ellipse(570, 885, 58, 30));
    return { regions, lines, title: "Gato" };
  }

  // Tortuga (vista de arriba)
  add(ellipse(330, 330, 62, 40, -45));
  add(ellipse(670, 330, 62, 40, 45));
  add(ellipse(330, 690, 62, 40, 45));
  add(ellipse(670, 690, 62, 40, -45));
  add(ellipse(500, 205, 62, 78));
  add("M 488 790 L 500 862 L 512 790 Z");
  add(ellipse(500, 510, 235, 275));
  const shell = add(ellipse(500, 510, 195, 235));
  const hex = (cx: number, cy: number, r: number) => poly(Array.from({ length: 6 }, (_, k) => polar(r, (k / 6) * TAU, cx, cy)));
  const plates: [number, number, number][] = [[500, 510, 78], [500, 355, 66], [500, 665, 66], [370, 430, 62], [630, 430, 62], [370, 590, 62], [630, 590, 62]];
  plates.forEach(([x, y, r]) => {
    add(hex(x, y, r), shell);
    if (R() < 0.6) add(hex(x, y, r * 0.5), shell);
  });
  add(circle(478, 180, 8));
  add(circle(522, 180, 8));
  return { regions, lines, title: "Tortuga" };
}

function generate(kind: Kind, seed: number): Art {
  if (kind === "flor") return genFlor(seed);
  if (kind === "patron") return genPatron(seed);
  if (kind === "animal") return genAnimal(seed);
  return genMandala(seed);
}

// ── Estado del dibujo y guardado ─────────────────────────────────────
type Clip = number | "bg" | "free";
interface Stroke {
  c: string; // color
  w: number; // grosor
  k: Clip; // dónde queda: dentro de una zona, solo afuera de la figura o libre
  p: number[]; // x,y,x,y...
}
interface Doc {
  id: string | null;
  kind: Kind;
  seed: number;
  fills: Record<number, string>;
  bg: string;
  strokes: Stroke[];
  updated: number;
}
type Snapshot = Pick<Doc, "fills" | "bg" | "strokes">;

const PAPER = "#fffdf8";
const INK = "#26231f";
const STORE_KEY = "dds_mind_v1";
const MAX_DOCS = 24;
const MAX_STROKES = 600;
const MAX_POINTS = 900;
const HEX = /^#[0-9a-f]{6}$/i;
const ID_RE = /^[a-z0-9]{4,16}$/;

const COLORS = [
  "#f4c7c3", "#f19c8f", "#e5675b", "#f7d9a8", "#f2b45a", "#e0913a",
  "#fbefa9", "#d9e8a6", "#9ccf9b", "#5fae8b", "#a8dcd9", "#6fb8c9",
  "#3d86b8", "#b8c4f2", "#8d8de0", "#c9a6e3", "#9b6fc4", "#e8b4d6",
  "#c98a6b", "#8a6a55", "#ffffff", "#c9c4bc", "#6e6a64", "#26231f",
];

const newSeed = () => 1 + Math.floor(Math.random() * 2_000_000_000);
const blank = (kind: Kind, seed = newSeed()): Doc => ({ id: null, kind, seed, fills: {}, bg: PAPER, strokes: [], updated: Date.now() });
const hasPaint = (d: Doc) => d.strokes.length > 0 || Object.keys(d.fills).length > 0 || d.bg !== PAPER;

// Lo guardado se valida campo por campo (localStorage lo puede editar cualquiera)
function cleanDoc(v: unknown): Doc | null {
  if (!v || typeof v !== "object") return null;
  const o = v as Record<string, unknown>;
  if (typeof o.id !== "string" || !ID_RE.test(o.id)) return null;
  if (!KINDS.some((k) => k.id === o.kind)) return null;
  if (!Number.isInteger(o.seed) || (o.seed as number) < 1 || (o.seed as number) > 2_000_000_000) return null;
  const fills: Record<number, string> = {};
  if (o.fills && typeof o.fills === "object") {
    for (const [k, c] of Object.entries(o.fills as Record<string, unknown>)) {
      const i = Number(k);
      if (Number.isInteger(i) && i >= 0 && i < 5000 && typeof c === "string" && HEX.test(c)) fills[i] = c.toLowerCase();
    }
  }
  const strokes: Stroke[] = [];
  if (Array.isArray(o.strokes)) {
    for (const s of o.strokes.slice(0, MAX_STROKES)) {
      if (!s || typeof s !== "object") continue;
      const st = s as Record<string, unknown>;
      const k = st.k === "bg" || st.k === "free" ? st.k : Number.isInteger(st.k) && (st.k as number) >= 0 ? (st.k as number) : null;
      if (k === null || typeof st.c !== "string" || !HEX.test(st.c) || typeof st.w !== "number" || st.w < 1 || st.w > 80) continue;
      if (!Array.isArray(st.p) || st.p.length < 2) continue;
      const p = st.p.slice(0, MAX_POINTS * 2).filter((n): n is number => typeof n === "number" && Number.isFinite(n) && n >= -50 && n <= SIZE + 50);
      if (p.length < 2 || p.length % 2) continue;
      strokes.push({ c: st.c.toLowerCase(), w: st.w, k, p });
    }
  }
  return {
    id: o.id,
    kind: o.kind as Kind,
    seed: o.seed as number,
    fills,
    bg: typeof o.bg === "string" && HEX.test(o.bg) ? o.bg.toLowerCase() : PAPER,
    strokes,
    updated: typeof o.updated === "number" ? o.updated : Date.now(),
  };
}

function loadDocs(): Doc[] {
  try {
    const v: unknown = JSON.parse(localStorage.getItem(STORE_KEY) ?? "[]");
    return Array.isArray(v) ? v.map(cleanDoc).filter((d): d is Doc => d !== null).slice(0, MAX_DOCS) : [];
  } catch {
    return [];
  }
}

function persist(docs: Doc[]): boolean {
  try {
    localStorage.setItem(STORE_KEY, JSON.stringify(docs));
    return true;
  } catch {
    return false; // sin espacio o sin almacenamiento
  }
}

const strokePath = (p: number[]) => {
  let d = `M ${p[0]} ${p[1]}`;
  for (let i = 2; i < p.length; i += 2) d += ` L ${p[i]} ${p[i + 1]}`;
  if (p.length === 2) d += ` L ${p[0] + 0.1} ${p[1]}`;
  return d;
};

// ── Dibujo (se usa en el lienzo y en las miniaturas) ─────────────────
function Artwork({ art, doc, live, uid, svgRef, className, onPointerDown, onPointerMove, onPointerUp }: {
  art: Art;
  doc: Snapshot;
  live?: Stroke | null;
  uid: string;
  svgRef?: Ref<SVGSVGElement>;
  className?: string;
  onPointerDown?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerMove?: (e: PointerEvent<SVGSVGElement>) => void;
  onPointerUp?: (e: PointerEvent<SVGSVGElement>) => void;
}) {
  const strokes = live ? [...doc.strokes, live] : doc.strokes;
  // Trazos "adentro" agrupados por zona (se dibujan con su zona)
  const byRegion = new Map<number, { s: Stroke; n: number }[]>();
  strokes.forEach((s, n) => {
    if (typeof s.k === "number" && art.regions[s.k]) byRegion.set(s.k, [...(byRegion.get(s.k) ?? []), { s, n }]);
  });
  const clipAttr = (i: number) => (art.regions[i]?.clip !== undefined ? `url(#${uid}-r${art.regions[i].clip})` : undefined);
  const renderStroke = (s: Stroke, i: number) => (
    <path key={i} data-s={i < doc.strokes.length ? i : undefined} className="mf-stroke" d={strokePath(s.p)} stroke={s.c} strokeWidth={s.w} />
  );
  return (
    <svg
      ref={svgRef}
      className={className}
      viewBox={`0 0 ${SIZE} ${SIZE}`}
      xmlns="http://www.w3.org/2000/svg"
      onPointerDown={onPointerDown}
      onPointerMove={onPointerMove}
      onPointerUp={onPointerUp}
      onPointerCancel={onPointerUp}
    >
      <defs>
        {art.regions.map((r, i) => (
          <clipPath key={i} id={`${uid}-r${i}`}>
            <path d={r.d} />
          </clipPath>
        ))}
      </defs>
      <rect data-r="bg" x="0" y="0" width={SIZE} height={SIZE} fill={doc.bg} />
      {/* Trazos "afuera": quedan debajo de la figura */}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((s, i) => (s.k === "bg" ? renderStroke(s, i) : null))}
      </g>
      {/* Cada zona en orden: su relleno, sus trazos "adentro" y su contorno.
          Así una forma de arriba tapa también las líneas de las de abajo. */}
      {art.regions.map((r, i) => (
        <g key={i} clipPath={clipAttr(i)}>
          <path data-r={i} d={r.d} fill={doc.fills[i] ?? PAPER} />
          {byRegion.get(i)?.map(({ s, n }) => (
            <g key={n} clipPath={`url(#${uid}-r${i})`} fill="none" strokeLinecap="round" strokeLinejoin="round">
              {renderStroke(s, n)}
            </g>
          ))}
          <path d={r.d} fill="none" stroke={INK} strokeWidth="2.4" strokeLinejoin="round" pointerEvents="none" />
        </g>
      ))}
      <g fill="none" strokeLinecap="round" strokeLinejoin="round">
        {strokes.map((s, i) => (s.k === "free" ? renderStroke(s, i) : null))}
      </g>
      <g fill="none" stroke={INK} strokeWidth="3" strokeLinecap="round" pointerEvents="none">
        {art.lines.map((d, i) => (
          <path key={`l${i}`} d={d} />
        ))}
      </g>
    </svg>
  );
}

// ── Frases ───────────────────────────────────────────────────────────
const PHRASES = [
  "Respirá. Este momento es suficiente.",
  "No tenés que resolver todo hoy.",
  "Un color a la vez, una respiración a la vez.",
  "Lo que sentís es válido, y también va a pasar.",
  "Los pensamientos son nubes: miralos pasar.",
  "Bajá los hombros. Aflojá la mandíbula. Estás bien.",
  "Ir despacio también es avanzar.",
  "No hay forma incorrecta de pintar esto.",
  "Volvé al presente: ¿qué color estás usando ahora?",
  "Podés pausar cuando lo necesites.",
  "Inhalá en cuatro, sostené dos, exhalá en seis.",
  "Sos mucho más que lo que te preocupa.",
  "Lo pequeño también cuenta.",
  "Hoy alcanza con hacer lo que puedas.",
  "Cada trazo es un pequeño descanso.",
  "No compitas con nadie, ni siquiera con vos.",
  "Soltá lo que no depende de vos.",
  "Tu ritmo es el correcto.",
  "Notá tres sonidos a tu alrededor.",
  "Está bien no estar bien. Respirá.",
  "Agradecé algo simple de este día.",
  "La ansiedad habla del futuro; vos estás acá.",
  "Despacio. Nadie te apura.",
  "Lo imperfecto también es hermoso.",
  "Sentí tus pies apoyados en el piso.",
  "Una cosa por vez.",
  "Darte este momento ya es cuidarte.",
  "Los pensamientos van y vienen; vos te quedás.",
  "Mirá cómo los colores se encuentran.",
  "Respirar es volver a casa.",
];

const BREATH = [
  { label: "Inhalá", ms: 4000, scale: 1 },
  { label: "Sostené", ms: 2000, scale: 1 },
  { label: "Exhalá", ms: 6000, scale: 0.45 },
] as const;

const dateFmt = new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });

type Tool = "fill" | "brush-in" | "brush" | "erase";
const TOOLS: { id: Tool; label: string; hint: string }[] = [
  { id: "fill", label: "Rellenar", hint: "Tocá una zona para pintarla entera. Afuera de la figura pinta el fondo." },
  { id: "brush-in", label: "Pincel en la zona", hint: "Pintá a mano sin salirte: el trazo queda dentro de la zona donde empezás." },
  { id: "brush", label: "Pincel libre", hint: "Pintá por encima de todo, adentro y afuera." },
  { id: "erase", label: "Borrar", hint: "Tocá o pasá por un trazo o una zona para borrarlo." },
];

// ── Panel ────────────────────────────────────────────────────────────
export default function Mindfulness({ tabs }: { tabs?: ReactNode }) {
  const { theme } = UseTheme();
  const pal = usePalette();
  const rootProps = pal.rootProps("mf", theme === "light" ? "light" : "dark");

  const [docs, setDocs] = useState<Doc[]>(loadDocs);
  const [doc, setDoc] = useState<Doc>(() => loadDocs()[0] ?? blank("mandala"));
  const [past, setPast] = useState<Snapshot[]>([]);
  const [future, setFuture] = useState<Snapshot[]>([]);
  const [tool, setTool] = useState<Tool>("fill");
  const [color, setColor] = useState(COLORS[11]);
  const [size, setSize] = useState(14);
  const [live, setLive] = useState<Stroke | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [phrase, setPhrase] = useState(() => Math.floor(Math.random() * PHRASES.length));
  const [breathing, setBreathing] = useState(false);
  const [breathStep, setBreathStep] = useState(0);
  const svgRef = useRef<SVGSVGElement>(null);
  const liveRef = useRef<Stroke | null>(null);
  const erasing = useRef(false);

  const art = useMemo(() => generate(doc.kind, doc.seed), [doc.kind, doc.seed]);
  const thumbs = useMemo(() => new Map(docs.map((d) => [d.id, generate(d.kind, d.seed)])), [docs]);

  // Frase nueva cada 7 s
  useEffect(() => {
    const t = setInterval(() => setPhrase((p) => (p + 1 + Math.floor(Math.random() * (PHRASES.length - 1))) % PHRASES.length), 7000);
    return () => clearInterval(t);
  }, []);

  // Guía de respiración: 4 s inhalar, 2 s sostener, 6 s exhalar
  useEffect(() => {
    if (!breathing) return;
    const t = setTimeout(() => setBreathStep((s) => (s + 1) % BREATH.length), BREATH[breathStep].ms);
    return () => clearTimeout(t);
  }, [breathing, breathStep]);

  // Guardado automático (solo si ya se pintó algo)
  useEffect(() => {
    if (!hasPaint(doc)) return;
    const t = setTimeout(() => {
      const id = doc.id ?? Math.random().toString(36).slice(2, 10).padEnd(6, "0");
      const saved: Doc = { ...doc, id, updated: Date.now() };
      const next = [saved, ...loadDocs().filter((d) => d.id !== id)].slice(0, MAX_DOCS);
      if (persist(next)) {
        setDocs(next);
        setNotice(null);
        if (!doc.id) setDoc((d) => ({ ...d, id }));
      } else setNotice("No hay más espacio para guardar. Borrá algún dibujo viejo.");
    }, 700);
    return () => clearTimeout(t);
  }, [doc]);

  // Cada cambio guarda el estado anterior para Deshacer (máximo 60 pasos)
  const commit = (next: Snapshot) => {
    setPast((p) => [...p.slice(-59), { fills: doc.fills, bg: doc.bg, strokes: doc.strokes }]);
    setFuture([]);
    setDoc((d) => ({ ...d, ...next }));
  };

  const undo = () => {
    const prev = past[past.length - 1];
    if (!prev) return;
    setPast((p) => p.slice(0, -1));
    setFuture((fu) => [{ fills: doc.fills, bg: doc.bg, strokes: doc.strokes }, ...fu]);
    setDoc((d) => ({ ...d, ...prev }));
  };
  const redo = () => {
    const nxt = future[0];
    if (!nxt) return;
    setFuture((fu) => fu.slice(1));
    setPast((p) => [...p, { fills: doc.fills, bg: doc.bg, strokes: doc.strokes }]);
    setDoc((d) => ({ ...d, ...nxt }));
  };

  const toSvg = (e: { clientX: number; clientY: number }) => {
    const svg = svgRef.current;
    const ctm = svg?.getScreenCTM();
    if (!svg || !ctm) return null;
    const pt = new DOMPoint(e.clientX, e.clientY).matrixTransform(ctm.inverse());
    return [Math.round(pt.x * 10) / 10, Math.round(pt.y * 10) / 10] as const;
  };

  const eraseAt = (clientX: number, clientY: number) => {
    const el = document.elementFromPoint(clientX, clientY);
    const s = el?.closest("[data-s]")?.getAttribute("data-s");
    if (s != null) {
      const i = Number(s);
      commit({ fills: doc.fills, bg: doc.bg, strokes: doc.strokes.filter((_, k) => k !== i) });
      return;
    }
    const r = el?.closest("[data-r]")?.getAttribute("data-r");
    if (r === "bg" && doc.bg !== PAPER) commit({ fills: doc.fills, bg: PAPER, strokes: doc.strokes });
    else if (r != null && r !== "bg" && doc.fills[Number(r)]) {
      const fills = { ...doc.fills };
      delete fills[Number(r)];
      commit({ fills, bg: doc.bg, strokes: doc.strokes });
    }
  };

  const onDown = (e: PointerEvent<SVGSVGElement>) => {
    if (e.button !== 0) return;
    const r = (e.target as Element).closest("[data-r]")?.getAttribute("data-r");
    if (tool === "erase") {
      erasing.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
      eraseAt(e.clientX, e.clientY);
      return;
    }
    if (tool === "fill") {
      if (r === "bg") commit({ fills: doc.fills, bg: color, strokes: doc.strokes });
      else if (r != null) commit({ fills: { ...doc.fills, [Number(r)]: color }, bg: doc.bg, strokes: doc.strokes });
      return;
    }
    const pt = toSvg(e);
    if (!pt || doc.strokes.length >= MAX_STROKES) return;
    const k: Clip = tool === "brush" ? "free" : r === "bg" || r == null ? "bg" : Number(r);
    e.currentTarget.setPointerCapture(e.pointerId);
    const s: Stroke = { c: color, w: size, k, p: [pt[0], pt[1]] };
    liveRef.current = s;
    setLive(s);
  };

  const onMove = (e: PointerEvent<SVGSVGElement>) => {
    if (tool === "erase") {
      if (erasing.current) eraseAt(e.clientX, e.clientY);
      return;
    }
    const s = liveRef.current;
    if (!s) return;
    const pt = toSvg(e);
    if (!pt) return;
    const lx = s.p[s.p.length - 2];
    const ly = s.p[s.p.length - 1];
    if (Math.hypot(pt[0] - lx, pt[1] - ly) < 3 || s.p.length >= MAX_POINTS * 2) return;
    const next = { ...s, p: [...s.p, pt[0], pt[1]] };
    liveRef.current = next;
    setLive(next);
  };

  const onUp = () => {
    erasing.current = false;
    const s = liveRef.current;
    if (!s) return;
    liveRef.current = null;
    setLive(null);
    commit({ fills: doc.fills, bg: doc.bg, strokes: [...doc.strokes, s] });
  };

  const startNew = (kind: Kind) => {
    setDoc(blank(kind));
    setPast([]);
    setFuture([]);
  };
  const open = (d: Doc) => {
    setDoc(d);
    setPast([]);
    setFuture([]);
  };
  const remove = (id: string) => {
    if (!window.confirm("¿Borrar este dibujo?")) return;
    const next = loadDocs().filter((d) => d.id !== id);
    persist(next);
    setDocs(next);
    if (doc.id === id) setDoc(blank(doc.kind));
  };
  const clearAll = () => {
    if (!hasPaint(doc) || !window.confirm("¿Borrar todo lo pintado en este dibujo?")) return;
    commit({ fills: {}, bg: PAPER, strokes: [] });
  };

  // Descargar como imagen PNG (todo se arma en el navegador)
  const download = () => {
    const svg = svgRef.current;
    if (!svg) return;
    const xml = new XMLSerializer().serializeToString(svg);
    const url = URL.createObjectURL(new Blob([xml], { type: "image/svg+xml" }));
    const img = new Image();
    img.onload = () => {
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 2000;
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, 2000, 2000);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) return;
        const a = document.createElement("a");
        a.href = URL.createObjectURL(blob);
        a.download = `${art.title.toLowerCase()}-${new Date().toISOString().slice(0, 10)}.png`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 30_000);
      }, "image/png");
    };
    img.src = url;
  };

  const step = BREATH[breathStep];

  return (
    <section {...rootProps}>
      {tabs}
      <header className="mf-head">
        <div>
          <p className="mf-label">
            <b>03</b>
            <span>/</span>
            Espacio para pintar y respirar
          </p>
          <h1 className="mf-h1">Mindfulness</h1>
        </div>
        <PalettePicker pal={pal} />
      </header>

      <div className="mf-body">
        <aside className="mf-side" aria-label="Herramientas">
          <div className="mf-group">
            <p className="mf-group-t">Nuevo dibujo</p>
            <div className="mf-row">
              {KINDS.map((k) => (
                <button key={k.id} type="button" className="mf-chip" onClick={() => startNew(k.id)}>
                  {k.label}
                </button>
              ))}
            </div>
            <p className="mf-hint">Cada vez que tocás uno se genera un dibujo distinto.</p>
          </div>

          <div className="mf-group">
            <p className="mf-group-t">Herramienta</p>
            <div className="mf-tools" role="radiogroup" aria-label="Herramienta">
              {TOOLS.map((t) => (
                <button key={t.id} type="button" role="radio" aria-checked={tool === t.id} className={`mf-tool ${tool === t.id ? "is-on" : ""}`} onClick={() => setTool(t.id)}>
                  {t.label}
                </button>
              ))}
            </div>
            <p className="mf-hint">{TOOLS.find((t) => t.id === tool)?.hint}</p>
            {(tool === "brush" || tool === "brush-in") && (
              <label className="mf-size">
                <span>Grosor</span>
                <input type="range" min={2} max={60} value={size} style={{ "--c": color } as CSSProperties} onChange={(e) => setSize(Number(e.target.value))} />
                <output>{size}</output>
              </label>
            )}
          </div>

          <div className="mf-group">
            <p className="mf-group-t">Color</p>
            <div className="mf-colors" role="radiogroup" aria-label="Color">
              {COLORS.map((c) => (
                <button
                  key={c}
                  type="button"
                  role="radio"
                  aria-checked={color === c}
                  aria-label={c}
                  className={`mf-color ${color === c ? "is-on" : ""}`}
                  style={{ "--c": c } as CSSProperties}
                  onClick={() => setColor(c)}
                />
              ))}
            </div>
            <label className="mf-own">
              <input type="color" value={color} onChange={(e) => HEX.test(e.target.value) && setColor(e.target.value.toLowerCase())} />
              <span>Elegir otro · {color.toUpperCase()}</span>
            </label>
          </div>

          <div className="mf-group mf-row">
            <button type="button" className="mf-text-btn" onClick={undo} disabled={!past.length}>
              Deshacer
            </button>
            <button type="button" className="mf-text-btn" onClick={redo} disabled={!future.length}>
              Rehacer
            </button>
            <button type="button" className="mf-text-btn" onClick={clearAll} disabled={!hasPaint(doc)}>
              Limpiar
            </button>
            <button type="button" className="mf-text-btn" onClick={download}>
              Descargar PNG
            </button>
          </div>
          {notice && (
            <p className="mf-hint is-error" role="alert">
              {notice}
            </p>
          )}
        </aside>

        <div className="mf-stage">
          <p className="mf-stage-t">
            <span>{art.title}</span>
            {doc.id ? " · Se guarda solo" : " · Empezá a pintar y se guarda solo"}
          </p>
          <Artwork
            art={art}
            doc={doc}
            live={live}
            uid="mf-main"
            svgRef={svgRef}
            className={`mf-canvas is-${tool}`}
            onPointerDown={onDown}
            onPointerMove={onMove}
            onPointerUp={onUp}
          />
        </div>

        <aside className="mf-calm" aria-label="Frases y respiración">
          <p className="mf-quote" aria-live="polite">
            <span key={phrase}>{PHRASES[phrase]}</span>
          </p>
          <div className="mf-calm-actions">
            <button type="button" className="mf-text-btn" onClick={() => setPhrase((p) => (p + 1) % PHRASES.length)}>
              Otra frase
            </button>
            <button
              type="button"
              className={`mf-text-btn ${breathing ? "is-on" : ""}`}
              aria-pressed={breathing}
              onClick={() => {
                setBreathStep(0);
                setBreathing((b) => !b);
              }}
            >
              {breathing ? "Terminar respiración" : "Respirar conmigo"}
            </button>
          </div>
          {breathing && (
            <div className="mf-breath" aria-live="polite">
              <span
                className="mf-breath-ring"
                style={{ transform: `scale(${step.scale})`, transitionDuration: `${step.ms}ms` } as CSSProperties}
                aria-hidden="true"
              />
              <span className="mf-breath-t">{step.label}</span>
            </div>
          )}
        </aside>
      </div>

      {docs.length > 0 && (
        <div className="mf-saved">
          <p className="mf-group-t">Mis dibujos · {docs.length}</p>
          <ol className="mf-saved-list">
            {docs.map((d) => {
              const a = thumbs.get(d.id) ?? generate(d.kind, d.seed);
              return (
              <li key={d.id} className={d.id === doc.id ? "is-on" : ""}>
                <button type="button" className="mf-thumb" onClick={() => open(d)} aria-label={`Seguir pintando ${a.title}`}>
                  <Artwork art={a} doc={d} uid={`mf-t-${d.id}`} className="mf-thumb-svg" />
                </button>
                <span className="mf-thumb-meta">
                  {a.title} · {dateFmt.format(new Date(d.updated))}
                </span>
                <button type="button" className="mf-del" onClick={() => d.id && remove(d.id)}>
                  Borrar
                </button>
              </li>
              );
            })}
          </ol>
        </div>
      )}
    </section>
  );
}