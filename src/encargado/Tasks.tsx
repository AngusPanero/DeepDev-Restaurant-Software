import { useCallback, useEffect, useState } from "react";
import "./schedule.css";
import "./tasks.css";
import { addDays, dayLong, dateShort, approxToday, SCHED_ROLES } from "./Schedule";

// ─────────────────────────────────────────────────────────────────────────────
// Tareas del personal (gestión): la usan el panel del dueño (su clave de firma)
// y el equipo del local (Caja / Encargado habilitado, con SU clave).
//
//   Día      cada tarea que tocaba ese día y qué hizo cada persona: realizada,
//            la está haciendo, pendiente, no la hizo, y cuántas veces la pospuso
//   Tareas   las activas: editar o archivar
//   Nueva    título, descripción, a quién (todos, roles o personas), cómo se
//            completa (cada uno o uno solo) y cuándo (una vez o fija por días)
//
// Usa las clases de horarios (hs-) para verse igual. El back valida todo.
// ─────────────────────────────────────────────────────────────────────────────
export interface TaskItem {
    id: string; title: string; description: string; completion: "each" | "one";
    target: { all: boolean; roles: string[]; employeeIds: string[] };
    schedule: { kind: "once" | "weekly"; date: string | null; time: string | null; days: number[]; from: string | null; to: string | null };
    active: boolean; createdBy: string; updatedBy: string; updatedAt: string;
}
export type RowStatus = "done" | "done_by_other" | "doing" | "pending" | "missed" | "scheduled";
export interface BoardItem extends TaskItem {
    occurrence: string; dueAt: string; doneBy: { name: string; at: string } | null;
    rows: { employeeId: string; name: string; role: string; status: RowStatus; doingAt: string | null; doneAt: string | null; snoozeCount: number }[];
}
export interface Board { today: string; date: string; timezone: string; board: BoardItem[]; tasks: TaskItem[]; employees: { id: string; name: string; role: string }[] }
export type TaskBody = Pick<TaskItem, "title" | "description" | "completion" | "target" | "schedule">;
export interface TasksApi {
    board: (date: string) => Promise<Board>;
    save: (id: string | null, body: TaskBody, pin: string) => Promise<void>;
    archive: (id: string, pin: string) => Promise<void>;
}

export function taskMessage(code: unknown, data: Record<string, unknown> = {}): string | null {
    switch (code) {
        case "TASK_NOT_DUE": return "Esa tarea ya no está vigente (es de otro día). Recargá.";
        case "TASK_ALREADY_DONE": return data.by ? `Ya la hizo ${data.by}.` : "Ya está realizada.";
        case "TASK_LIMIT": return `Máximo ${data.max ?? 200} tareas activas por local. Archivá las que ya no se usan.`;
        case "INVALID_EMPLOYEES": return "Alguna persona ya no trabaja en este local. Recargá y volvé a elegir.";
        case "NEEDS_INTERNET": return "Sin internet no se pueden cambiar tareas.";
    }
    return null;
}

