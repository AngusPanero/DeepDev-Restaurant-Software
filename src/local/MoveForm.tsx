import { useEffect, useMemo, useState, type ReactNode } from "react";
import { Sheet } from "./Sheet";
import { PinModal } from "./PinModal";
import { ROLE_LABELS, TABLE_STATES, activeQty, messageFor, money, opId, signedFetch, tableState, type Order, type PlanFloor, type Signer, type TableSession } from "./deviceApi";
import "./moveForm.css";

// ─────────────────────────────────────────────────────────────────────────────
// Pasar a otra mesa lo que se cargó donde no iba: toda la cuenta o ítems
// puntuales (de una o varias comandas, con unidades). Tres pasos:
//   1. Qué se mueve (todo marcado o lo que se eligió desde la línea).
//   2. A qué mesa.
//   3. Cómo queda: lo que la mesa ya tenía + lo que se suma. Si la mesa ya
//      tenía consumo, o está abierta sin nada y sin liberar, se avisa y se
//      confirma. Al final, la clave en el modal.
// El back vuelve a validar todo (no deja mover lo cobrado, exige confirmar
// si la mesa destino está abierta) y lo hace atómico con deshacer.
// ─────────────────────────────────────────────────────────────────────────────
export type MovePreselect = { kind: "all" } | { kind: "order"; orderId: string } | { kind: "line"; orderId: string; lineId: string };

interface Row { key: string; orderId: string; lineId: string; orderLabel: string; name: string; sub: string; max: number; unitCents: number; isSet: boolean }

