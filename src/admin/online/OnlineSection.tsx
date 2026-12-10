import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Notice, PIN_RE, PinInput, centsToInput, http, parseCents, readApiError, useAction, type Ctx } from "../shared/adminShared";

// ═════════════════════════════════════════════════════════════════════════════
//  Pedidos online (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// Solo aparece si el restaurante tiene el módulo (el back lo vuelve a exigir).
// Por local: cuánto tiene la caja para responder (después se rechaza solo y no
// se cobra), envío, pedido mínimo y tiempo de preparación que se le muestra al
// cliente. Y si los menús con precio cerrado se pueden pedir online.
// Los horarios de pedidos (franjas, días especiales, tope cada 15 min) se
// configuran en Locales. Guardar pide la clave de firma.
interface BranchCfg { id: string; name: string; orderingEnabled: boolean; acceptTimeoutMin: number; deliveryFeeCents: number; minOrderCents: number; defaultReadyMin: number }
interface Resp { currency: string; stripe: boolean; setsEnabled: boolean; branches: BranchCfg[] }
interface Draft { acceptTimeoutMin: string; deliveryFee: string; minOrder: string; defaultReadyMin: string }

export function OnlineSection({ ctx }: { ctx: Ctx }) {
    const [resp, setResp] = useState<Resp | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [sets, setSets] = useState(false);
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [pin, setPin] = useState("");
    const act = useAction(ctx);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<Resp>("/admin/online/settings");
            setResp(data); setSets(data.setsEnabled);
            setDrafts(Object.fromEntries(data.branches.map((b) => [b.id, {
                acceptTimeoutMin: String(b.acceptTimeoutMin), deliveryFee: centsToInput(b.deliveryFeeCents), minOrder: centsToInput(b.minOrderCents), defaultReadyMin: String(b.defaultReadyMin),
            }])));
            setLoadError(null);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setLoadError((err as { response?: { data?: { code?: string } } })?.response?.data?.code === "MODULE_REQUIRED" ? "El módulo de pedidos online no está activo en tu restaurante. Consultalo con DeepDev." : e.message);
        }
    }, [ctx]);
    useEffect(() => { load(); }, [load]);

    if (loadError) return <section className="ad-section"><Notice kind="error">{loadError}</Notice></section>;
    if (!resp) return <section className="ad-section"><p className="ad-meta">Cargando…</p></section>;
    const cur = resp.currency;
    const set = (id: string, k: keyof Draft, v: string) => setDrafts((d) => ({ ...d, [id]: { ...d[id], [k]: v } }));

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const branches = [];
        for (const b of resp.branches) {
            const d = drafts[b.id];
            const t = Number(d.acceptTimeoutMin), r = Number(d.defaultReadyMin);
            const fee = parseCents(d.deliveryFee || "0"), min = parseCents(d.minOrder || "0");
            if (!Number.isInteger(t) || t < 3 || t > 60) return act.setError(`${b.name}: el tiempo para responder va de 3 a 60 minutos.`);
            if (!Number.isInteger(r) || r < 5 || r > 180) return act.setError(`${b.name}: el tiempo de preparación va de 5 a 180 minutos.`);
            if (fee === null || min === null) return act.setError(`${b.name}: revisá los importes.`);
            branches.push({ branchId: b.id, acceptTimeoutMin: t, deliveryFeeCents: fee, minOrderCents: min, defaultReadyMin: r });
        }
        const body = { setsEnabled: sets, branches, pin };
        setPin("");
        await act.run(async () => { await http.put("/admin/online/settings", body); await load(); return "Configuración de pedidos online guardada."; });
    };

    return (
        <section className="ad-section" aria-labelledby="ad-on-title">
            <header className="ad-head"><div><p className="ad-kicker"><span>01</span> / Pedidos online</p><h1 id="ad-on-title" className="ad-title">Pedidos online</h1></div></header>
            <p className="ad-text">
                Tus clientes piden desde la web, eligen local y si retiran o se lo envías, y pagan con tarjeta (Apple Pay y Google Pay incluidos).
                La tarjeta se <b>autoriza</b> y se cobra recién cuando la caja acepta el pedido. Si la caja lo rechaza o no responde a tiempo, no se cobra nada y al cliente le llega el motivo por mail.
            </p>
            {!resp.stripe && <Notice kind="error">El cobro con Stripe no está configurado en el servidor: los clientes no van a poder pagar. Avisale a DeepDev.</Notice>}
            <p className="ad-meta">Los horarios en que se aceptan pedidos (por día y por retiro / envío), los días especiales y el tope de pedidos cada 15 minutos se configuran en Locales.</p>

            <form className="ad-block" onSubmit={submit} noValidate>
                <p className="ad-kicker"><span>02</span> / Carta online</p>
                <label className="ad-choice"><input type="checkbox" checked={sets} onChange={(e) => setSets(e.target.checked)} /><span>Permitir pedir menús con precio cerrado (con sus días y horarios)</span></label>

                <p className="ad-kicker" style={{ marginTop: 28 }}><span>03</span> / Por local</p>
                {resp.branches.map((b) => {
                    const d = drafts[b.id];
                    if (!d) return null;
                    return (
                        <fieldset key={b.id} className="ad-block" style={{ border: 0, padding: 0, margin: "18px 0 0" }}>
                            <legend className="ad-label" style={{ fontSize: 18 }}>{b.name} <span className="ad-meta">· {b.orderingEnabled ? "tomando pedidos según su horario" : "pedidos online apagados en Locales"}</span></legend>
                            <div className="ad-grid">
                                <label className="ad-field"><span className="ad-label">Minutos para que la caja responda (3–60)</span>
                                    <input className="ad-input" inputMode="numeric" maxLength={2} value={d.acceptTimeoutMin} onChange={(e) => set(b.id, "acceptTimeoutMin", e.target.value.replace(/\D/g, ""))} /></label>
                                <label className="ad-field"><span className="ad-label">Tiempo de preparación que ve el cliente (min)</span>
                                    <input className="ad-input" inputMode="numeric" maxLength={3} value={d.defaultReadyMin} onChange={(e) => set(b.id, "defaultReadyMin", e.target.value.replace(/\D/g, ""))} /></label>
                                <label className="ad-field"><span className="ad-label">Costo de envío ({cur})</span>
                                    <input className="ad-input" inputMode="decimal" maxLength={11} value={d.deliveryFee} onChange={(e) => set(b.id, "deliveryFee", e.target.value.replace(/[^\d.,]/g, ""))} /></label>
                                <label className="ad-field"><span className="ad-label">Pedido mínimo ({cur}, 0 = sin mínimo)</span>
                                    <input className="ad-input" inputMode="decimal" maxLength={11} value={d.minOrder} onChange={(e) => set(b.id, "minOrder", e.target.value.replace(/[^\d.,]/g, ""))} /></label>
                            </div>
                        </fieldset>
                    );
                })}
                <p className="ad-meta">Si nadie de caja responde en ese tiempo, el pedido se rechaza solo, la tarjeta se libera y el cliente recibe un mail. Con menos de 5 minutos conviene tener siempre a alguien en caja.</p>

                <div className="ad-sign-bar">
                    <PinInput id="ad-on-pin" label="Clave de firma" value={pin} onChange={setPin} />
                    <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{act.busy ? "Guardando…" : "Guardar"}</button>
                </div>
                {act.error && <Notice kind="error">{act.error}</Notice>}
                {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            </form>
        </section>
    );
}