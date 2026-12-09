import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import "./schedule.css";

// ─────────────────────────────────────────────────────────────────────────────
// Horarios del personal: lo usan el panel del dueño (/admin, con su clave de
// firma) y el equipo del local (Caja / Encargado habilitado, con SU clave).
// Cada uno pasa su "api".
//
//   Semana     una fila por persona y una columna por día; tocar una celda
//              cambia ese día (excepción, libre o volver al horario habitual)
//   Mes        siempre arranca en el mes actual (la fecha la da el servidor) y
//              se puede ir a cualquier mes, con bisiestos y meses de 28 a 31 días
//   Horarios   fijos por días de la semana o rangos (semana, quincena, mes o a medida)
//   Ausencias  vacaciones, baja, permiso, día libre
//   Hoy        quién fichó, quién llegó tarde y quién no vino
//
// Lo que se cambia queda en borrador hasta "Publicar": los empleados ven lo
// publicado. Los días que ya pasaron no se cambian desde el equipo (el back lo
// vuelve a validar todo: permisos, fechas, turnos superpuestos, el pasado).
// ─────────────────────────────────────────────────────────────────────────────

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
export interface Shift { start: string; end: string }
export interface SchedEmployee { id: string; name: string; role: string; active: boolean; contractMin?: number | null }
export interface Cell {
    shifts: Shift[]; min: number; source: "absence" | "day" | "rule" | null; ruleId: string | null; dayId: string | null;
    absence: string | null; absenceId: string | null; changed: boolean; warn: string[];
}
export interface Rule {
    id: string; name: string; kind: "fixed" | "range"; period: "week" | "fortnight" | "month" | "custom"; from: string | null; to: string | null;
    target: { all: boolean; roles: string[]; employeeIds: string[] }; days: { day: number; shifts: Shift[] }[];
    dirty: boolean; removed: boolean; published: boolean; updatedBy: string; updatedAt: string;
}
export interface AbsenceItem { id: string; employeeId: string; type: string; from: string; to: string; note: string; by: string }
export interface Calendar {
    today: string; timezone: string; from: string; to: string; days: string[]; employees: SchedEmployee[];
    cells: Record<string, Record<string, Cell>>; rules: Rule[]; absences: AbsenceItem[]; pending: number;
}
export interface RuleBody { name: string; kind: Rule["kind"]; period: Rule["period"]; from: string | null; to: string | null; target: Rule["target"]; days: Rule["days"] }
export interface DayEntry {
    id: string; in: string; out: string | null; min: number; status: "open" | "closed" | "auto_closed" | "voided"; source: "clock" | "manual";
    corrected: boolean; voidReason: string | null; inDistanceM: number | null; outDistanceM: number | null;
    outOutside?: boolean; systemOut?: string | null; lastActivityAt?: string | null;
}
// Parte de la jornada para revisar. Las horas cuentan hasta que el dueño las rechace.
export type ReviewKind = "early" | "extra" | "outside" | "forgot";
export interface Review {
    kind: ReviewKind; entryId: string; min: number; status: "pending" | "authorized" | "approved" | "rejected";
    decision: { status: string; by: string; role: string; at: string; note: string } | null;
    open?: boolean; noShift?: boolean; proposedOut?: string | null; realOut?: string | null; distanceM?: number | null; lastActivityAt?: string | null;
}
export interface DayReport {
    date: string; planned: (Shift & { min: number })[]; plannedMin: number; plannedDueMin: number; absence: string | null;
    entries: DayEntry[]; workedMin: number; lateMin: number; earlyMin: number; status: DayStatus; rejections?: number;
    computableMin?: number; arrivedEarlyMin?: number; reviews?: Review[];
}
export type DayStatus = "ok" | "tarde" | "falta" | "ausencia" | "libre" | "extra" | "sin_salida" | "trabajando" | "pendiente";
export interface Attendance { today: string; timezone: string; date: string; graceMin: number; employees: { id: string; name: string; role: string; day: DayReport }[] }

export interface ScheduleApi {
    calendar: (from: string, to: string) => Promise<Calendar>;
    saveRule: (id: string | null, body: RuleBody, pin: string) => Promise<void>;
    removeRule: (id: string, pin: string) => Promise<void>;
    setDays: (body: { employeeIds: string[]; dates: string[]; shifts: Shift[]; note: string }, pin: string) => Promise<void>;
    removeDays: (body: { employeeIds: string[]; dates: string[] }, pin: string) => Promise<void>;
    addAbsence: (body: { employeeId: string; type: string; from: string; to: string; note: string }, pin: string) => Promise<void>;
    removeAbsence: (id: string, pin: string) => Promise<void>;
    copyWeek: (body: { fromMonday: string; toMonday: string }, pin: string) => Promise<void>;
    publish: (pin: string) => Promise<void>;
    discard: (pin: string) => Promise<void>;
    attendance?: (date: string) => Promise<Attendance>;
    authorize?: (entryId: string, kind: "early" | "extra", pin: string) => Promise<void>; // Caja / Encargado
}

// ── Textos ────────────────────────────────────────────────────────────────────
export const SCHED_ROLES: Record<string, string> = { encargado: "Encargado", caja: "Caja", camarero: "Sala", cocina: "Cocina", barra: "Barra" };
export const ABSENCE_LABELS: Record<string, string> = { vacaciones: "Vacaciones", baja: "Baja", permiso: "Permiso", libre: "Día libre", otro: "Otro" };
export const STATUS_LABELS: Record<DayStatus, string> = {
    ok: "Cumplió", tarde: "Llegó tarde", falta: "Faltó", ausencia: "Ausencia", libre: "Libre", extra: "Trabajó en su día libre",
    sin_salida: "Sin salida", trabajando: "Trabajando", pendiente: "Por empezar",
};
const WARN_LABELS: Record<string, string> = {
    descanso: "Menos de 12 h de descanso desde la jornada anterior",
    jornada: "Más de 9 h de trabajo en el día",
    semanal: "La semana no tiene un día y medio seguido libre",
};
const WARN_SHORT: Record<string, string> = { descanso: "Poco descanso", jornada: "Más de 9 h", semanal: "Sin descanso semanal" };
const PERIOD_LABELS: Record<Rule["period"], string> = { week: "Semana", fortnight: "Quincena", month: "Mes", custom: "A medida" };

// Mensajes de los códigos de horarios (los dos lados los usan)
export function scheduleMessage(code: unknown, data: Record<string, unknown> = {}): string | null {
    switch (code) {
        case "PAST_LOCKED": return "Los días que ya pasaron solo los puede cambiar el dueño (cambiarían horas ya trabajadas).";
        case "RULE_LIMIT": return `Máximo ${data.max ?? 300} horarios por local.`;
        case "INVALID_EMPLOYEES": return "Alguna persona ya no trabaja en este local. Recargá y volvé a elegir.";
        case "ABSENCE_OVERLAP": return "Esa persona ya tiene una ausencia en esas fechas.";
        case "SCHEDULING_DISABLED": return "Los horarios no están activados. Los activa el dueño desde su panel.";
        case "NEEDS_INTERNET": return "Sin internet no se pueden cambiar horarios.";
        case "ENTRY_IN_FUTURE": return "El fichaje no puede quedar en el futuro.";
        case "ENTRY_TOO_OLD": return "Ese fichaje es de hace más de 400 días.";
        case "ENTRY_INVALID_SPAN": return "La salida tiene que ser después de la entrada y la jornada, de menos de 24 h.";
        case "ENTRY_OVERLAP": return "Pisa otro fichaje de la misma persona.";
        case "ENTRY_CHANGED": return "El fichaje cambió mientras tanto. Recargá y probá de nuevo.";
        case "LOCATION_INACCURATE": return `La ubicación es poco precisa (±${data.accuracyM ?? "?"} m; hace falta ±${data.maxM ?? 100} m o menos). Activá el GPS o salí a la puerta y probá de nuevo.`;
    }
    return null;
}

