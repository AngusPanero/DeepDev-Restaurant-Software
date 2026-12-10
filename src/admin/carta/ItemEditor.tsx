import { useRef, useState, type FormEvent } from "react";
import { BranchChecks, Notice, PIN_RE, PinInput, centsToInput, fmtMoney, http, parseCents, readApiError, toggle, useAction, type Ctx } from "../shared/adminShared";
import { ALLERGEN_LABELS, COURSE_LABELS, LANG_LABELS, STATION_LABELS, cleanI18n, nameOf, newKey, type Group, type I18n, type Item, type MenuData } from "./menuData";

// ─────────────────────────────────────────────────────────────────────────────
// Alta y edición de un plato. El back vuelve a validar todo: idiomas conocidos,
// precio entero, alérgenos de la lista, extras coherentes, categoría y locales
// del restaurante. La clave se pide solo si el cambio toca plata.
// ─────────────────────────────────────────────────────────────────────────────
const MIME: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };

// Extras con el precio como texto mientras se edita ("1,50", "-0,50")
interface GroupDraft { key: string; names: I18n; min: number; max: number; options: { key: string; names: I18n; delta: string }[] }
const toDraft = (g: Group): GroupDraft => ({
    key: g.key, names: g.names, min: g.min, max: g.max,
    options: g.options.map((o) => ({ key: o.key, names: o.names, delta: o.priceDeltaCents ? (o.priceDeltaCents < 0 ? "-" : "") + centsToInput(Math.abs(o.priceDeltaCents)) : "" })),
});
const parseDelta = (v: string): number | null => {
    const t = v.trim();
    if (!t) return 0;
    const neg = t.startsWith("-");
    const c = parseCents(neg ? t.slice(1) : t);
    return c === null ? null : neg ? -c : c;
};
// Mismo formato que manda el back, para saber si los extras cambiaron (la foto de cada variante no cuenta:
// se elige aparte y no toca precios)
const groupsKey = (gs: Group[]) => JSON.stringify(gs.map((g) => ({
    key: g.key, names: cleanI18n(g.names), min: g.min, max: g.max,
    options: g.options.map((o) => ({ key: o.key, names: cleanI18n(o.names), priceDeltaCents: o.priceDeltaCents })),
})));

