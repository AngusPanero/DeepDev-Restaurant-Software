import { useState, type FormEvent } from "react";
import {
    BranchChecks, DAY_PRESETS, DAY_SHORT, Notice, PIN_RE, PinInput, WEEK, centsToInput, daysLabel, fmtMoney, http, parseCents, useAction, type Ctx,
} from "../shared/adminShared";
import { LANG_LABELS, cleanI18n, nameOf, newKey, useMenu, type I18n, type MenuData, type MenuSet } from "../carta/menuData";
import "./menusSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Menús con precio cerrado (menú del día, degustación, ejecutivo)
// ═════════════════════════════════════════════════════════════════════════════
// Cada menú tiene pasos ("Primero", "Segundo", "Postre") con platos de la carta
// para elegir. Crear, cambiar el precio y borrar llevan la clave del dueño.
export function MenusSection({ ctx }: { ctx: Ctx }) {
    const { data, error, menuCtx } = useMenu(ctx);
    const [editing, setEditing] = useState<string | null>(null); // id o "new"

    if (error) return <section className="ad-section"><Notice kind="error">{error}</Notice></section>;
    if (!data) return <section className="ad-section"><p className="ad-meta">Cargando menús…</p></section>;
    const sets = [...data.sets].sort((a, b) => a.position - b.position);

    return (
        <section className="ad-section" aria-labelledby="ad-mn-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>08</span> / Menús · {sets.length} de {data.limits.sets}</p>
                    <h1 id="ad-mn-title" className="ad-title">Menús</h1>
                </div>
                {editing !== "new" && data.items.length > 0 && sets.length < data.limits.sets &&
                    <button type="button" className="ad-line" onClick={() => setEditing("new")}>Nuevo menú →</button>}
            </header>
            <p className="ad-text">Un precio cerrado con pasos para elegir entre platos de la carta. Podés limitarlo a algunos días, a un horario o a algunos locales.</p>
            {!data.items.length && <p className="ad-empty">Primero cargá platos en la Carta: los menús se arman con ellos.</p>}

            {editing === "new" && <SetEditor ctx={ctx} menuCtx={menuCtx} data={data} onClose={() => setEditing(null)} />}

            <ul className="ad-list">
                {sets.map((s) => (
                    <li key={s.id} className="ad-item">
                        <div className="ad-item-row">
                            <div>
                                <p className="ad-row-name">{nameOf(s.names, data.languages)}{!s.active && <span className="ad-danger ad-mn-tag"> · oculto</span>}</p>
                                <p className="ad-row-sub">{s.steps.length} {s.steps.length === 1 ? "paso" : "pasos"} · {daysLabel(s.days)}{s.from ? ` · ${s.from}–${s.to}` : ""}</p>
                            </div>
                            <span className="ad-mn-price">{fmtMoney(s.priceCents, data.currency)}</span>
                            <button type="button" className="ad-line" onClick={() => setEditing(editing === s.id ? null : s.id)}>{editing === s.id ? "Cerrar" : "Editar"}</button>
                        </div>
                        {editing === s.id && <SetEditor ctx={ctx} menuCtx={menuCtx} data={data} set={s} onClose={() => setEditing(null)} />}
                    </li>
                ))}
            </ul>
        </section>
    );
}

interface StepDraft { key: string; names: I18n; min: number; max: number; itemIds: string[] }