// ── Fechas (texto "AAAA-MM-DD" del local; cuentas con Date.UTC) ──────────────
const pad = (n: number) => String(n).padStart(2, "0");
const utc = (ymd: string) => { const [y, m, d] = ymd.split("-").map(Number); return Date.UTC(y, m - 1, d); };
export const addDays = (ymd: string, n: number) => new Date(utc(ymd) + n * 86_400_000).toISOString().slice(0, 10);
export const weekdayOf = (ymd: string) => new Date(utc(ymd)).getUTCDay();
export const mondayOf = (ymd: string) => addDays(ymd, -((weekdayOf(ymd) + 6) % 7));
export const monthStart = (ymd: string) => `${ymd.slice(0, 7)}-01`;
export const monthEnd = (ymd: string) => { const [y, m] = ymd.split("-").map(Number); return `${y}-${pad(m)}-${pad(new Date(Date.UTC(y, m, 0)).getUTCDate())}`; };
export const addMonths = (ymd: string, n: number) => { const [y, m] = ymd.split("-").map(Number); const d = new Date(Date.UTC(y, m - 1 + n, 1)); return d.toISOString().slice(0, 10); };
export const daysBetween = (a: string, b: string) => Math.round((utc(b) - utc(a)) / 86_400_000);
export const fortnightOf = (ymd: string): [string, string] => (Number(ymd.slice(8)) <= 15 ? [monthStart(ymd), `${ymd.slice(0, 7)}-15`] : [`${ymd.slice(0, 7)}-16`, monthEnd(ymd)]);
const fmtUtc = (ymd: string, o: Intl.DateTimeFormatOptions) => new Intl.DateTimeFormat("es-ES", { ...o, timeZone: "UTC" }).format(new Date(utc(ymd)));
export const dayLong = (ymd: string) => fmtUtc(ymd, { weekday: "long", day: "numeric", month: "long" });
export const dayShort = (ymd: string) => fmtUtc(ymd, { weekday: "short", day: "numeric" });
export const monthTitle = (ymd: string) => fmtUtc(ymd, { month: "long", year: "numeric" });
export const dateShort = (ymd: string) => fmtUtc(ymd, { day: "numeric", month: "short" });
// Hoy aproximado en la zona del local con la hora del equipo: solo para el primer pedido,
// después manda la fecha del servidor
export const approxToday = (tz?: string) => {
    try {
        const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
        const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
        return `${g("year")}-${g("month")}-${g("day")}`;
    } catch { return new Date().toISOString().slice(0, 10); }
};
// Horas y minutos exactos: 2459 min = "40 h 59 min" (nunca se redondea a la hora)
export const fmtMin = (min: number) => { const a = Math.abs(Math.round(min)); const h = Math.floor(a / 60), m = a % 60; return m ? `${h} h ${m} min` : `${h} h`; };
// En decimal, para liquidar: 2459 min = "40,98 h"
export const fmtDec = (min: number) => `${(Math.round(min) / 60).toFixed(2).replace(".", ",")} h`;
export const REVIEW_LABELS: Record<ReviewKind, string> = { early: "Entró antes de hora", extra: "Horas extra", outside: "Salida fichada lejos del local", forgot: "Se olvidó la salida" };
export const REVIEW_STATUS: Record<Review["status"], string> = { pending: "Pendiente", authorized: "Autorizada", approved: "Aceptada", rejected: "No se cuenta" };
// Contrato contra lo planificado de la semana: solo informa, nunca impide
export function contractGap(plannedMin: number, contractMin?: number | null): { text: string; kind: "over" | "under" | "ok" } | null {
    if (!contractMin) return null;
    const d = plannedMin - contractMin;
    if (d === 0) return { text: `Contrato ${fmtMin(contractMin)} · justo`, kind: "ok" };
    return d > 0 ? { text: `Contrato ${fmtMin(contractMin)} · se pasa ${fmtMin(d)}`, kind: "over" } : { text: `Contrato ${fmtMin(contractMin)} · faltan ${fmtMin(-d)}`, kind: "under" };
}
export const shiftsText = (shifts: Shift[]) => shifts.map((s) => `${s.start}–${s.end}`).join(" · ");
export const timeIn = (iso: string | null, tz: string) =>
    iso ? new Intl.DateTimeFormat("es-ES", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "—";
const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_NAMES: Record<number, string> = { 1: "Lunes", 2: "Martes", 3: "Miércoles", 4: "Jueves", 5: "Viernes", 6: "Sábado", 0: "Domingo" };
const PIN_RE = /^\d{4,6}$/;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
// Mismas reglas que el back: hasta 3 tramos de 15 min a 16 h, sin pisarse
function shiftsProblem(shifts: Shift[]): string | null {
    const spans: [number, number][] = [];
    for (const s of shifts) {
        if (!/^\d{2}:\d{2}$/.test(s.start) || !/^\d{2}:\d{2}$/.test(s.end) || s.start === s.end) return "Completá la hora de entrada y de salida de cada tramo.";
        const a = toMin(s.start);
        let b = toMin(s.end);
        if (b <= a) b += 1440;
        if (b - a < 15 || b - a > 960) return "Cada tramo dura entre 15 min y 16 h.";
        spans.push([a, b]);
    }
    spans.sort((x, y) => x[0] - y[0]);
    for (let i = 1; i < spans.length; i++) if (spans[i][0] < spans[i - 1][1]) return "Dos tramos del mismo día se pisan.";
    return null;
}

// ── Piezas ────────────────────────────────────────────────────────────────────
function PinField({ label = "Clave", value, onChange, id }: { label?: string; value: string; onChange: (v: string) => void; id: string }) {
    return (
        <label className="hs-field hs-field--pin" htmlFor={id}><span>{label}</span>
            <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
    );
}

function ShiftsEditor({ value, onChange, idp }: { value: Shift[]; onChange: (v: Shift[]) => void; idp: string }) {
    const set = (i: number, k: keyof Shift, v: string) => onChange(value.map((s, j) => (j === i ? { ...s, [k]: v } : s)));
    return (
        <div className="hs-shifts">
            {value.map((s, i) => (
                <div key={i} className="hs-shift">
                    <label className="hs-field" htmlFor={`${idp}-s${i}`}><span>Entra</span><input id={`${idp}-s${i}`} type="time" step={300} value={s.start} onChange={(e) => set(i, "start", e.target.value)} /></label>
                    <label className="hs-field" htmlFor={`${idp}-e${i}`}><span>Sale</span><input id={`${idp}-e${i}`} type="time" step={300} value={s.end} onChange={(e) => set(i, "end", e.target.value)} /></label>
                    <button type="button" className="hs-act" onClick={() => onChange(value.filter((_, j) => j !== i))}>Quitar</button>
                </div>
            ))}
            {value.length < 3 && (
                <button type="button" className="hs-act" onClick={() => onChange([...value, value.length ? { start: "17:00", end: "23:00" } : { start: "09:00", end: "17:00" }])}>
                    {value.length ? "+ Otro tramo (horario partido)" : "+ Agregar horario"}
                </button>
            )}
            {value.length > 0 && value.some((s) => s.end && s.start && toMin(s.end) <= toMin(s.start)) && <p className="hs-meta">Termina al día siguiente (turno de noche).</p>}
        </div>
    );
}

function PeopleChecks({ employees, value, onChange, idp, legend = "Personas" }: { employees: SchedEmployee[]; value: string[]; onChange: (v: string[]) => void; idp: string; legend?: string }) {
    const toggle = (id: string) => onChange(value.includes(id) ? value.filter((x) => x !== id) : [...value, id]);
    return (
        <fieldset className="hs-fieldset">
            <legend className="hs-label">{legend}</legend>
            <div className="hs-checks">
                {employees.map((e) => (
                    <label key={e.id} className="hs-check" htmlFor={`${idp}-${e.id}`}>
                        <input id={`${idp}-${e.id}`} type="checkbox" checked={value.includes(e.id)} onChange={() => toggle(e.id)} />
                        <span>{e.name} <span className="hs-dim">· {SCHED_ROLES[e.role] ?? e.role}</span></span>
                    </label>
                ))}
            </div>
        </fieldset>
    );
}

// Acción con clave: confirma y se borra la clave
function useSigned(errorText: (e: unknown) => string, onFatal?: (e: unknown) => void) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const run = async (fn: () => Promise<void>, msg: string) => {
        if (busy) return false;
        setBusy(true); setError(null); setOk(null);
        try { await fn(); setOk(msg); return true; }
        catch (e) { onFatal?.(e); setError(errorText(e)); return false; }
        finally { setBusy(false); }
    };
    return { busy, error, ok, setError, setOk, run };
}

