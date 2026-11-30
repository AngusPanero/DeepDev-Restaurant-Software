import { useCallback, useEffect, useRef, useState, type KeyboardEvent, type PointerEvent as ReactPointerEvent } from "react";
import { Notice, PIN_RE, PinInput, http, readApiError, useAction, type Ctx } from "../shared/adminShared";
import "./planSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Plano del local: plantas, mesas, paredes y rótulos
// ═════════════════════════════════════════════════════════════════════════════
// El back vuelve a validar todo (formas, límites, mesas pisadas, nombres
// repetidos) y exige la clave del dueño para guardar. Acá solo se dibuja.
type Shape = "square" | "rect2" | "rect3" | "round" | "single" | "bar";
interface PlanTable { key: string; label: string; shape: Shape; x: number; y: number; rot: 0 | 90; seats: number }
interface PlanWall { x1: number; y1: number; x2: number; y2: number }
interface PlanLabel { x: number; y: number; text: string }
interface PlanFloor { key: string; name: string; width: number; height: number; tables: PlanTable[]; walls: PlanWall[]; labels: PlanLabel[] }

const SHAPES: Record<Shape, { w: number; h: number; seats: number; maxSeats: number; label: string }> = {
    square: { w: 2, h: 2, seats: 4, maxSeats: 4, label: "Cuadrada · 4" },
    rect2: { w: 4, h: 2, seats: 6, maxSeats: 6, label: "Dos bloques · 6" },
    rect3: { w: 6, h: 2, seats: 8, maxSeats: 8, label: "Tres bloques · 8" },
    round: { w: 2, h: 2, seats: 4, maxSeats: 6, label: "Redonda" },
    single: { w: 1, h: 1, seats: 1, maxSeats: 2, label: "Individual" },
    bar: { w: 1, h: 1, seats: 1, maxSeats: 1, label: "Taburete de barra" },
};
const PLAN = { floors: 5, tables: 150, walls: 200, labels: 60, minW: 10, maxW: 60, minH: 8, maxH: 40 };
type Tool = "select" | "table" | "wall" | "label" | "erase";
const TOOLS: { id: Tool; label: string; hint: string }[] = [
    { id: "select", label: "Mover", hint: "Arrastrá mesas, paredes y rótulos. Tocá una pared y estirala desde sus puntas." },
    { id: "table", label: "Mesa", hint: "Elegí la forma y tocá el plano donde va." },
    { id: "wall", label: "Pared", hint: "Arrastrá de un punto a otro. Las paredes van en línea recta." },
    { id: "label", label: "Rótulo", hint: "Tocá el plano para escribir “Barra”, “Entrada”, “Terraza”…" },
    { id: "erase", label: "Borrar", hint: "Tocá una mesa, pared o rótulo para quitarlo." },
];
const PLAN_ERRORS: Record<string, string> = {
    TABLES_OVERLAP: "Hay mesas encimadas.", TABLE_OUT_OF_BOUNDS: "Hay una mesa fuera del plano.",
    TABLE_LABEL_DUPLICATED: "Dos mesas tienen el mismo nombre en el local.", TOO_MANY_SEATS: "Una mesa tiene más comensales de los que entran.",
    TABLE_DUPLICATED: "Hay una mesa repetida. Recargá el plano.", FLOOR_DUPLICATED: "Hay una planta repetida. Recargá el plano.",
    WALL_OUT_OF_BOUNDS: "Hay una pared fuera del plano.", WALL_EMPTY: "Hay una pared sin largo.", LABEL_OUT_OF_BOUNDS: "Hay un rótulo fuera del plano.",
    TOO_MANY_TABLES: `Máximo ${PLAN.tables} mesas por local.`,
    PLAN_CHANGED: "Alguien guardó el plano mientras lo editabas. Recargalo para no pisar sus cambios.",
};

const newKey = () => Math.random().toString(36).slice(2, 10) || "k";
const sizeOf = (t: Pick<PlanTable, "shape" | "rot">) => (t.rot === 90 ? { w: SHAPES[t.shape].h, h: SHAPES[t.shape].w } : { w: SHAPES[t.shape].w, h: SHAPES[t.shape].h });
const boxesOverlap = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
    a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.h && b.y < a.y + a.h;
const fits = (f: PlanFloor, t: PlanTable, ignoreKey?: string) => {
    const s = sizeOf(t);
    if (t.x < 0 || t.y < 0 || t.x + s.w > f.width || t.y + s.h > f.height) return false;
    return !f.tables.some((o) => o.key !== ignoreKey && boxesOverlap({ x: t.x, y: t.y, ...s }, { x: o.x, y: o.y, ...sizeOf(o) }));
};
const nextTableLabel = (floors: PlanFloor[]) => {
    const used = new Set(floors.flatMap((f) => f.tables.map((t) => t.label.toLowerCase())));
    let n = 1;
    while (used.has(String(n))) n++;
    return String(n);
};
const blankFloor = (name: string): PlanFloor => ({ key: newKey(), name, width: 24, height: 16, tables: [], walls: [], labels: [] });

