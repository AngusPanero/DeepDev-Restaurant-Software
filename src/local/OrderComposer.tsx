import { useMemo, useRef, useState, type ReactNode } from "react";
import { SetPicker } from "./SetPicker";
import { Sheet } from "./Sheet";
import { ALLERGEN_LABELS, DAY_SHORT, instanceKey, draftTotal, draftUnitCents, money, nameIn, type DeviceMenu, type DraftLine, type MenuItem, type MenuSet } from "./deviceApi";
import "./orderComposer.css";
import "./setPicker.css";

// ─────────────────────────────────────────────────────────────────────────────
// Armado de la comanda: carta (y menús por pasos) arriba, vista previa abajo.
// La vista previa vive SOLO en este equipo: si se descarta, no queda nada.
// Recién al tocar "Enviar comanda" va al servidor, que recalcula precios y
// valida extras y pasos. Cada línea puede ir "en espera" para marcharla después.
// ─────────────────────────────────────────────────────────────────────────────
const SETS_TAB = "__menus";
const SPECIAL_TAB = "__especial";
// Menú especial de la reserva sentada: el camarero solo suma (cubierto extra o más de un plato del menú)
export interface ComposerSpecial {
    title: string; pricePerPersonCents: number;
    items: { key: string; name: string; stepName: string; extraCents: number; drink: boolean; allergens: string[] }[];
}
const sameLine = (a: DraftLine, itemId: string, options: DraftLine["options"], note: string) =>
    !a.set && a.itemId === itemId && a.note === note && JSON.stringify(a.options) === JSON.stringify(options);
const uid = () => Math.random().toString(36).slice(2, 10);

// Cómo ve la carta cada empleado en este equipo (lista o cuadros con foto).
// Es solo una preferencia visual: se guarda en el equipo, por empleado.
type MenuLayout = "cuadros" | "lista";
const layoutKey = (who: string) => `dd_local_menu_view:${who}`;
const readLayout = (who: string): MenuLayout => {
    try { return localStorage.getItem(layoutKey(who)) === "lista" ? "lista" : "cuadros"; } catch { return "cuadros"; }
};
// Solo fotos servidas por Cloudinary (la URL la arma el back; igual se valida acá)
export const safeImage = (url: string | null | undefined) => (url && url.startsWith("https://res.cloudinary.com/") ? url : null);