export function ItemEditor({ ctx, menuCtx, data, item, categoryId, onClose }: {
    ctx: Ctx; menuCtx: Ctx; data: MenuData; item?: Item; categoryId: string; onClose: () => void;
}) {
    const langs = data.languages;
    const [names, setNames] = useState<I18n>(item?.names ?? {});
    const [descriptions, setDescriptions] = useState<I18n>(item?.descriptions ?? {});
    const [price, setPrice] = useState(item ? centsToInput(item.priceCents) : "");
    const [course, setCourse] = useState(item?.course ?? "principal");
    const [station, setStation] = useState(item?.station ?? "cocina");
    const [category, setCategory] = useState(item?.categoryId ?? categoryId);
    const [allergens, setAllergens] = useState<string[]>(item?.allergens ?? []);
    const [diet, setDiet] = useState(item?.diet ?? { vegetarian: false, vegan: false, glutenFree: false });
    const [groups, setGroups] = useState<GroupDraft[]>((item?.modifierGroups ?? []).map(toDraft));
    const [branchIds, setBranchIds] = useState<string[]>(item?.branchIds ?? []);
    const [pin, setPin] = useState("");
    const act = useAction(menuCtx);

    const priceCents = parseCents(price);
    const builtGroups = (): Group[] | null => {
        const out: Group[] = [];
        for (const g of groups) {
            const options = [];
            for (const o of g.options) {
                const d = parseDelta(o.delta);
                if (d === null) return null;
                options.push({ key: o.key, names: cleanI18n(o.names), priceDeltaCents: d });
            }
            out.push({ key: g.key, names: cleanI18n(g.names), min: g.min, max: g.max, options });
        }
        return out;
    };
    const parsedGroups = builtGroups();
    const priceChanged = !item || priceCents !== item.priceCents;
    const groupsChanged = !item || (parsedGroups !== null && groupsKey(parsedGroups) !== groupsKey(item.modifierGroups));
    const needsPin = !item || priceChanged || groupsChanged;

    // Validación del lado del cliente (el back repite todo)
    const problem = (): string | null => {
        if (!Object.keys(cleanI18n(names)).length) return "Poné el nombre en al menos un idioma.";
        if (priceCents === null) return "El precio tiene que ser un número como 8,50.";
        if (parsedGroups === null) return "Revisá los precios de los extras (por ejemplo 1,50 o -0,50).";
        for (const g of parsedGroups) {
            if (!Object.keys(g.names).length) return "Cada grupo de opciones necesita un nombre.";
            if (!g.options.length || g.options.some((o) => !Object.keys(o.names).length)) return "Cada opción necesita un nombre.";
            if (g.min > g.max || g.max > g.options.length) return `En “${Object.values(g.names)[0]}”, el mínimo y el máximo no cuadran con las opciones.`;
        }
        if (needsPin && !PIN_RE.test(pin)) return "Escribí tu clave de firma (el cambio toca precios).";
        return null;
    };

    const save = async (e: FormEvent) => {
        e.preventDefault();
        const p = problem();
        if (p) return act.setError(p);
        const base = {
            categoryId: category, names: cleanI18n(names), descriptions: cleanI18n(descriptions),
            course, station, allergens, diet, branchIds,
        };
        const sent = pin;
        setPin("");
        const done = await act.run(async () => {
            if (!item) {
                await http.post("/admin/menu/items", { ...base, priceCents, modifierGroups: parsedGroups, pin: sent });
                return;
            }
            const patch: Record<string, unknown> = { ...base };
            if (priceChanged) patch.priceCents = priceCents;
            if (groupsChanged) patch.modifierGroups = parsedGroups;
            if (needsPin) patch.pin = sent;
            await http.patch(`/admin/menu/items/${encodeURIComponent(item.id)}`, patch);
            return "Plato guardado.";
        });
        if (done && !item) onClose();
    };

    const toggleVisible = () => item && act.run(async () => {
        await http.post(`/admin/menu/items/${encodeURIComponent(item.id)}/status`, { active: !item.active });
    });
    const remove = async () => {
        if (!item) return;
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma para borrar el plato.");
        const sent = pin;
        setPin("");
        const done = await act.run(async () => { await http.post(`/admin/menu/items/${encodeURIComponent(item.id)}/delete`, { pin: sent }); });
        if (done) onClose();
    };

    // ── Extras ────────────────────────────────────────────────────────────────
    const setGroup = (gi: number, g: GroupDraft) => setGroups(groups.map((x, i) => (i === gi ? g : x)));
    const addGroup = () => groups.length < data.limits.groups && setGroups([...groups, { key: newKey(), names: {}, min: 0, max: 1, options: [{ key: newKey(), names: {}, delta: "" }] }]);

    return (
        <form className="ad-editor ad-menu-editor" onSubmit={save}>
            <div className="ad-grid">
                {langs.map((l) => (
                    <label key={l} className="ad-field"><span className="ad-label">Nombre · {LANG_LABELS[l]}</span>
                        <input className="ad-input" maxLength={80} value={names[l] ?? ""} onChange={(e) => setNames({ ...names, [l]: e.target.value })} /></label>
                ))}
                {langs.map((l) => (
                    <label key={`d${l}`} className="ad-field ad-field--wide"><span className="ad-label">Descripción · {LANG_LABELS[l]}</span>
                        <textarea className="ad-input ad-menu-textarea" maxLength={300} rows={2} value={descriptions[l] ?? ""}
                            onChange={(e) => setDescriptions({ ...descriptions, [l]: e.target.value })} /></label>
                ))}
                <label className="ad-field"><span className="ad-label">Precio ({data.currency})</span>
                    <input className="ad-input" inputMode="decimal" placeholder="8,50" value={price} onChange={(e) => setPrice(e.target.value)} /></label>
                <label className="ad-field"><span className="ad-label">Categoría</span>
                    <select className="ad-input" value={category} onChange={(e) => setCategory(e.target.value)}>
                        {data.categories.map((c) => <option key={c.id} value={c.id}>{Object.values(c.names)[0]}</option>)}
                    </select></label>
                <label className="ad-field"><span className="ad-label">Tiempo</span>
                    <select className="ad-input" value={course} onChange={(e) => { setCourse(e.target.value); if (e.target.value === "bebida") setStation("barra"); }}>
                        {data.courses.map((c) => <option key={c} value={c}>{COURSE_LABELS[c] ?? c}</option>)}
                    </select></label>
                <label className="ad-field"><span className="ad-label">Sale por</span>
                    <select className="ad-input" value={station} onChange={(e) => setStation(e.target.value)}>
                        {data.stations.map((s) => <option key={s} value={s}>{STATION_LABELS[s] ?? s}</option>)}
                    </select></label>
            </div>

            <fieldset className="ad-menu-fieldset">
                <legend className="ad-label">Alérgenos que contiene</legend>
                <div className="ad-days ad-menu-allergen-grid">
                    {data.allergens.map((a) => (
                        <button key={a} type="button" aria-pressed={allergens.includes(a)} className={`ad-day ${allergens.includes(a) ? "ad-day--on" : ""}`}
                            onClick={() => setAllergens(toggle(allergens, a))}>{ALLERGEN_LABELS[a] ?? a}</button>
                    ))}
                </div>
                <p className="ad-meta">{allergens.length ? `${allergens.length} marcados.` : "Ninguno marcado: confirmá que el plato no contiene ninguno de los 14."}</p>
            </fieldset>

            <fieldset className="ad-menu-fieldset">
                <legend className="ad-label">Apto para</legend>
                <div className="ad-days">
                    {([["vegetarian", "Vegetariano"], ["vegan", "Vegano"], ["glutenFree", "Sin gluten / sin TACC"]] as const).map(([k, label]) => (
                        <button key={k} type="button" aria-pressed={diet[k]} className={`ad-day ${diet[k] ? "ad-day--on" : ""}`}
                            onClick={() => setDiet({ ...diet, [k]: !diet[k], ...(k === "vegan" && !diet.vegan ? { vegetarian: true } : {}) })}>{label}</button>
                    ))}
                </div>
                {diet.glutenFree && allergens.includes("gluten") && <p className="ad-notice ad-notice--error">Marcaste “sin gluten” y también el alérgeno gluten.</p>}
            </fieldset>

            <div className="ad-menu-groups">
                <p className="ad-label">Opciones y extras (punto de la carne, tamaño, agregados)</p>
                {groups.map((g, gi) => (
                    <div key={g.key} className="ad-menu-group">
                        <div className="ad-grid">
                            {langs.map((l) => (
                                <label key={l} className="ad-field"><span className="ad-label">Grupo · {LANG_LABELS[l]}</span>
                                    <input className="ad-input" maxLength={80} placeholder="Punto de la carne" value={g.names[l] ?? ""}
                                        onChange={(e) => setGroup(gi, { ...g, names: { ...g.names, [l]: e.target.value } })} /></label>
                            ))}
                            <label className="ad-field"><span className="ad-label">Elegir mínimo</span>
                                <input className="ad-input" type="number" min={0} max={g.options.length} value={g.min}
                                    onChange={(e) => setGroup(gi, { ...g, min: Math.max(0, Math.min(20, Number(e.target.value) || 0)) })} /></label>
                            <label className="ad-field"><span className="ad-label">Elegir máximo</span>
                                <input className="ad-input" type="number" min={1} max={g.options.length} value={g.max}
                                    onChange={(e) => setGroup(gi, { ...g, max: Math.max(1, Math.min(20, Number(e.target.value) || 1)) })} /></label>
                        </div>
                        <ul className="ad-menu-options">
                            {g.options.map((o, oi) => (
                                <li key={o.key} className="ad-menu-option">
                                    {langs.map((l) => (
                                        <label key={l} className="ad-field"><span className="ad-label">Opción · {LANG_LABELS[l]}</span>
                                            <input className="ad-input" maxLength={80} value={o.names[l] ?? ""}
                                                onChange={(e) => setGroup(gi, { ...g, options: g.options.map((x, i) => (i === oi ? { ...x, names: { ...x.names, [l]: e.target.value } } : x)) })} /></label>
                                    ))}
                                    <label className="ad-field ad-menu-delta"><span className="ad-label">Suma al precio</span>
                                        <input className="ad-input" inputMode="decimal" placeholder="0,00" value={o.delta}
                                            onChange={(e) => setGroup(gi, { ...g, options: g.options.map((x, i) => (i === oi ? { ...x, delta: e.target.value } : x)) })} /></label>
                                    {g.options.length > 1 && <button type="button" className="ad-preset ad-danger" onClick={() => setGroup(gi, { ...g, options: g.options.filter((_, i) => i !== oi) })}>Quitar</button>}
                                    {item && data.images.enabled && <VariantPhoto menuCtx={menuCtx} item={item} groupKey={g.key} optionKey={o.key} />}
                                </li>
                            ))}
                        </ul>
                        <div className="ad-actions ad-actions--start">
                            {g.options.length < data.limits.options && <button type="button" className="ad-preset" onClick={() => setGroup(gi, { ...g, options: [...g.options, { key: newKey(), names: {}, delta: "" }] })}>+ Opción</button>}
                            <button type="button" className="ad-preset ad-danger" onClick={() => setGroups(groups.filter((_, i) => i !== gi))}>Quitar grupo</button>
                        </div>
                    </div>
                ))}
                {groups.length < data.limits.groups && <button type="button" className="ad-preset" onClick={addGroup}>+ Grupo de opciones</button>}
            </div>

            <BranchChecks ctx={ctx} value={branchIds} onChange={setBranchIds} prefix={`ad-it-${item?.id ?? "new"}`} label="Solo en estos locales (sin marcar = en todos)" />

            {item && data.images.enabled && <ItemPhotos menuCtx={menuCtx} data={data} item={item} />}
            {!item && data.images.enabled && <p className="ad-meta">Las fotos se suman después de crear el plato (hasta {data.images.max}).</p>}

            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <div className="ad-sign-bar">
                {(needsPin || item) && <PinInput id={`ad-it-pin-${item?.id ?? "new"}`} label={needsPin ? "Tu clave de firma" : "Clave (solo para borrar)"} value={pin} onChange={setPin} />}
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>
                    {!item ? "Firmar y crear plato" : needsPin ? "Firmar y guardar" : "Guardar"}
                </button>
                {item && priceChanged && priceCents !== null && <span className="ad-meta">{fmtMoney(item.priceCents, data.currency)} → {fmtMoney(priceCents, data.currency)}</span>}
                {item && <button type="button" className="ad-line" disabled={act.busy} onClick={toggleVisible}>{item.active ? "Ocultar de la carta" : "Mostrar en la carta"}</button>}
                {item && <button type="button" className="ad-line ad-line--danger" disabled={act.busy} onClick={remove}>Borrar plato</button>}
                <button type="button" className="ad-line" onClick={onClose}>Cerrar</button>
            </div>
        </form>
    );
}