// Misma revisión que el back, para avisar antes de pedir la clave
function planIssue(floors: PlanFloor[]): string | null {
    const labels = new Set<string>();
    let total = 0;
    for (const f of floors) {
        if (!f.name.trim()) return "Cada planta necesita un nombre.";
        for (const t of f.tables) {
            const l = t.label.trim().toLowerCase();
            if (!l) return "Hay una mesa sin nombre.";
            if (labels.has(l)) return `El nombre “${t.label}” está repetido.`;
            labels.add(l);
            if (!fits(f, t, t.key)) return `La mesa ${t.label} está encimada o fuera del plano.`;
        }
        total += f.tables.length;
        if (f.labels.some((l) => !l.text.trim())) return "Hay un rótulo vacío.";
    }
    return total > PLAN.tables ? PLAN_ERRORS.TOO_MANY_TABLES : null;
}

// Sillas alrededor de la mesa: repartidas a la misma distancia por el borde
function chairsOf(t: PlanTable) {
    const { w, h } = sizeOf(t);
    const out: { x: number; y: number }[] = [];
    if (t.shape === "round") {
        const r = w / 2 + 0.32;
        for (let i = 0; i < t.seats; i++) {
            const a = -Math.PI / 2 + (i / t.seats) * Math.PI * 2;
            out.push({ x: t.x + w / 2 + Math.cos(a) * r, y: t.y + h / 2 + Math.sin(a) * r });
        }
        return out;
    }
    const gap = 0.32;
    // Taburete o individual: silla abajo (y arriba si son dos)
    if (w === 1 && h === 1) {
        out.push({ x: t.x + 0.5, y: t.y + 1 + gap });
        if (t.seats > 1) out.push({ x: t.x + 0.5, y: t.y - gap });
        return out;
    }
    const per = 2 * (w + h);
    for (let i = 0; i < t.seats; i++) {
        let d = ((i + 0.5) / t.seats) * per;
        if (d < w) { out.push({ x: t.x + d, y: t.y - gap }); continue; }
        d -= w;
        if (d < h) { out.push({ x: t.x + w + gap, y: t.y + d }); continue; }
        d -= h;
        if (d < w) { out.push({ x: t.x + w - d, y: t.y + h + gap }); continue; }
        d -= w;
        out.push({ x: t.x - gap, y: t.y + h - d });
    }
    return out;
}

function TableShape({ t, state }: { t: PlanTable; state: "idle" | "selected" | "invalid" }) {
    const { w, h } = sizeOf(t);
    const cls = `ad-plan-table ad-plan-table--${state}`;
    const isRound = t.shape === "round" || t.shape === "bar";
    return (
        <g className={cls}>
            {chairsOf(t).map((c, i) => <circle key={i} className="ad-plan-chair" cx={c.x} cy={c.y} r={0.18} />)}
            {isRound
                ? <ellipse className="ad-plan-top" cx={t.x + w / 2} cy={t.y + h / 2} rx={w / 2 - 0.08} ry={h / 2 - 0.08} />
                : <rect className="ad-plan-top" x={t.x + 0.08} y={t.y + 0.08} width={w - 0.16} height={h - 0.16} rx={0.12} />}
            <text className="ad-plan-name" x={t.x + w / 2} y={t.y + h / 2} fontSize={w === 1 ? 0.42 : 0.62}>{t.label}</text>
        </g>
    );
}

type Drag =
    | { kind: "table"; key: string; dx: number; dy: number; x: number; y: number; moved: boolean }
    | { kind: "label"; index: number; dx: number; dy: number; x: number; y: number }
    | { kind: "wall"; x1: number; y1: number; x2: number; y2: number }
    | { kind: "wallMove"; index: number; sx: number; sy: number; ox: number; oy: number }
    | { kind: "wallEnd"; index: number; end: 1 | 2; x: number; y: number };
type Selection = { kind: "table"; key: string } | { kind: "label"; index: number } | { kind: "wall"; index: number } | null;

// Pared recta: el punto que se arrastra se alinea con el otro extremo
const straight = (fx: number, fy: number, x: number, y: number) =>
    Math.abs(x - fx) >= Math.abs(y - fy) ? { x, y: fy } : { x: fx, y };
// Cuánto se puede correr una pared entera sin salir del plano
const wallShift = (w: PlanWall, f: PlanFloor, dx: number, dy: number) => ({
    dx: Math.min(f.width - Math.max(w.x1, w.x2), Math.max(-Math.min(w.x1, w.x2), dx)),
    dy: Math.min(f.height - Math.max(w.y1, w.y2), Math.max(-Math.min(w.y1, w.y2), dy)),
});

