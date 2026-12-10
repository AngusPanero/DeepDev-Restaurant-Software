import { useState, type FormEvent } from "react";
import { Notice, fmtMoney, http, useAction, type Ctx } from "../shared/adminShared";
import { ALLERGEN_LABELS, LANG_LABELS, cleanI18n, nameOf, useMenu, type Category, type I18n, type Item, type Lang, type MenuData } from "./menuData";
import { ItemEditor } from "./ItemEditor";
import "./cartaSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Carta: categorías y platos
// ═════════════════════════════════════════════════════════════════════════════
// Nombres, orden, alérgenos y fotos se cambian sin clave. Alta de plato, precio,
// extras con precio y borrar llevan la clave del dueño (el back la exige).
export function CartaSection({ ctx }: { ctx: Ctx }) {
    const { data, error, menuCtx } = useMenu(ctx);
    const [newCategory, setNewCategory] = useState(false);

    if (error) return <section className="ad-section"><Notice kind="error">{error}</Notice></section>;
    if (!data) return <section className="ad-section"><p className="ad-meta">Cargando la carta…</p></section>;

    const categories = [...data.categories].sort((a, b) => a.position - b.position);
    const active = data.items.filter((i) => i.active).length;

    return (
        <section className="ad-section" aria-labelledby="ad-ca-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>07</span> / Carta · {data.items.length} platos · {active} visibles</p>
                    <h1 id="ad-ca-title" className="ad-title">La carta</h1>
                </div>
                {!newCategory && <button type="button" className="ad-line" onClick={() => setNewCategory(true)}>Nueva categoría →</button>}
            </header>
            <p className="ad-text">
                Una sola carta para todo el restaurante; cada plato puede limitarse a algunos locales. Cargá los nombres en
                {" "}{data.languages.map((l) => LANG_LABELS[l]).join(", ")} (los idiomas de tus locales) y marcá los 14 alérgenos:
                el cliente los ve en la carta online y el camarero al tomar la comanda.
            </p>

            {newCategory && <CategoryForm ctx={menuCtx} languages={data.languages} onClose={() => setNewCategory(false)} />}
            {!categories.length && !newCategory && <p className="ad-empty">Empezá creando una categoría: Entrantes, Principales, Postres, Bebidas…</p>}

            {categories.map((c, i) => (
                <CategoryBlock key={c.id} ctx={ctx} menuCtx={menuCtx} data={data} category={c}
                    order={categories.map((x) => x.id)} index={i} />
            ))}
        </section>
    );
}

// ── Alta o renombre de categoría ──────────────────────────────────────────────
function CategoryForm({ ctx, languages, category, onClose }: { ctx: Ctx; languages: Lang[]; category?: Category; onClose: () => void }) {
    const [names, setNames] = useState<I18n>(category?.names ?? {});
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const clean = cleanI18n(names);
        if (!Object.keys(clean).length) return act.setError("Poné el nombre en al menos un idioma.");
        const done = await act.run(async () => {
            if (category) await http.patch(`/admin/menu/categories/${encodeURIComponent(category.id)}`, { names: clean });
            else await http.post("/admin/menu/categories", { names: clean });
        });
        if (done) onClose();
    };
    return (
        <form className="ad-sign" onSubmit={submit}>
            <div className="ad-grid">
                {languages.map((l) => (
                    <label key={l} className="ad-field"><span className="ad-label">Nombre · {LANG_LABELS[l]}</span>
                        <input className="ad-input" maxLength={80} value={names[l] ?? ""} onChange={(e) => setNames({ ...names, [l]: e.target.value })} /></label>
                ))}
            </div>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-actions">
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{category ? "Guardar nombre" : "Crear categoría"}</button>
                <button type="button" className="ad-line" onClick={onClose}>Cancelar</button>
            </div>
        </form>
    );
}