// ── Fotos del plato: subida firmada a Cloudinary ──────────────────────────────
// Por cada foto: 1) el back firma para ESTE plato (si le queda lugar; carpeta del
// restaurante, nombre al azar, preset y formatos firmados) 2) el navegador sube
// directo a Cloudinary 3) el back la revisa (formato, peso, medidas) y la suma.
// Hasta data.images.max por plato; una es la portada. Quitar una la borra también
// de Cloudinary. Sin clave de firma: las fotos no tocan precios.
function ItemPhotos({ menuCtx, data, item }: { menuCtx: Ctx; data: MenuData; item: Item }) {
    const [busy, setBusy] = useState<string | null>(null); // texto de lo que está haciendo
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [confirm, setConfirm] = useState<string | null>(null); // foto a punto de quitarse
    const input = useRef<HTMLInputElement | null>(null);
    const name = nameOf(item.names, data.languages);
    const left = data.images.max - item.images.length;
    const maxMb = Math.round(data.images.maxBytes / 1048576);

    const apiError = (err: unknown) => {
        const e = readApiError(err);
        if (e.sessionLost) menuCtx.onApiError(e); else setError(e.message);
    };

    const uploadOne = async (file: File) => {
        const { data: sig } = await http.post<{ uploadUrl: string; fields: Record<string, string | number> }>(`/admin/menu/items/${encodeURIComponent(item.id)}/image-signature`, {});
        const form = new FormData();
        Object.entries(sig.fields).forEach(([k, v]) => form.append(k, String(v)));
        form.append("file", file);
        const res = await fetch(sig.uploadUrl, { method: "POST", body: form, signal: AbortSignal.timeout(60000) });
        if (!res.ok) {
            // Cloudinary explica el motivo en { error: { message } } (no trae datos sensibles: se muestra tal cual, como texto)
            const body = await res.json().catch(() => null) as { error?: { message?: string } } | null;
            const why = typeof body?.error?.message === "string" ? body.error.message.slice(0, 300) : `estado ${res.status}`;
            console.error("Cloudinary rechazó la subida:", why);
            throw Object.assign(new Error("cloudinary"), { cloudinary: why });
        }
        await http.post(`/admin/menu/items/${encodeURIComponent(item.id)}/images`, { publicId: sig.fields.public_id });
    };

    const upload = async (list: FileList) => {
        setError(null); setOk(null); setConfirm(null);
        const files = Array.from(list);
        if (files.length > left) return setError(left ? `Podés subir ${left} foto${left === 1 ? "" : "s"} más (máximo ${data.images.max} por plato).` : `Ya tiene ${data.images.max} fotos: quitá una para subir otra.`);
        const bad = files.find((f) => !MIME[f.type]);
        if (bad) return setError(`“${bad.name}” no es JPG, PNG ni WebP.`);
        const heavy = files.find((f) => f.size > data.images.maxBytes);
        if (heavy) return setError(`“${heavy.name}” pesa más de ${maxMb} MB.`);
        let done = 0;
        try {
            for (const f of files) {
                setBusy(files.length > 1 ? `Subiendo ${done + 1} de ${files.length}…` : "Subiendo…");
                await uploadOne(f);
                done++;
            }
            setOk(done === 1 ? "Foto subida." : `${done} fotos subidas.`);
        } catch (err) {
            if ((err as { response?: unknown })?.response) apiError(err);
            else {
                const why = (err as { cloudinary?: string })?.cloudinary;
                if (!why) console.error("Subida de foto:", (err as Error)?.name);
                setError(why
                    ? `Cloudinary no aceptó${done ? ` la foto ${done + 1}` : " la foto"}: ${why}`
                    : `No se pudo subir${done ? ` la foto ${done + 1}` : " la foto"}. Revisá la conexión y probá de nuevo.`);
            }
        } finally {
            setBusy(null);
            if (input.current) input.current.value = "";
            await menuCtx.reload();
        }
    };

    const action = async (label: string, fn: () => Promise<unknown>, msg: string) => {
        setBusy(label); setError(null); setOk(null);
        try { await fn(); setOk(msg); await menuCtx.reload(); }
        catch (err) { apiError(err); }
        finally { setBusy(null); setConfirm(null); }
    };
    const base = `/admin/menu/items/${encodeURIComponent(item.id)}/images`;
    const makeCover = (key: string) => action("Cambiando la portada…", () => http.post(`${base}/${encodeURIComponent(key)}/cover`, {}), "Portada cambiada.");
    const remove = async (key: string) => {
        setBusy("Quitando…"); setError(null); setOk(null);
        try {
            const { data: r } = await http.post<{ cleanup?: string }>(`${base}/${encodeURIComponent(key)}/delete`, {});
            setOk(r.cleanup === "pending" ? "Foto quitada del plato. Cloudinary no respondió: quedó en el registro del servidor para borrarla a mano." : "Foto quitada (también de Cloudinary).");
            await menuCtx.reload();
        } catch (err) { apiError(err); }
        finally { setBusy(null); setConfirm(null); }
    };

    return (
        <fieldset className="ad-menu-fieldset">
            <legend className="ad-label">Fotos · {item.images.length} de {data.images.max}</legend>
            {item.images.length > 0 ? (
                <ul className="ad-menu-gallery">
                    {item.images.map((im, i) => {
                        const cover = im.key === item.coverKey;
                        return (
                            <li key={im.key} className={`ad-menu-shot ${cover ? "ad-menu-shot--cover" : ""}`}>
                                {im.url
                                    ? <img className="ad-menu-photo" src={im.url} alt={`Foto ${i + 1} de ${name}${cover ? " (portada)" : ""}`} width={320} height={240} loading="lazy" />
                                    : <span className="ad-menu-photo ad-menu-photo--empty">Sin vista previa</span>}
                                <div className="ad-menu-shot-bar">
                                    {cover
                                        ? <span className="ad-menu-cover">Portada</span>
                                        : <button type="button" className="ad-preset" disabled={!!busy} onClick={() => makeCover(im.key)}>Usar de portada</button>}
                                    {confirm === im.key ? (
                                        <>
                                            <button type="button" className="ad-preset ad-danger" disabled={!!busy} onClick={() => remove(im.key)}>Sí, quitar</button>
                                            <button type="button" className="ad-preset" onClick={() => setConfirm(null)}>No</button>
                                        </>
                                    ) : <button type="button" className="ad-preset ad-danger" disabled={!!busy} onClick={() => setConfirm(im.key)}>Quitar</button>}
                                </div>
                            </li>
                        );
                    })}
                </ul>
            ) : <p className="ad-meta">Sin fotos. La primera que subas queda de portada.</p>}
            {confirm && <p className="ad-meta">Se borra del plato, de las variantes que la usan y de Cloudinary. No se puede deshacer.</p>}
            <div className="ad-menu-image-actions">
                {left > 0 && (
                    <label className="ad-line">
                        {busy ?? (item.images.length ? "Subir más fotos" : "Subir fotos")}
                        <input ref={input} className="ad-menu-file" type="file" multiple accept="image/jpeg,image/png,image/webp" disabled={!!busy}
                            onChange={(e) => { if (e.target.files?.length) upload(e.target.files); }} />
                    </label>
                )}
                {left <= 0 && busy && <span className="ad-meta">{busy}</span>}
                <p className="ad-meta">JPG, PNG o WebP, hasta {maxMb} MB cada una. Máximo {data.images.max} por plato. Se recortan a 4:3.</p>
                {error && <Notice kind="error">{error}</Notice>}
                {ok && <Notice kind="ok">{ok}</Notice>}
            </div>
        </fieldset>
    );
}