export function PlanSection({ ctx }: { ctx: Ctx }) {
    const branches = ctx.data.branches.filter((b) => b.status === "active");
    const [branchId, setBranchId] = useState<string>(branches[0]?.id ?? "");
    const [floors, setFloors] = useState<PlanFloor[] | null>(null);
    const [version, setVersion] = useState(0);
    const [history, setHistory] = useState<PlanFloor[][]>([]);
    const [dirty, setDirty] = useState(false);
    const [floorKey, setFloorKey] = useState<string>("");
    const [tool, setTool] = useState<Tool>("select");
    const [shape, setShape] = useState<Shape>("square");
    const [sel, setSel] = useState<Selection>(null);
    const [drag, setDrag] = useState<Drag | null>(null);
    const [hint, setHint] = useState<string | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const svgRef = useRef<SVGSVGElement | null>(null);
    const planRef = useRef<HTMLDivElement | null>(null);

    const load = useCallback(async (id: string) => {
        if (!id) return;
        setFloors(null); setLoadError(null); setSel(null); setHistory([]); setDirty(false);
        try {
            const { data } = await http.get(`/admin/branches/${encodeURIComponent(id)}/floor-plan`);
            const list: PlanFloor[] = Array.isArray(data?.floors) && data.floors.length ? data.floors : [blankFloor("Planta baja")];
            setFloors(list);
            setVersion(Number(data?.version) || 0);
            setFloorKey(list[0].key);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setLoadError(e.message);
        }
    }, [ctx]);
    useEffect(() => { load(branchId); }, [branchId]); // eslint-disable-line react-hooks/exhaustive-deps

    const floor = floors?.find((f) => f.key === floorKey) ?? floors?.[0] ?? null;

    const commit = (next: PlanFloor[]) => {
        if (!floors) return;
        setHistory((h) => [...h.slice(-49), floors]);
        setFloors(next);
        setDirty(true);
        act.setOk(null);
    };
    const updateFloor = (fn: (f: PlanFloor) => PlanFloor) => {
        if (!floors || !floor) return;
        commit(floors.map((f) => (f.key === floor.key ? fn(f) : f)));
    };
    const undo = () => {
        if (!history.length) return;
        setFloors(history[history.length - 1]);
        setHistory((h) => h.slice(0, -1));
        setSel(null);
        setDirty(true);
    };
    const flash = (msg: string) => { setHint(msg); window.setTimeout(() => setHint((h) => (h === msg ? null : h)), 2600); };

    // Coordenadas del puntero en unidades de grilla
    const toGrid = (clientX: number, clientY: number) => {
        const svg = svgRef.current;
        const m = svg?.getScreenCTM();
        if (!svg || !m) return { x: 0, y: 0 };
        const p = new DOMPoint(clientX, clientY).matrixTransform(m.inverse());
        return { x: p.x, y: p.y };
    };
    const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));

    const onBackgroundDown = (e: ReactPointerEvent<SVGSVGElement>) => {
        if (!floor || !floors) return;
        const p = toGrid(e.clientX, e.clientY);
        if (tool === "table") {
            if (floor.tables.length >= PLAN.tables) return flash(PLAN_ERRORS.TOO_MANY_TABLES);
            const s = SHAPES[shape];
            const t: PlanTable = {
                key: newKey(), label: nextTableLabel(floors), shape, rot: 0, seats: s.seats,
                x: clamp(Math.round(p.x - s.w / 2), 0, floor.width - s.w), y: clamp(Math.round(p.y - s.h / 2), 0, floor.height - s.h),
            };
            if (!fits(floor, t)) return flash("No entra ahí: pisa otra mesa.");
            updateFloor((f) => ({ ...f, tables: [...f.tables, t] }));
            setSel({ kind: "table", key: t.key });
        } else if (tool === "wall") {
            if (floor.walls.length >= PLAN.walls) return flash(`Máximo ${PLAN.walls} paredes por planta.`);
            const x = clamp(Math.round(p.x), 0, floor.width), y = clamp(Math.round(p.y), 0, floor.height);
            e.currentTarget.setPointerCapture(e.pointerId);
            setDrag({ kind: "wall", x1: x, y1: y, x2: x, y2: y });
        } else if (tool === "label") {
            if (floor.labels.length >= PLAN.labels) return flash(`Máximo ${PLAN.labels} rótulos por planta.`);
            const l: PlanLabel = { x: clamp(Math.round(p.x), 0, floor.width), y: clamp(Math.round(p.y), 0, floor.height), text: "Rótulo" };
            updateFloor((f) => ({ ...f, labels: [...f.labels, l] }));
            setSel({ kind: "label", index: floor.labels.length });
            setTool("select");
        } else {
            setSel(null);
        }
    };

    const onTableDown = (e: ReactPointerEvent, t: PlanTable) => {
        e.stopPropagation();
        if (tool === "erase") { updateFloor((f) => ({ ...f, tables: f.tables.filter((o) => o.key !== t.key) })); setSel(null); return; }
        if (tool !== "select") { setTool("select"); }
        const p = toGrid(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        setSel({ kind: "table", key: t.key });
        setDrag({ kind: "table", key: t.key, dx: p.x - t.x, dy: p.y - t.y, x: t.x, y: t.y, moved: false });
    };
    const onLabelDown = (e: ReactPointerEvent, index: number) => {
        e.stopPropagation();
        if (!floor) return;
        if (tool === "erase") { updateFloor((f) => ({ ...f, labels: f.labels.filter((_, i) => i !== index) })); setSel(null); return; }
        const l = floor.labels[index];
        const p = toGrid(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        setSel({ kind: "label", index });
        setDrag({ kind: "label", index, dx: p.x - l.x, dy: p.y - l.y, x: l.x, y: l.y });
    };
    const onWallDown = (e: ReactPointerEvent, index: number) => {
        if (tool === "erase") {
            e.stopPropagation();
            updateFloor((f) => ({ ...f, walls: f.walls.filter((_, i) => i !== index) }));
            setSel(null);
            return;
        }
        if (tool !== "select") return; // con "Pared" se puede arrancar una pared nueva encima de otra
        e.stopPropagation();
        const p = toGrid(e.clientX, e.clientY);
        svgRef.current?.setPointerCapture(e.pointerId);
        setSel({ kind: "wall", index });
        setDrag({ kind: "wallMove", index, sx: Math.round(p.x), sy: Math.round(p.y), ox: 0, oy: 0 });
    };
    const onHandleDown = (e: ReactPointerEvent, index: number, end: 1 | 2) => {
        e.stopPropagation();
        if (!floor) return;
        const w = floor.walls[index];
        svgRef.current?.setPointerCapture(e.pointerId);
        setDrag({ kind: "wallEnd", index, end, x: end === 1 ? w.x1 : w.x2, y: end === 1 ? w.y1 : w.y2 });
    };
    // Pared con el arrastre en curso aplicado (para dibujarla mientras se mueve)
    const wallPreview = (w: PlanWall, i: number): PlanWall => {
        if (drag?.kind === "wallMove" && drag.index === i) return { x1: w.x1 + drag.ox, y1: w.y1 + drag.oy, x2: w.x2 + drag.ox, y2: w.y2 + drag.oy };
        if (drag?.kind === "wallEnd" && drag.index === i) return drag.end === 1 ? { ...w, x1: drag.x, y1: drag.y } : { ...w, x2: drag.x, y2: drag.y };
        return w;
    };

    const onMove = (e: ReactPointerEvent) => {
        if (!drag || !floor) return;
        const p = toGrid(e.clientX, e.clientY);
        if (drag.kind === "table") {
            const t = floor.tables.find((o) => o.key === drag.key);
            if (!t) return;
            const s = sizeOf(t);
            const x = clamp(Math.round(p.x - drag.dx), 0, floor.width - s.w), y = clamp(Math.round(p.y - drag.dy), 0, floor.height - s.h);
            if (x !== drag.x || y !== drag.y) setDrag({ ...drag, x, y, moved: true });
        } else if (drag.kind === "label") {
            setDrag({ ...drag, x: clamp(Math.round(p.x - drag.dx), 0, floor.width), y: clamp(Math.round(p.y - drag.dy), 0, floor.height) });
        } else if (drag.kind === "wallMove") {
            const w = floor.walls[drag.index];
            if (!w) return;
            const { dx, dy } = wallShift(w, floor, Math.round(p.x) - drag.sx, Math.round(p.y) - drag.sy);
            if (dx !== drag.ox || dy !== drag.oy) setDrag({ ...drag, ox: dx, oy: dy });
        } else if (drag.kind === "wallEnd") {
            const w = floor.walls[drag.index];
            if (!w) return;
            const fixed = drag.end === 1 ? { x: w.x2, y: w.y2 } : { x: w.x1, y: w.y1 };
            const pt = straight(fixed.x, fixed.y, clamp(Math.round(p.x), 0, floor.width), clamp(Math.round(p.y), 0, floor.height));
            if (pt.x !== drag.x || pt.y !== drag.y) setDrag({ ...drag, x: pt.x, y: pt.y });
        } else {
            let x2 = clamp(Math.round(p.x), 0, floor.width), y2 = clamp(Math.round(p.y), 0, floor.height);
            if (Math.abs(x2 - drag.x1) >= Math.abs(y2 - drag.y1)) y2 = drag.y1; else x2 = drag.x1;
            setDrag({ ...drag, x2, y2 });
        }
    };
    const onUp = () => {
        if (!drag || !floor) return;
        if (drag.kind === "table" && drag.moved) {
            const t = floor.tables.find((o) => o.key === drag.key);
            if (t && fits(floor, { ...t, x: drag.x, y: drag.y }, t.key)) {
                updateFloor((f) => ({ ...f, tables: f.tables.map((o) => (o.key === t.key ? { ...o, x: drag.x, y: drag.y } : o)) }));
            } else flash("Ahí pisa otra mesa: volvió a su lugar.");
        } else if (drag.kind === "label") {
            const l = floor.labels[drag.index];
            if (l && (l.x !== drag.x || l.y !== drag.y)) updateFloor((f) => ({ ...f, labels: f.labels.map((o, i) => (i === drag.index ? { ...o, x: drag.x, y: drag.y } : o)) }));
        } else if (drag.kind === "wallMove" && (drag.ox || drag.oy)) {
            const moved = wallPreview(floor.walls[drag.index], drag.index);
            updateFloor((f) => ({ ...f, walls: f.walls.map((w, i) => (i === drag.index ? moved : w)) }));
        } else if (drag.kind === "wallEnd") {
            const w = floor.walls[drag.index];
            const next = wallPreview(w, drag.index);
            if (next.x1 === next.x2 && next.y1 === next.y2) flash("La pared no puede quedar sin largo: volvió como estaba.");
            else if (next.x1 !== w.x1 || next.y1 !== w.y1 || next.x2 !== w.x2 || next.y2 !== w.y2) {
                updateFloor((f) => ({ ...f, walls: f.walls.map((o, i) => (i === drag.index ? next : o)) }));
            }
        } else if (drag.kind === "wall" && (drag.x1 !== drag.x2 || drag.y1 !== drag.y2)) {
            const w = { x1: drag.x1, y1: drag.y1, x2: drag.x2, y2: drag.y2 };
            updateFloor((f) => ({ ...f, walls: [...f.walls, w] }));
        }
        setDrag(null);
    };

    const selTable = sel?.kind === "table" ? floor?.tables.find((t) => t.key === sel.key) ?? null : null;
    const selLabel = sel?.kind === "label" ? floor?.labels[sel.index] ?? null : null;
    const selWall = sel?.kind === "wall" ? floor?.walls[sel.index] ?? null : null;
    const removeWall = (index: number) => { updateFloor((f) => ({ ...f, walls: f.walls.filter((_, i) => i !== index) })); setSel(null); };
    const patchTable = (patch: Partial<PlanTable>) => {
        if (!selTable || !floor) return;
        const next = { ...selTable, ...patch };
        if ((patch.rot !== undefined || patch.shape !== undefined) && !fits(floor, next, selTable.key)) return flash("Girada no entra: hacele lugar primero.");
        updateFloor((f) => ({ ...f, tables: f.tables.map((t) => (t.key === selTable.key ? next : t)) }));
    };

    // Teclado: flechas mueven, R gira, Supr borra (la mesa o pared elegida)
    const onKey = (e: KeyboardEvent<HTMLDivElement>) => {
        const tag = (e.target as HTMLElement).tagName;
        if (!floor || tag === "INPUT" || tag === "SELECT") return;
        const moves: Record<string, [number, number]> = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] };
        if (selWall && sel?.kind === "wall") {
            if (moves[e.key]) {
                e.preventDefault();
                const { dx, dy } = wallShift(selWall, floor, moves[e.key][0], moves[e.key][1]);
                if (dx || dy) updateFloor((f) => ({ ...f, walls: f.walls.map((w, i) => (i === sel.index ? { x1: w.x1 + dx, y1: w.y1 + dy, x2: w.x2 + dx, y2: w.y2 + dy } : w)) }));
            } else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); removeWall(sel.index); }
            return;
        }
        if (!selTable) return;
        if (moves[e.key]) {
            e.preventDefault();
            const n = { ...selTable, x: selTable.x + moves[e.key][0], y: selTable.y + moves[e.key][1] };
            if (fits(floor, n, selTable.key)) patchTable({ x: n.x, y: n.y });
        } else if (e.key === "r" || e.key === "R") patchTable({ rot: selTable.rot === 90 ? 0 : 90 });
        else if (e.key === "Delete" || e.key === "Backspace") { e.preventDefault(); updateFloor((f) => ({ ...f, tables: f.tables.filter((t) => t.key !== selTable.key) })); setSel(null); }
    };

    const resizeFloor = (patch: { width?: number; height?: number }) => {
        if (!floor) return;
        const next = { ...floor, ...patch };
        const outside = next.tables.some((t) => !fits({ ...next, tables: [] }, t)) || next.walls.some((w) => Math.max(w.x1, w.x2) > next.width || Math.max(w.y1, w.y2) > next.height)
            || next.labels.some((l) => l.x > next.width || l.y > next.height);
        if (outside) return flash("Hay elementos en esa zona: movelos antes de achicar.");
        updateFloor(() => next);
    };
    const addFloor = () => {
        if (!floors || floors.length >= PLAN.floors) return;
        const f = blankFloor(`Planta ${floors.length + 1}`);
        commit([...floors, f]);
        setFloorKey(f.key);
        setSel(null);
    };
    const removeFloor = () => {
        if (!floors || !floor || floors.length < 2) return;
        if (floor.tables.length) return flash("Quitá las mesas de esta planta antes de borrarla.");
        const rest = floors.filter((f) => f.key !== floor.key);
        commit(rest);
        setFloorKey(rest[0].key);
    };

    const issue = floors ? planIssue(floors) : null;
    const save = async () => {
        if (!floors) return;
        if (issue) return act.setError(issue);
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        // Solo los campos que el back acepta (lista blanca también acá)
        const clean = floors.map((f) => ({
            key: f.key, name: f.name.trim(), width: f.width, height: f.height,
            tables: f.tables.map((t) => ({ key: t.key, label: t.label.trim(), shape: t.shape, x: t.x, y: t.y, rot: t.rot, seats: t.seats })),
            walls: f.walls.map((w) => ({ x1: w.x1, y1: w.y1, x2: w.x2, y2: w.y2 })),
            labels: f.labels.map((l) => ({ x: l.x, y: l.y, text: l.text.trim() })),
        }));
        const sentPin = pin;
        setPin("");
        try {
            act.setError(null);
            const { data } = await http.put(`/admin/branches/${encodeURIComponent(branchId)}/floor-plan`, { version, floors: clean, pin: sentPin });
            setVersion(Number(data?.version) || version + 1);
            setDirty(false);
            setHistory([]);
            act.setOk("Plano guardado. Los equipos del local ya ven el nuevo.");
        } catch (err) {
            const code = (err as any)?.response?.data?.code;
            if (code && PLAN_ERRORS[code]) return act.setError(PLAN_ERRORS[code]);
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else act.setError(e.message);
        }
    };

    if (!branches.length) return <section className="ad-section"><p className="ad-empty">Primero creá un local.</p></section>;

    const seatsTotal = floors?.reduce((n, f) => n + f.tables.reduce((m, t) => m + t.seats, 0), 0) ?? 0;
    const tablesTotal = floors?.reduce((n, f) => n + f.tables.length, 0) ?? 0;
    const shownTables = floor?.tables.map((t) => (drag?.kind === "table" && drag.key === t.key ? { ...t, x: drag.x, y: drag.y } : t)) ?? [];
    const dragInvalid = drag?.kind === "table" && floor ? (() => { const t = floor.tables.find((o) => o.key === drag.key); return !!t && !fits(floor, { ...t, x: drag.x, y: drag.y }, t.key); })() : false;

    return (
        <section className="ad-section" aria-labelledby="ad-pl-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>03</span> / Plano · {tablesTotal} mesas · {seatsTotal} comensales</p>
                    <h1 id="ad-pl-title" className="ad-title">Mesas y salón</h1>
                </div>
                {branches.length > 1 && (
                    <label className="ad-field"><span className="ad-label">Local</span>
                        <select className="ad-input" value={branchId} disabled={dirty} onChange={(e) => setBranchId(e.target.value)}>
                            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select></label>
                )}
            </header>
            <p className="ad-text">Dibujá cada planta como la ve el camarero: mesas con su número, paredes y rótulos. El tamaño de cada mesa sale de su forma (un bloque, cuatro personas; dos, seis; tres, ocho).</p>

            {loadError && <Notice kind="error">{loadError}</Notice>}
            {!floors && !loadError && <p className="ad-meta">Cargando plano…</p>}

            {floors && floor && (
                <div className="ad-plan" ref={planRef} tabIndex={-1} onKeyDown={onKey}>
                    <div className="ad-plan-floors" role="tablist" aria-label="Plantas">
                        {floors.map((f) => (
                            <button key={f.key} type="button" role="tab" aria-selected={f.key === floor.key}
                                className={`ad-day ${f.key === floor.key ? "ad-day--on" : ""}`} onClick={() => { setFloorKey(f.key); setSel(null); }}>
                                {f.name || "Sin nombre"}
                            </button>
                        ))}
                        {floors.length < PLAN.floors && <button type="button" className="ad-preset" onClick={addFloor}>+ Planta</button>}
                    </div>

                    <div className="ad-grid">
                        <label className="ad-field"><span className="ad-label">Nombre de la planta</span>
                            <input className="ad-input" maxLength={40} value={floor.name} onChange={(e) => updateFloor((f) => ({ ...f, name: e.target.value }))} /></label>
                        <label className="ad-field"><span className="ad-label">Ancho (celdas)</span>
                            <input className="ad-input" type="number" min={PLAN.minW} max={PLAN.maxW} value={floor.width}
                                onChange={(e) => resizeFloor({ width: clamp(Number(e.target.value) || PLAN.minW, PLAN.minW, PLAN.maxW) })} /></label>
                        <label className="ad-field"><span className="ad-label">Largo (celdas)</span>
                            <input className="ad-input" type="number" min={PLAN.minH} max={PLAN.maxH} value={floor.height}
                                onChange={(e) => resizeFloor({ height: clamp(Number(e.target.value) || PLAN.minH, PLAN.minH, PLAN.maxH) })} /></label>
                    </div>

                    <div className="ad-plan-tools">
                        <div className="ad-presets" role="toolbar" aria-label="Herramientas del plano">
                            {TOOLS.map((t) => (
                                <button key={t.id} type="button" aria-pressed={tool === t.id} className={`ad-day ${tool === t.id ? "ad-day--on" : ""}`}
                                    onClick={() => { setTool(t.id); setSel(null); }}>{t.label}</button>
                            ))}
                        </div>
                        <div className="ad-actions ad-actions--tight">
                            <button type="button" className="ad-line" disabled={!history.length} onClick={undo}>Deshacer</button>
                            {floors.length > 1 && <button type="button" className="ad-line ad-line--danger" onClick={removeFloor}>Borrar planta</button>}
                        </div>
                    </div>
                    {tool === "table" && (
                        <div className="ad-presets" aria-label="Forma de la mesa">
                            {(Object.keys(SHAPES) as Shape[]).map((s) => (
                                <button key={s} type="button" aria-pressed={shape === s} className={`ad-preset ${shape === s ? "ad-preset--on" : ""}`} onClick={() => setShape(s)}>{SHAPES[s].label}</button>
                            ))}
                        </div>
                    )}
                    <p className="ad-meta" aria-live="polite">{hint ?? TOOLS.find((t) => t.id === tool)?.hint}</p>

                    <div className="ad-plan-stage">
                        <svg ref={svgRef} className={`ad-plan-svg ad-plan-svg--${tool}`} viewBox={`-1 -1 ${floor.width + 2} ${floor.height + 2}`}
                            role="img" aria-label={`Plano de ${floor.name}: ${floor.tables.length} mesas`}
                            onPointerDownCapture={() => planRef.current?.focus({ preventScroll: true })}
                            onPointerDown={onBackgroundDown} onPointerMove={onMove} onPointerUp={onUp} onPointerCancel={() => setDrag(null)}>
                            <rect className="ad-plan-floor" x={0} y={0} width={floor.width} height={floor.height} />
                            <g className="ad-plan-grid">
                                {Array.from({ length: floor.width - 1 }, (_, i) => <line key={`v${i}`} x1={i + 1} y1={0} x2={i + 1} y2={floor.height} />)}
                                {Array.from({ length: floor.height - 1 }, (_, i) => <line key={`h${i}`} x1={0} y1={i + 1} x2={floor.width} y2={i + 1} />)}
                            </g>
                            {floor.walls.map((raw, i) => {
                                const w = wallPreview(raw, i);
                                const on = sel?.kind === "wall" && sel.index === i;
                                return (
                                    <g key={i} className="ad-plan-wall-g" onPointerDown={(e) => onWallDown(e, i)}>
                                        <line className="ad-plan-wall-hit" x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />
                                        <line className={`ad-plan-wall ${on ? "ad-plan-wall--on" : ""}`} x1={w.x1} y1={w.y1} x2={w.x2} y2={w.y2} />
                                    </g>
                                );
                            })}
                            {drag?.kind === "wall" && <line className="ad-plan-wall ad-plan-wall--draft" x1={drag.x1} y1={drag.y1} x2={drag.x2} y2={drag.y2} />}
                            {shownTables.map((t) => (
                                <g key={t.key} onPointerDown={(e) => onTableDown(e, t)} className="ad-plan-hit">
                                    <TableShape t={t} state={drag?.kind === "table" && drag.key === t.key && dragInvalid ? "invalid" : selTable?.key === t.key ? "selected" : "idle"} />
                                </g>
                            ))}
                            {floor.labels.map((l, i) => {
                                const pos = drag?.kind === "label" && drag.index === i ? drag : l;
                                return (
                                    <text key={i} className={`ad-plan-label ${sel?.kind === "label" && sel.index === i ? "ad-plan-label--on" : ""}`}
                                        x={pos.x} y={pos.y} onPointerDown={(e) => onLabelDown(e, i)}>{l.text || "…"}</text>
                                );
                            })}
                            {selWall && sel?.kind === "wall" && tool === "select" && (() => {
                                const w = wallPreview(selWall, sel.index);
                                return ([1, 2] as const).map((end) => (
                                    <circle key={end} className="ad-plan-handle" cx={end === 1 ? w.x1 : w.x2} cy={end === 1 ? w.y1 : w.y2} r={0.34}
                                        onPointerDown={(e) => onHandleDown(e, sel.index, end)} />
                                ));
                            })()}
                        </svg>
                    </div>

                    {selTable && (
                        <div className="ad-sign-bar ad-plan-edit" aria-label={`Mesa ${selTable.label}`}>
                            <label className="ad-field"><span className="ad-label">Mesa</span>
                                <input className="ad-input" maxLength={12} value={selTable.label} onChange={(e) => patchTable({ label: e.target.value })} /></label>
                            <label className="ad-field"><span className="ad-label">Comensales</span>
                                <select className="ad-input" value={selTable.seats} onChange={(e) => patchTable({ seats: Number(e.target.value) })}>
                                    {Array.from({ length: SHAPES[selTable.shape].maxSeats }, (_, i) => <option key={i} value={i + 1}>{i + 1}</option>)}
                                </select></label>
                            <span className="ad-row-sub">{SHAPES[selTable.shape].label}</span>
                            {selTable.shape !== "round" && selTable.shape !== "single" && selTable.shape !== "bar" && selTable.shape !== "square" &&
                                <button type="button" className="ad-line" onClick={() => patchTable({ rot: selTable.rot === 90 ? 0 : 90 })}>Girar</button>}
                            <button type="button" className="ad-line ad-line--danger" onClick={() => { updateFloor((f) => ({ ...f, tables: f.tables.filter((t) => t.key !== selTable.key) })); setSel(null); }}>Quitar mesa</button>
                        </div>
                    )}
                    {selWall && sel?.kind === "wall" && (
                        <div className="ad-sign-bar ad-plan-edit" aria-label="Pared elegida">
                            <span className="ad-row-name ad-row-name--small">Pared · {Math.abs(selWall.x2 - selWall.x1) + Math.abs(selWall.y2 - selWall.y1)} celdas</span>
                            <span className="ad-row-sub">Arrastrala para moverla o estirala desde las puntas. Con el teclado: flechas.</span>
                            <button type="button" className="ad-line ad-line--danger" onClick={() => removeWall(sel.index)}>Quitar pared</button>
                        </div>
                    )}
                    {selLabel && sel?.kind === "label" && (
                        <div className="ad-sign-bar ad-plan-edit">
                            <label className="ad-field ad-field--grow"><span className="ad-label">Rótulo</span>
                                <input className="ad-input" maxLength={30} value={selLabel.text} autoFocus
                                    onChange={(e) => updateFloor((f) => ({ ...f, labels: f.labels.map((l, i) => (i === sel.index ? { ...l, text: e.target.value } : l)) }))} /></label>
                            <button type="button" className="ad-line ad-line--danger" onClick={() => { updateFloor((f) => ({ ...f, labels: f.labels.filter((_, i) => i !== sel.index) })); setSel(null); }}>Quitar rótulo</button>
                        </div>
                    )}

                    <details className="ad-plan-list">
                        <summary className="ad-line">Ver mesas en lista ({floor.tables.length})</summary>
                        <ul className="ad-slot-list">
                            {floor.tables.map((t) => (
                                <li key={t.key} className="ad-slot-row">
                                    <button type="button" className="ad-slot-days ad-plan-pick" onClick={() => { setTool("select"); setSel({ kind: "table", key: t.key }); }}>Mesa {t.label}</button>
                                    <span className="ad-slot-channel">{SHAPES[t.shape].label}</span>
                                    <span className="ad-slot-time">{t.seats} comensales</span>
                                </li>
                            ))}
                        </ul>
                    </details>

                    {issue && dirty && <Notice kind="error">{issue}</Notice>}
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    {act.ok && <Notice kind="ok">{act.ok}</Notice>}
                    <div className="ad-sign-bar">
                        <PinInput id="ad-plan-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                        <button type="button" className="ad-line ad-line--main" disabled={!dirty || !!issue} onClick={save}>Firmar y guardar plano</button>
                        {dirty && <button type="button" className="ad-line" onClick={() => load(branchId)}>Descartar cambios</button>}
                        {dirty && <span className="ad-meta">Cambios sin guardar</span>}
                    </div>
                </div>
            )}
        </section>
    );
}