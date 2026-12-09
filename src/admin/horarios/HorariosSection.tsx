import { Fragment, useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Notice, PIN_RE, PinInput, http, readApiError, toggle, useAction, type Ctx } from "../shared/adminShared";
import {
    Schedule, scheduleMessage, addDays, mondayOf, monthStart, monthEnd, addMonths, fortnightOf, daysBetween, dayLong, dateShort, fmtMin, fmtDec, shiftsText,
    timeIn, dayStatusText, SCHED_ROLES, STATUS_LABELS, REVIEW_LABELS, REVIEW_STATUS,
    type Attendance, type Calendar, type DayReport, type Review, type ScheduleApi,
} from "../../encargado/Schedule";
import "./horariosSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Horarios y fichaje (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// Configuración (solo el dueño, con su clave): activar, quién gestiona y en qué
// locales, fichaje con la ubicación del equipo (radio, precisión, tolerancia) y
// horas extra. Después, por local: el calendario (el mismo que ve Caja) y las
// horas: planificado contra fichado, faltas, llegadas tarde y, si se activó,
// faltantes y extras. El back vuelve a validar todo.
interface Settings {
    enabled: boolean; managers: "admin" | "admin_encargado"; managerBranchIds: string[];
    offShiftLock: boolean; earlyMin: number;
    clock: { enabled: boolean; fixedOnly: boolean; radiusM: number; maxAccuracyM: number; graceMin: number };
    overtime: { enabled: boolean }; updatedAt: string | null;
}
interface SchedBranch { id: string; name: string; timezone: string; hasLocation: boolean; today: string }
interface SettingsResp { settings: Settings; branches: SchedBranch[] }
interface SummaryEmployee {
    id: string; name: string; role: string; active: boolean; days: DayReport[];
    totals: {
        plannedMin: number; plannedDueMin: number; workedMin: number; computableMin: number; faltas: number; tardanzas: number; lateMin: number; salidasAntes: number;
        entradasAntes: number; ausencias: number; sinSalida: number; diasExtra: number; rechazos: number;
        pendingReviews: number; pendingMin: number; rejectedMin: number;
        contractMin?: number | null; contractDueMin?: number | null; baseMin?: number; baseFrom?: "contrato" | "planificado"; extraMin?: number; shortMin?: number;
    };
}
interface Summary { today: string; timezone: string; from: string; to: string; graceMin: number; withMoney: boolean; employees: SummaryEmployee[] }

const errorText = (e: unknown) => {
    const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data ?? {};
    return scheduleMessage(data.code, data) ?? clockAdminMessage(data.code) ?? readApiError(e).message;
};
const clockAdminMessage = (code: unknown) => code === "INVALID_BRANCHES" ? "Elegí locales activos de tu restaurante." : null;

export function HorariosSection({ ctx }: { ctx: Ctx }) {
    const [data, setData] = useState<SettingsResp | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [branchId, setBranchId] = useState<string>("");
    const [tab, setTab] = useState<"calendario" | "horas">("calendario");
    const [showSettings, setShowSettings] = useState(false);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<SettingsResp>("/admin/schedule/settings");
            setData(data);
            setBranchId((b) => (b && data.branches.some((x) => x.id === b) ? b : data.branches[0]?.id ?? ""));
            setError(null);
        } catch (e) {
            const r = readApiError(e);
            if (r.sessionLost) ctx.onApiError(r); else setError(r.message);
        }
    }, [ctx]);
    useEffect(() => { load(); }, [load]);

    if (!data) return <section className="ad-section"><p className="ad-text">{error ?? "Cargando…"}</p></section>;
    const s = data.settings;
    const branch = data.branches.find((b) => b.id === branchId) ?? null;

    return (
        <section className="ad-section hz" aria-labelledby="ad-hz-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>11</span> / Horarios</p>
                    <h1 id="ad-hz-title" className="ad-title">Horarios y fichaje</h1>
                </div>
                {s.enabled && <button type="button" className="ad-line" onClick={() => setShowSettings((v) => !v)}>{showSettings ? "Cerrar configuración" : "Configuración"}</button>}
            </header>

            {(!s.enabled || showSettings) && <SettingsForm ctx={ctx} value={s} branches={data.branches} onSaved={() => { setShowSettings(false); load(); }} />}
            {s.enabled && s.clock.enabled && data.branches.some((b) => !b.hasLocation) && (
                <Notice kind="error">Para fichar, cada local necesita su ubicación. Abrí Configuración parado en el local y tocá “Guardar la ubicación del local”.</Notice>
            )}

            {s.enabled && (
                <>
                    <div className="hz-bar">
                        {data.branches.length > 1 && (
                            <label className="ad-field"><span className="ad-label">Local</span>
                                <select className="ad-input" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                                    {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                                </select></label>
                        )}
                        <nav className="hz-tabs" aria-label="Horarios u horas">
                            <button type="button" className={`hz-tab ${tab === "calendario" ? "hz-tab--on" : ""}`} aria-pressed={tab === "calendario"} onClick={() => setTab("calendario")}>Calendario</button>
                            <button type="button" className={`hz-tab ${tab === "horas" ? "hz-tab--on" : ""}`} aria-pressed={tab === "horas"} onClick={() => setTab("horas")}>Horas trabajadas</button>
                        </nav>
                    </div>
                    {branch && (tab === "calendario"
                        ? <OwnerSchedule key={branch.id} ctx={ctx} branch={branch} />
                        : <HoursSummary key={branch.id} ctx={ctx} branch={branch} />)}
                </>
            )}
        </section>
    );
}

