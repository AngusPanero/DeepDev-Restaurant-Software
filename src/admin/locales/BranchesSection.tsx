import { useState, type FormEvent } from "react";
import { DAY_PRESETS, DAY_SHORT, LANGUAGES, Notice, PIN_RE, PinInput, TIMEZONES, WEEK, daysLabel, http, toggle, useAction, type Branch, type Country, type Ctx, type Slot } from "../shared/adminShared";
import { nameOf, useMenu } from "../carta/menuData";
import "./branchesSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Franjas horarias de pedidos online
// ═════════════════════════════════════════════════════════════════════════════
// Se cargan de una vez: días (con atajos como "Lun a Sáb"), canales y uno o
// varios rangos horarios. Cada combinación día × canal × rango se guarda como
// una franja (el back valida lo mismo: máximo 42 y sin superposiciones).
const CHANNEL_LABELS: Record<Slot["channel"], string> = { pickup: "Retiro", delivery: "Delivery" };
const MAX_SLOTS = 42;
const toMin = (hhmm: string) => Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3, 5));
// Rango en minutos; si cierra antes de abrir, cruza la medianoche
const span = (open: string, close: string): [number, number] => {
    const o = toMin(open);
    let c = toMin(close);
    if (c <= o) c += 1440;
    return [o, c];
};
// Mismo día, o días seguidos cuando un horario cruza la medianoche
// (el viernes 20:00–01:00 pisa al sábado 00:30–02:00)
const overlaps = (a: Slot, b: Slot) => {
    if (a.channel !== b.channel) return false;
    const [ao, ac] = span(a.open, a.close);
    const [bo, bc] = span(b.open, b.close);
    const hit = (x0: number, x1: number, y0: number, y1: number) => x0 < y1 && y0 < x1;
    if (a.day === b.day && hit(ao, ac, bo, bc)) return true;
    if ((a.day + 1) % 7 === b.day && hit(ao, ac, bo + 1440, bc + 1440)) return true;
    if ((b.day + 1) % 7 === a.day && hit(bo, bc, ao + 1440, ac + 1440)) return true;
    return false;
};

// Agrupa las franjas que comparten canal y horario para mostrarlas en una línea
function groupSlots(slots: Slot[]) {
    const map = new Map<string, { channel: Slot["channel"]; open: string; close: string; days: number[] }>();
    for (const s of slots) {
        const key = `${s.channel}|${s.open}|${s.close}`;
        const g = map.get(key) ?? { channel: s.channel, open: s.open, close: s.close, days: [] };
        if (!g.days.includes(s.day)) g.days.push(s.day);
        map.set(key, g);
    }
    return [...map.entries()]
        .map(([key, g]) => ({ key, ...g }))
        .sort((a, b) => (a.channel === b.channel ? toMin(a.open) - toMin(b.open) : a.channel === "pickup" ? -1 : 1));
}