// ── Foto de una variante: una de las fotos del plato (o ninguna) ─────────────
// Solo para opciones ya guardadas (el back comprueba que el grupo, la opción y
// la foto sean de este plato).
function VariantPhoto({ menuCtx, item, groupKey, optionKey }: { menuCtx: Ctx; item: Item; groupKey: string; optionKey: string }) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const saved = item.modifierGroups.find((g) => g.key === groupKey)?.options.find((o) => o.key === optionKey);
    if (!item.images.length) return null;
    if (!saved) return <p className="ad-meta ad-menu-variant-note">Guardá el plato para elegir la foto de esta opción.</p>;
    const current = saved.imageKey ?? null;
    const choose = async (imageKey: string | null) => {
        if (imageKey === current) return;
        setBusy(true); setError(null);
        try {
            await http.post(`/admin/menu/items/${encodeURIComponent(item.id)}/variant-image`, { groupKey, optionKey, imageKey });
            await menuCtx.reload();
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) menuCtx.onApiError(e); else setError(e.message);
        } finally { setBusy(false); }
    };
    return (
        <div className="ad-menu-variant" role="group" aria-label="Foto de esta opción">
            <span className="ad-label">Foto</span>
            <button type="button" className={`ad-menu-variant-none ${current === null ? "ad-menu-variant--on" : ""}`} aria-pressed={current === null} disabled={busy} onClick={() => choose(null)}>Ninguna</button>
            {item.images.map((im, i) => (
                <button key={im.key} type="button" className={`ad-menu-variant-pick ${current === im.key ? "ad-menu-variant--on" : ""}`} aria-pressed={current === im.key}
                    aria-label={`Usar la foto ${i + 1}`} disabled={busy} onClick={() => choose(im.key)}>
                    {im.thumbUrl ? <img src={im.thumbUrl} alt="" width={48} height={36} loading="lazy" /> : <span>{i + 1}</span>}
                </button>
            ))}
            {error && <Notice kind="error">{error}</Notice>}
        </div>
    );
}