function SetEditor({ ctx, menuCtx, data, set, onClose }: { ctx: Ctx; menuCtx: Ctx; data: MenuData; set?: MenuSet; onClose: () => void }) {
    const langs = data.languages;
    const [names, setNames] = useState<I18n>(set?.names ?? {});
    const [descriptions, setDescriptions] = useState<I18n>(set?.descriptions ?? {});
    const [price, setPrice] = useState(set ? centsToInput(set.priceCents) : "");
    const [days, setDays] = useState<number[]>(set?.days ?? [1, 2, 3, 4, 5]);
    const [timed, setTimed] = useState(!!set?.from);
    const [from, setFrom] = useState(set?.from ?? "12:00");
    const [to, setTo] = useState(set?.to ?? "16:00");
    const [branchIds, setBranchIds] = useState<string[]>(set?.branchIds ?? []);
    const [steps, setSteps] = useState<StepDraft[]>(set?.steps ?? [{ key: newKey(), names: {}, min: 1, max: 1, itemIds: [] }]);
    const [pin, setPin] = useState("");
    const act = useAction(menuCtx);

    const priceCents = parseCents(price);
    const priceChanged = !set || priceCents !== set.priceCents;
    const categories = [...data.categories].sort((a, b) => a.position - b.position);

    const setStep = (i: number, s: StepDraft) => setSteps(steps.map((x, j) => (j === i ? s : x)));
    const problem = (): string | null => {
        if (!Object.keys(cleanI18n(names)).length) return "Poné el nombre del menú en al menos un idioma.";
        if (priceCents === null) return "El precio tiene que ser un número como 14,50.";
        if (!days.length) return "Elegí al menos un día.";
        if (timed && from === to) return "El horario tiene que tener desde y hasta distintos.";
        for (const [i, s] of steps.entries()) {
            if (!Object.keys(cleanI18n(s.names)).length) return `El paso ${i + 1} necesita un nombre.`;
            if (!s.itemIds.length) return `Elegí platos para el paso ${i + 1}.`;
            if (s.min > s.max || s.max > s.itemIds.length) return `En el paso ${i + 1}, el mínimo y el máximo no cuadran con los platos.`;
        }
        if ((!set || priceChanged) && !PIN_RE.test(pin)) return "Escribí tu clave de firma (el cambio toca el precio).";
        return null;
    };

    const save = async (e: FormEvent) => {
        e.preventDefault();
        const p = problem();
        if (p) return act.setError(p);
        const base = {
            names: cleanI18n(names), descriptions: cleanI18n(descriptions), days,
            from: timed ? from : null, to: timed ? to : null, branchIds,
            steps: steps.map((s) => ({ key: s.key, names: cleanI18n(s.names), min: s.min, max: s.max, itemIds: s.itemIds })),
        };
        const sent = pin;
        setPin("");
        const done = await act.run(async () => {
            if (!set) {
                await http.post("/admin/menu/sets", { ...base, priceCents, pin: sent });
                return;
            }
            await http.patch(`/admin/menu/sets/${encodeURIComponent(set.id)}`, priceChanged ? { ...base, priceCents, pin: sent } : base);
            return "Menú guardado.";
        });
        if (done && !set) onClose();
    };
    const toggleVisible = () => set && act.run(async () => { await http.post(`/admin/menu/sets/${encodeURIComponent(set.id)}/status`, { active: !set.active }); });
    const remove = async () => {
        if (!set) return;
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma para borrar el menú.");
        const sent = pin;
        setPin("");
        const done = await act.run(async () => { await http.post(`/admin/menu/sets/${encodeURIComponent(set.id)}/delete`, { pin: sent }); });
        if (done) onClose();
    };

    return (
        <form className="ad-editor ad-mn-editor" onSubmit={save}>
            <div className="ad-grid">
                {langs.map((l) => (
                    <label key={l} className="ad-field"><span className="ad-label">Nombre · {LANG_LABELS[l]}</span>
                        <input className="ad-input" maxLength={80} placeholder="Menú del día" value={names[l] ?? ""} onChange={(e) => setNames({ ...names, [l]: e.target.value })} /></label>
                ))}
                {langs.map((l) => (
                    <label key={`d${l}`} className="ad-field ad-field--wide"><span className="ad-label">Descripción · {LANG_LABELS[l]}</span>
                        <input className="ad-input" maxLength={300} placeholder="Incluye pan, bebida y café" value={descriptions[l] ?? ""}
                            onChange={(e) => setDescriptions({ ...descriptions, [l]: e.target.value })} /></label>
                ))}
                <label className="ad-field"><span className="ad-label">Precio ({data.currency})</span>
                    <input className="ad-input" inputMode="decimal" placeholder="14,50" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
            </div>

            <div className="ad-mn-when">
                <p className="ad-label">Cuándo se ofrece</p>
                <div className="ad-days">
                    {WEEK.map((d) => (
                        <button key={d} type="button" aria-pressed={days.includes(d)} className={`ad-day ${days.includes(d) ? "ad-day--on" : ""}`}
                            onClick={() => setDays(days.includes(d) ? days.filter((x) => x !== d) : [...days, d])}>{DAY_SHORT[d]}</button>
                    ))}
                </div>
                <div className="ad-presets">
                    {DAY_PRESETS.map((p) => <button key={p.label} type="button" className="ad-preset" onClick={() => setDays(p.days)}>{p.label}</button>)}
                </div>
                <label className="ad-choice">
                    <input type="checkbox" checked={timed} onChange={(e) => setTimed(e.target.checked)} />
                    <span>Solo en un horario</span>
                </label>
                {timed && (
                    <div className="ad-mn-hours">
                        <label className="ad-field"><span className="ad-label">Desde</span><input className="ad-input" type="time" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
                        <label className="ad-field"><span className="ad-label">Hasta</span><input className="ad-input" type="time" value={to} onChange={(e) => setTo(e.target.value)} /></label>
                    </div>
                )}
            </div>

            <div className="ad-mn-steps">
                <p className="ad-label">Pasos</p>
                {steps.map((s, i) => (
                    <div key={s.key} className="ad-mn-step">
                        <p className="ad-kicker"><span>{String(i + 1).padStart(2, "0")}</span> / Paso</p>
                        <div className="ad-grid">
                            {langs.map((l) => (
                                <label key={l} className="ad-field"><span className="ad-label">Nombre · {LANG_LABELS[l]}</span>
                                    <input className="ad-input" maxLength={80} placeholder={i === 0 ? "Primero" : i === 1 ? "Segundo" : "Postre"} value={s.names[l] ?? ""}
                                        onChange={(e) => setStep(i, { ...s, names: { ...s.names, [l]: e.target.value } })} /></label>
                            ))}
                            <label className="ad-field"><span className="ad-label">Elige mínimo</span>
                                <input className="ad-input" type="number" min={0} max={40} value={s.min} onChange={(e) => setStep(i, { ...s, min: Math.max(0, Math.min(40, Number(e.target.value) || 0)) })} /></label>
                            <label className="ad-field"><span className="ad-label">Elige máximo</span>
                                <input className="ad-input" type="number" min={1} max={40} value={s.max} onChange={(e) => setStep(i, { ...s, max: Math.max(1, Math.min(40, Number(e.target.value) || 1)) })} /></label>
                        </div>
                        {categories.map((c) => {
                            const items = data.items.filter((it) => it.categoryId === c.id).sort((a, b) => a.position - b.position);
                            if (!items.length) return null;
                            return (
                                <fieldset key={c.id} className="ad-mn-pick">
                                    <legend className="ad-label">{nameOf(c.names, langs)}</legend>
                                    <div className="ad-choices">
                                        {items.map((it) => (
                                            <label key={it.id} className="ad-choice">
                                                <input type="checkbox" checked={s.itemIds.includes(it.id)}
                                                    onChange={() => setStep(i, { ...s, itemIds: s.itemIds.includes(it.id) ? s.itemIds.filter((x) => x !== it.id) : [...s.itemIds, it.id] })} />
                                                <span>{nameOf(it.names, langs)}{!it.active && " (oculto)"}</span>
                                            </label>
                                        ))}
                                    </div>
                                </fieldset>
                            );
                        })}
                        <div className="ad-actions ad-actions--start">
                            <span className="ad-meta">{s.itemIds.length} platos elegidos</span>
                            {steps.length > 1 && <button type="button" className="ad-preset ad-danger" onClick={() => setSteps(steps.filter((_, j) => j !== i))}>Quitar paso</button>}
                        </div>
                    </div>
                ))}
                {steps.length < data.limits.steps && <button type="button" className="ad-preset" onClick={() => setSteps([...steps, { key: newKey(), names: {}, min: 1, max: 1, itemIds: [] }])}>+ Paso</button>}
            </div>

            <BranchChecks ctx={ctx} value={branchIds} onChange={setBranchIds} prefix={`ad-set-${set?.id ?? "new"}`} label="Solo en estos locales (sin marcar = en todos)" />

            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id={`ad-set-pin-${set?.id ?? "new"}`} label={!set || priceChanged ? "Tu clave de firma" : "Clave (solo para borrar)"} value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{!set ? "Firmar y crear menú" : priceChanged ? "Firmar y guardar" : "Guardar"}</button>
                {set && <button type="button" className="ad-line" disabled={act.busy} onClick={toggleVisible}>{set.active ? "Ocultar" : "Mostrar"}</button>}
                {set && <button type="button" className="ad-line ad-line--danger" disabled={act.busy} onClick={remove}>Borrar menú</button>}
                <button type="button" className="ad-line" onClick={onClose}>Cerrar</button>
            </div>
        </form>
    );
}