export function MoveForm({ keys, fromKey, fromLabel, orders, preselect, currency, desk, inline = false, onDone, onClose, onError }: {
    keys: CryptoKeyPair; fromKey: string; fromLabel: string; orders: Order[]; preselect: MovePreselect; currency: string;
    desk?: { signers: Signer[]; currentId: string }; // en la caja: quién lo mueve
    inline?: boolean; // caja: dentro del panel, sin hoja
    onDone: (msg: string) => void; onClose: () => void; onError: (e: unknown) => void;
}) {
    // Filas que se pueden mover: platos sueltos y cada menú como una fila (se mueve entero)
    const rows = useMemo<Row[]>(() => orders.flatMap((o, i) => {
        const label = `Comanda ${i + 1}`;
        return o.lines.filter((l) => activeQty(l) > 0 && (l.kind === "set" || !l.set)).map((l) => {
            const parts = l.kind === "set" ? o.lines.filter((x) => x.kind !== "set" && x.set?.instanceKey === l.set?.instanceKey && activeQty(x) > 0) : [];
            const extras = parts.reduce((n, x) => n + x.unitCents, 0);
            return {
                key: `${o.id}:${l.id}`, orderId: o.id, lineId: l.id, orderLabel: label, name: l.name,
                sub: l.kind === "set" ? parts.map((x) => x.name).join(" · ") : [...l.options.map((op) => op.name), l.note && `“${l.note}”`].filter(Boolean).join(" · "),
                max: l.kind === "set" ? 1 : activeQty(l), unitCents: l.unitCents + extras, isSet: l.kind === "set",
            };
        });
    }), [orders]);

    // Qué arranca marcado según desde dónde se abrió (toda la cuenta, una comanda o una línea)
    const startKeys = useMemo(() => {
        if (preselect.kind === "all") return rows.map((r) => r.key);
        if (preselect.kind === "order") return rows.filter((r) => r.orderId === preselect.orderId).map((r) => r.key);
        const order = orders.find((o) => o.id === preselect.orderId);
        const line = order?.lines.find((l) => l.id === preselect.lineId);
        // Un plato de un menú marca el menú entero (su fila es la del menú)
        const header = line?.set && line.kind !== "set" ? order?.lines.find((l) => l.kind === "set" && l.set?.instanceKey === line.set?.instanceKey) : line;
        return header ? [`${preselect.orderId}:${header.id}`] : [];
    }, [rows, orders, preselect]);
    const [sel, setSel] = useState<Record<string, number>>(() => Object.fromEntries(rows.filter((r) => startKeys.includes(r.key)).map((r) => [r.key, r.max])));
    const [step, setStep] = useState<"select" | "table" | "confirm">("select");
    const [tables, setTables] = useState<{ floors: PlanFloor[]; sessions: TableSession[] } | null>(null);
    const [to, setTo] = useState("");
    const [preview, setPreview] = useState<{ session: TableSession | null; orders: Order[] } | null>(null);
    const [guests, setGuests] = useState(1);
    const [signer, setSigner] = useState(desk?.currentId ?? "");
    const [asking, setAsking] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [op] = useState(opId); // reintentar no mueve dos veces

    useEffect(() => {
        signedFetch<{ floors: PlanFloor[]; sessions: TableSession[] }>(keys, "GET", "/device/tables")
            .then((d) => setTables({ floors: Array.isArray(d.floors) ? d.floors : [], sessions: Array.isArray(d.sessions) ? d.sessions : [] }))
            .catch((e) => { setError(messageFor(e)); onError(e); });
    }, [keys, onError]);

    const chosen = rows.filter((r) => (sel[r.key] ?? 0) > 0);
    const amount = chosen.reduce((n, r) => n + r.unitCents * sel[r.key], 0);
    const units = chosen.reduce((n, r) => n + sel[r.key], 0);
    const allOn = rows.length > 0 && rows.every((r) => sel[r.key] === r.max);
    const byTable = useMemo(() => new Map((tables?.sessions ?? []).map((s) => [s.tableKey, s])), [tables]);
    const target = tables?.floors.flatMap((f) => f.tables).find((t) => t.key === to);
    const targetSession = preview?.session ?? null;
    const signerName = desk?.signers.find((s) => s.id === signer)?.name;

    const pickTable = async (key: string) => {
        setTo(key); setError(null); setPreview(null);
        try {
            const d = await signedFetch<{ session: TableSession | null; orders: Order[] }>(keys, "GET", `/device/tables/${encodeURIComponent(key)}`);
            setPreview({ session: d.session, orders: d.orders || [] });
            setStep("confirm");
        } catch (e) { setError(messageFor(e)); onError(e); }
    };

    // Lo que la mesa destino ya tenía, agrupado por plato
    const had = useMemo(() => {
        const m = new Map<string, { name: string; qty: number; cents: number }>();
        for (const o of preview?.orders ?? []) for (const l of o.lines) {
            const q = activeQty(l);
            if (q <= 0 || (l.set && l.kind !== "set")) continue;
            const k = `${l.name}|${l.unitCents}`;
            const cur = m.get(k) ?? { name: l.name, qty: 0, cents: 0 };
            cur.qty += q; cur.cents += l.unitCents * q;
            m.set(k, cur);
        }
        return [...m.values()];
    }, [preview]);

    const confirm = async (pin: string) => {
        const other = !!desk && signer !== desk.currentId;
        await signedFetch(keys, "POST", `/device/tables/${encodeURIComponent(fromKey)}/move`, {
            clientOpId: op, toTableKey: to,
            items: chosen.map((r) => ({ orderId: r.orderId, lineId: r.lineId, ...(!r.isSet && sel[r.key] < r.max ? { qty: sel[r.key] } : {}) })),
            ...(!targetSession ? { guests } : {}),
            confirmTarget: !!targetSession,
            ...(other ? { employeeId: signer } : {}),
            pin,
        });
        setAsking(false);
        onDone(`${units} ${units === 1 ? "ítem" : "ítems"} → mesa ${target?.label ?? ""}.`);
    };

    const body: ReactNode = (
        <div className="lc-mv">
            <ol className="lc-mv-steps" aria-label="Pasos">
                {(["select", "table", "confirm"] as const).map((s, i) => (
                    <li key={s} className={`lc-mv-step ${step === s ? "lc-mv-step--now" : ""}`}>{i + 1}. {s === "select" ? "Qué" : s === "table" ? "A qué mesa" : "Cómo queda"}</li>
                ))}
            </ol>

            {step === "select" && (
                <>
                    <div className="lc-mv-row">
                        <button type="button" className={`lc-oc-opt ${allOn ? "lc-oc-opt--on" : ""}`}
                            onClick={() => setSel(allOn ? {} : Object.fromEntries(rows.map((r) => [r.key, r.max])))}>{allOn ? "Quitar todo" : "Toda la cuenta"}</button>
                        <span className="lc-meta">{units} {units === 1 ? "ítem" : "ítems"} · {money(amount, currency)}</span>
                    </div>
                    <ul className="lc-mv-list">
                        {rows.map((r, i) => {
                            const n = sel[r.key] ?? 0;
                            const firstOfOrder = i === 0 || rows[i - 1].orderId !== r.orderId;
                            return (
                                <li key={r.key}>
                                    {firstOfOrder && <p className="lc-mv-order">{r.orderLabel}</p>}
                                    <div className={`lc-mv-item ${n ? "lc-mv-item--on" : ""}`}>
                                        <button type="button" role="checkbox" aria-checked={n > 0} className="lc-mv-check" onClick={() => setSel({ ...sel, [r.key]: n ? 0 : r.max })}>
                                            <span className="lc-sp-check" aria-hidden="true">{n ? "✓" : ""}</span>
                                            <span className="lc-mv-item-main">
                                                <span className="lc-mv-item-name">{r.isSet ? `${r.name} (menú)` : r.name}</span>
                                                {r.sub && <span className="lc-mv-item-sub">{r.sub}</span>}
                                            </span>
                                        </button>
                                        {!r.isSet && r.max > 1 && n > 0 ? (
                                            <div className="lc-oc-qty" role="group" aria-label={`Unidades de ${r.name}`}>
                                                <button type="button" onClick={() => setSel({ ...sel, [r.key]: Math.max(1, n - 1) })} aria-label="Una menos">−</button>
                                                <span>{n}/{r.max}</span>
                                                <button type="button" onClick={() => setSel({ ...sel, [r.key]: Math.min(r.max, n + 1) })} aria-label="Una más">+</button>
                                            </div>
                                        ) : <span className="lc-meta">{r.max > 1 ? `${r.max}×` : ""}</span>}
                                        <span className="lc-mv-item-price">{money(r.unitCents * (n || r.max), currency)}</span>
                                    </div>
                                </li>
                            );
                        })}
                    </ul>
                    <div className="lc-foot">
                        <button type="button" className="lc-line lc-line--main" disabled={!units} onClick={() => setStep("table")}>Elegir mesa →</button>
                        {inline && <button type="button" className="lc-line" onClick={onClose}>Cancelar</button>}
                    </div>
                </>
            )}

            {step === "table" && (
                <>
                    <p className="lc-mv-what">{units} {units === 1 ? "ítem" : "ítems"} · {money(amount, currency)}</p>
                    {!tables ? <p className="lc-meta">Cargando mesas…</p> : tables.floors.map((f) => (
                        <div key={f.key} className="lc-mv-floor">
                            {tables.floors.length > 1 && <p className="lc-mv-floor-name">{f.name}</p>}
                            <ul className="lc-mv-tables" role="radiogroup" aria-label={`Mesas de ${f.name}`}>
                                {[...f.tables].sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true })).filter((t) => t.key !== fromKey).map((t) => {
                                    const s = byTable.get(t.key);
                                    const st = tableState(s);
                                    return (
                                        <li key={t.key}>
                                            <button type="button" role="radio" aria-checked={to === t.key} className={`lc-mv-table lc-st--${st} ${to === t.key ? "lc-mv-table--on" : ""}`} onClick={() => pickTable(t.key)}>
                                                <span className="lc-mv-table-name">{s && <span className="lc-legend-dot" aria-hidden="true" />}Mesa {t.label}</span>
                                                <span className="lc-mv-table-st">{s ? `${TABLE_STATES[st]} · ${money(s.totalCents, currency)}` : "Libre"}</span>
                                            </button>
                                        </li>
                                    );
                                })}
                            </ul>
                        </div>
                    ))}
                    <div className="lc-foot">
                        <button type="button" className="lc-line" onClick={() => setStep("select")}>← Qué se mueve</button>
                        {inline && <button type="button" className="lc-line" onClick={onClose}>Cancelar</button>}
                    </div>
                </>
            )}

            {step === "confirm" && preview && (
                <>
                    {/* Aviso según cómo está la mesa destino */}
                    {targetSession && targetSession.totalCents > 0 && (
                        <p className="lc-mv-alert" role="alert">La mesa {target?.label} ya tiene consumo ({money(targetSession.totalCents, currency)}). Revisá cómo queda antes de confirmar.</p>
                    )}
                    {targetSession && targetSession.totalCents === 0 && (
                        <p className="lc-mv-alert" role="alert">La mesa {target?.label} está abierta, no tiene ítems y no se liberó. Si confirmás, lo movido queda en esa mesa.</p>
                    )}
                    {!targetSession && <p className="lc-meta">La mesa {target?.label} está libre: se abre con lo que movés.</p>}

                    <div className="lc-mv-preview">
                        <section>
                            <p className="lc-tp-label">Mesa {target?.label} ya tenía</p>
                            {had.length ? (
                                <ul className="lc-mv-plist">
                                    {had.map((h, i) => <li key={i}><span>{h.qty}× {h.name}</span><span>{money(h.cents, currency)}</span></li>)}
                                </ul>
                            ) : <p className="lc-meta">Nada.</p>}
                        </section>
                        <section className="lc-mv-preview-add">
                            <p className="lc-tp-label">Se suma desde mesa {fromLabel}</p>
                            <ul className="lc-mv-plist">
                                {chosen.map((r) => <li key={r.key}><span>{sel[r.key]}× {r.isSet ? `${r.name} (menú)` : r.name}</span><span>{money(r.unitCents * sel[r.key], currency)}</span></li>)}
                            </ul>
                        </section>
                        <p className="lc-mv-total"><span>Mesa {target?.label} queda en</span><span>{money((targetSession?.totalCents ?? 0) + amount, currency)}</span></p>
                    </div>

                    {!targetSession && (
                        <div className="lc-mv-row">
                            <span className="lc-tp-label">Comensales en mesa {target?.label}</span>
                            <div className="lc-oc-qty" role="group" aria-label="Comensales">
                                <button type="button" onClick={() => setGuests(Math.max(1, guests - 1))} aria-label="Uno menos">−</button>
                                <span>{guests}</span>
                                <button type="button" onClick={() => setGuests(Math.min(50, guests + 1))} aria-label="Uno más">+</button>
                            </div>
                        </div>
                    )}
                    {desk && (
                        <label className="lc-pay-field lc-mv-who"><span>Lo mueve</span>
                            <select value={signer} onChange={(e) => setSigner(e.target.value)}>
                                {[...desk.signers].sort((a, b) => (a.id === desk.currentId ? -1 : b.id === desk.currentId ? 1 : a.name.localeCompare(b.name, "es"))).map((s) => (
                                    <option key={s.id} value={s.id}>{s.name}{s.id === desk.currentId ? " (caja)" : ` · ${ROLE_LABELS[s.role] ?? s.role}`}</option>
                                ))}
                            </select></label>
                    )}
                    <div className="lc-foot">
                        <button type="button" className="lc-line lc-line--main" onClick={() => setAsking(true)}>
                            {targetSession ? `Confirmar y mover a mesa ${target?.label}` : `Mover a mesa ${target?.label}`}
                        </button>
                        <button type="button" className="lc-line" onClick={() => { setStep("table"); setTo(""); setPreview(null); }}>← Otra mesa</button>
                        {inline && <button type="button" className="lc-line" onClick={onClose}>Cancelar</button>}
                    </div>
                </>
            )}
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {asking && (
                <PinModal title={`Mover a mesa ${target?.label ?? ""}`} detail={`${units} ${units === 1 ? "ítem" : "ítems"} · ${money(amount, currency)}${signerName && desk && signer !== desk.currentId ? ` · lo mueve ${signerName}` : ""}`}
                    confirmLabel="Mover" onConfirm={async (pin) => { try { await confirm(pin); } catch (e) { onError(e); throw e; } }} onClose={() => setAsking(false)} />
            )}
        </div>
    );

    if (inline) return (
        <div className="lc-oc-inline" role="region" aria-label="Mover a otra mesa">
            <div className="lc-oc-inline-head"><h3 className="lc-oc-title">Mover a otra mesa</h3><span className="lc-meta">Desde mesa {fromLabel}</span></div>
            {body}
        </div>
    );
    return (
        <Sheet title="Mover a otra mesa" aside={`Desde mesa ${fromLabel}`} onClose={onClose} confirmClose={step !== "select"}>
            {body}
        </Sheet>
    );
}