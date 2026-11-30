import { useState } from "react";
import { ItemOptions } from "./OrderComposer";
import { Sheet } from "./Sheet";
import { draftUnitCents, instanceKey, money, nameIn, type DraftLine, type MenuItem, type MenuSet } from "./deviceApi";
import "./setPicker.css";

// ─────────────────────────────────────────────────────────────────────────────
// Elegir un menú por pasos, de a un paso por pantalla:
//   1. Se ve solo el paso actual con sus platos en filas grandes.
//   2. Si el paso pide uno solo, tocar el plato avanza solo al siguiente.
//   3. Al final, un resumen con "Cambiar" por paso y cuándo sale: todo junto
//      o por pasos (bebida y primero ya; el resto en espera para marchar).
// El back vuelve a validar que cada plato sea de su paso y los mínimos/máximos.
// ─────────────────────────────────────────────────────────────────────────────
interface Pick { uid: string; itemId: string; options: DraftLine["options"]; note: string }
const uid = () => Math.random().toString(36).slice(2, 10);

export function SetPicker({ set, itemsById, langs, currency, onAdd, onCancel, inline = false }: {
    set: MenuSet; itemsById: Map<string, MenuItem>; langs: string[]; currency: string;
    onAdd: (lines: DraftLine[]) => void; onCancel: () => void;
    inline?: boolean; // en la caja: dentro del panel, sin hoja
}) {
    const steps = set.steps;
    const [idx, setIdx] = useState(0); // steps.length = resumen
    const [picks, setPicks] = useState<Record<string, Pick[]>>(() => Object.fromEntries(steps.map((s) => [s.key, []])));
    const [choosing, setChoosing] = useState<MenuItem | null>(null);
    const [timing, setTiming] = useState<"pasos" | "junto">("pasos");
    const [firstKey, setFirstKey] = useState<string | null>(null); // qué plato sale primero (el cliente puede invertir el orden)

    const isDrinks = (st: MenuSet["steps"][number]) => st.itemIds.length > 0 && st.itemIds.every((id) => itemsById.get(id)?.course === "bebida");
    const isDrink = (id: string) => itemsById.get(id)?.course === "bebida";
    // Pasos de comida con algo elegido; por defecto sale primero el primero de la carta,
    // pero el camarero puede elegir otro (segundo como primero, por ejemplo)
    const food = steps.filter((st) => !isDrinks(st) && (picks[st.key]?.length ?? 0) > 0);
    const first = food.find((st) => st.key === firstKey) ?? food[0];
    const canHold = food.length > 1;
    // Las bebidas del menú salen siempre al enviar, aunque estén en un paso posterior
    const firesNow = steps.filter((st) => st.key === first?.key || isDrinks(st));

    const step = steps[idx];
    const chosen = step ? picks[step.key] ?? [] : [];
    const extras = steps.reduce((n, s) => n + (picks[s.key] ?? []).reduce((m, p) => {
        const it = itemsById.get(p.itemId);
        return it ? m + draftUnitCents(it, p.options, true) : m;
    }, 0), 0);
    const optionText = (p: Pick) => {
        const it = itemsById.get(p.itemId);
        if (!it) return "";
        const opts = it.modifierGroups.flatMap((g) => (p.options.find((o) => o.groupKey === g.key)?.optionKeys ?? []).map((k) => nameIn(g.options.find((o) => o.key === k)?.names ?? {}, langs)));
        return [...opts, p.note && `“${p.note}”`].filter(Boolean).join(" · ");
    };

    const next = () => { setChoosing(null); setIdx((i) => Math.min(steps.length, i + 1)); };
    const select = (p: Omit<Pick, "uid">) => {
        if (!step) return;
        if (step.max === 1) {
            setPicks({ ...picks, [step.key]: [{ ...p, uid: uid() }] });
            window.setTimeout(next, 120); // un paso de uno solo avanza al tocar
        } else if (chosen.length < step.max) {
            setPicks({ ...picks, [step.key]: [...chosen, { ...p, uid: uid() }] });
        }
    };
    const tap = (it: MenuItem) => {
        const mine = chosen.filter((p) => p.itemId === it.id);
        // Varios por paso y sin opciones: tocar de nuevo un elegido lo quita
        if (step && step.max > 1 && mine.length && !it.modifierGroups.length) {
            return setPicks({ ...picks, [step.key]: chosen.filter((p) => p.uid !== mine[mine.length - 1].uid) });
        }
        if (it.modifierGroups.length) return setChoosing(it);
        select({ itemId: it.id, options: [], note: "" });
    };
    const missing = steps.find((s) => (picks[s.key]?.length ?? 0) < s.min);

    const confirm = () => {
        const key = instanceKey();
        onAdd(steps.flatMap((s) => (picks[s.key] ?? []).map((p) => ({
            uid: uid(), itemId: p.itemId, qty: 1, options: p.options, note: p.note,
            hold: timing === "pasos" && canHold && s.key !== first?.key && !isDrink(p.itemId),
            set: { instanceKey: key, setId: set.id, stepKey: s.key },
        }))));
    };

    const content = (
        <div className="lc-sp">

            {/* Progreso: un tramo por paso; los ya elegidos se pueden tocar para volver */}
            <ol className="lc-sp-progress" aria-label="Pasos del menú">
                {steps.map((s, i) => {
                    const done = (picks[s.key]?.length ?? 0) >= Math.max(1, s.min);
                    return (
                        <li key={s.key}>
                            <button type="button" className={`lc-sp-tick ${i === idx ? "lc-sp-tick--now" : ""} ${done ? "lc-sp-tick--done" : ""}`}
                                disabled={i > idx && !done} onClick={() => { setChoosing(null); setIdx(i); }} aria-current={i === idx ? "step" : undefined}>
                                <span className="lc-sp-bar" aria-hidden="true" />
                                <span className="lc-sp-tick-name">{nameIn(s.names, langs)}</span>
                            </button>
                        </li>
                    );
                })}
                <li>
                    <button type="button" className={`lc-sp-tick ${idx === steps.length ? "lc-sp-tick--now" : ""}`} disabled={!!missing} onClick={() => { setChoosing(null); setIdx(steps.length); }}>
                        <span className="lc-sp-bar" aria-hidden="true" />
                        <span className="lc-sp-tick-name">Listo</span>
                    </button>
                </li>
            </ol>

            {step && !choosing && (
                <div className="lc-sp-step">
                    <p className="lc-sp-title">
                        <span className="lc-sp-num">Paso {idx + 1} de {steps.length}</span>
                        {nameIn(step.names, langs)}
                    </p>
                    <p className="lc-meta">
                        {step.min === 0 ? `Opcional · hasta ${step.max}` : step.min === step.max ? (step.max === 1 ? "Elegí uno" : `Elegí ${step.max}`) : `Elegí de ${step.min} a ${step.max}`}
                        {step.max > 1 && ` · ${chosen.length} elegido${chosen.length === 1 ? "" : "s"}`}
                    </p>
                    <ul className="lc-sp-items">
                        {step.itemIds.map((id) => {
                            const it = itemsById.get(id);
                            if (!it) return null;
                            const mine = chosen.filter((p) => p.itemId === id);
                            return (
                                <li key={id}>
                                    <button type="button" className={`lc-sp-item ${mine.length ? "lc-sp-item--on" : ""}`} disabled={it.soldOut && !mine.length} onClick={() => tap(it)} aria-pressed={mine.length > 0}>
                                        <span className="lc-sp-check" aria-hidden="true">{mine.length ? (mine.length > 1 ? mine.length : "✓") : ""}</span>
                                        <span className="lc-sp-item-main">
                                            <span className="lc-sp-item-name">{nameIn(it.names, langs)}</span>
                                            {mine.length > 0 && mine.some((p) => optionText(p)) && <span className="lc-sp-item-sub">{mine.map(optionText).filter(Boolean).join(" / ")}</span>}
                                            {!mine.length && it.soldOut && <span className="lc-sp-item-sub lc-oc-soldout">Agotado</span>}
                                            {!mine.length && !it.soldOut && it.modifierGroups.length > 0 && <span className="lc-sp-item-sub">Con opciones</span>}
                                        </span>
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="lc-foot">
                        {idx > 0 && <button type="button" className="lc-line" onClick={() => setIdx(idx - 1)}>← Paso anterior</button>}
                        {step.max > 1 && <button type="button" className="lc-line lc-line--main" disabled={chosen.length < step.min} onClick={next}>Siguiente →</button>}
                        {step.min === 0 && chosen.length === 0 && <button type="button" className="lc-line" onClick={next}>Saltar</button>}
                        {step.max === 1 && chosen.length > 0 && <button type="button" className="lc-line lc-line--main" onClick={next}>Siguiente →</button>}
                    </div>
                </div>
            )}

            {step && choosing && (
                <ItemOptions item={choosing} langs={langs} currency={currency} inSet onCancel={() => setChoosing(null)}
                    onAdd={(options, _qty, note) => { setChoosing(null); select({ itemId: choosing.id, options, note }); }} />
            )}

            {!step && (
                <div className="lc-sp-summary">
                    <ul className="lc-sp-recap">
                        {steps.map((s, i) => (
                            <li key={s.key}>
                                <span className="lc-sp-recap-step">{nameIn(s.names, langs)}</span>
                                <span className="lc-sp-recap-items">
                                    {(picks[s.key] ?? []).length
                                        ? (picks[s.key] ?? []).map((p) => {
                                            const it = itemsById.get(p.itemId);
                                            const t = optionText(p);
                                            return <span key={p.uid}>{it ? nameIn(it.names, langs) : "—"}{t && <span className="lc-sp-recap-opt"> · {t}</span>}</span>;
                                        })
                                        : <span className="lc-meta">Sin elegir</span>}
                                </span>
                                <button type="button" className="lc-oc-hold" onClick={() => setIdx(i)}>Cambiar</button>
                            </li>
                        ))}
                    </ul>
                    {canHold && (
                        <div className="lc-sp-timing" role="radiogroup" aria-label="Cuándo sale">
                            <p className="lc-tp-label">¿Cuándo sale?</p>
                            <button type="button" role="radio" aria-checked={timing === "pasos"} className={`lc-oc-opt ${timing === "pasos" ? "lc-oc-opt--on" : ""}`} onClick={() => setTiming("pasos")}>
                                Por pasos
                            </button>
                            <button type="button" role="radio" aria-checked={timing === "junto"} className={`lc-oc-opt ${timing === "junto" ? "lc-oc-opt--on" : ""}`} onClick={() => setTiming("junto")}>
                                Todo junto
                            </button>
                            {timing === "pasos" && (
                                <div className="lc-sp-first" role="radiogroup" aria-label="Qué sale primero">
                                    <p className="lc-tp-label">Sale primero</p>
                                    {food.map((st) => (
                                        <button key={st.key} type="button" role="radio" aria-checked={first?.key === st.key}
                                            className={`lc-oc-opt ${first?.key === st.key ? "lc-oc-opt--on" : ""}`} onClick={() => setFirstKey(st.key)}>
                                            {(picks[st.key] ?? []).map((p) => { const it = itemsById.get(p.itemId); return it ? nameIn(it.names, langs) : "—"; }).join(", ")}
                                        </button>
                                    ))}
                                </div>
                            )}
                            <p className="lc-meta">
                                {timing === "pasos"
                                    ? `Sale ya: ${firesNow.map((s) => nameIn(s.names, langs)).join(", ")}. Lo demás queda en espera y lo marchás desde la cuenta, en el orden que pida la mesa. Las bebidas salen siempre al enviar.`
                                    : "Cocina y barra reciben todo de una vez."}
                            </p>
                        </div>
                    )}
                    <div className="lc-foot">
                        <button type="button" className="lc-line lc-line--main" disabled={!!missing} onClick={confirm}>
                            {missing ? `Falta: ${nameIn(missing.names, langs)}` : "Agregar a la vista previa"}
                        </button>
                    </div>
                </div>
            )}
        </div>
    );
    if (inline) return (
        <div className="lc-oc-inline" role="region" aria-label={`Elegir ${nameIn(set.names, langs)}`}>
            <div className="lc-oc-inline-head">
                <h3 className="lc-oc-title">{nameIn(set.names, langs)}</h3>
                <span className="lc-oc-item-price">{money(set.priceCents + extras, currency)}</span>
                <button type="button" className="lc-tp-act" onClick={onCancel}>Cancelar</button>
            </div>
            {content}
        </div>
    );
    return (
        <Sheet title={nameIn(set.names, langs)} aside={money(set.priceCents + extras, currency)} onClose={onCancel}
            confirmClose={steps.some((s) => (picks[s.key]?.length ?? 0) > 0)}>
            {content}
        </Sheet>
    );
}