// ── Configuración ────────────────────────────────────────────────────────────
function SettingsForm({ ctx, value, branches, onSaved }: { ctx: Ctx; value: Settings; branches: SchedBranch[]; onSaved: () => void }) {
    const [s, setS] = useState<Settings>(value);
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const multi = branches.length > 1;
    const set = <K extends keyof Settings>(k: K, v: Settings[K]) => setS((x) => ({ ...x, [k]: v }));
    const setClock = (k: keyof Settings["clock"], v: number | boolean) => setS((x) => ({ ...x, clock: { ...x.clock, [k]: v } }));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        if (s.managers === "admin_encargado" && !s.managerBranchIds.length) return act.setError("Elegí en qué locales gestionan Caja y Encargado.");
        const sent = pin; setPin("");
        const done = await act.run(async () => {
            await http.put("/admin/schedule/settings", {
                enabled: s.enabled, managers: s.managers, managerBranchIds: s.managers === "admin_encargado" ? s.managerBranchIds : [],
                offShiftLock: s.offShiftLock, earlyMin: s.earlyMin,
                clock: { enabled: s.clock.enabled, fixedOnly: s.clock.fixedOnly, radiusM: s.clock.radiusM, maxAccuracyM: s.clock.maxAccuracyM, graceMin: s.clock.graceMin },
                overtime: { enabled: s.overtime.enabled }, pin: sent,
            });
            return "Configuración guardada.";
        });
        if (done) onSaved();
    };

    return (
        <form className="ad-sign hz-settings" onSubmit={submit}>
            <label className="ad-choice hz-big"><input type="checkbox" checked={s.enabled} onChange={() => set("enabled", !s.enabled)} /><span>Usar horarios del personal</span></label>
            {s.enabled && (
                <>
                    <fieldset className="ad-field ad-field--wide ad-choices">
                        <legend className="ad-label">Quién arma y edita los horarios</legend>
                        <label className="ad-choice"><input type="radio" name="hz-mgr" checked={s.managers === "admin"} onChange={() => set("managers", "admin")} /><span>Solo yo</span></label>
                        <label className="ad-choice"><input type="radio" name="hz-mgr" checked={s.managers === "admin_encargado"} onChange={() => set("managers", "admin_encargado")} /><span>Yo, y también Caja y Encargado desde el equipo del local</span></label>
                    </fieldset>
                    {s.managers === "admin_encargado" && (
                        <fieldset className="ad-field ad-field--wide ad-choices">
                            <legend className="ad-label">{multi ? "En qué locales pueden gestionarlos" : "Local"}</legend>
                            {branches.map((b) => (
                                <label key={b.id} className="ad-choice"><input type="checkbox" checked={s.managerBranchIds.includes(b.id)} onChange={() => set("managerBranchIds", toggle(s.managerBranchIds, b.id))} /><span>{b.name}</span></label>
                            ))}
                        </fieldset>
                    )}
                    <p className="ad-text">Caja y Encargado arman horarios desde hoy en adelante, cargan ausencias, ven quién fichó y pueden autorizar horas extra o entradas antes de hora (la última palabra es tuya). Nunca ven esta configuración ni el cálculo de horas extra, y no pueden cambiar días que ya pasaron.</p>

                    <label className="ad-choice hz-big"><input type="checkbox" checked={s.offShiftLock} onChange={() => set("offShiftLock", !s.offShiftLock)} /><span>Fuera de su turno, Caja, Sala, Cocina y Barra solo ven su horario y fichan</span></label>
                    {s.offShiftLock && (
                        <>
                            <div className="ad-grid">
                                <label className="ad-field"><span className="ad-label">Pueden entrar al equipo antes de su turno (min)</span>
                                    <input className="ad-input" type="number" min={0} max={120} step={5} value={s.earlyMin} onChange={(e) => set("earlyMin", Math.round(Number(e.target.value) || 0))} /></label>
                            </div>
                            <p className="ad-text">Si tienen la entrada fichada pueden seguir trabajando aunque se pase su turno (un día de mucho trabajo no se corta); esas horas quedan como extra para que las revises. El encargado y vos no tienen esta traba. Si no usás el fichaje, para que alguien siga después de su turno el encargado le cambia el turno de hoy y publica.</p>
                        </>
                    )}

                    <label className="ad-choice hz-big"><input type="checkbox" checked={s.clock.enabled} onChange={() => setClock("enabled", !s.clock.enabled)} /><span>Fichaje de entrada y salida con la ubicación del equipo</span></label>
                    {s.clock.enabled && (
                        <>
                            <div className="ad-grid">
                                <label className="ad-field"><span className="ad-label">Distancia máxima al local (metros)</span>
                                    <input className="ad-input" type="number" min={30} max={1000} step={10} value={s.clock.radiusM} onChange={(e) => setClock("radiusM", Math.round(Number(e.target.value) || 0))} /></label>
                                <label className="ad-field"><span className="ad-label">Precisión exigida (± metros)</span>
                                    <input className="ad-input" type="number" min={10} max={500} step={10} value={s.clock.maxAccuracyM} onChange={(e) => setClock("maxAccuracyM", Math.round(Number(e.target.value) || 0))} /></label>
                                <label className="ad-field"><span className="ad-label">Tolerancia para llegar tarde (min)</span>
                                    <input className="ad-input" type="number" min={0} max={60} value={s.clock.graceMin} onChange={(e) => setClock("graceMin", Math.round(Number(e.target.value) || 0))} /></label>
                            </div>
                            <label className="ad-choice"><input type="checkbox" checked={s.clock.fixedOnly} onChange={() => setClock("fixedOnly", !s.clock.fixedOnly)} /><span>Fichar solo en los equipos del local (no en celulares personales)</span></label>
                            <p className="ad-text">Lo más seguro: el equipo fijo del local prueba que estás ahí y no depende del GPS de un celular (que se puede falsear). Cada equipo se marca como “del local” o “celular personal” en Equipos.</p>
                            <p className="ad-text">La entrada exige estar en el local. La salida fichada lejos se acepta igual (si no, la jornada quedaría abierta) y queda para que la revises: ves la hora real y la que propone el sistema (su última acción en un equipo, o el fin de su turno si fue antes).</p>
                            <p className="ad-text">Cada persona ficha en un equipo vinculado al local, con su clave. El navegador da la ubicación (gratis, sin claves de ningún servicio) y el servidor mide la distancia al local: desde la calle o en camino no se puede. La hora es la del servidor. Sin internet no se ficha.</p>
                            <p className="ad-text">Ley de protección de datos (art. 90 LOPDGDD): antes de usarlo, informá por escrito a tu personal que el fichaje usa la ubicación del equipo solo en el momento de fichar. Del fichaje se guardan la hora, la distancia al local y la precisión; no se guarda el recorrido ni las coordenadas. El registro se conserva 4 años.</p>
                            <BranchLocations ctx={ctx} branches={branches} />
                        </>
                    )}
                    <label className="ad-choice hz-big"><input type="checkbox" checked={s.overtime.enabled} onChange={() => setS((x) => ({ ...x, overtime: { enabled: !x.overtime.enabled } }))} /><span>Calcular horas faltantes y horas extra (solo las ves vos)</span></label>
                    {s.overtime.enabled && <p className="ad-text">Extra = horas computables menos las de contrato del período (se cargan en Personal, prorrateadas por día; las ausencias descuentan su parte). Si alguien no tiene contrato cargado, se compara con lo planificado.</p>}
                </>
            )}
            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="hz-set-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y guardar</button>
            </div>
        </form>
    );
}