// ═════════════════════════════════════════════════════════════════════════════
//  Componente principal
// ═════════════════════════════════════════════════════════════════════════════
type View = "semana" | "mes" | "horarios" | "ausencias" | "hoy";
type Editing =
    | { kind: "day"; employeeIds: string[]; date: string }
    | { kind: "rule"; rule: Rule | null }
    | { kind: "absence"; employeeId: string; from: string }
    | null;

export function Schedule({ api, errorText, onFatal, title = "Horarios", timezone, isOwner }: {
    api: ScheduleApi; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; title?: string;
    timezone?: string; isOwner: boolean; // el dueño puede cambiar días pasados
}) {
    const [view, setView] = useState<View>("semana");
    const [anchor, setAnchor] = useState<string>(() => approxToday(timezone));
    const [anchored, setAnchored] = useState(false); // ¿ya se ubicó con la fecha del servidor?
    const [cal, setCal] = useState<Calendar | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [editing, setEditing] = useState<Editing>(null);
    const [selected, setSelected] = useState<string | null>(null); // día elegido en el mes
    const act = useSigned(errorText, onFatal);
    const [pubPin, setPubPin] = useState("");

    // Rango a pedir según la vista: semana (lunes a domingo) o la grilla del mes (6 semanas como máximo)
    const range = useMemo((): [string, string] => {
        if (view === "mes") {
            const first = mondayOf(monthStart(anchor));
            const last = addDays(mondayOf(monthEnd(anchor)), 6);
            return [first, last];
        }
        const m = mondayOf(anchor);
        return [m, addDays(m, 6)];
    }, [view, anchor]);

    const load = useCallback(async () => {
        try {
            const c = await api.calendar(range[0], range[1]);
            setCal(c);
            setLoadError(null);
            // La primera vez manda la fecha del servidor: si el equipo tiene otra, se corrige
            if (!anchored) {
                setAnchored(true);
                const inRange = c.today >= range[0] && c.today <= range[1];
                if (!inRange) setAnchor(c.today);
            }
        } catch (e) { onFatal?.(e); setLoadError(errorText(e)); }
    }, [api, range, anchored, errorText, onFatal]);
    useEffect(() => { load(); }, [load]);

    const today = cal?.today ?? anchor;
    const tz = cal?.timezone ?? timezone ?? "UTC";
    const canEdit = (date: string) => isOwner || date >= today;
    const saved = async (msg: string) => { act.setOk(msg); setEditing(null); await load(); };

    const header = (
        <header className="hs-head">
            <h2 className="hs-title">{title}</h2>
            <nav className="hs-tabs" aria-label="Vistas de horarios">
                {([["semana", "Semana"], ["mes", "Mes"], ["horarios", "Horarios fijos y rangos"], ["ausencias", "Ausencias"], ...(api.attendance ? [["hoy", "Quién vino"]] : [])] as [View, string][]).map(([v, l]) => (
                    <button key={v} type="button" className={`hs-tab ${view === v ? "hs-tab--on" : ""}`} aria-pressed={view === v} onClick={() => { setView(v); setEditing(null); act.setOk(null); act.setError(null); }}>{l}</button>
                ))}
            </nav>
        </header>
    );

    const publishBar = cal && cal.pending > 0 && (
        <div className="hs-publish" role="status">
            <p className="hs-text"><b>{cal.pending} {cal.pending === 1 ? "cambio sin publicar" : "cambios sin publicar"}.</b> Los empleados siguen viendo el horario anterior hasta que publiques.</p>
            <div className="hs-row">
                <PinField id="hs-pub-pin" value={pubPin} onChange={setPubPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={act.busy || !PIN_RE.test(pubPin)}
                    onClick={() => { const p = pubPin; setPubPin(""); act.run(async () => { await api.publish(p); await load(); }, "Publicado: los empleados ya ven el horario nuevo."); }}>Publicar</button>
                <button type="button" className="hs-line hs-line--danger" disabled={act.busy || !PIN_RE.test(pubPin)}
                    onClick={() => { const p = pubPin; setPubPin(""); act.run(async () => { await api.discard(p); await load(); }, "Cambios descartados: quedó lo publicado."); }}>Descartar cambios</button>
            </div>
        </div>
    );

    if (loadError && !cal) return <section className="hs">{header}<p className="hs-notice" role="alert">{loadError}</p><button type="button" className="hs-line" onClick={load}>Reintentar</button></section>;
    if (!cal) return <section className="hs">{header}<p className="hs-meta">Cargando…</p></section>;

    const empName = (id: string) => cal.employees.find((e) => e.id === id)?.name ?? "—";
    let body: ReactNode = null;

    if (editing?.kind === "day") {
        body = <DayEditor cal={cal} api={api} edit={editing} canEdit={canEdit} isOwner={isOwner} errorText={errorText} onFatal={onFatal}
            onCancel={() => setEditing(null)} onDone={saved}
            onAbsence={(employeeId, from) => setEditing({ kind: "absence", employeeId, from })} />;
    } else if (editing?.kind === "rule") {
        body = <RuleEditor cal={cal} api={api} rule={editing.rule} isOwner={isOwner} errorText={errorText} onFatal={onFatal} onCancel={() => setEditing(null)} onDone={saved} />;
    } else if (editing?.kind === "absence") {
        body = <AbsenceEditor cal={cal} api={api} employeeId={editing.employeeId} from={editing.from} isOwner={isOwner} errorText={errorText} onFatal={onFatal} onCancel={() => setEditing(null)} onDone={saved} />;
    } else if (view === "semana") {
        const monday = mondayOf(anchor);
        const nextMonday = addDays(monday, 7);
        body = (
            <>
                <div className="hs-nav">
                    <button type="button" className="hs-act" onClick={() => setAnchor(addDays(anchor, -7))} aria-label="Semana anterior">←</button>
                    <p className="hs-navtitle">Semana del {dateShort(monday)} al {dateShort(addDays(monday, 6))}</p>
                    <button type="button" className="hs-act" onClick={() => setAnchor(addDays(anchor, 7))} aria-label="Semana siguiente">→</button>
                    {mondayOf(today) !== monday && <button type="button" className="hs-act" onClick={() => setAnchor(today)}>Esta semana</button>}
                </div>
                <WeekGrid cal={cal} today={today} onCell={(empId, date) => setEditing({ kind: "day", employeeIds: [empId], date })} />
                <CopyWeek monday={monday} nextMonday={nextMonday} disabled={!canEdit(addDays(nextMonday, 6))} isOwner={isOwner}
                    onCopy={(pin) => act.run(async () => { await api.copyWeek({ fromMonday: monday, toMonday: nextMonday }, pin); setAnchor(nextMonday); }, "Semana copiada a la siguiente (en borrador).")} busy={act.busy} />
            </>
        );
    } else if (view === "mes") {
        const days = cal.days;
        const month = anchor.slice(0, 7);
        const sel = selected && selected.slice(0, 7) === month ? selected : null;
        body = (
            <>
                <div className="hs-nav">
                    <button type="button" className="hs-act" onClick={() => setAnchor(addMonths(anchor, -1))} aria-label="Mes anterior">←</button>
                    <p className="hs-navtitle hs-cap">{monthTitle(anchor)}</p>
                    <button type="button" className="hs-act" onClick={() => setAnchor(addMonths(anchor, 1))} aria-label="Mes siguiente">→</button>
                    {today.slice(0, 7) !== month && <button type="button" className="hs-act" onClick={() => setAnchor(today)}>Este mes</button>}
                </div>
                <div className="hs-month" role="grid" aria-label={monthTitle(anchor)}>
                    {WEEK.map((d) => <span key={d} className="hs-month-head" role="columnheader">{DAY_NAMES[d].slice(0, 3)}</span>)}
                    {days.map((date) => {
                        const inMonth = date.slice(0, 7) === month;
                        const people = cal.employees.filter((e) => (cal.cells[e.id]?.[date]?.shifts.length ?? 0) > 0).length;
                        const away = cal.employees.filter((e) => cal.cells[e.id]?.[date]?.absence).length;
                        const warn = cal.employees.some((e) => (cal.cells[e.id]?.[date]?.warn.length ?? 0) > 0);
                        const changed = cal.employees.some((e) => cal.cells[e.id]?.[date]?.changed);
                        return (
                            <button key={date} type="button" role="gridcell" aria-selected={sel === date}
                                className={`hs-mday ${inMonth ? "" : "hs-mday--out"} ${date === today ? "hs-mday--today" : ""} ${sel === date ? "hs-mday--sel" : ""} ${changed ? "hs-mday--changed" : ""}`}
                                onClick={() => setSelected(date)} aria-label={`${dayLong(date)}: ${people} trabajan${away ? `, ${away} ausentes` : ""}`}>
                                <span className="hs-mday-n">{Number(date.slice(8))}</span>
                                {people > 0 && <span className="hs-mday-sub">{people} {people === 1 ? "persona" : "personas"}</span>}
                                {away > 0 && <span className="hs-mday-sub">{away} {away === 1 ? "ausente" : "ausentes"}</span>}
                                {warn && <span className="hs-mday-warn">Revisar</span>}
                            </button>
                        );
                    })}
                </div>
                {sel && <DayList cal={cal} date={sel} canEdit={canEdit(sel)} onPick={(empId) => setEditing({ kind: "day", employeeIds: [empId], date: sel })} />}
            </>
        );
    } else if (view === "horarios") {
        body = (
            <>
                <div className="hs-row hs-row--between">
                    <p className="hs-text">Un horario fijo vale todas las semanas; un rango (semana, quincena, mes o fechas a medida) le gana al fijo en esas fechas. Un día puntual se cambia tocándolo en la semana.</p>
                    <button type="button" className="hs-line hs-line--main" onClick={() => setEditing({ kind: "rule", rule: null })}>Nuevo horario</button>
                </div>
                {!cal.rules.length ? <p className="hs-meta">Todavía no hay horarios cargados.</p> : (
                    <ul className="hs-list">
                        {cal.rules.map((r) => (
                            <li key={r.id} className={`hs-item ${r.removed ? "hs-item--removed" : ""}`}>
                                <div className="hs-item-main">
                                    <p className="hs-item-name">{r.name || (r.kind === "fixed" ? "Horario fijo" : `${PERIOD_LABELS[r.period]}`)}
                                        {r.dirty && <span className="hs-flag">{r.removed ? " · se borra al publicar" : r.published ? " · cambios sin publicar" : " · sin publicar"}</span>}</p>
                                    <p className="hs-item-sub">
                                        {r.kind === "fixed" ? (r.from ? `Fijo desde el ${dateShort(r.from)}` : "Fijo") : `${PERIOD_LABELS[r.period]} · ${dateShort(r.from!)} al ${dateShort(r.to!)}`}
                                        {" · "}{r.target.all ? "Todos" : [...r.target.roles.map((x) => SCHED_ROLES[x] ?? x), ...r.target.employeeIds.map(empName)].join(", ")}
                                    </p>
                                    <p className="hs-item-sub">{WEEK.filter((d) => r.days.some((x) => x.day === d && x.shifts.length)).map((d) => `${DAY_NAMES[d].slice(0, 3)} ${shiftsText(r.days.find((x) => x.day === d)!.shifts)}`).join(" · ") || "Todos los días libres"}</p>
                                </div>
                                {!r.removed && <button type="button" className="hs-act" onClick={() => setEditing({ kind: "rule", rule: r })}>Editar</button>}
                            </li>
                        ))}
                    </ul>
                )}
            </>
        );
    } else if (view === "ausencias") {
        body = <AbsenceList cal={cal} api={api} isOwner={isOwner} today={today} errorText={errorText} onFatal={onFatal} onNew={() => setEditing({ kind: "absence", employeeId: cal.employees[0]?.id ?? "", from: today })} onChanged={load} />;
    } else if (view === "hoy" && api.attendance) {
        body = <AttendanceView api={api} today={today} tz={tz} errorText={errorText} onFatal={onFatal} />;
    }

    return (
        <section className="hs" aria-label={title}>
            {header}
            {!cal.employees.length && <p className="hs-notice" role="alert">No hay personal en este local. Se agrega desde Personal, en el panel del dueño.</p>}
            {act.error && <p className="hs-notice" role="alert">{act.error}</p>}
            {act.ok && <p className="hs-ok" role="status">{act.ok}</p>}
            {!editing && publishBar}
            {body}
        </section>
    );
}

// ── Semana: persona × día ─────────────────────────────────────────────────────
function cellText(c: Cell | undefined) {
    if (!c) return "—";
    if (c.absence) return ABSENCE_LABELS[c.absence] ?? c.absence;
    return c.shifts.length ? shiftsText(c.shifts) : "Libre";
}
function WeekGrid({ cal, today, onCell }: { cal: Calendar; today: string; onCell: (empId: string, date: string) => void }) {
    return (
        <div className="hs-week-scroll">
            <table className="hs-week">
                <thead>
                    <tr><th scope="col" className="hs-week-name">Persona</th>{cal.days.map((d) => <th key={d} scope="col" className={d === today ? "hs-week-today" : ""}>{dayShort(d)}</th>)}<th scope="col">Total</th></tr>
                </thead>
                <tbody>
                    {cal.employees.map((e) => {
                        const total = cal.days.reduce((n, d) => n + (cal.cells[e.id]?.[d]?.min ?? 0), 0);
                        return (
                            <tr key={e.id}>
                                <th scope="row" className="hs-week-name">{e.name}<span className="hs-dim">{SCHED_ROLES[e.role] ?? e.role}</span></th>
                                {cal.days.map((d) => {
                                    const c = cal.cells[e.id]?.[d];
                                    return (
                                        <td key={d} className={`${d === today ? "hs-week-today" : ""}`}>
                                            <button type="button" className={`hs-cell ${c?.changed ? "hs-cell--changed" : ""} ${c?.absence ? "hs-cell--away" : ""} ${c && !c.shifts.length && !c.absence ? "hs-cell--off" : ""} ${c?.source === "day" ? "hs-cell--day" : ""}`}
                                                onClick={() => onCell(e.id, d)} aria-label={`${e.name}, ${dayLong(d)}: ${cellText(c)}`}>
                                                {c?.shifts.length && !c.absence
                                                    ? <span className="hs-cell-shifts">{c.shifts.map((x, i) => <span key={i}>{x.start}–{x.end}</span>)}</span>
                                                    : <span>{cellText(c)}</span>}
                                                {c?.warn.length ? <span className="hs-cell-warn" title={c.warn.map((w) => WARN_LABELS[w]).join(". ")}>{c.warn.map((w) => WARN_SHORT[w]).join(" · ")}</span> : null}
                                            </button>
                                        </td>
                                    );
                                })}
                                <td className="hs-week-total">
                                    {fmtMin(total)}
                                    {(() => { const g = contractGap(total, e.contractMin); return g ? <span className={`hs-ct hs-ct--${g.kind}`}>{g.text}</span> : null; })()}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>
            <p className="hs-meta">Tocá un día para cambiarlo solo ese día. En azul, lo que cambió y todavía no se publicó. En amarillo, avisos de límites legales (descanso entre jornadas, más de 9 h, descanso semanal): revisalos con tu convenio. El total se compara con las horas de contrato de cada persona (se cargan en Personal); es solo un aviso, se puede guardar igual.</p>
        </div>
    );
}

function CopyWeek({ monday, nextMonday, disabled, isOwner, onCopy, busy }: { monday: string; nextMonday: string; disabled: boolean; isOwner: boolean; onCopy: (pin: string) => void; busy: boolean }) {
    const [open, setOpen] = useState(false);
    const [pin, setPin] = useState("");
    if (disabled) return null;
    return (
        <div className="hs-copy">
            {!open ? <button type="button" className="hs-act" onClick={() => setOpen(true)}>Copiar esta semana a la del {dateShort(nextMonday)}</button> : (
                <div className="hs-row">
                    <p className="hs-text">Se copian los turnos y días libres de la semana del {dateShort(monday)} a la siguiente, persona por persona (las ausencias no). Queda en borrador.</p>
                    <PinField id="hs-copy-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                    <button type="button" className="hs-line hs-line--main" disabled={busy || !PIN_RE.test(pin)} onClick={() => { const p = pin; setPin(""); setOpen(false); onCopy(p); }}>Copiar</button>
                    <button type="button" className="hs-act" onClick={() => setOpen(false)}>Cancelar</button>
                </div>
            )}
        </div>
    );
}

// ── Mes: lista del día elegido ────────────────────────────────────────────────
function DayList({ cal, date, canEdit, onPick }: { cal: Calendar; date: string; canEdit: boolean; onPick: (empId: string) => void }) {
    return (
        <div className="hs-daylist">
            <h3 className="hs-sub hs-cap">{dayLong(date)}</h3>
            <ul className="hs-list">
                {cal.employees.map((e) => {
                    const c = cal.cells[e.id]?.[date];
                    return (
                        <li key={e.id} className="hs-item">
                            <div className="hs-item-main">
                                <p className="hs-item-name">{e.name} <span className="hs-dim">· {SCHED_ROLES[e.role] ?? e.role}</span></p>
                                <p className="hs-item-sub">{cellText(c)}{c?.changed ? " · sin publicar" : ""}{c?.warn.length ? ` · ${c.warn.map((w) => WARN_LABELS[w]).join(". ")}` : ""}</p>
                            </div>
                            {canEdit && <button type="button" className="hs-act" onClick={() => onPick(e.id)}>Cambiar</button>}
                        </li>
                    );
                })}
            </ul>
        </div>
    );
}

// ── Cambiar un día (excepción) ────────────────────────────────────────────────
function DayEditor({ cal, api, edit, canEdit, isOwner, errorText, onFatal, onCancel, onDone, onAbsence }: {
    cal: Calendar; api: ScheduleApi; edit: { employeeIds: string[]; date: string }; canEdit: (d: string) => boolean; isOwner: boolean;
    errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; onCancel: () => void; onDone: (msg: string) => void; onAbsence: (employeeId: string, from: string) => void;
}) {
    const first = cal.cells[edit.employeeIds[0]]?.[edit.date];
    const [people, setPeople] = useState<string[]>(edit.employeeIds);
    const [until, setUntil] = useState(edit.date);
    const [shifts, setShifts] = useState<Shift[]>(first?.shifts.length ? first.shifts : [{ start: "09:00", end: "17:00" }]);
    const [note, setNote] = useState("");
    const [pin, setPin] = useState("");
    const act = useSigned(errorText, onFatal);
    const dates = until >= edit.date && daysBetween(edit.date, until) < 62 ? Array.from({ length: daysBetween(edit.date, until) + 1 }, (_, i) => addDays(edit.date, i)) : [edit.date];
    const editable = canEdit(edit.date);
    const isDay = first?.source === "day";

    const go = (kind: "set" | "off" | "reset") => {
        if (!people.length) return act.setError("Elegí al menos una persona.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí la clave.");
        if (kind === "set") { const p = shiftsProblem(shifts); if (p) return act.setError(p); if (!shifts.length) return act.setError("Agregá un horario o marcá el día libre."); }
        const p = pin; setPin("");
        act.run(async () => {
            if (kind === "reset") await api.removeDays({ employeeIds: people, dates }, p);
            else await api.setDays({ employeeIds: people, dates, shifts: kind === "off" ? [] : shifts, note: note.trim() }, p);
        }, "").then((ok) => { if (ok) onDone(kind === "reset" ? "Volvió al horario habitual (en borrador)." : kind === "off" ? "Marcado como libre (en borrador)." : "Día cambiado (en borrador)."); });
    };

    return (
        <div className="hs-editor">
            <h3 className="hs-sub hs-cap">{dayLong(edit.date)}</h3>
            {first && <p className="hs-text">Ahora: <b>{cellText(first)}</b>{first.source === "rule" ? " (de su horario habitual)" : first.source === "day" ? " (cambiado solo ese día)" : ""}.</p>}
            {first?.absence && <p className="hs-text">Tiene una ausencia cargada: se anula desde Ausencias.</p>}
            {!editable ? <p className="hs-notice">Ese día ya pasó: solo lo puede cambiar el dueño.</p> : !first?.absence && (
                <>
                    <PeopleChecks employees={cal.employees} value={people} onChange={setPeople} idp="hs-de-p" legend="A quién se aplica" />
                    <div className="hs-grid">
                        <label className="hs-field" htmlFor="hs-de-until"><span>Hasta (para aplicarlo a varios días seguidos)</span>
                            <input id="hs-de-until" type="date" min={edit.date} max={addDays(edit.date, 61)} value={until} onChange={(e) => e.target.value && setUntil(e.target.value)} /></label>
                        <label className="hs-field" htmlFor="hs-de-note"><span>Nota (opcional)</span><input id="hs-de-note" maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                    </div>
                    <ShiftsEditor value={shifts} onChange={setShifts} idp="hs-de" />
                    {dates.length > 1 && <p className="hs-meta">Se aplica a {dates.length} días, del {dateShort(dates[0])} al {dateShort(dates[dates.length - 1])}.</p>}
                    {act.error && <p className="hs-notice" role="alert">{act.error}</p>}
                    <div className="hs-row">
                        <PinField id="hs-de-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                        <button type="button" className="hs-line hs-line--main" disabled={act.busy} onClick={() => go("set")}>Guardar</button>
                        <button type="button" className="hs-line" disabled={act.busy} onClick={() => go("off")}>Libre</button>
                        {isDay && <button type="button" className="hs-line" disabled={act.busy} onClick={() => go("reset")}>Volver al horario habitual</button>}
                    </div>
                </>
            )}
            <div className="hs-row">
                {editable && people.length === 1 && !first?.absence && <button type="button" className="hs-act" onClick={() => onAbsence(people[0], edit.date)}>Cargar una ausencia</button>}
                <button type="button" className="hs-act" onClick={onCancel}>Volver</button>
            </div>
        </div>
    );
}

// ── Horario fijo o rango ──────────────────────────────────────────────────────
function RuleEditor({ cal, api, rule, isOwner, errorText, onFatal, onCancel, onDone }: {
    cal: Calendar; api: ScheduleApi; rule: Rule | null; isOwner: boolean; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void;
    onCancel: () => void; onDone: (msg: string) => void;
}) {
    const today = cal.today;
    const [name, setName] = useState(rule?.name ?? "");
    const [kind, setKind] = useState<Rule["kind"]>(rule?.kind ?? "fixed");
    const [period, setPeriod] = useState<Rule["period"]>(rule?.period ?? "week");
    const [ref, setRef] = useState(rule?.from ?? today); // fecha de referencia para semana / quincena / mes
    const [from, setFrom] = useState<string>(rule?.from ?? today);
    const [to, setTo] = useState<string>(rule?.to ?? addDays(today, 6));
    const [fixedFrom, setFixedFrom] = useState<string>(rule?.kind === "fixed" ? rule.from ?? "" : "");
    const [fixedTo, setFixedTo] = useState<string>(rule?.kind === "fixed" ? rule.to ?? "" : "");
    const [all, setAll] = useState(rule?.target.all ?? false);
    const [roles, setRoles] = useState<string[]>(rule?.target.roles ?? []);
    const [people, setPeople] = useState<string[]>(rule?.target.employeeIds ?? []);
    const [days, setDays] = useState<Record<number, Shift[]>>(() => Object.fromEntries(WEEK.map((d) => [d, rule?.days.find((x) => x.day === d)?.shifts ?? []])));
    const [pin, setPin] = useState("");
    const [confirmDel, setConfirmDel] = useState(false);
    const act = useSigned(errorText, onFatal);

    // Semana, quincena o mes a partir de una fecha
    const auto: [string, string] | null = kind === "range" && period !== "custom"
        ? period === "week" ? [mondayOf(ref), addDays(mondayOf(ref), 6)] : period === "fortnight" ? fortnightOf(ref) : [monthStart(ref), monthEnd(ref)]
        : null;
    const rFrom = auto ? auto[0] : from;
    const rTo = auto ? auto[1] : to;

    const copyMonday = () => setDays((d) => Object.fromEntries(WEEK.map((x) => [x, x === 0 || x === 6 ? d[x] : d[1].map((s) => ({ ...s }))])));

    const save = () => {
        if (!all && !roles.length && !people.length) return act.setError("Elegí a quién aplica: todos, unos roles o unas personas.");
        for (const d of WEEK) { const p = shiftsProblem(days[d]); if (p) return act.setError(`${DAY_NAMES[d]}: ${p}`); }
        if (kind === "range" && (!rFrom || !rTo || rFrom > rTo)) return act.setError("Revisá las fechas del rango.");
        if (kind === "range" && daysBetween(rFrom, rTo) > 366) return act.setError("Un rango puede durar hasta un año.");
        if (kind === "fixed" && fixedFrom && fixedTo && fixedFrom > fixedTo) return act.setError("Revisá las fechas.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí la clave.");
        const body: RuleBody = {
            name: name.trim(), kind, period: kind === "range" ? period : "custom",
            from: kind === "range" ? rFrom : fixedFrom || null, to: kind === "range" ? rTo : fixedTo || null,
            target: { all, roles: all ? [] : roles, employeeIds: all ? [] : people },
            days: WEEK.filter((d) => days[d].length).map((d) => ({ day: d, shifts: days[d] })),
        };
        const p = pin; setPin("");
        act.run(() => api.saveRule(rule?.id ?? null, body, p), "").then((ok) => { if (ok) onDone(rule ? "Horario actualizado (en borrador)." : "Horario creado (en borrador)."); });
    };
    const remove = () => {
        if (!rule) return;
        if (!PIN_RE.test(pin)) return act.setError("Escribí la clave.");
        const p = pin; setPin("");
        act.run(() => api.removeRule(rule.id, p), "").then((ok) => { if (ok) onDone("Horario borrado (se aplica al publicar)."); });
    };

    return (
        <div className="hs-editor">
            <h3 className="hs-sub">{rule ? "Editar horario" : "Nuevo horario"}</h3>
            <div className="hs-grid">
                <label className="hs-field" htmlFor="hs-re-name"><span>Nombre (opcional)</span><input id="hs-re-name" maxLength={60} value={name} placeholder="Turno mañana, Verano…" onChange={(e) => setName(e.target.value)} /></label>
                <fieldset className="hs-fieldset">
                    <legend className="hs-label">Tipo</legend>
                    <div className="hs-checks">
                        <label className="hs-check"><input type="radio" name="hs-re-kind" checked={kind === "fixed"} onChange={() => setKind("fixed")} /><span>Fijo (todas las semanas)</span></label>
                        <label className="hs-check"><input type="radio" name="hs-re-kind" checked={kind === "range"} onChange={() => setKind("range")} /><span>Rango de fechas</span></label>
                    </div>
                </fieldset>
            </div>
            {kind === "range" ? (
                <div className="hs-grid">
                    <label className="hs-field" htmlFor="hs-re-period"><span>Período</span>
                        <select id="hs-re-period" value={period} onChange={(e) => setPeriod(e.target.value as Rule["period"])}>
                            {(Object.keys(PERIOD_LABELS) as Rule["period"][]).map((p) => <option key={p} value={p}>{PERIOD_LABELS[p]}</option>)}
                        </select></label>
                    {period !== "custom" ? (
                        <label className="hs-field" htmlFor="hs-re-ref"><span>{period === "week" ? "Un día de la semana" : period === "fortnight" ? "Un día de la quincena" : "Un día del mes"}</span>
                            <input id="hs-re-ref" type="date" value={ref} onChange={(e) => e.target.value && setRef(e.target.value)} /></label>
                    ) : (
                        <>
                            <label className="hs-field" htmlFor="hs-re-from"><span>Desde</span><input id="hs-re-from" type="date" value={from} onChange={(e) => e.target.value && setFrom(e.target.value)} /></label>
                            <label className="hs-field" htmlFor="hs-re-to"><span>Hasta</span><input id="hs-re-to" type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} /></label>
                        </>
                    )}
                    <p className="hs-meta hs-field--wide">Del {dayLong(rFrom)} al {dayLong(rTo)} ({daysBetween(rFrom, rTo) + 1} días).</p>
                </div>
            ) : (
                <div className="hs-grid">
                    <label className="hs-field" htmlFor="hs-re-ffrom"><span>Desde (opcional)</span><input id="hs-re-ffrom" type="date" value={fixedFrom} onChange={(e) => setFixedFrom(e.target.value)} /></label>
                    <label className="hs-field" htmlFor="hs-re-fto"><span>Hasta (opcional)</span><input id="hs-re-fto" type="date" value={fixedTo} min={fixedFrom || undefined} onChange={(e) => setFixedTo(e.target.value)} /></label>
                </div>
            )}

            <fieldset className="hs-fieldset">
                <legend className="hs-label">A quién aplica</legend>
                <div className="hs-checks">
                    <label className="hs-check"><input type="checkbox" checked={all} onChange={() => setAll(!all)} /><span>Todo el personal del local</span></label>
                    {!all && Object.entries(SCHED_ROLES).map(([r, l]) => (
                        <label key={r} className="hs-check"><input type="checkbox" checked={roles.includes(r)} onChange={() => setRoles(roles.includes(r) ? roles.filter((x) => x !== r) : [...roles, r])} /><span>{l}</span></label>
                    ))}
                </div>
            </fieldset>
            {!all && <PeopleChecks employees={cal.employees} value={people} onChange={setPeople} idp="hs-re-p" legend="O personas puntuales (le ganan al rol)" />}

            <div className="hs-days">
                {WEEK.map((d) => (
                    <div key={d} className="hs-dayrow">
                        <p className="hs-dayname">{DAY_NAMES[d]}{!days[d].length && <span className="hs-dim"> · libre</span>}</p>
                        <ShiftsEditor value={days[d]} onChange={(v) => setDays({ ...days, [d]: v })} idp={`hs-re-${d}`} />
                    </div>
                ))}
                {days[1].length > 0 && <button type="button" className="hs-act" onClick={copyMonday}>Copiar el lunes de martes a viernes</button>}
            </div>
            <RuleWeekTotal days={days} employees={cal.employees} all={all} roles={roles} people={people} />
            {act.error && <p className="hs-notice" role="alert">{act.error}</p>}
            {!isOwner && kind === "range" && rFrom < today && <p className="hs-meta">Los días que ya pasaron no cambian: se aplica desde hoy.</p>}
            <div className="hs-row">
                <PinField id="hs-re-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={act.busy} onClick={save}>Guardar</button>
                {rule && (confirmDel
                    ? <button type="button" className="hs-line hs-line--danger" disabled={act.busy} onClick={remove}>Tocá de nuevo para borrar</button>
                    : <button type="button" className="hs-act hs-act--danger" onClick={() => setConfirmDel(true)}>Borrar horario</button>)}
                <button type="button" className="hs-act" onClick={onCancel}>Volver</button>
            </div>
        </div>
    );
}

// ── Ausencias ─────────────────────────────────────────────────────────────────
function AbsenceEditor({ cal, api, employeeId, from, isOwner, errorText, onFatal, onCancel, onDone }: {
    cal: Calendar; api: ScheduleApi; employeeId: string; from: string; isOwner: boolean; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void;
    onCancel: () => void; onDone: (msg: string) => void;
}) {
    const [emp, setEmp] = useState(employeeId);
    const [type, setType] = useState("vacaciones");
    const [f, setF] = useState(from);
    const [t, setT] = useState(from);
    const [note, setNote] = useState("");
    const [pin, setPin] = useState("");
    const act = useSigned(errorText, onFatal);
    const save = () => {
        if (!emp) return act.setError("Elegí la persona.");
        if (!f || !t || f > t) return act.setError("Revisá las fechas.");
        if (!isOwner && f < cal.today) return act.setError("Las ausencias de días que ya pasaron las carga el dueño.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí la clave.");
        const p = pin; setPin("");
        act.run(() => api.addAbsence({ employeeId: emp, type, from: f, to: t, note: note.trim() }, p), "").then((ok) => { if (ok) onDone("Ausencia cargada."); });
    };
    return (
        <div className="hs-editor">
            <h3 className="hs-sub">Nueva ausencia</h3>
            <div className="hs-grid">
                <label className="hs-field" htmlFor="hs-ab-emp"><span>Persona</span>
                    <select id="hs-ab-emp" value={emp} onChange={(e) => setEmp(e.target.value)}>{cal.employees.map((e) => <option key={e.id} value={e.id}>{e.name}</option>)}</select></label>
                <label className="hs-field" htmlFor="hs-ab-type"><span>Tipo</span>
                    <select id="hs-ab-type" value={type} onChange={(e) => setType(e.target.value)}>{Object.entries(ABSENCE_LABELS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}</select></label>
                <label className="hs-field" htmlFor="hs-ab-from"><span>Desde</span><input id="hs-ab-from" type="date" value={f} min={isOwner ? undefined : cal.today} onChange={(e) => { if (e.target.value) { setF(e.target.value); if (t < e.target.value) setT(e.target.value); } }} /></label>
                <label className="hs-field" htmlFor="hs-ab-to"><span>Hasta (incluido)</span><input id="hs-ab-to" type="date" value={t} min={f} onChange={(e) => e.target.value && setT(e.target.value)} /></label>
                <label className="hs-field hs-field--wide" htmlFor="hs-ab-note"><span>Nota (opcional, sin datos de salud)</span><input id="hs-ab-note" maxLength={160} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            </div>
            <p className="hs-meta">Vale para todos los locales donde trabaja. Esos días no cuenta como falta.</p>
            {act.error && <p className="hs-notice" role="alert">{act.error}</p>}
            <div className="hs-row">
                <PinField id="hs-ab-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={act.busy} onClick={save}>Guardar</button>
                <button type="button" className="hs-act" onClick={onCancel}>Volver</button>
            </div>
        </div>
    );
}

function AbsenceList({ cal, api, isOwner, today, errorText, onFatal, onNew, onChanged }: {
    cal: Calendar; api: ScheduleApi; isOwner: boolean; today: string; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; onNew: () => void; onChanged: () => void;
}) {
    const [removing, setRemoving] = useState<string | null>(null);
    const [pin, setPin] = useState("");
    const act = useSigned(errorText, onFatal);
    const name = (id: string) => cal.employees.find((e) => e.id === id)?.name ?? "—";
    const list = [...cal.absences].sort((a, b) => a.from.localeCompare(b.from));
    return (
        <>
            <div className="hs-row hs-row--between">
                <p className="hs-text">Ausencias que tocan las fechas que estás mirando (cambiá de semana o de mes para ver otras).</p>
                <button type="button" className="hs-line hs-line--main" onClick={onNew}>Nueva ausencia</button>
            </div>
            {act.error && <p className="hs-notice" role="alert">{act.error}</p>}
            {act.ok && <p className="hs-ok" role="status">{act.ok}</p>}
            {!list.length ? <p className="hs-meta">No hay ausencias en estas fechas.</p> : (
                <ul className="hs-list">
                    {list.map((a) => (
                        <li key={a.id} className="hs-item">
                            <div className="hs-item-main">
                                <p className="hs-item-name">{name(a.employeeId)} · {ABSENCE_LABELS[a.type] ?? a.type}</p>
                                <p className="hs-item-sub">{a.from === a.to ? dayLong(a.from) : `Del ${dateShort(a.from)} al ${dateShort(a.to)}`}{a.note ? ` · ${a.note}` : ""}{a.by ? ` · cargó ${a.by}` : ""}</p>
                            </div>
                            {(isOwner || a.from >= today) && (removing === a.id ? (
                                <div className="hs-row">
                                    <PinField id={`hs-abr-${a.id}`} value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                                    <button type="button" className="hs-line hs-line--danger" disabled={act.busy || !PIN_RE.test(pin)}
                                        onClick={() => { const p = pin; setPin(""); act.run(async () => { await api.removeAbsence(a.id, p); setRemoving(null); onChanged(); }, "Ausencia anulada."); }}>Anular</button>
                                    <button type="button" className="hs-act" onClick={() => setRemoving(null)}>Cancelar</button>
                                </div>
                            ) : <button type="button" className="hs-act hs-act--danger" onClick={() => { setRemoving(a.id); setPin(""); }}>Anular</button>)}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}

// ── Quién vino (hoy y la última semana) ───────────────────────────────────────
export function dayStatusText(d: DayReport, tz: string) {
    const valid = d.entries.filter((e) => e.status !== "voided");
    const ins = valid.map((e) => `${timeIn(e.in, tz)}–${e.out ? timeIn(e.out, tz) : e.status === "open" ? "…" : "sin salida"}`).join(" · ");
    const parts = [STATUS_LABELS[d.status]];
    if (d.absence) parts[0] = ABSENCE_LABELS[d.absence] ?? d.absence;
    if (ins) parts.push(ins);
    if (d.arrivedEarlyMin) parts.push(`fichó ${fmtMin(d.arrivedEarlyMin)} antes de su turno`);
    if (d.lateMin) parts.push(`${fmtMin(d.lateMin)} tarde`);
    if (d.earlyMin) parts.push(`se fue ${fmtMin(d.earlyMin)} antes`);
    if (valid.some((e) => e.outOutside)) parts.push("salida fichada lejos del local");
    return parts.join(" · ");
}

function AttendanceView({ api, today, tz, errorText, onFatal }: { api: ScheduleApi; today: string; tz: string; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void }) {
    const [date, setDate] = useState(today);
    const [data, setData] = useState<Attendance | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [authorizing, setAuthorizing] = useState<string | null>(null);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [okMsg, setOkMsg] = useState<string | null>(null);
    const load = useCallback(async () => {
        if (!api.attendance) return;
        try { setData(await api.attendance(date)); setError(null); } catch (e) { onFatal?.(e); setError(errorText(e)); }
    }, [api, date, errorText, onFatal]);
    useEffect(() => { setData(null); load(); }, [load]);
    useEffect(() => { const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, 60_000); return () => window.clearInterval(id); }, [load]);
    const minDate = addDays(today, -7);
    // Autorizar extra o entrada antes de hora: el dueño lo ve y decide igual (es quien paga)
    const authorize = async (r: Review) => {
        if (!api.authorize || busy) return;
        const sent = pin; setPin(""); setBusy(true); setError(null); setOkMsg(null);
        try { await api.authorize(r.entryId, r.kind as "early" | "extra", sent); setAuthorizing(null); setOkMsg("Autorizado. El dueño lo ve en el resumen y decide."); await load(); }
        catch (e) { onFatal?.(e); setError(errorText(e)); }
        finally { setBusy(false); }
    };
    return (
        <>
            <div className="hs-nav">
                <button type="button" className="hs-act" disabled={date <= minDate} onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">←</button>
                <p className="hs-navtitle hs-cap">{date === today ? "Hoy" : dayLong(date)}</p>
                <button type="button" className="hs-act" disabled={date >= today} onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">→</button>
            </div>
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {okMsg && <p className="hs-ok" role="status">{okMsg}</p>}
            {!data ? <p className="hs-meta">Cargando…</p> : !data.employees.length ? <p className="hs-meta">Nadie tenía turno ni fichó ese día.</p> : (
                <ul className="hs-list">
                    {data.employees.map((p) => (
                        <li key={p.id} className={`hs-item hs-st--${p.day.status}`}>
                            <div className="hs-item-main">
                                <p className="hs-item-name">{p.name} <span className="hs-dim">· {SCHED_ROLES[p.role] ?? p.role}</span></p>
                                <p className="hs-item-sub">{p.day.planned.length ? `Turno ${shiftsText(p.day.planned)}` : "Sin turno"}</p>
                            </div>
                            <p className="hs-status">{dayStatusText(p.day, tz)}</p>
                            {(p.day.reviews ?? []).filter((r) => r.kind === "early" || r.kind === "extra").map((r) => (
                                <div key={`${r.entryId}-${r.kind}`} className="hs-review">
                                    <span>{REVIEW_LABELS[r.kind]}: {fmtMin(r.min)}{r.open ? " (sigue trabajando)" : ""} · {r.decision ? `${REVIEW_STATUS[r.status]} por ${r.decision.by}` : REVIEW_STATUS[r.status]}</span>
                                    {api.authorize && (r.status === "pending") && (authorizing === `${r.entryId}-${r.kind}` ? (
                                        <span className="hs-row">
                                            <PinField id={`hs-au-${r.entryId}-${r.kind}`} value={pin} onChange={setPin} label="Tu clave" />
                                            <button type="button" className="hs-line hs-line--main" disabled={busy || !PIN_RE.test(pin)} onClick={() => authorize(r)}>Autorizar</button>
                                            <button type="button" className="hs-act" onClick={() => setAuthorizing(null)}>Cancelar</button>
                                        </span>
                                    ) : <button type="button" className="hs-act" onClick={() => { setAuthorizing(`${r.entryId}-${r.kind}`); setPin(""); }}>Autorizar</button>)}
                                </div>
                            ))}
                        </li>
                    ))}
                </ul>
            )}
        </>
    );
}

// Total semanal del horario que se está armando, contra el contrato de cada persona a la que aplica
function RuleWeekTotal({ days, employees, all, roles, people }: { days: Record<number, Shift[]>; employees: SchedEmployee[]; all: boolean; roles: string[]; people: string[] }) {
    const total = WEEK.reduce((n, d) => n + days[d].reduce((m, s) => {
        if (!/^\d{2}:\d{2}$/.test(s.start) || !/^\d{2}:\d{2}$/.test(s.end)) return m;
        let b = toMin(s.end) - toMin(s.start);
        if (b <= 0) b += 1440;
        return m + b;
    }, 0), 0);
    const targets = employees.filter((e) => all || roles.includes(e.role) || people.includes(e.id));
    const gaps = targets.map((e) => ({ e, g: contractGap(total, e.contractMin) })).filter((x) => x.g && x.g.kind !== "ok");
    return (
        <div className="hs-ruletotal">
            <p className="hs-text">Este horario suma <b>{fmtMin(total)}</b> por semana.</p>
            {gaps.length > 0 && (
                <ul className="hs-ctlist">
                    {gaps.slice(0, 12).map(({ e, g }) => <li key={e.id} className={`hs-ct hs-ct--${g!.kind}`}>{e.name}: {g!.text}</li>)}
                    {gaps.length > 12 && <li className="hs-meta">Y {gaps.length - 12} más.</li>}
                </ul>
            )}
            {targets.length > 0 && <p className="hs-meta">Es un aviso: se puede guardar igual si hay un arreglo puntual.</p>}
        </div>
    );
}