const WEEK = [1, 2, 3, 4, 5, 6, 0];
const DAY_SHORT: Record<number, string> = { 1: "Lun", 2: "Mar", 3: "Mié", 4: "Jue", 5: "Vie", 6: "Sáb", 0: "Dom" };
const PIN_RE = /^\d{4,6}$/;
const timeIn = (iso: string | null, tz: string) =>
    iso ? new Intl.DateTimeFormat("es-ES", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "";

export function scheduleText(s: TaskItem["schedule"]) {
    if (s.kind === "weekly") {
        const days = s.days.length === 7 ? "Todos los días" : WEEK.filter((d) => s.days.includes(d)).map((d) => DAY_SHORT[d]).join(", ");
        return `${days}${s.time ? ` a las ${s.time}` : " (al entrar)"}${s.to ? ` hasta el ${dateShort(s.to)}` : ""}`;
    }
    if (!s.date) return "Una vez, al entrar al equipo";
    return `Una vez, el ${dateShort(s.date)}${s.time ? ` a las ${s.time}` : " (al entrar)"}`;
}
function targetText(t: TaskItem["target"], employees: Board["employees"]) {
    if (t.all) return "Todo el personal";
    return [...t.roles.map((r) => SCHED_ROLES[r] ?? r), ...t.employeeIds.map((id) => employees.find((e) => e.id === id)?.name ?? "—")].join(", ");
}
const STATUS_TEXT: Record<RowStatus, string> = {
    done: "Realizada", done_by_other: "La hizo otra persona", doing: "La está haciendo", pending: "Pendiente", missed: "No la hizo", scheduled: "Programada",
};

function PinField({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label: string }) {
    return (
        <label className="hs-field hs-field--pin" htmlFor={id}><span>{label}</span>
            <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
    );
}

type View = "dia" | "lista" | "editar";
export function Tasks({ api, errorText, onFatal, title = "Tareas", timezone, isOwner, maxHistoryDays }: {
    api: TasksApi; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; title?: string; timezone?: string; isOwner: boolean; maxHistoryDays: number;
}) {
    const [view, setView] = useState<View>("dia");
    const [date, setDate] = useState(() => approxToday(timezone));
    const [data, setData] = useState<Board | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [editing, setEditing] = useState<TaskItem | null>(null);
    const [anchored, setAnchored] = useState(false);

    const load = useCallback(async () => {
        try {
            const b = await api.board(date);
            setData(b); setError(null);
            if (!anchored) { setAnchored(true); if (b.today !== date) setDate(b.today); } // manda la fecha del servidor
        } catch (e) { onFatal?.(e); setError(errorText(e)); }
    }, [api, date, anchored, errorText, onFatal]);
    useEffect(() => { load(); }, [load]);
    useEffect(() => { const id = window.setInterval(() => { if (document.visibilityState === "visible" && view === "dia") load(); }, 60_000); return () => window.clearInterval(id); }, [load, view]);

    const today = data?.today ?? date;
    const tz = data?.timezone ?? timezone ?? "UTC";
    const minDate = addDays(today, -maxHistoryDays);
    const done = async (msg: string) => { setOk(msg); setEditing(null); setView("lista"); await load(); };

    return (
        <section className="hs" aria-label={title}>
            <header className="hs-head">
                <h2 className="hs-title">{title}</h2>
                <nav className="hs-tabs" aria-label="Vistas de tareas">
                    {([["dia", "Día"], ["lista", "Tareas"], ["editar", "Nueva tarea"]] as [View, string][]).map(([v, l]) => (
                        <button key={v} type="button" className={`hs-tab ${view === v && !(v === "editar" && editing) ? "hs-tab--on" : ""}`} aria-pressed={view === v}
                            onClick={() => { setView(v); setEditing(null); setOk(null); setError(null); }}>{l}</button>
                    ))}
                </nav>
            </header>
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {ok && <p className="hs-ok" role="status">{ok}</p>}
            {!data ? <p className="hs-meta">Cargando…</p> : view === "dia" ? (
                <>
                    <div className="hs-nav">
                        <button type="button" className="hs-act" disabled={date <= minDate} onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">←</button>
                        <p className="hs-navtitle hs-cap">{date === today ? "Hoy" : dayLong(date)}</p>
                        <button type="button" className="hs-act" onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">→</button>
                        {date !== today && <button type="button" className="hs-act" onClick={() => setDate(today)}>Hoy</button>}
                    </div>
                    {!data.board.length ? <p className="hs-meta">No hay tareas para este día.</p> : (
                        <ul className="hs-list">
                            {data.board.map((t) => (
                                <li key={`${t.id}-${t.occurrence}`} className="hs-item tk-board">
                                    <div className="hs-item-main">
                                        <p className="hs-item-name">{t.title}{!t.active ? <span className="hs-dim"> · archivada</span> : null}</p>
                                        <p className="hs-item-sub">{scheduleText(t.schedule)} · {targetText(t.target, data.employees)} · {t.completion === "one" ? "la hace uno" : "cada uno la marca"}</p>
                                        {t.doneBy && <p className="hs-item-sub">La hizo {t.doneBy.name} a las {timeIn(t.doneBy.at, tz)}.</p>}
                                    </div>
                                    <ul className="tk-rows">
                                        {t.rows.map((r) => (
                                            <li key={r.employeeId} className={`tk-row tk-st--${r.status}`}>
                                                <span className="tk-row-name">{r.name}</span>
                                                <span className="tk-row-status">
                                                    {STATUS_TEXT[r.status]}{r.status === "done" && r.doneAt ? ` · ${timeIn(r.doneAt, tz)}` : ""}{r.status === "doing" && r.doingAt ? ` desde las ${timeIn(r.doingAt, tz)}` : ""}
                                                    {r.status === "scheduled" ? ` · ${timeIn(t.dueAt, tz)}` : ""}
                                                    {r.snoozeCount ? ` · la pospuso ${r.snoozeCount} ${r.snoozeCount === 1 ? "vez" : "veces"}` : ""}
                                                </span>
                                            </li>
                                        ))}
                                        {!t.rows.length && <li className="hs-meta">Nadie del personal actual recibe esta tarea.</li>}
                                    </ul>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            ) : view === "lista" ? (
                !data.tasks.length ? <p className="hs-meta">No hay tareas activas. Creá una desde “Nueva tarea”.</p> : (
                    <ul className="hs-list">
                        {data.tasks.map((t) => (
                            <li key={t.id} className="hs-item">
                                <div className="hs-item-main">
                                    <p className="hs-item-name">{t.title}</p>
                                    <p className="hs-item-sub">{scheduleText(t.schedule)} · {targetText(t.target, data.employees)} · {t.completion === "one" ? "la hace uno" : "cada uno la marca"}</p>
                                    {t.description && <p className="hs-item-sub tk-desc">{t.description}</p>}
                                    <p className="hs-meta">Creada por {t.createdBy}{t.updatedBy && t.updatedBy !== t.createdBy ? ` · editada por ${t.updatedBy}` : ""}</p>
                                </div>
                                <button type="button" className="hs-act" onClick={() => { setEditing(t); setView("editar"); setOk(null); }}>Editar</button>
                            </li>
                        ))}
                    </ul>
                )
            ) : (
                <TaskEditor key={editing?.id ?? "new"} task={editing} data={data} api={api} isOwner={isOwner} errorText={errorText} onFatal={onFatal}
                    onCancel={() => { setEditing(null); setView("lista"); }} onDone={done} />
            )}
        </section>
    );
}

function TaskEditor({ task, data, api, isOwner, errorText, onFatal, onCancel, onDone }: {
    task: TaskItem | null; data: Board; api: TasksApi; isOwner: boolean; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void;
    onCancel: () => void; onDone: (msg: string) => void;
}) {
    const [titleV, setTitle] = useState(task?.title ?? "");
    const [desc, setDesc] = useState(task?.description ?? "");
    const [all, setAll] = useState(task?.target.all ?? true);
    const [roles, setRoles] = useState<string[]>(task?.target.roles ?? []);
    const [people, setPeople] = useState<string[]>(task?.target.employeeIds ?? []);
    const [completion, setCompletion] = useState<TaskItem["completion"]>(task?.completion ?? "each");
    const [kind, setKind] = useState<TaskItem["schedule"]["kind"]>(task?.schedule.kind ?? "once");
    const [date, setDate] = useState(task?.schedule.date ?? "");
    const [time, setTime] = useState(task?.schedule.time ?? "");
    const [days, setDays] = useState<number[]>(task?.schedule.days ?? [1, 2, 3, 4, 5]);
    const [from, setFrom] = useState(task?.schedule.from ?? "");
    const [to, setTo] = useState(task?.schedule.to ?? "");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [confirmArchive, setConfirmArchive] = useState(false);
    const single = !all && !roles.length && people.length === 1;
    const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

    const run = async (fn: () => Promise<void>, msg: string) => {
        if (!PIN_RE.test(pin)) return setError("Escribí la clave.");
        setBusy(true); setError(null);
        try { await fn(); onDone(msg); } catch (e) { onFatal?.(e); setError(errorText(e)); } finally { setBusy(false); setPin(""); }
    };
    const save = () => {
        if (titleV.trim().length < 2) return setError("Poné un título.");
        if (!all && !roles.length && !people.length) return setError("Elegí a quién va: todos, unos roles o unas personas.");
        if (kind === "weekly" && !days.length) return setError("Elegí al menos un día.");
        if (kind === "weekly" && from && to && from > to) return setError("Revisá las fechas.");
        const body: TaskBody = {
            title: titleV.trim(), description: desc.trim(), completion: single ? "each" : completion,
            target: { all, roles: all ? [] : roles, employeeIds: all ? [] : people },
            schedule: kind === "weekly"
                ? { kind, date: null, time: time || null, days, from: from || null, to: to || null }
                : { kind, date: date || null, time: date ? time || null : null, days: [], from: null, to: null },
        };
        const sent = pin;
        run(() => api.save(task?.id ?? null, body, sent), task ? "Tarea actualizada." : "Tarea creada: aparece cuando le toque a cada persona.");
    };

    return (
        <div className="hs-editor">
            <h3 className="hs-sub">{task ? "Editar tarea" : "Nueva tarea"}</h3>
            <div className="hs-grid">
                <label className="hs-field hs-field--wide" htmlFor="tk-title"><span>Título</span>
                    <input id="tk-title" maxLength={80} value={titleV} onChange={(e) => setTitle(e.target.value)} placeholder="Revisar heladeras, cerrar la cámara…" /></label>
                <label className="hs-field hs-field--wide" htmlFor="tk-desc"><span>Descripción (opcional)</span>
                    <textarea id="tk-desc" className="tk-textarea" maxLength={600} rows={3} value={desc} onChange={(e) => setDesc(e.target.value)} /></label>
            </div>

            <fieldset className="hs-fieldset">
                <legend className="hs-label">A quién va</legend>
                <div className="hs-checks">
                    <label className="hs-check"><input type="checkbox" checked={all} onChange={() => setAll(!all)} /><span>Todo el personal del local</span></label>
                    {!all && Object.entries(SCHED_ROLES).map(([r, l]) => (
                        <label key={r} className="hs-check"><input type="checkbox" checked={roles.includes(r)} onChange={() => setRoles(toggle(roles, r))} /><span>{l}</span></label>
                    ))}
                </div>
            </fieldset>
            {!all && (
                <fieldset className="hs-fieldset">
                    <legend className="hs-label">O personas puntuales</legend>
                    <div className="hs-checks">
                        {data.employees.map((e) => (
                            <label key={e.id} className="hs-check"><input type="checkbox" checked={people.includes(e.id)} onChange={() => setPeople(toggle(people, e.id))} /><span>{e.name} <span className="hs-dim">· {SCHED_ROLES[e.role] ?? e.role}</span></span></label>
                        ))}
                    </div>
                </fieldset>
            )}
            {!single && (
                <fieldset className="hs-fieldset">
                    <legend className="hs-label">Cómo se completa</legend>
                    <div className="hs-checks">
                        <label className="hs-check"><input type="radio" name="tk-comp" checked={completion === "each"} onChange={() => setCompletion("each")} /><span>Cada uno la marca (por ejemplo, leer un aviso)</span></label>
                        <label className="hs-check"><input type="radio" name="tk-comp" checked={completion === "one"} onChange={() => setCompletion("one")} /><span>La hace uno y se cierra para todos (por ejemplo, cerrar la cámara)</span></label>
                    </div>
                </fieldset>
            )}

            <fieldset className="hs-fieldset">
                <legend className="hs-label">Cuándo</legend>
                <div className="hs-checks">
                    <label className="hs-check"><input type="radio" name="tk-kind" checked={kind === "once"} onChange={() => setKind("once")} /><span>Una vez</span></label>
                    <label className="hs-check"><input type="radio" name="tk-kind" checked={kind === "weekly"} onChange={() => setKind("weekly")} /><span>Fija, por días de la semana</span></label>
                </div>
            </fieldset>
            {kind === "once" ? (
                <div className="hs-grid">
                    <label className="hs-field" htmlFor="tk-date"><span>Fecha (vacío = ahora, al entrar)</span><input id="tk-date" type="date" value={date} min={data.today} onChange={(e) => setDate(e.target.value)} /></label>
                    {date && <label className="hs-field" htmlFor="tk-time"><span>Hora (vacío = al entrar ese día)</span><input id="tk-time" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} /></label>}
                </div>
            ) : (
                <>
                    <div className="hs-checks">
                        {WEEK.map((d) => (
                            <label key={d} className="hs-check"><input type="checkbox" checked={days.includes(d)} onChange={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])} /><span>{DAY_SHORT[d]}</span></label>
                        ))}
                    </div>
                    <div className="hs-grid">
                        <label className="hs-field" htmlFor="tk-wtime"><span>Hora (vacío = al entrar)</span><input id="tk-wtime" type="time" step={300} value={time} onChange={(e) => setTime(e.target.value)} /></label>
                        <label className="hs-field" htmlFor="tk-from"><span>Desde (vacío = hoy)</span><input id="tk-from" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                        <label className="hs-field" htmlFor="tk-to"><span>Hasta (opcional)</span><input id="tk-to" type="date" value={to} min={from || undefined} onChange={(e) => setTo(e.target.value)} /></label>
                    </div>
                </>
            )}
            <p className="hs-meta">Le aparece una hoja a cada persona cuando le toca (si no tiene hora, al entrar al equipo). Puede marcar “La estoy haciendo”, “Realizada” (con su clave) o posponerla media hora; se cuenta cada vez que la pospone.</p>

            {error && <p className="hs-notice" role="alert">{error}</p>}
            <div className="hs-row">
                <PinField id="tk-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={save}>Guardar</button>
                {task && (confirmArchive
                    ? <button type="button" className="hs-line hs-line--danger" disabled={busy} onClick={() => { const sent = pin; run(() => api.archive(task.id, sent), "Tarea archivada: deja de aparecer (el historial se conserva)."); }}>Tocá de nuevo para archivar</button>
                    : <button type="button" className="hs-act hs-act--danger" onClick={() => setConfirmArchive(true)}>Archivar tarea</button>)}
                <button type="button" className="hs-act" onClick={onCancel}>Volver</button>
            </div>
        </div>
    );
}