function SlotsEditor({ value, onChange }: { value: Slot[]; onChange: (v: Slot[]) => void }) {
    const [days, setDays] = useState<number[]>([1, 2, 3, 4, 5]);
    const [channels, setChannels] = useState<Slot["channel"][]>(["pickup", "delivery"]);
    const [ranges, setRanges] = useState<{ open: string; close: string }[]>([{ open: "12:00", close: "15:00" }]);
    const [error, setError] = useState<string | null>(null);
    const [added, setAdded] = useState(false);
    const groups = groupSlots(value);

    const toggleDay = (d: number) => setDays((x) => (x.includes(d) ? x.filter((y) => y !== d) : [...x, d]));
    const toggleChannel = (c: Slot["channel"]) => setChannels((x) => (x.includes(c) ? x.filter((y) => y !== c) : [...x, c]));
    const setRange = (i: number, patch: Partial<{ open: string; close: string }>) => setRanges((r) => r.map((x, k) => (k === i ? { ...x, ...patch } : x)));

    const add = () => {
        setError(null);
        setAdded(false);
        if (!days.length) return setError("Elegí al menos un día.");
        if (!channels.length) return setError("Elegí retiro, delivery o los dos.");
        if (ranges.some((r) => !r.open || !r.close || r.open === r.close)) return setError("Cada rango necesita apertura y cierre distintos.");

        const fresh: Slot[] = [];
        for (const day of days) for (const channel of channels) for (const r of ranges) fresh.push({ day, channel, open: r.open, close: r.close });

        // Sin superposiciones: ni entre los rangos nuevos ni con los que ya están
        const all = [...value, ...fresh];
        for (let i = 0; i < all.length; i++) for (let j = i + 1; j < all.length; j++) {
            if (overlaps(all[i], all[j])) {
                return setError(`Se superpone ${CHANNEL_LABELS[all[j].channel].toLowerCase()} del ${DAY_SHORT[all[j].day]} ${all[j].open}–${all[j].close} con ${all[i].open}–${all[i].close}.`);
            }
        }
        if (all.length > MAX_SLOTS) return setError(`Máximo ${MAX_SLOTS} franjas por local (quedan ${MAX_SLOTS - value.length}).`);
        onChange(all);
        setAdded(true);
    };
    const removeGroup = (key: string) => { setAdded(false); onChange(value.filter((s) => `${s.channel}|${s.open}|${s.close}` !== key)); };

    return (
        <div className="ad-slots">
            <p className="ad-label">Horarios de pedidos online</p>

            {groups.length === 0
                ? <p className="ad-text">Todavía no hay horarios: sin horarios, el local no recibe pedidos online.</p>
                : (
                    <ul className="ad-slot-list">
                        {groups.map((g) => (
                            <li key={g.key} className="ad-slot-row">
                                <span className="ad-slot-days">{daysLabel(g.days)}</span>
                                <span className="ad-slot-channel">{CHANNEL_LABELS[g.channel]}</span>
                                <span className="ad-slot-time">{g.open} – {g.close}{toMin(g.close) <= toMin(g.open) && <span className="ad-dim"> (día siguiente)</span>}</span>
                                <button type="button" className="ad-line ad-line--danger" onClick={() => removeGroup(g.key)}>Quitar</button>
                            </li>
                        ))}
                    </ul>
                )}

            <div className="ad-slot-new">
                <p className="ad-kicker"><span>+</span> Agregar horarios</p>

                <div className="ad-slot-step">
                    <span className="ad-label">Días</span>
                    <div className="ad-days" role="group" aria-label="Días">
                        {WEEK.map((d) => (
                            <button key={d} type="button" className={`ad-day ${days.includes(d) ? "ad-day--on" : ""}`} aria-pressed={days.includes(d)} onClick={() => toggleDay(d)}>
                                {DAY_SHORT[d]}
                            </button>
                        ))}
                    </div>
                    <div className="ad-presets">
                        {DAY_PRESETS.map((p) => <button key={p.label} type="button" className="ad-preset" onClick={() => setDays(p.days)}>{p.label}</button>)}
                        <button type="button" className="ad-preset" onClick={() => setDays([])}>Ninguno</button>
                    </div>
                </div>

                <div className="ad-slot-step">
                    <span className="ad-label">Tipo de pedido</span>
                    <div className="ad-days" role="group" aria-label="Tipo de pedido">
                        {(Object.keys(CHANNEL_LABELS) as Slot["channel"][]).map((c) => (
                            <button key={c} type="button" className={`ad-day ${channels.includes(c) ? "ad-day--on" : ""}`} aria-pressed={channels.includes(c)} onClick={() => toggleChannel(c)}>
                                {CHANNEL_LABELS[c]}
                            </button>
                        ))}
                    </div>
                </div>

                <div className="ad-slot-step">
                    <span className="ad-label">Horarios (podés sumar varios, por ejemplo mediodía y noche)</span>
                    {ranges.map((r, i) => (
                        <div key={i} className="ad-range">
                            <label className="ad-field"><span className="ad-label">Abre</span>
                                <input className="ad-input" type="time" value={r.open} onChange={(e) => setRange(i, { open: e.target.value })} /></label>
                            <label className="ad-field"><span className="ad-label">Cierra</span>
                                <input className="ad-input" type="time" value={r.close} onChange={(e) => setRange(i, { close: e.target.value })} /></label>
                            {ranges.length > 1 && <button type="button" className="ad-line ad-line--danger" onClick={() => setRanges((x) => x.filter((_, k) => k !== i))}>Quitar</button>}
                        </div>
                    ))}
                    {ranges.length < 3 && <button type="button" className="ad-line" onClick={() => setRanges((x) => [...x, { open: "19:00", close: "23:00" }])}>Sumar otro horario</button>}
                </div>

                <p className="ad-text">
                    Se va a agregar: <b>{days.length ? daysLabel(days) : "—"}</b> · <b>{channels.map((c) => CHANNEL_LABELS[c]).join(" y ") || "—"}</b> · <b>{ranges.map((r) => `${r.open}–${r.close}`).join(" y ")}</b>
                </p>
                {error && <Notice kind="error">{error}</Notice>}
                {added && <Notice kind="ok">Horarios agregados a la lista. Tocá «Guardar local» para aplicarlos.</Notice>}
                <button type="button" className="ad-line ad-line--main" onClick={add}>Agregar estos horarios</button>
            </div>
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Locales
// ═════════════════════════════════════════════════════════════════════════════
interface BranchForm { name: string; street: string; city: string; postalCode: string; timezone: string; languages: string[] }
const emptyBranchForm = (country: Country): BranchForm => ({ name: "", street: "", city: "", postalCode: "", timezone: TIMEZONES[country][0], languages: ["es"] });

function BranchFields({ value, onChange, country, prefix }: { value: BranchForm; onChange: (v: BranchForm) => void; country: Country; prefix: string }) {
    const set = <K extends keyof BranchForm>(k: K, v: BranchForm[K]) => onChange({ ...value, [k]: v });
    return (
        <div className="ad-grid">
            <label className="ad-field"><span className="ad-label">Nombre</span><input className="ad-input" maxLength={120} value={value.name} onChange={(e) => set("name", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Dirección</span><input className="ad-input" maxLength={160} value={value.street} onChange={(e) => set("street", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Ciudad</span><input className="ad-input" maxLength={80} value={value.city} onChange={(e) => set("city", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Código postal</span><input className="ad-input" maxLength={16} value={value.postalCode} onChange={(e) => set("postalCode", e.target.value)} /></label>
            <label className="ad-field"><span className="ad-label">Zona horaria</span>
                <select className="ad-input" value={value.timezone} onChange={(e) => set("timezone", e.target.value)}>
                    {TIMEZONES[country].map((tz) => <option key={tz} value={tz}>{tz}</option>)}
                </select></label>
            <fieldset className="ad-field ad-field--wide ad-choices">
                <legend className="ad-label">Idiomas de la carta (el primero es el principal)</legend>
                {LANGUAGES.map((l) => (
                    <label key={l} className="ad-choice" htmlFor={`${prefix}-${l}`}>
                        <input id={`${prefix}-${l}`} type="checkbox" checked={value.languages.includes(l)}
                            onChange={() => { const n = toggle(value.languages, l); if (n.length) set("languages", n); }} />
                        <span>{l.toUpperCase()}</span>
                    </label>
                ))}
            </fieldset>
        </div>
    );
}
const branchPayload = (b: BranchForm) => ({
    name: b.name.trim(),
    address: { street: b.street.trim(), city: b.city.trim(), ...(b.postalCode.trim() ? { postalCode: b.postalCode.trim() } : {}) },
    timezone: b.timezone, languages: b.languages,
});

export function BranchesSection({ ctx }: { ctx: Ctx }) {
    const { branches, restaurant: r } = ctx.data;
    const [editing, setEditing] = useState<string | null>(null);
    const [creating, setCreating] = useState(false);
    const activeCount = branches.filter((b) => b.status === "active").length;
    const canCreate = activeCount < r.maxBranches;

    return (
        <section className="ad-section" aria-labelledby="ad-br-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>02</span> / Locales · {activeCount} de {r.maxBranches}</p>
                    <h1 id="ad-br-title" className="ad-title">Tus locales</h1>
                </div>
                {canCreate && !creating && <button type="button" className="ad-line" onClick={() => setCreating(true)}>Nuevo local →</button>}
            </header>
            {!canCreate && <p className="ad-text">Usás todos los locales comprados. Para sumar más, contactá a DeepDev.</p>}
            {creating && <CreateBranch ctx={ctx} onClose={() => setCreating(false)} />}

            <ul className="ad-list">
                {branches.map((b) => (
                    <li key={b.id} className="ad-item">
                        <div className="ad-item-row">
                            <div>
                                <p className={`ad-row-name ${b.status === "inactive" ? "ad-dim" : ""}`}>{b.name}</p>
                                <p className="ad-row-sub">{b.address.street}, {b.address.city} · {b.timezone}</p>
                            </div>
                            <BranchStatusLine b={b} hasOnline={r.modules.includes("pedidos_online")} />
                            <button type="button" className="ad-line" onClick={() => setEditing(editing === b.id ? null : b.id)}>{editing === b.id ? "Cerrar" : "Gestionar"}</button>
                        </div>
                        {editing === b.id && <BranchEditor ctx={ctx} b={b} />}
                    </li>
                ))}
            </ul>
        </section>
    );
}

function BranchStatusLine({ b, hasOnline }: { b: Branch; hasOnline: boolean }) {
    if (b.status === "inactive") return <span className="ad-row-cell ad-danger">Dado de baja</span>;
    const paused = b.ordering.pausedUntil && new Date(b.ordering.pausedUntil) > new Date();
    return (
        <span className="ad-row-cell">
            {b.physicallyClosed ? "Cerrado al público" : "Abierto"}
            {hasOnline && <> · Pedidos online {!b.ordering.enabled ? "apagados" : paused ? <span className="ad-danger">en pausa</span> : <span className="ad-accent">activos</span>}</>}
        </span>
    );
}

function CreateBranch({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
    const [form, setForm] = useState<BranchForm>(emptyBranchForm(ctx.data.restaurant.country));
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const done = await act.run(async () => { await http.post("/admin/branches", { ...branchPayload(form), pin }); });
        setPin("");
        if (done) onClose();
    };
    return (
        <form className="ad-sign" onSubmit={submit}>
            <BranchFields value={form} onChange={setForm} country={ctx.data.restaurant.country} prefix="ad-newb" />
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="ad-newb-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y crear</button>
                <button type="button" className="ad-line" onClick={onClose}>Cancelar</button>
            </div>
        </form>
    );
}

function BranchEditor({ ctx, b }: { ctx: Ctx; b: Branch }) {
    const country = ctx.data.restaurant.country;
    const hasOnline = ctx.data.restaurant.modules.includes("pedidos_online");
    const [form, setForm] = useState<BranchForm>({ name: b.name, street: b.address.street, city: b.address.city, postalCode: b.address.postalCode ?? "", timezone: b.timezone, languages: b.languages });
    const [closed, setClosed] = useState(b.physicallyClosed);
    const [enabled, setEnabled] = useState(b.ordering.enabled);
    const [slots, setSlots] = useState<Slot[]>(b.ordering.slots);
    const [lastOrder, setLastOrder] = useState(b.ordering.lastOrderMinutes);
    const [cap, setCap] = useState<string>(b.ordering.maxOrdersPer15Min ? String(b.ordering.maxOrdersPer15Min) : "");
    const [statusPin, setStatusPin] = useState("");
    const save = useAction(ctx);
    const pause = useAction(ctx);
    const status = useAction(ctx);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const capNum = cap.trim() ? Math.floor(Number(cap)) : null;
        if (capNum !== null && (!Number.isFinite(capNum) || capNum < 1 || capNum > 500)) return save.setError("El tope va de 1 a 500 pedidos.");
        await save.run(async () => {
            await http.patch(`/admin/branches/${encodeURIComponent(b.id)}`, {
                ...branchPayload(form),
                physicallyClosed: closed,
                ...(hasOnline ? { ordering: { enabled, slots, lastOrderMinutes: lastOrder, maxOrdersPer15Min: capNum } } : {}),
            });
            return "Local guardado.";
        });
    };
    const doPause = (minutes: number) => pause.run(async () => {
        await http.post(`/admin/branches/${encodeURIComponent(b.id)}/pause`, { minutes });
        return minutes ? `Pedidos en pausa por ${minutes} min.` : "Pedidos reanudados.";
    });
    const doStatus = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(statusPin)) return status.setError("Escribí tu clave de firma.");
        await status.run(async () => {
            await http.post(`/admin/branches/${encodeURIComponent(b.id)}/status`, { status: b.status === "active" ? "inactive" : "active", pin: statusPin });
            return b.status === "active" ? "Local dado de baja: liberó su lugar." : "Local reactivado.";
        });
        setStatusPin("");
    };

    return (
        <div className="ad-editor">
            {b.status === "active" && (
                <form className="ad-block" onSubmit={submit}>
                    <BranchFields value={form} onChange={setForm} country={country} prefix={`ad-b-${b.id}`} />
                    <label className="ad-choice"><input type="checkbox" checked={closed} onChange={(e) => setClosed(e.target.checked)} /><span>Cerrado al público (solo entran dueño y encargado)</span></label>

                    {hasOnline && (
                        <div className="ad-block">
                            <p className="ad-kicker"><span>—</span> Pedidos online</p>
                            <label className="ad-choice"><input type="checkbox" checked={enabled} onChange={(e) => setEnabled(e.target.checked)} /><span>Aceptar pedidos online en este local</span></label>
                            <div className="ad-grid">
                                <label className="ad-field"><span className="ad-label">Último pedido (min antes del cierre)</span>
                                    <input className="ad-input" type="number" min={0} max={180} value={lastOrder} onChange={(e) => setLastOrder(Math.min(180, Math.max(0, Math.floor(Number(e.target.value) || 0))))} /></label>
                                <label className="ad-field"><span className="ad-label">Tope cada 15 min (vacío = sin tope)</span>
                                    <input className="ad-input" type="number" min={1} max={500} value={cap} onChange={(e) => setCap(e.target.value.replace(/\D/g, "").slice(0, 3))} /></label>
                            </div>
                            <SlotsEditor value={slots} onChange={setSlots} />
                        </div>
                    )}
                    {save.error && <Notice kind="error">{save.error}</Notice>}
                    {save.ok && <Notice kind="ok">{save.ok}</Notice>}
                    <div className="ad-sign-bar"><button type="submit" className="ad-line ad-line--main" disabled={save.busy}>Guardar local</button></div>
                </form>
            )}

            {b.status === "active" && <DuplicateCheckEditor ctx={ctx} b={b} />}

            {b.status === "active" && hasOnline && b.ordering.enabled && (
                <div className="ad-block">
                    <p className="ad-kicker"><span>—</span> Pausa rápida (sin clave)</p>
                    <div className="ad-actions">
                        {[15, 30, 60].map((m) => <button key={m} type="button" className="ad-line" disabled={pause.busy} onClick={() => doPause(m)}>Pausar {m} min</button>)}
                        <button type="button" className="ad-line" disabled={pause.busy} onClick={() => doPause(0)}>Reanudar</button>
                    </div>
                    {pause.error && <Notice kind="error">{pause.error}</Notice>}
                    {pause.ok && <Notice kind="ok">{pause.ok}</Notice>}
                </div>
            )}

            <form className="ad-block" onSubmit={doStatus}>
                <p className="ad-text">{b.status === "active"
                    ? "Dar de baja el local libera su lugar para crear otro. No se borra nada: lo podés reactivar."
                    : "Reactivarlo ocupa uno de tus locales comprados."}</p>
                {status.error && <Notice kind="error">{status.error}</Notice>}
                {status.ok && <Notice kind="ok">{status.ok}</Notice>}
                <div className="ad-sign-bar">
                    <PinInput id={`ad-bs-${b.id}`} label="Tu clave de firma" value={statusPin} onChange={setStatusPin} />
                    <button type="submit" className={`ad-line ${b.status === "active" ? "ad-line--danger" : "ad-line--main"}`} disabled={status.busy}>
                        {b.status === "active" ? "Dar de baja" : "Reactivar"}
                    </button>
                </div>
            </form>
        </div>
    );
}

// ── Pedidos repetidos ────────────────────────────────────────────────────────
// Si a una mesa se le manda lo mismo que ya se le mandó hace poco (el cliente se
// lo pidió a dos camareros), el equipo avisa antes de enviar. El dueño elige el
// plazo y qué categorías no avisan (las bebidas se repiten a propósito).
function DuplicateCheckEditor({ ctx, b }: { ctx: Ctx; b: Branch }) {
    const { data: menu, error: menuError } = useMenu(ctx);
    const [windowMin, setWindowMin] = useState(b.duplicateCheck.windowMin);
    const [skip, setSkip] = useState<string[]>(b.duplicateCheck.skipCategoryIds);
    const save = useAction(ctx);
    const toggleCat = (id: string) => setSkip((v) => (v.includes(id) ? v.filter((x) => x !== id) : [...v, id]));
    const submit = () => save.run(async () => {
        const known = new Set(menu?.categories.map((c) => c.id) ?? []);
        await http.patch(`/admin/branches/${encodeURIComponent(b.id)}`, { duplicateCheck: { windowMin, skipCategoryIds: skip.filter((id) => known.has(id)) } });
        return windowMin ? "Aviso de pedidos repetidos guardado." : "Aviso de pedidos repetidos apagado.";
    });
    const categories = menu ? [...menu.categories].sort((x, y) => x.position - y.position) : [];
    return (
        <div className="ad-block">
            <p className="ad-kicker"><span>—</span> Pedidos repetidos</p>
            <p className="ad-text">Si a una mesa se le manda un producto que ya se le mandó hace poco, el equipo avisa antes de enviar y deja elegir: quitarlo o enviarlo igual.</p>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Avisar si se repite dentro de (min, 0 = no avisar)</span>
                    <input className="ad-input" type="number" min={0} max={30} value={windowMin} onChange={(e) => setWindowMin(Math.min(30, Math.max(0, Math.floor(Number(e.target.value) || 0))))} /></label>
            </div>
            {windowMin > 0 && (
                <div className="ad-choices">
                    <span className="ad-label">Categorías que no avisan</span>
                    {menuError && <Notice kind="error">{menuError}</Notice>}
                    {!menu && !menuError && <span className="ad-row-sub">Cargando la carta…</span>}
                    {categories.map((c) => (
                        <label key={c.id} className="ad-choice"><input type="checkbox" checked={skip.includes(c.id)} onChange={() => toggleCat(c.id)} /><span>{nameOf(c.names, menu!.languages)}</span></label>
                    ))}
                </div>
            )}
            {save.error && <Notice kind="error">{save.error}</Notice>}
            {save.ok && <Notice kind="ok">{save.ok}</Notice>}
            <div className="ad-sign-bar"><button type="button" className="ad-line ad-line--main" disabled={save.busy || (windowMin > 0 && !menu)} onClick={submit}>Guardar aviso</button></div>
        </div>
    );
}