// ── Una categoría con sus platos ──────────────────────────────────────────────
function CategoryBlock({ ctx, menuCtx, data, category, order, index }: {
    ctx: Ctx; menuCtx: Ctx; data: MenuData; category: Category; order: string[]; index: number;
}) {
    const [renaming, setRenaming] = useState(false);
    const [editing, setEditing] = useState<string | null>(null); // id del plato o "new"
    const act = useAction(menuCtx);
    const items = data.items.filter((i) => i.categoryId === category.id).sort((a, b) => a.position - b.position);
    const name = nameOf(category.names, data.languages);

    const move = (dir: -1 | 1) => act.run(async () => {
        const ids = [...order];
        const j = index + dir;
        if (j < 0 || j >= ids.length) return;
        [ids[index], ids[j]] = [ids[j], ids[index]];
        await http.post("/admin/menu/categories/order", { ids });
    });
    const toggleActive = () => act.run(async () => {
        await http.patch(`/admin/menu/categories/${encodeURIComponent(category.id)}`, { active: !category.active });
    });
    const remove = () => act.run(async () => { await http.delete(`/admin/menu/categories/${encodeURIComponent(category.id)}`); });
    const moveItem = (from: number, dir: -1 | 1) => act.run(async () => {
        const ids = items.map((i) => i.id);
        const j = from + dir;
        if (j < 0 || j >= ids.length) return;
        [ids[from], ids[j]] = [ids[j], ids[from]];
        await http.post("/admin/menu/items/order", { categoryId: category.id, ids });
    });

    return (
        <div className={`ad-block ad-menu-cat ${category.active ? "" : "ad-menu-cat--off"}`}>
            <div className="ad-menu-cat-head">
                <h2 className="ad-menu-cat-name">{name}<span className="ad-menu-count">{items.length}</span></h2>
                <div className="ad-actions ad-actions--tight">
                    <button type="button" className="ad-preset" disabled={act.busy || index === 0} onClick={() => move(-1)} aria-label={`Subir ${name}`}>↑ Subir</button>
                    <button type="button" className="ad-preset" disabled={act.busy || index === order.length - 1} onClick={() => move(1)} aria-label={`Bajar ${name}`}>↓ Bajar</button>
                    <button type="button" className="ad-preset" onClick={() => setRenaming(!renaming)}>Renombrar</button>
                    <button type="button" className="ad-preset" disabled={act.busy} onClick={toggleActive}>{category.active ? "Ocultar" : "Mostrar"}</button>
                    {!items.length && <button type="button" className="ad-preset ad-danger" disabled={act.busy} onClick={remove}>Borrar</button>}
                </div>
            </div>
            {!category.active && <p className="ad-meta">Oculta: no aparece en la carta online ni al tomar comandas.</p>}
            {renaming && <CategoryForm ctx={menuCtx} languages={data.languages} category={category} onClose={() => setRenaming(false)} />}
            {act.error && <Notice kind="error">{act.error}</Notice>}

            <ul className="ad-list">
                {items.map((it, i) => (
                    <li key={it.id} className="ad-item">
                        <ItemRow data={data} item={it} open={editing === it.id} onToggle={() => setEditing(editing === it.id ? null : it.id)}
                            onUp={i > 0 ? () => moveItem(i, -1) : undefined} onDown={i < items.length - 1 ? () => moveItem(i, 1) : undefined} />
                        {editing === it.id && (
                            <ItemEditor ctx={ctx} menuCtx={menuCtx} data={data} item={it} categoryId={category.id} onClose={() => setEditing(null)} />
                        )}
                    </li>
                ))}
            </ul>
            {editing === "new"
                ? <ItemEditor ctx={ctx} menuCtx={menuCtx} data={data} categoryId={category.id} onClose={() => setEditing(null)} />
                : <button type="button" className="ad-line" onClick={() => setEditing("new")}>Nuevo plato en {name} →</button>}
        </div>
    );
}

function ItemRow({ data, item, open, onToggle, onUp, onDown }: {
    data: MenuData; item: Item; open: boolean; onToggle: () => void; onUp?: () => void; onDown?: () => void;
}) {
    const name = nameOf(item.names, data.languages);
    const desc = data.languages.map((l) => item.descriptions[l]).find(Boolean) ?? "";
    const allergens = item.allergens.map((a) => ALLERGEN_LABELS[a] ?? a);
    return (
        <div className="ad-menu-row">
            {item.imageUrl
                ? <img className="ad-menu-thumb" src={item.imageUrl} alt="" loading="lazy" width={64} height={48} />
                : <span className="ad-menu-thumb ad-menu-thumb--empty" aria-hidden="true" />}
            <div className="ad-row-main">
                <p className="ad-row-name">{name}{!item.active && <span className="ad-danger ad-menu-tag"> · oculto</span>}{item.images.length > 1 && <span className="ad-menu-count">{item.images.length} fotos</span>}</p>
                <p className="ad-row-sub">
                    {desc}
                    {allergens.length ? <span className="ad-menu-allergens">{desc ? " · " : ""}Contiene: {allergens.join(", ")}</span> : null}
                </p>
            </div>
            <span className="ad-menu-price">{fmtMoney(item.priceCents, data.currency)}</span>
            <div className="ad-actions ad-actions--tight">
                {onUp && <button type="button" className="ad-preset" onClick={onUp} aria-label={`Subir ${name}`}>↑</button>}
                {onDown && <button type="button" className="ad-preset" onClick={onDown} aria-label={`Bajar ${name}`}>↓</button>}
                <button type="button" className="ad-line" onClick={onToggle}>{open ? "Cerrar" : "Editar"}</button>
            </div>
        </div>
    );
}