export function OrderComposer({ menu, draft, setDraft, sending, onSend, footExtra, prefKey = "equipo", quick = false, special, reservationId }: {
    menu: DeviceMenu; draft: DraftLine[]; setDraft: (d: DraftLine[]) => void; sending: boolean; onSend: () => void;
    footExtra?: ReactNode; // en la caja: quién envía (y su clave)
    prefKey?: string; // id del empleado: cada uno elige lista o cuadros
    // Caja: tocar suma al instante con la cantidad elegida (1–10 o escrita); opciones y menús en el panel, sin hoja
    quick?: boolean;
    special?: ComposerSpecial | null; reservationId?: string; // mesa sentada con menú especial
}) {
    const langs = menu.languages;
    const [cat, setCat] = useState<string>(special ? SPECIAL_TAB : menu.categories[0]?.id ?? SETS_TAB);
    const [query, setQuery] = useState("");
    const [choosing, setChoosing] = useState<MenuItem | null>(null);
    const [pickingSet, setPickingSet] = useState<MenuSet | null>(null);
    const [confirmDiscard, setConfirmDiscard] = useState(false);
    const [layout, setLayout] = useState<MenuLayout>(() => readLayout(prefKey));
    const chooseLayout = (l: MenuLayout) => {
        setLayout(l);
        try { localStorage.setItem(layoutKey(prefKey), l); } catch { /* sin storage: no se recuerda */ }
    };
    const byId = useMemo(() => new Map(menu.items.map((i) => [i.id, i])), [menu.items]);
    const setsById = useMemo(() => new Map(menu.sets.map((s) => [s.id, s])), [menu.sets]);

    const q = query.trim().toLowerCase();
    const shown = q
        ? menu.items.filter((i) => Object.values(i.names).some((n) => n?.toLowerCase().includes(q)))
        : menu.items.filter((i) => i.categoryId === cat);

    const add = (item: MenuItem, options: DraftLine["options"], qty: number, note: string) => {
        const i = draft.findIndex((d) => sameLine(d, item.id, options, note));
        if (i >= 0) setDraft(draft.map((d, j) => (j === i ? { ...d, qty: Math.min(50, d.qty + qty) } : d)));
        else setDraft([...draft, { uid: uid(), itemId: item.id, qty, options, note }]);
        setConfirmDiscard(false);
    };
    // Tablet: todo plato abre su hoja. Caja: cantidad para el próximo toque (vuelve a 1 después de sumar)
    const [qq, setQq] = useState(1);
    const [qtyText, setQtyText] = useState("1");
    const [flash, setFlash] = useState<string | null>(null);
    const flashTimer = useRef<number | undefined>(undefined);
    const pickQty = (n: number) => { const v = Math.min(50, Math.max(1, Math.floor(n) || 1)); setQq(v); setQtyText(String(v)); };
    const done = (text: string) => {
        setFlash(text);
        window.clearTimeout(flashTimer.current);
        flashTimer.current = window.setTimeout(() => setFlash(null), 1800);
        pickQty(1);
    };
    const tap = (item: MenuItem) => {
        if (quick && !item.modifierGroups.length) {
            add(item, [], qq, "");
            done(`+${qq} ${nameIn(item.names, langs)}`);
            return;
        }
        setChoosing(item);
    };
    // Extra del menú especial: se suma directo (sin opciones)
    const addRes = (itemKey: string, name: string, unitCents: number) => {
        if (!reservationId) return;
        const n = quick ? qq : 1;
        const i = draft.findIndex((d) => d.res?.itemKey === itemKey);
        if (i >= 0) setDraft(draft.map((d, j) => (j === i ? { ...d, qty: Math.min(50, d.qty + n) } : d)));
        else setDraft([...draft, { uid: uid(), itemId: reservationId, qty: n, options: [], note: "", res: { itemKey, name, unitCents } }]);
        setConfirmDiscard(false);
        if (quick) done(`+${n} ${name}`);
    };
    const setQty = (u: string, qty: number) => setDraft(qty <= 0 ? draft.filter((d) => d.uid !== u) : draft.map((d) => (d.uid === u ? { ...d, qty: Math.min(50, qty) } : d)));
    const toggleHold = (u: string) => setDraft(draft.map((d) => (d.uid === u ? { ...d, hold: !d.hold } : d)));
    const removeInstance = (key: string) => setDraft(draft.filter((d) => d.set?.instanceKey !== key));

    const total = draftTotal(draft, menu);
    const plain = draft.filter((d) => !d.set);
    const instances = [...new Set(draft.filter((d) => d.set).map((d) => d.set!.instanceKey))];
    const units = plain.reduce((n, d) => n + d.qty, 0) + instances.length;

    const optionNames = (it: MenuItem, d: DraftLine) => it.modifierGroups.flatMap((g) => (d.options.find((o) => o.groupKey === g.key)?.optionKeys ?? [])
        .map((k) => nameIn(g.options.find((o) => o.key === k)?.names ?? {}, langs)));
    const schedule = (s: MenuSet) => `${s.days.length === 7 ? "Todos los días" : s.days.map((d) => DAY_SHORT[d]).join(", ")}${s.from ? ` · ${s.from}–${s.to}` : ""}`;

    return (
        <div className="lc-oc">
            {/* Opciones y menús: en la tablet, hoja que sube desde abajo; en la caja, en el mismo panel */}
            {!(quick && (choosing || pickingSet)) && <div className="lc-oc-menu">
                <div className="lc-oc-top">
                    <input className="lc-oc-search" type="search" placeholder="Buscar en la carta…" value={query} onChange={(e) => setQuery(e.target.value)} aria-label="Buscar plato" />
                    <div className="lc-views" role="group" aria-label="Cómo ver la carta">
                        {(["cuadros", "lista"] as MenuLayout[]).map((l) => (
                            <button key={l} type="button" aria-pressed={layout === l} className={`lc-view ${layout === l ? "lc-view--on" : ""}`} onClick={() => chooseLayout(l)}>
                                {l === "cuadros" ? "Cuadros" : "Lista"}
                            </button>
                        ))}
                    </div>
                </div>
                {quick && (
                    <div className="lc-oc-qtybar" role="group" aria-label="Cantidad para el próximo plato">
                        <span className="lc-tp-label">Cantidad</span>
                        <div className="lc-oc-qtykeys">
                            {Array.from({ length: 10 }, (_, i) => i + 1).map((n) => (
                                <button key={n} type="button" aria-pressed={qq === n} className={`lc-oc-qtykey ${qq === n ? "lc-oc-qtykey--on" : ""}`} onClick={() => pickQty(n)}>{n}</button>
                            ))}
                        </div>
                        <label className="lc-oc-qtyinput"><span className="lc-sr">Otra cantidad</span>
                            <input inputMode="numeric" value={qtyText} aria-label="Otra cantidad (hasta 50)"
                                onChange={(e) => { const t = e.target.value.replace(/\D/g, "").slice(0, 2); setQtyText(t); if (t) setQq(Math.min(50, Math.max(1, Number(t)))); }}
                                onBlur={() => pickQty(Number(qtyText))} onFocus={(e) => e.target.select()} /></label>
                        <span className="lc-oc-flash" role="status" aria-live="polite">{flash}</span>
                    </div>
                )}
                {!q && (
                    <nav className="lc-oc-cats" aria-label="Categorías">
                        {special && (
                            <button type="button" aria-pressed={cat === SPECIAL_TAB} className={`lc-oc-cat lc-oc-cat--event ${cat === SPECIAL_TAB ? "lc-oc-cat--on" : ""}`} onClick={() => setCat(SPECIAL_TAB)}>Menú especial</button>
                        )}
                        {menu.sets.length > 0 && (
                            <button type="button" aria-pressed={cat === SETS_TAB} className={`lc-oc-cat ${cat === SETS_TAB ? "lc-oc-cat--on" : ""}`} onClick={() => setCat(SETS_TAB)}>Menús</button>
                        )}
                        {menu.categories.map((c) => (
                            <button key={c.id} type="button" aria-pressed={cat === c.id} className={`lc-oc-cat ${cat === c.id ? "lc-oc-cat--on" : ""}`} onClick={() => setCat(c.id)}>
                                {nameIn(c.names, langs)}
                            </button>
                        ))}
                    </nav>
                )}
                {!q && cat === SPECIAL_TAB && special ? (
                    <div className="lc-oc-special">
                        <p className="lc-oc-special-title">{special.title} · {money(special.pricePerPersonCents, menu.currency)} por persona</p>
                        <p className="lc-meta">Lo reservado ya está en la cuenta. Acá se suma: un cubierto más o más de un plato del menú (se cobra aparte).</p>
                        <ul className="lc-oc-items">
                            <li>
                                <button type="button" className="lc-oc-item" onClick={() => addRes("cover", `Cubierto extra · ${special.title}`, special.pricePerPersonCents)}>
                                    <span className="lc-oc-item-name">Cubierto extra<span className="lc-oc-more"> · una persona más con todo el menú</span></span>
                                    <span className="lc-oc-item-price">{money(special.pricePerPersonCents, menu.currency)}</span>
                                </button>
                            </li>
                            {special.items.map((i) => (
                                <li key={i.key}>
                                    <button type="button" className="lc-oc-item" onClick={() => addRes(i.key, `${i.name} · extra`, i.extraCents)}>
                                        <span className="lc-oc-item-name"><span className="lc-oc-step">{i.stepName}</span> {i.name}
                                            {i.allergens.length > 0 && <span className="lc-oc-more"> · {i.allergens.map((a) => ALLERGEN_LABELS[a] ?? a).join(", ")}</span>}
                                        </span>
                                        <span className="lc-oc-item-price">+{money(i.extraCents, menu.currency)}</span>
                                    </button>
                                </li>
                            ))}
                        </ul>
                    </div>
                ) : !q && cat === SETS_TAB ? (
                    <ul className={layout === "cuadros" ? "lc-oc-grid" : "lc-oc-items"}>
                        {menu.sets.map((s) => layout === "cuadros" ? (
                            <li key={s.id}>
                                <button type="button" className="lc-oc-tile lc-oc-tile--text" disabled={!s.availableNow} onClick={() => setPickingSet(s)}>
                                    <span className="lc-oc-tile-img lc-oc-tile-img--none" aria-hidden="true"><span>{s.steps.length} pasos</span></span>
                                    <span className="lc-oc-tile-name">{nameIn(s.names, langs)}</span>
                                    <span className="lc-oc-tile-foot">
                                        <span className="lc-oc-tile-price">{money(s.priceCents, menu.currency)}</span>
                                        <span className="lc-oc-more">{s.availableNow ? schedule(s) : "no disponible ahora"}</span>
                                    </span>
                                </button>
                            </li>
                        ) : (
                            <li key={s.id}>
                                <button type="button" className="lc-oc-item" disabled={!s.availableNow} onClick={() => setPickingSet(s)}>
                                    <span className="lc-oc-item-name">{nameIn(s.names, langs)}
                                        <span className="lc-oc-more"> · {s.steps.length} pasos · {s.availableNow ? schedule(s) : `no disponible ahora (${schedule(s)})`}</span>
                                    </span>
                                    <span className="lc-oc-item-price">{money(s.priceCents, menu.currency)}</span>
                                </button>
                            </li>
                        ))}
                    </ul>
                ) : layout === "cuadros" ? (
                    <ul className="lc-oc-grid">
                        {shown.map((it) => {
                            const img = safeImage(it.imageUrl);
                            const name = nameIn(it.names, langs);
                            return (
                                <li key={it.id}>
                                    <button type="button" className="lc-oc-tile" disabled={it.soldOut} onClick={() => tap(it)}>
                                        {img
                                            ? <img className="lc-oc-tile-img" src={img} alt="" loading="lazy" decoding="async" />
                                            : <span className="lc-oc-tile-img lc-oc-tile-img--none" aria-hidden="true"><span>{name.slice(0, 1)}</span></span>}
                                        <span className="lc-oc-tile-name">{name}</span>
                                        <span className="lc-oc-tile-foot">
                                            <span className="lc-oc-tile-price">{money(it.priceCents, menu.currency)}</span>
                                            {it.soldOut ? <span className="lc-oc-soldout">Agotado</span> : it.modifierGroups.length > 0 && <span className="lc-oc-more">opciones</span>}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                        {!shown.length && <li className="lc-meta lc-oc-grid-empty">{q ? "Nada coincide con la búsqueda." : "Esta categoría no tiene platos."}</li>}
                    </ul>
                ) : (
                    <ul className="lc-oc-items">
                        {shown.map((it) => (
                            <li key={it.id}>
                                <button type="button" className="lc-oc-item" disabled={it.soldOut} onClick={() => tap(it)}>
                                    <span className="lc-oc-item-name">{nameIn(it.names, langs)}{it.soldOut ? <span className="lc-oc-soldout"> · agotado</span> : it.modifierGroups.length > 0 && <span className="lc-oc-more"> · opciones</span>}</span>
                                    <span className="lc-oc-item-price">{money(it.priceCents, menu.currency)}</span>
                                </button>
                            </li>
                        ))}
                        {!shown.length && <li className="lc-meta">{q ? "Nada coincide con la búsqueda." : "Esta categoría no tiene platos."}</li>}
                    </ul>
                )}
            </div>}

            {choosing && <ItemOptions item={choosing} langs={langs} currency={menu.currency} onCancel={() => setChoosing(null)} inline={quick} initialQty={quick ? qq : 1}
                onAdd={(options, n, note) => { add(choosing, options, n, note); setChoosing(null); if (quick) done(`+${n} ${nameIn(choosing.names, langs)}`); }} />}
            {pickingSet && <SetPicker set={pickingSet} itemsById={byId} langs={langs} currency={menu.currency} onCancel={() => setPickingSet(null)} inline={quick}
                onAdd={(lines) => {
                    // En la caja, con cantidad 3 se suman 3 menús iguales (cada uno con su propio id)
                    const copies = quick && qq > 1
                        ? Array.from({ length: qq }, () => { const key = instanceKey(); return lines.map((l) => ({ ...l, uid: uid(), set: l.set ? { ...l.set, instanceKey: key } : l.set })); }).flat()
                        : lines;
                    setDraft([...draft, ...copies]); setPickingSet(null); setConfirmDiscard(false);
                    if (quick) done(`+${qq} ${nameIn(pickingSet.names, langs)}`);
                }} />}

            <section className="lc-oc-preview" aria-label="Vista previa de la comanda">
                <div className="lc-oc-preview-head">
                    <h3 className="lc-oc-title">Vista previa</h3>
                    <span className="lc-meta">{units ? `${units} ${units === 1 ? "pedido" : "pedidos"} · sin enviar` : "Vacía"}</span>
                </div>
                <ul className="lc-oc-lines">
                    {instances.map((key) => {
                        const lines = draft.filter((d) => d.set?.instanceKey === key);
                        const set = setsById.get(lines[0].set!.setId);
                        return (
                            <li key={key} className="lc-oc-set">
                                <div className="lc-oc-line">
                                    <div className="lc-oc-line-main"><p className="lc-oc-line-name">{set ? nameIn(set.names, langs) : "Menú"}</p></div>
                                    <button type="button" className="lc-oc-hold" onClick={() => removeInstance(key)}>Quitar</button>
                                    <span className="lc-oc-line-price">{money(set?.priceCents ?? 0, menu.currency)}</span>
                                </div>
                                <ul className="lc-oc-set-lines">
                                    {lines.map((d) => {
                                        const it = byId.get(d.itemId);
                                        const step = set?.steps.find((s) => s.key === d.set!.stepKey);
                                        const extra = it ? draftUnitCents(it, d.options, true) : 0;
                                        return (
                                            <li key={d.uid} className="lc-oc-line lc-oc-line--sub">
                                                <div className="lc-oc-line-main">
                                                    <p className="lc-oc-line-name"><span className="lc-oc-step">{step ? nameIn(step.names, langs) : ""}</span> {it ? nameIn(it.names, langs) : "—"}</p>
                                                    {it && (optionNames(it, d).length > 0 || d.note) && <p className="lc-oc-line-sub">{[...optionNames(it, d), d.note && `“${d.note}”`].filter(Boolean).join(" · ")}</p>}
                                                </div>
                                                {it?.course === "bebida"
                                                    ? <span className="lc-oc-hold lc-oc-hold--fixed" title="Las bebidas del menú salen siempre al enviar">Sale ya</span>
                                                    : <button type="button" aria-pressed={!!d.hold} className={`lc-oc-hold ${d.hold ? "lc-oc-hold--on" : ""}`} onClick={() => toggleHold(d.uid)}>{d.hold ? "En espera" : "Sale ya"}</button>}
                                                <span className="lc-oc-line-price">{extra ? `+${money(extra, menu.currency)}` : ""}</span>
                                            </li>
                                        );
                                    })}
                                </ul>
                            </li>
                        );
                    })}
                    {plain.map((d) => {
                        if (d.res) return (
                            <li key={d.uid} className="lc-oc-line lc-oc-line--qty lc-oc-line--event">
                                <div className="lc-oc-line-main"><p className="lc-oc-line-name">{d.res.name}</p><p className="lc-oc-line-sub">Menú especial</p></div>
                                <button type="button" aria-pressed={!!d.hold} className={`lc-oc-hold ${d.hold ? "lc-oc-hold--on" : ""}`} onClick={() => toggleHold(d.uid)}>{d.hold ? "En espera" : "Sale ya"}</button>
                                <div className="lc-oc-qty" role="group" aria-label={`Cantidad de ${d.res.name}`}>
                                    <button type="button" onClick={() => setQty(d.uid, d.qty - 1)} aria-label="Uno menos">−</button>
                                    <span>{d.qty}</span>
                                    <button type="button" onClick={() => setQty(d.uid, d.qty + 1)} aria-label="Uno más">+</button>
                                </div>
                                <span className="lc-oc-line-price">{money(d.res.unitCents * d.qty, menu.currency)}</span>
                            </li>
                        );
                        const it = byId.get(d.itemId);
                        if (!it) return (
                            <li key={d.uid} className="lc-oc-line lc-oc-line--gone">
                                <span>Plato que ya no está en la carta</span>
                                <button type="button" className="lc-line lc-line--danger" onClick={() => setQty(d.uid, 0)}>Quitar</button>
                            </li>
                        );
                        return (
                            <li key={d.uid} className="lc-oc-line lc-oc-line--qty">
                                <div className="lc-oc-line-main">
                                    <p className="lc-oc-line-name">{nameIn(it.names, langs)}</p>
                                    {(optionNames(it, d).length > 0 || d.note) && <p className="lc-oc-line-sub">{[...optionNames(it, d), d.note && `“${d.note}”`].filter(Boolean).join(" · ")}</p>}
                                </div>
                                <button type="button" aria-pressed={!!d.hold} className={`lc-oc-hold ${d.hold ? "lc-oc-hold--on" : ""}`} onClick={() => toggleHold(d.uid)}>{d.hold ? "En espera" : "Sale ya"}</button>
                                <div className="lc-oc-qty" role="group" aria-label={`Cantidad de ${nameIn(it.names, langs)}`}>
                                    <button type="button" onClick={() => setQty(d.uid, d.qty - 1)} aria-label="Uno menos">−</button>
                                    <span>{d.qty}</span>
                                    <button type="button" onClick={() => setQty(d.uid, d.qty + 1)} aria-label="Uno más">+</button>
                                </div>
                                <span className="lc-oc-line-price">{money(draftUnitCents(it, d.options) * d.qty, menu.currency)}</span>
                            </li>
                        );
                    })}
                </ul>
                {footExtra && draft.length > 0 && <div className="lc-oc-sign">{footExtra}</div>}
                <div className="lc-oc-foot">
                    <p className="lc-oc-total">{money(total, menu.currency)}</p>
                    <button type="button" className="lc-line lc-line--main" disabled={!draft.length || sending} onClick={onSend}>{sending ? "Enviando…" : "Enviar comanda"}</button>
                    {draft.length > 0 && (confirmDiscard
                        ? <><button type="button" className="lc-line lc-line--danger" onClick={() => { setDraft([]); setConfirmDiscard(false); }}>Sí, descartar</button>
                            <button type="button" className="lc-line" onClick={() => setConfirmDiscard(false)}>No</button></>
                        : <button type="button" className="lc-line" onClick={() => setConfirmDiscard(true)}>Descartar</button>)}
                </div>
                <p className="lc-meta">“En espera” se envía pero cocina no lo prepara hasta que lo marchás desde la cuenta. El precio final lo calcula el sistema.</p>
            </section>
        </div>
    );
}

// Opciones de un plato, todas juntas en una hoja que sube desde abajo:
// cada grupo con sus filas grandes, cantidad, nota y "Agregar" siempre a mano.
// Al elegir en un grupo de uno solo, la hoja baja sola al grupo siguiente.
// Dentro de un menú se muestra en la misma hoja del menú (cantidad 1, extras
// como suplemento). El back revalida mínimos, máximos y precios.
export function ItemOptions({ item, langs, currency, onAdd, onCancel, inSet = false, inline = false, initialQty = 1 }: {
    item: MenuItem; langs: string[]; currency: string; onCancel: () => void; inSet?: boolean;
    inline?: boolean; initialQty?: number; // caja: dentro del panel, con la cantidad ya elegida
    onAdd: (options: DraftLine["options"], qty: number, note: string) => void;
}) {
    const groups = item.modifierGroups;
    const [chosen, setChosen] = useState<Record<string, string[]>>(() =>
        Object.fromEntries(groups.map((g) => [g.key, [] as string[]])));
    const [qty, setQty] = useState(initialQty);
    const [note, setNote] = useState("");
    const refs = useRef<Record<string, HTMLElement | null>>({});

    const tap = (gi: number, oKey: string) => {
        const g = groups[gi];
        const cur = chosen[g.key] ?? [];
        if (cur.includes(oKey)) return setChosen({ ...chosen, [g.key]: cur.filter((k) => k !== oKey) });
        if (g.max === 1) {
            setChosen({ ...chosen, [g.key]: [oKey] });
            const nextG = groups.slice(gi + 1).find((x) => !(chosen[x.key]?.length));
            if (!cur.length && nextG) window.setTimeout(() => refs.current[nextG.key]?.scrollIntoView({ behavior: "smooth", block: "start" }), 120);
        } else if (cur.length < g.max) setChosen({ ...chosen, [g.key]: [...cur, oKey] });
    };
    const missing = groups.find((g) => (chosen[g.key]?.length ?? 0) < g.min);
    const options = groups.map((g) => ({ groupKey: g.key, optionKeys: chosen[g.key] ?? [] })).filter((o) => o.optionKeys.length);
    const unit = draftUnitCents(item, options, inSet);
    const price = inSet ? (unit ? `+${money(unit, currency)}` : "Incluido") : money(unit * qty, currency);
    const delta = (c: number) => (c ? `${c > 0 ? "+" : "−"}${money(Math.abs(c), currency)}` : "");
    const dirty = options.length > 0 || note.trim() !== "" || qty > 1;

    const diet = [item.diet?.vegan ? "Vegano" : item.diet?.vegetarian ? "Vegetariano" : "", item.diet?.glutenFree ? "Sin gluten" : ""].filter(Boolean);
    // Sin descripción cargada no se muestra nada (nameIn devuelve "—" como respaldo)
    const desc = Object.values(item.descriptions ?? {}).some((v) => v && v.trim()) ? nameIn(item.descriptions, langs) : "";
    const hero = !inSet ? safeImage(item.imageUrl) : null;
    const body = (
        <div className="lc-oc-options">
            {hero && <img className="lc-oc-hero" src={hero} alt={nameIn(item.names, langs)} decoding="async" />}
            {!inSet && (desc || item.allergens?.length > 0 || diet.length > 0) && (
                <div className="lc-oc-info">
                    {desc && <p className="lc-oc-desc">{desc}</p>}
                    {(item.allergens?.length > 0 || diet.length > 0) && (
                        <p className="lc-meta">
                            {item.allergens?.length > 0 && <>Alérgenos: <span className="lc-oc-allergens">{item.allergens.map((a) => ALLERGEN_LABELS[a] ?? a).join(", ")}</span></>}
                            {item.allergens?.length > 0 && diet.length > 0 && " · "}
                            {diet.join(" · ")}
                        </p>
                    )}
                </div>
            )}
            {(inSet || inline) && (
                <div className="lc-oc-options-head">
                    <h3 className="lc-oc-title">{nameIn(item.names, langs)}</h3>
                    <span className="lc-oc-item-price">{price}</span>
                </div>
            )}
            {groups.map((g, gi) => {
                const cur = chosen[g.key] ?? [];
                return (
                    <section key={g.key} className="lc-oc-group" ref={(el) => { refs.current[g.key] = el; }} aria-label={nameIn(g.names, langs)}>
                        <p className="lc-oc-group-title">{nameIn(g.names, langs)}</p>
                        <p className={cur.length < g.min ? "lc-oc-req" : "lc-meta"}>
                            {g.min === 0 ? `Opcional · hasta ${g.max}` : g.min === g.max ? (g.max === 1 ? "Elegí uno" : `Elegí ${g.max}`) : `Elegí de ${g.min} a ${g.max}`}
                            {g.max > 1 && ` · ${cur.length} elegido${cur.length === 1 ? "" : "s"}`}
                        </p>
                        <ul className="lc-sp-items">
                            {g.options.map((o) => {
                                const on = cur.includes(o.key);
                                return (
                                    <li key={o.key}>
                                        <button type="button" className={`lc-sp-item ${on ? "lc-sp-item--on" : ""}`} aria-pressed={on} onClick={() => tap(gi, o.key)}>
                                            <span className="lc-sp-check" aria-hidden="true">{on ? "✓" : ""}</span>
                                            <span className="lc-sp-item-main"><span className="lc-sp-item-name">{nameIn(o.names, langs)}</span></span>
                                            {o.priceDeltaCents ? <span className="lc-sp-item-price">{delta(o.priceDeltaCents)}</span> : null}
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                );
            })}
            <div className="lc-oc-options-row">
                {!inSet && (
                    <div className="lc-oc-qty lc-oc-qty--big" role="group" aria-label="Cantidad">
                        <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Uno menos">−</button>
                        <span>{qty}</span>
                        <button type="button" onClick={() => setQty(Math.min(50, qty + 1))} aria-label="Uno más">+</button>
                    </div>
                )}
                <input className="lc-oc-note" maxLength={200} placeholder="Nota para cocina (sin sal, alergia…)" value={note} onChange={(e) => setNote(e.target.value)} aria-label="Nota para cocina" />
            </div>
            <div className="lc-foot">
                <button type="button" className="lc-line lc-line--main" disabled={!!missing} onClick={() => onAdd(options, inSet ? 1 : qty, note.trim())}>
                    {missing ? `Falta: ${nameIn(missing.names, langs)}` : inSet ? "Elegir" : `Agregar ${price}`}
                </button>
                {inSet && <button type="button" className="lc-line" onClick={onCancel}>← Volver al paso</button>}
                {inline && !inSet && <button type="button" className="lc-line" onClick={onCancel}>Cancelar</button>}
            </div>
        </div>
    );
    return inSet ? body : inline ? <div className="lc-oc-inline" role="region" aria-label={`Opciones de ${nameIn(item.names, langs)}`}>{body}</div> : (
        <Sheet title={nameIn(item.names, langs)} aside={price} onClose={onCancel} confirmClose={dirty}>{body}</Sheet>
    );
}