// Ubicación de cada local: se toma del navegador de quien está parado en el local
function BranchLocations({ ctx, branches }: { ctx: Ctx; branches: SchedBranch[] }) {
    const [pin, setPin] = useState("");
    const [busyId, setBusyId] = useState<string | null>(null);
    const [msg, setMsg] = useState<{ kind: "ok" | "error"; text: string } | null>(null);
    const [done, setDone] = useState<string[]>([]);
    const capture = (b: SchedBranch) => {
        if (!PIN_RE.test(pin)) return setMsg({ kind: "error", text: "Escribí tu clave de firma." });
        if (!("geolocation" in navigator)) return setMsg({ kind: "error", text: "Este navegador no da la ubicación." });
        const sent = pin; setPin(""); setBusyId(b.id); setMsg(null);
        navigator.geolocation.getCurrentPosition(async (pos) => {
            try {
                const { data } = await http.post<{ accuracyM: number }>(`/admin/schedule/${encodeURIComponent(b.id)}/location`, {
                    lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy, pin: sent,
                });
                setDone((d) => [...d, b.id]);
                setMsg({ kind: "ok", text: `Ubicación de ${b.name} guardada (±${data.accuracyM} m).` });
            } catch (e) {
                const r = readApiError(e);
                if (r.sessionLost) ctx.onApiError(r); else setMsg({ kind: "error", text: errorText(e) });
            } finally { setBusyId(null); }
        }, (err) => {
            setBusyId(null);
            setMsg({ kind: "error", text: err.code === err.PERMISSION_DENIED ? "No diste permiso de ubicación. Activalo para este sitio en los ajustes del navegador." : "No se pudo obtener la ubicación. Activá el GPS y probá de nuevo." });
        }, { enableHighAccuracy: true, timeout: 20000, maximumAge: 0 });
    };
    return (
        <div className="hz-locs">
            <p className="ad-label">Ubicación de cada local (hacelo parado adentro del local, con el GPS activado)</p>
            <ul className="ad-list">
                {branches.map((b) => (
                    <li key={b.id} className="ad-item"><div className="ad-item-row">
                        <div><p className="ad-row-name">{b.name}</p><p className="ad-row-sub">{b.hasLocation || done.includes(b.id) ? "Ubicación guardada" : "Sin ubicación: no se puede fichar"}</p></div>
                        <button type="button" className="ad-line" disabled={busyId !== null} onClick={() => capture(b)}>{busyId === b.id ? "Buscando…" : "Guardar la ubicación del local"}</button>
                    </div></li>
                ))}
            </ul>
            <PinInput id="hz-loc-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
            {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        </div>
    );
}

// ── Calendario del dueño ─────────────────────────────────────────────────────
function OwnerSchedule({ ctx, branch }: { ctx: Ctx; branch: SchedBranch }) {
    const onFatal = useCallback((e: unknown) => { const r = readApiError(e); if (r.sessionLost) ctx.onApiError(r); }, [ctx]);
    const api: ScheduleApi = useMemo(() => {
        const b = `/admin/schedule/${encodeURIComponent(branch.id)}`;
        return {
            calendar: async (from, to) => (await http.get<Calendar>(`${b}/calendar`, { params: { from, to } })).data,
            saveRule: async (id, body, pin) => { await http.post(id ? `${b}/rules/${encodeURIComponent(id)}` : `${b}/rules`, { ...body, pin }); },
            removeRule: async (id, pin) => { await http.post(`${b}/rules/${encodeURIComponent(id)}/remove`, { pin }); },
            setDays: async (body, pin) => { await http.post(`${b}/days`, { ...body, pin }); },
            removeDays: async (body, pin) => { await http.post(`${b}/days/remove`, { ...body, pin }); },
            addAbsence: async (body, pin) => { await http.post(`${b}/absences`, { ...body, pin }); },
            removeAbsence: async (id, pin) => { await http.post(`${b}/absences/${encodeURIComponent(id)}/remove`, { pin }); },
            copyWeek: async (body, pin) => { await http.post(`${b}/copy-week`, { ...body, pin }); },
            publish: async (pin) => { await http.post(`${b}/publish`, { pin }); },
            discard: async (pin) => { await http.post(`${b}/discard`, { pin }); },
            // "Quién vino": el resumen de un solo día
            attendance: async (date) => {
                const { data } = await http.get<Summary>(`${b}/summary`, { params: { from: date, to: date } });
                return {
                    today: data.today, timezone: data.timezone, date, graceMin: data.graceMin,
                    employees: data.employees.map((p) => ({ id: p.id, name: p.name, role: p.role, day: p.days[0] }))
                        .filter((p) => p.day && (p.day.plannedMin > 0 || p.day.entries.length || p.day.absence)),
                } satisfies Attendance;
            },
        };
    }, [branch.id]);
    return <Schedule api={api} errorText={errorText} onFatal={onFatal} title={`Calendario · ${branch.name}`} timezone={branch.timezone} isOwner />;
}

// ── Horas trabajadas ─────────────────────────────────────────────────────────
type Preset = "week" | "lastWeek" | "fortnight" | "month" | "lastMonth" | "custom";
const PRESETS: Record<Preset, string> = { week: "Esta semana", lastWeek: "Semana pasada", fortnight: "Esta quincena", month: "Este mes", lastMonth: "Mes pasado", custom: "A medida" };
function presetRange(p: Preset, today: string): [string, string] {
    switch (p) {
        case "week": return [mondayOf(today), addDays(mondayOf(today), 6)];
        case "lastWeek": return [addDays(mondayOf(today), -7), addDays(mondayOf(today), -1)];
        case "fortnight": return fortnightOf(today);
        case "month": return [monthStart(today), monthEnd(today)];
        case "lastMonth": { const m = addMonths(today, -1); return [m, monthEnd(m)]; }
        default: return [monthStart(today), today];
    }
}

// Hora del local → instante (para corregir fichajes): misma cuenta que el back
function localToIso(ymd: string, hhmm: string, tz: string) {
    const [y, m, d] = ymd.split("-").map(Number);
    const guess = Date.UTC(y, m - 1, d, Number(hhmm.slice(0, 2)), Number(hhmm.slice(3, 5)));
    const off = (t: number) => {
        const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, hourCycle: "h23", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" }).formatToParts(new Date(t));
        const g = (k: string) => Number(p.find((x) => x.type === k)?.value);
        return (Date.UTC(g("year"), g("month") - 1, g("day"), g("hour") % 24, g("minute")) - Math.floor(t / 60000) * 60000) / 60000;
    };
    const o1 = off(guess);
    let t = guess - o1 * 60000;
    const o2 = off(t);
    if (o2 !== o1) t = guess - o2 * 60000;
    return new Date(t).toISOString();
}

function HoursSummary({ ctx, branch }: { ctx: Ctx; branch: SchedBranch }) {
    const [preset, setPreset] = useState<Preset>("month");
    const [from, setFrom] = useState(() => presetRange("month", branch.today)[0]);
    const [to, setTo] = useState(() => presetRange("month", branch.today)[1]);
    const [data, setData] = useState<Summary | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [open, setOpen] = useState<string | null>(null);
    const [downloading, setDownloading] = useState(false);
    const valid = from <= to && daysBetween(from, to) < 93;

    const pick = (p: Preset) => {
        setPreset(p);
        if (p !== "custom") { const [a, b] = presetRange(p, data?.today ?? branch.today); setFrom(a); setTo(b); }
    };
    const load = useCallback(async () => {
        if (!valid) return;
        try {
            const { data } = await http.get<Summary>(`/admin/schedule/${encodeURIComponent(branch.id)}/summary`, { params: { from, to } });
            setData(data); setError(null);
        } catch (e) {
            const r = readApiError(e);
            if (r.sessionLost) ctx.onApiError(r); else setError(errorText(e));
        }
    }, [branch.id, from, to, valid, ctx]);
    useEffect(() => { setData(null); load(); }, [load]);

    const download = async () => {
        setDownloading(true);
        try {
            const res = await http.get(`/admin/schedule/${encodeURIComponent(branch.id)}/summary.csv`, { params: { from, to }, responseType: "blob" });
            const url = URL.createObjectURL(res.data as Blob);
            const a = document.createElement("a");
            a.href = url; a.download = `horas-${branch.name.replace(/[^\w-]+/g, "-")}-${from}-a-${to}.csv`;
            document.body.appendChild(a); a.click(); a.remove();
            setTimeout(() => URL.revokeObjectURL(url), 2000);
        } catch (e) { setError(errorText(e)); } finally { setDownloading(false); }
    };

    const tz = data?.timezone ?? branch.timezone;
    return (
        <div className="hz-hours">
            <div className="hz-range">
                <label className="ad-field"><span className="ad-label">Período</span>
                    <select className="ad-input" value={preset} onChange={(e) => pick(e.target.value as Preset)}>
                        {(Object.keys(PRESETS) as Preset[]).map((p) => <option key={p} value={p}>{PRESETS[p]}</option>)}
                    </select></label>
                <label className="ad-field"><span className="ad-label">Desde</span><input className="ad-input" type="date" value={from} onChange={(e) => { if (e.target.value) { setFrom(e.target.value); setPreset("custom"); } }} /></label>
                <label className="ad-field"><span className="ad-label">Hasta</span><input className="ad-input" type="date" value={to} min={from} onChange={(e) => { if (e.target.value) { setTo(e.target.value); setPreset("custom"); } }} /></label>
                <button type="button" className="ad-line" disabled={!valid || downloading} onClick={download}>{downloading ? "Preparando…" : "Descargar (CSV)"}</button>
            </div>
            {!valid && <Notice kind="error">El período puede ser de hasta 3 meses.</Notice>}
            {error && <Notice kind="error">{error}</Notice>}
            <p className="ad-text">Del {dayLong(from)} al {dayLong(to)}. Todo en horas y minutos exactos (y en decimal para liquidar). Fichado es el registro real; computable es lo fichado menos lo que marcaste “no se cuenta” (lo pendiente cuenta hasta que lo rechaces). Tolerancia: {data?.graceMin ?? "—"} min.</p>
            {!data ? <p className="ad-text">Cargando…</p> : !data.employees.length ? <p className="ad-text">No hay personal con horario en este local.</p> : (
                <div className="hz-table-scroll">
                    <table className="hz-table">
                        <thead>
                            <tr>
                                <th scope="col">Persona</th><th scope="col">Planificado</th><th scope="col">Fichado</th><th scope="col">Computable</th><th scope="col">A revisar</th>
                                <th scope="col">Faltas</th><th scope="col">Llegó tarde</th><th scope="col">Entró antes</th><th scope="col">Ausencias</th><th scope="col">Sin salida</th><th scope="col">Intentos lejos</th>
                                {data.withMoney && <><th scope="col">Contrato del período</th><th scope="col">Faltante</th><th scope="col">Extra</th></>}
                            </tr>
                        </thead>
                        <tbody>
                            {data.employees.map((p) => {
                                const t = p.totals;
                                const isOpen = open === p.id;
                                const hm = (min: number, cls = "") => <span className={cls}>{fmtMin(min)}<small className="hz-dec">{fmtDec(min)}</small></span>;
                                return (
                                    <Fragment key={p.id}>
                                        <tr className={isOpen ? "hz-row--open" : ""}>
                                            <th scope="row">
                                                <button type="button" className="hz-person" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : p.id)}>
                                                    {p.name}<span>{SCHED_ROLES[p.role] ?? p.role}{p.active ? "" : " · de baja"}</span>
                                                </button>
                                            </th>
                                            <td>{hm(t.plannedDueMin)}</td>
                                            <td>{hm(t.workedMin)}</td>
                                            <td>{hm(t.computableMin, t.rejectedMin ? "hz-accent" : "")}</td>
                                            <td className={t.pendingReviews ? "hz-warn" : ""}>{t.pendingReviews ? <>{t.pendingReviews}<small className="hz-dec">{fmtMin(t.pendingMin)}</small></> : 0}</td>
                                            <td className={t.faltas ? "hz-bad" : ""}>{t.faltas}</td>
                                            <td className={t.tardanzas ? "hz-warn" : ""}>{t.tardanzas ? <>{t.tardanzas}<small className="hz-dec">{fmtMin(t.lateMin)}</small></> : 0}</td>
                                            <td>{t.entradasAntes}</td>
                                            <td>{t.ausencias}</td>
                                            <td className={t.sinSalida ? "hz-bad" : ""}>{t.sinSalida}</td>
                                            <td className={t.rechazos ? "hz-warn" : ""}>{t.rechazos}</td>
                                            {data.withMoney && (
                                                <>
                                                    <td>{hm(t.baseMin ?? 0)}<small className="hz-dec">{t.baseFrom === "contrato" ? `de ${fmtMin(t.contractMin ?? 0)} por semana` : "sin contrato: planificado"}</small></td>
                                                    <td>{hm(t.shortMin ?? 0, t.shortMin ? "hz-bad" : "")}</td>
                                                    <td>{hm(t.extraMin ?? 0, t.extraMin ? "hz-accent" : "")}</td>
                                                </>
                                            )}
                                        </tr>
                                        {isOpen && (
                                            <tr className="hz-detail"><td colSpan={data.withMoney ? 14 : 11}>
                                                <PersonDays ctx={ctx} branch={branch} person={p} tz={tz} today={data.today} onChanged={load} />
                                            </td></tr>
                                        )}
                                    </Fragment>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

// Días de una persona: estado, fichajes, revisiones y correcciones. Todo lo decide el dueño.
type EntryAction =
    | { kind: "correct"; entryId: string; date: string; inT: string; outT: string; title?: string }
    | { kind: "void"; entryId: string }
    | { kind: "add"; date: string; inT: string; outT: string }
    | { kind: "review"; review: Review; decision: "approved" | "rejected" }
    | null;
function PersonDays({ ctx, branch, person, tz, today, onChanged }: { ctx: Ctx; branch: SchedBranch; person: SummaryEmployee; tz: string; today: string; onChanged: () => void }) {
    const [action, setAction] = useState<EntryAction>(null);
    const [reason, setReason] = useState("");
    const [pin, setPin] = useState("");
    const act = useAction({ ...ctx, reload: async () => { onChanged(); } });
    const days = person.days.filter((d) => d.plannedMin || d.entries.length || d.absence || d.rejections).slice().reverse();
    const start = (a: EntryAction) => { setAction(a); setReason(""); act.setError(null); };

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!action) return;
        if ((action.kind === "correct" || action.kind === "add") && (!/^\d{2}:\d{2}$/.test(action.inT) || !/^\d{2}:\d{2}$/.test(action.outT))) return act.setError("Completá entrada y salida.");
        const needsReason = action.kind !== "review";
        if (needsReason && reason.trim().length < 3) return act.setError("Escribí el motivo (queda registrado).");
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin; setPin("");
        // La salida antes que la entrada = terminó al día siguiente
        const span = (date: string, a: string, b: string) => ({ inAt: localToIso(date, a, tz), outAt: localToIso(b <= a ? addDays(date, 1) : date, b, tz) });
        const ok = await act.run(async () => {
            if (action.kind === "review") {
                await http.post(`/admin/schedule/entries/${encodeURIComponent(action.review.entryId)}/review`, { kind: action.review.kind, decision: action.decision, ...(reason.trim() ? { note: reason.trim() } : {}), pin: sent });
                return action.decision === "approved" ? "Aceptado." : "Listo: esas horas ya no se cuentan.";
            }
            if (action.kind === "void") { await http.post(`/admin/schedule/entries/${encodeURIComponent(action.entryId)}/void`, { reason: reason.trim(), pin: sent }); return "Fichaje anulado."; }
            if (action.kind === "correct") { await http.post(`/admin/schedule/entries/${encodeURIComponent(action.entryId)}/correct`, { ...span(action.date, action.inT, action.outT), reason: reason.trim(), pin: sent }); return "Fichaje corregido. El original queda en el registro."; }
            await http.post(`/admin/schedule/${encodeURIComponent(branch.id)}/entries`, { employeeId: person.id, ...span(action.date, action.inT, action.outT), reason: reason.trim(), pin: sent });
            return "Fichaje cargado.";
        });
        if (ok) { setAction(null); setReason(""); }
    };

    const reviewText = (r: Review) => {
        const t = (iso?: string | null) => (iso ? timeIn(iso, tz) : "—");
        switch (r.kind) {
            case "early": return `Fichó ${fmtMin(r.min)} antes de su turno.`;
            case "extra": return r.noShift ? `Trabajó ${fmtMin(r.min)} en un día sin turno.` : `Siguió ${fmtMin(r.min)} después de su turno${r.open ? " (todavía fichado)" : ""}.`;
            case "outside": return `Fichó la salida a las ${t(r.realOut)}${r.distanceM != null ? `, a ${r.distanceM} m del local` : ""}. El sistema propone las ${t(r.proposedOut)} (su última acción en un equipo o el fin de su turno). Diferencia: ${fmtMin(r.min)}.`;
            case "forgot": return `No fichó la salida. El sistema la cerró a las ${t(r.proposedOut)}${r.lastActivityAt ? ` (su última acción en un equipo fue a las ${t(r.lastActivityAt)})` : " (fin de su turno)"}.`;
        }
    };

    return (
        <div className="hz-days">
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <ul className="hz-daylist">
                {days.map((d) => (
                    <li key={d.date} className={`hz-day hz-st--${d.status}`}>
                        <div className="hz-day-main">
                            <p className="hz-day-date">{dayLong(d.date)}</p>
                            <p className="hz-day-sub">
                                {d.planned.length ? `Turno ${shiftsText(d.planned)} (${fmtMin(d.plannedMin)})` : "Sin turno"} · Fichó {fmtMin(d.workedMin)}
                                {d.computableMin !== undefined && d.computableMin !== d.workedMin ? ` · cuenta ${fmtMin(d.computableMin)}` : ""}
                                {d.rejections ? ` · ${d.rejections} ${d.rejections === 1 ? "intento" : "intentos"} de fichar la entrada lejos del local` : ""}
                            </p>
                            <p className="hz-day-status">{dayStatusText(d, tz)}</p>
                            {d.entries.map((en) => (
                                <p key={en.id} className={`hz-entry ${en.status === "voided" ? "hz-entry--void" : ""}`}>
                                    {timeIn(en.in, tz)} – {en.out ? timeIn(en.out, tz) : en.status === "open" ? "trabajando" : "sin salida"} ({fmtMin(en.min)})
                                    {en.status === "auto_closed" ? " · salida puesta por el sistema" : ""}{en.outOutside ? " · salida lejos del local" : ""}
                                    {en.source === "manual" ? " · cargado a mano" : ""}{en.corrected ? " · corregido" : ""}
                                    {en.inDistanceM !== null ? ` · entró a ${en.inDistanceM} m` : ""}{en.status === "voided" ? ` · anulado: ${en.voidReason ?? ""}` : ""}
                                    {en.status !== "voided" && (
                                        <>
                                            {" "}<button type="button" className="ad-line" onClick={() => start({ kind: "correct", entryId: en.id, date: d.date, inT: timeIn(en.in, tz), outT: en.out ? timeIn(en.out, tz) : "" })}>Corregir horas</button>
                                            {" "}<button type="button" className="ad-line ad-line--danger" onClick={() => start({ kind: "void", entryId: en.id })}>Anular</button>
                                        </>
                                    )}
                                </p>
                            ))}
                            {(d.reviews ?? []).map((r) => (
                                <div key={`${r.entryId}-${r.kind}`} className={`hz-review hz-review--${r.status}`}>
                                    <p className="hz-review-title">{REVIEW_LABELS[r.kind]} · {REVIEW_STATUS[r.status]}{r.decision ? ` por ${r.decision.by}${r.decision.note ? ` (“${r.decision.note}”)` : ""}` : ""}</p>
                                    <p className="hz-day-sub">{reviewText(r)}</p>
                                    <div className="hz-review-actions">
                                        {r.status !== "approved" && <button type="button" className="ad-line ad-line--main" onClick={() => start({ kind: "review", review: r, decision: "approved" })}>Aceptar</button>}
                                        {r.kind !== "forgot" && r.status !== "rejected" && r.min > 0 && <button type="button" className="ad-line ad-line--danger" onClick={() => start({ kind: "review", review: r, decision: "rejected" })}>No contar {fmtMin(r.min)}</button>}
                                        {(r.kind === "outside" || r.kind === "forgot") && (() => {
                                            const en = d.entries.find((x) => x.id === r.entryId);
                                            return en ? <button type="button" className="ad-line" onClick={() => start({ kind: "correct", entryId: en.id, date: d.date, inT: timeIn(en.in, tz), outT: timeIn(r.proposedOut ?? en.out, tz), title: "Poné la hora de salida que vos decidas" })}>Poner otra hora de salida</button> : null;
                                        })()}
                                    </div>
                                </div>
                            ))}
                            {d.date <= today && (d.status === "falta" || !d.entries.length) && (d.plannedMin > 0) && (
                                <button type="button" className="ad-line" onClick={() => start({ kind: "add", date: d.date, inT: d.planned[0]?.start ?? "09:00", outT: d.planned[d.planned.length - 1]?.end ?? "17:00" })}>Cargar fichaje a mano</button>
                            )}
                        </div>
                        <p className="hz-day-label">{d.absence && !d.entries.length ? "Ausencia" : STATUS_LABELS[d.status]}</p>
                    </li>
                ))}
                {!days.length && <li className="ad-text">Sin turnos ni fichajes en este período.</li>}
            </ul>
            {action && (
                <form className="ad-sign hz-fix" onSubmit={submit}>
                    <p className="ad-row-name">
                        {action.kind === "void" ? "Anular fichaje"
                            : action.kind === "review" ? `${action.decision === "approved" ? "Aceptar" : "No contar"}: ${REVIEW_LABELS[action.review.kind].toLowerCase()} (${fmtMin(action.review.min)})`
                            : action.kind === "correct" ? (action.title ?? `Corregir fichaje del ${dateShort(action.date)}`) : `Cargar fichaje del ${dateShort(action.date)}`}
                    </p>
                    {(action.kind === "correct" || action.kind === "add") && (
                        <div className="ad-grid">
                            <label className="ad-field"><span className="ad-label">Entrada</span><input className="ad-input" type="time" value={action.inT} onChange={(e) => setAction({ ...action, inT: e.target.value })} /></label>
                            <label className="ad-field"><span className="ad-label">Salida (si es menor, del día siguiente)</span><input className="ad-input" type="time" value={action.outT} onChange={(e) => setAction({ ...action, outT: e.target.value })} /></label>
                        </div>
                    )}
                    <label className="ad-field ad-field--wide"><span className="ad-label">{action.kind === "review" ? "Nota (opcional)" : "Motivo (queda en el registro)"}</span><input className="ad-input" maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    <div className="ad-sign-bar">
                        <PinInput id="hz-fix-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                        <button type="submit" className={`ad-line ad-line--main ${action.kind === "void" || (action.kind === "review" && action.decision === "rejected") ? "ad-line--danger" : ""}`} disabled={act.busy}>Firmar</button>
                        <button type="button" className="ad-line" onClick={() => setAction(null)}>Cancelar</button>
                    </div>
                </form>
            )}
        </div>
    );
}