import { useCallback, useEffect, useState, type FormEvent, type ReactNode } from "react";
import { Notice, PIN_RE, PinInput, centsToInput, fmtDate, fmtMoney, http, parseCents, readApiError, useAction, type Ctx } from "../shared/adminShared";
import { nameOf, useMenu } from "../carta/menuData";

// ═════════════════════════════════════════════════════════════════════════════
//  Club de fidelización (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// Solo aparece si el restaurante compró el pack (el back lo vuelve a exigir).
// Cada función se prende y se apaga por separado: visitas (sellos), puntos y
// cupones por mail (bienvenida, cumpleaños, te extrañamos). Guardar pide la
// clave de firma. Los topes y valores los valida el back con los mismos rangos.
type RewardType = "percent" | "fixed" | "item";
interface Reward { type: RewardType; percent: number; capCents: number | null; fixedCents: number; menuItemId: string | null; itemName?: string }
interface MailCoupon { enabled: boolean; reward: Reward; minSpendCents: number }
interface Settings {
    clubName: string; defaultName: string;
    stamps: { enabled: boolean; target: number; minSpendCents: number; reward: Reward; rewardValidDays: number | null; stampsExpireDays: number | null };
    points: { enabled: boolean; earnPerUnitCenti: number; pointValueMilli: number; minRedeemPoints: number; maxDiscountPercent: number; maxDiscountCents: number | null; expireDays: number | null };
    coupons: {
        welcome: MailCoupon & { validDays: number };
        birthday: MailCoupon & { validDays: number; daysBefore: number };
        winback: MailCoupon & { afterDays: number; cooldownDays: number; validDays: number };
    };
    updatedAt: string | null;
}
interface Stats { members: number; marketing: number; activeCoupons: number; redeemed30d: number; discount30dCents: number; pointsOutstanding: number; pointsLiabilityCents: number }
interface LoyaltyResp { available: boolean; currency?: string; settings?: Settings; stats?: Stats }
interface Member { id: string; name: string; email: string; phone: string; stamps: number; points: number; visits: number; lastVisitAt: string | null; joinedAt: string | null; marketing: string }
interface StaffLink { employeeId: string | null; name: string; links: number; customers: number; topRepeat: number }

// Decimales escritos por el dueño ("0,5") ↔ enteros que guarda el back
const toDecimal = (v: string) => { const t = v.trim().replace(",", "."); return /^\d{1,5}(\.\d{1,3})?$/.test(t) ? Number(t) : null; };
const fmtDec = (n: number) => String(n).replace(".", ",");
const intOrNull = (v: string) => (v.trim() === "" ? null : /^\d{1,7}$/.test(v.trim()) ? Number(v.trim()) : NaN);

const FIELD_TEXT: Record<string, string> = {
    clubName: "nombre del club", "stamps.target": "visitas para el premio", "stamps.reward": "premio de visitas", "stamps.reward.menuItemId": "producto del premio",
    "stamps.rewardValidDays": "vencimiento del premio", "stamps.stampsExpireDays": "vencimiento de las visitas",
    "points.earnPerUnitCenti": "puntos por unidad", "points.pointValueMilli": "valor del punto", "points.minRedeemPoints": "mínimo para canjear",
    "points.maxDiscountPercent": "tope en %", "points.maxDiscountCents": "tope en dinero", "points.expireDays": "vencimiento de los puntos",
    "coupons.welcome.validDays": "validez de bienvenida", "coupons.birthday.validDays": "validez de cumpleaños", "coupons.birthday.daysBefore": "días antes del cumpleaños",
    "coupons.winback.afterDays": "días sin venir", "coupons.winback.cooldownDays": "descanso entre envíos",
};
function saveError(err: unknown): string | null {
    const d = (err as { response?: { data?: { code?: string; fields?: { path: string }[] } } })?.response?.data;
    if (d?.code === "VALIDATION_ERROR" && Array.isArray(d.fields)) {
        const names = [...new Set(d.fields.map((f) => FIELD_TEXT[f.path] ?? FIELD_TEXT[f.path.split(".").slice(0, 3).join(".")] ?? f.path))];
        return names.length ? `Revisá: ${names.join(", ")}.` : "Hay datos inválidos.";
    }
    if (d?.code === "INVALID_ITEMS") return "El producto del premio ya no está en tu carta. Elegí otro.";
    return null;
}

export function FidelizacionSection({ ctx }: { ctx: Ctx }) {
    const [resp, setResp] = useState<LoyaltyResp | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const load = useCallback(async () => {
        try {
            const { data } = await http.get<LoyaltyResp>("/admin/loyalty");
            setResp(data);
            setLoadError(null);
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setLoadError(e.message);
        }
    }, [ctx]);
    useEffect(() => { load(); }, [load]);

    if (loadError) return <section className="ad-section"><Notice kind="error">{loadError}</Notice></section>;
    if (!resp) return <section className="ad-section"><p className="ad-meta">Cargando…</p></section>;
    if (!resp.available || !resp.settings || !resp.stats) {
        return (
            <section className="ad-section" aria-labelledby="ad-fid-title">
                <header className="ad-head"><div><p className="ad-kicker"><span>01</span> / Fidelización</p><h1 id="ad-fid-title" className="ad-title">Club de clientes</h1></div></header>
                <p className="ad-text">El pack de fidelización no está activo en tu restaurante. Consultalo con DeepDev.</p>
            </section>
        );
    }
    const cur = resp.currency ?? ctx.data.currency;
    const s = resp.stats;
    const facts: [string, ReactNode][] = [
        ["Socios", s.members],
        ["Con mails confirmados", s.marketing],
        ["Cupones disponibles", s.activeCoupons],
        ["Cupones usados (30 días)", s.redeemed30d],
        ["Descuentos (30 días)", fmtMoney(s.discount30dCents, cur)],
        ["Puntos sin usar", <>{s.pointsOutstanding.toLocaleString("es-ES")} <span className="ad-dim">· {fmtMoney(s.pointsLiabilityCents, cur)}</span></>],
    ];
    return (
        <section className="ad-section" aria-labelledby="ad-fid-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>01</span> / Fidelización</p>
                    <h1 id="ad-fid-title" className="ad-title">{resp.settings.clubName || resp.settings.defaultName}</h1>
                </div>
                {resp.settings.updatedAt && <p className="ad-meta">Última modificación: {fmtDate(resp.settings.updatedAt)}</p>}
            </header>
            <div className="ad-facts">
                {facts.map(([l, v]) => <div key={l}><p className="ad-label">{l}</p><p className="ad-fact">{v}</p></div>)}
            </div>
            <SettingsForm ctx={ctx} settings={resp.settings} currency={cur} onSaved={load} />
            <StaffLinks ctx={ctx} />
            <Members ctx={ctx} currency={cur} />
        </section>
    );
}

// ── Configuración ─────────────────────────────────────────────────────────────
function SettingsForm({ ctx, settings, currency, onSaved }: { ctx: Ctx; settings: Settings; currency: string; onSaved: () => Promise<void> }) {
    const { data: menu } = useMenu(ctx);
    const act = useAction({ ...ctx, reload: onSaved });
    const [clubName, setClubName] = useState(settings.clubName);
    const [st, setSt] = useState(settings.stamps);
    const [pt, setPt] = useState(settings.points);
    const [cp, setCp] = useState(settings.coupons);
    // Textos de los campos con decimales o montos (se convierten al guardar)
    const [earn, setEarn] = useState(fmtDec(settings.points.earnPerUnitCenti / 100));
    const [value, setValue] = useState(fmtDec(settings.points.pointValueMilli / 1000));
    const [pin, setPin] = useState("");

    const items = (menu?.items ?? []).map((i) => ({ id: i.id, name: nameOf(i.names, ["es", "en", "de", "it", "fr"]) })).sort((a, b) => a.name.localeCompare(b.name));
    const earnPreview = (() => { const e = toDecimal(earn), v = toDecimal(value); return e && v ? `Gastando ${fmtMoney(10000, currency)} se ganan ${Math.floor(100 * e)} puntos, que valen ${fmtMoney(Math.floor(100 * e) * v * 100, currency)}.` : ""; })();

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const e1 = toDecimal(earn), v1 = toDecimal(value);
        if (!e1 || e1 < 0.01 || e1 > 100) return act.setError("Puntos por unidad: entre 0,01 y 100.");
        if (!v1 || v1 < 0.001 || v1 > 100) return act.setError("Valor del punto: entre 0,001 y 100.");
        if (st.enabled && st.reward.type === "item" && !st.reward.menuItemId) return act.setError("Elegí el producto del premio de visitas.");
        const body = {
            clubName: clubName.trim(),
            stamps: { enabled: st.enabled, target: st.target, minSpendCents: st.minSpendCents, reward: cleanReward(st.reward), rewardValidDays: st.rewardValidDays, stampsExpireDays: st.stampsExpireDays },
            points: { ...pt, earnPerUnitCenti: Math.round(e1 * 100), pointValueMilli: Math.round(v1 * 1000) },
            coupons: {
                welcome: { enabled: cp.welcome.enabled, reward: cleanReward(cp.welcome.reward), minSpendCents: cp.welcome.minSpendCents, validDays: cp.welcome.validDays },
                birthday: { enabled: cp.birthday.enabled, reward: cleanReward(cp.birthday.reward), minSpendCents: cp.birthday.minSpendCents, validDays: cp.birthday.validDays, daysBefore: cp.birthday.daysBefore },
                winback: { enabled: cp.winback.enabled, reward: cleanReward(cp.winback.reward), minSpendCents: cp.winback.minSpendCents, afterDays: cp.winback.afterDays, cooldownDays: cp.winback.cooldownDays },
            },
            pin,
        };
        setPin("");
        await act.run(async () => {
            try { await http.put("/admin/loyalty", body); }
            catch (err) {
                // Errores de configuración con texto propio; el resto (clave, sesión) los traduce useAction
                const msg = saveError(err);
                if (!msg) throw err;
                act.setError(msg);
                return;
            }
            return "Configuración del club guardada.";
        });
    };

    return (
        <form className="ad-block" onSubmit={submit} noValidate>
            <p className="ad-kicker"><span>02</span> / Cómo funciona tu club</p>
            <p className="ad-text">Prendé solo lo que quieras usar. Los clientes entran desde su cuenta (registrados y con sus datos completos) y muestran un QR de 2 minutos en la mesa. La visita y los puntos los suma el sistema al cerrar la mesa pagada: el personal no puede sumarlos a mano. Un solo descuento por cuenta, nunca acumulable.</p>

            <div className="ad-grid">
                <label className="ad-field ad-field--wide"><span className="ad-label">Nombre del club (vacío = “{settings.defaultName}”)</span>
                    <input className="ad-input" value={clubName} maxLength={60} placeholder={settings.defaultName} onChange={(e) => setClubName(e.target.value)} /></label>
            </div>

            <Feature num="A" title="Visitas (tarjeta de sellos)" on={st.enabled} onToggle={(v) => setSt({ ...st, enabled: v })}
                hint="Una visita por mesa pagada, como mucho una por día y con el consumo mínimo que pongas. Al llegar a la meta gana el premio y la tarjeta vuelve a cero.">
                <NumField label="Visitas para el premio" value={st.target} min={2} max={50} onChange={(v) => setSt({ ...st, target: v })} />
                <MoneyField label="Consumo mínimo por visita" cents={st.minSpendCents} currency={currency} onChange={(v) => setSt({ ...st, minSpendCents: v ?? 0 })} />
                <RewardFields label="Premio" reward={st.reward} currency={currency} items={items} allowItem onChange={(r) => setSt({ ...st, reward: r })} />
                <OptDays label="El premio vence a los (días, vacío = no vence)" value={st.rewardValidDays} onChange={(v) => setSt({ ...st, rewardValidDays: v })} />
                <OptDays label="Las visitas se pierden sin venir (días, vacío = nunca)" value={st.stampsExpireDays} onChange={(v) => setSt({ ...st, stampsExpireDays: v })} />
            </Feature>

            <Feature num="B" title="Puntos por consumo" on={pt.enabled} onToggle={(v) => setPt({ ...pt, enabled: v })}
                hint="Se calculan solo con lo cobrado de verdad (sin propina). Una devolución resta los puntos. Se canjean en la mesa como descuento, con los topes que pongas.">
                <label className="ad-field"><span className="ad-label">Puntos por cada 1 {currency} pagado</span>
                    <input className="ad-input" inputMode="decimal" value={earn} onChange={(e) => setEarn(e.target.value)} /></label>
                <label className="ad-field"><span className="ad-label">Valor de cada punto ({currency})</span>
                    <input className="ad-input" inputMode="decimal" value={value} onChange={(e) => setValue(e.target.value)} /></label>
                <NumField label="Mínimo de puntos para canjear" value={pt.minRedeemPoints} min={1} max={1_000_000} onChange={(v) => setPt({ ...pt, minRedeemPoints: v })} />
                <NumField label="Tope del descuento (% de la cuenta)" value={pt.maxDiscountPercent} min={1} max={100} onChange={(v) => setPt({ ...pt, maxDiscountPercent: v })} />
                <MoneyField label="Tope del descuento en dinero (vacío = sin tope)" cents={pt.maxDiscountCents} currency={currency} optional onChange={(v) => setPt({ ...pt, maxDiscountCents: v })} />
                <OptDays label="Los puntos se pierden sin venir (días, vacío = nunca)" value={pt.expireDays} onChange={(v) => setPt({ ...pt, expireDays: v })} />
                {earnPreview && <p className="ad-meta ad-field--wide">{earnPreview}</p>}
            </Feature>

            <Feature num="C" title="Cupón de bienvenida" on={cp.welcome.enabled} onToggle={(v) => setCp({ ...cp, welcome: { ...cp.welcome, enabled: v } })}
                hint="Uno por cuenta, para siempre (aunque salga y vuelva a entrar). Le llega por mail cuando confirma la suscripción; si no se suscribe, lo ve en su cuenta.">
                <RewardFields label="Beneficio" reward={cp.welcome.reward} currency={currency} items={items} onChange={(r) => setCp({ ...cp, welcome: { ...cp.welcome, reward: r } })} />
                <MoneyField label="Consumo mínimo" cents={cp.welcome.minSpendCents} currency={currency} onChange={(v) => setCp({ ...cp, welcome: { ...cp.welcome, minSpendCents: v ?? 0 } })} />
                <NumField label="Vale durante (días)" value={cp.welcome.validDays} min={1} max={365} onChange={(v) => setCp({ ...cp, welcome: { ...cp.welcome, validDays: v } })} />
            </Feature>

            <Feature num="D" title="Cupón de cumpleaños" on={cp.birthday.enabled} onToggle={(v) => setCp({ ...cp, birthday: { ...cp.birthday, enabled: v } })}
                hint="Para quien cargó su cumpleaños (se carga una sola vez). Uno por año.">
                <RewardFields label="Beneficio" reward={cp.birthday.reward} currency={currency} items={items} onChange={(r) => setCp({ ...cp, birthday: { ...cp.birthday, reward: r } })} />
                <MoneyField label="Consumo mínimo" cents={cp.birthday.minSpendCents} currency={currency} onChange={(v) => setCp({ ...cp, birthday: { ...cp.birthday, minSpendCents: v ?? 0 } })} />
                <NumField label="Se envía días antes" value={cp.birthday.daysBefore} min={0} max={30} onChange={(v) => setCp({ ...cp, birthday: { ...cp.birthday, daysBefore: v } })} />
                <NumField label="Vale durante (días)" value={cp.birthday.validDays} min={1} max={60} onChange={(v) => setCp({ ...cp, birthday: { ...cp.birthday, validDays: v } })} />
            </Feature>

            <Feature num="E" title="Cupón “te extrañamos”" on={cp.winback.enabled} onToggle={(v) => setCp({ ...cp, winback: { ...cp.winback, enabled: v } })}
                hint="Para quien vino alguna vez y no volvió en los días que pongas. Vale una semana. Entre un envío y otro pasa el descanso que elijas.">
                <RewardFields label="Beneficio" reward={cp.winback.reward} currency={currency} items={items} onChange={(r) => setCp({ ...cp, winback: { ...cp.winback, reward: r } })} />
                <MoneyField label="Consumo mínimo" cents={cp.winback.minSpendCents} currency={currency} onChange={(v) => setCp({ ...cp, winback: { ...cp.winback, minSpendCents: v ?? 0 } })} />
                <NumField label="Días sin venir" value={cp.winback.afterDays} min={14} max={730} onChange={(v) => setCp({ ...cp, winback: { ...cp.winback, afterDays: v } })} />
                <NumField label="Descanso entre envíos (días)" value={cp.winback.cooldownDays} min={30} max={730} onChange={(v) => setCp({ ...cp, winback: { ...cp.winback, cooldownDays: v } })} />
            </Feature>

            <div className="ad-sign-bar">
                <PinInput id="ad-fid-pin" label="Clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{act.busy ? "Guardando…" : "Guardar configuración"}</button>
            </div>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
        </form>
    );
}

const cleanReward = (r: Reward) => ({ type: r.type, percent: r.percent, capCents: r.capCents, fixedCents: r.fixedCents, menuItemId: r.type === "item" ? r.menuItemId : null });

function Feature({ num, title, on, onToggle, hint, children }: { num: string; title: string; on: boolean; onToggle: (v: boolean) => void; hint: string; children: ReactNode }) {
    return (
        <fieldset className="ad-block ad-steps" style={{ border: 0, padding: 0, margin: "28px 0 0" }}>
            <legend className="ad-kicker"><span>{num}</span> / {title}</legend>
            <label className="ad-choice"><input type="checkbox" checked={on} onChange={(e) => onToggle(e.target.checked)} /><span>{on ? "Activado" : "Desactivado"}</span></label>
            <p className="ad-meta">{hint}</p>
            {on && <div className="ad-grid">{children}</div>}
        </fieldset>
    );
}
function NumField({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
    const [txt, setTxt] = useState(String(value));
    return (
        <label className="ad-field"><span className="ad-label">{label} ({min}–{max})</span>
            <input className="ad-input" inputMode="numeric" value={txt}
                onChange={(e) => { const t = e.target.value.replace(/\D/g, "").slice(0, 7); setTxt(t); const n = Number(t); if (t && n >= min && n <= max) onChange(n); }}
                onBlur={() => setTxt(String(value))} /></label>
    );
}
function MoneyField({ label, cents, currency, optional = false, onChange }: { label: string; cents: number | null; currency: string; optional?: boolean; onChange: (v: number | null) => void }) {
    const [txt, setTxt] = useState(cents ? centsToInput(cents) : optional ? "" : "0,00");
    return (
        <label className="ad-field"><span className="ad-label">{label} ({currency})</span>
            <input className="ad-input" inputMode="decimal" value={txt}
                onChange={(e) => { const t = e.target.value; setTxt(t); if (!t.trim()) { onChange(optional ? null : 0); return; } const c = parseCents(t); if (c !== null) onChange(optional && c === 0 ? null : c); }} /></label>
    );
}
function OptDays({ label, value, onChange }: { label: string; value: number | null; onChange: (v: number | null) => void }) {
    const [txt, setTxt] = useState(value === null ? "" : String(value));
    return (
        <label className="ad-field"><span className="ad-label">{label}</span>
            <input className="ad-input" inputMode="numeric" value={txt} placeholder="—"
                onChange={(e) => { const t = e.target.value.replace(/\D/g, "").slice(0, 4); setTxt(t); const n = intOrNull(t); if (n === null || Number.isFinite(n)) onChange(n as number | null); }} /></label>
    );
}
function RewardFields({ label, reward, currency, items, allowItem = false, onChange }: {
    label: string; reward: Reward; currency: string; items: { id: string; name: string }[]; allowItem?: boolean; onChange: (r: Reward) => void;
}) {
    const types: [RewardType, string][] = [["percent", "% de descuento"], ["fixed", "Monto fijo"], ...(allowItem ? [["item", "Producto de la carta"]] as [RewardType, string][] : [])];
    return (
        <>
            <fieldset className="ad-field ad-field--wide ad-choices">
                <legend className="ad-label">{label}</legend>
                {types.map(([t, l]) => (
                    <label key={t} className="ad-choice"><input type="radio" checked={reward.type === t} onChange={() => onChange({ ...reward, type: t })} /><span>{l}</span></label>
                ))}
            </fieldset>
            {reward.type === "percent" && (
                <>
                    <NumField label="Porcentaje" value={reward.percent} min={1} max={100} onChange={(v) => onChange({ ...reward, percent: v })} />
                    <MoneyField label="Tope de reintegro (vacío = sin tope)" cents={reward.capCents} currency={currency} optional onChange={(v) => onChange({ ...reward, capCents: v })} />
                </>
            )}
            {reward.type === "fixed" && <MoneyField label="Monto" cents={reward.fixedCents} currency={currency} onChange={(v) => v && onChange({ ...reward, fixedCents: v })} />}
            {reward.type === "item" && (
                <label className="ad-field ad-field--wide"><span className="ad-label">Producto (tiene que estar en la cuenta para usarlo)</span>
                    <select className="ad-input" value={reward.menuItemId ?? ""} onChange={(e) => onChange({ ...reward, menuItemId: e.target.value || null })}>
                        <option value="">Elegí un producto…</option>
                        {items.map((i) => <option key={i.id} value={i.id}>{i.name}</option>)}
                    </select></label>
            )}
        </>
    );
}

// ── Control de abusos: vinculaciones por empleado ─────────────────────────────
function StaffLinks({ ctx }: { ctx: Ctx }) {
    const [rows, setRows] = useState<StaffLink[] | null>(null);
    useEffect(() => {
        http.get<{ list: StaffLink[] }>("/admin/loyalty/staff-links", { params: { days: 30 } })
            .then(({ data }) => setRows(data.list))
            .catch((err) => { const e = readApiError(err); if (e.sessionLost) ctx.onApiError(e); setRows([]); });
    }, [ctx]);
    return (
        <div className="ad-block">
            <p className="ad-kicker"><span>03</span> / Clientes vinculados por empleado (30 días)</p>
            <p className="ad-text">Si alguien vincula muchas veces al mismo cliente, revisalo: puede estar sumando visitas a un conocido o a su propia cuenta.</p>
            {!rows ? <p className="ad-meta">Cargando…</p> : !rows.length ? <p className="ad-meta">Todavía no hay vinculaciones.</p> : (
                <div className="ad-rows">
                    {rows.map((r) => (
                        <div key={r.employeeId ?? r.name} className="ad-row">
                            <div className="ad-row-main"><p className="ad-row-name">{r.name}</p>
                                <p className="ad-row-sub">{r.links} mesas · {r.customers} clientes distintos · máximo {r.topRepeat} con el mismo cliente</p></div>
                            {r.topRepeat >= 8 && <p className="ad-row-cell ad-danger">Revisar</p>}
                        </div>
                    ))}
                </div>
            )}
        </div>
    );
}

// ── Socios ────────────────────────────────────────────────────────────────────
function Members({ ctx, currency }: { ctx: Ctx; currency: string }) {
    const [q, setQ] = useState("");
    const [page, setPage] = useState(1);
    const [data, setData] = useState<{ list: Member[]; pages: number; total: number } | null>(null);
    useEffect(() => {
        let alive = true;
        const id = window.setTimeout(() => {
            http.get<{ list: Member[]; pages: number; total: number }>("/admin/loyalty/customers", { params: { q, page } })
                .then(({ data }) => { if (alive) setData(data); })
                .catch((err) => { const e = readApiError(err); if (e.sessionLost) ctx.onApiError(e); });
        }, 300);
        return () => { alive = false; window.clearTimeout(id); };
    }, [q, page, ctx]);
    const MARKETING: Record<string, string> = { confirmed: "mails sí", pending: "mails sin confirmar", unsubscribed: "mails no", none: "mails no" };
    return (
        <div className="ad-block">
            <p className="ad-kicker"><span>04</span> / Socios{data ? ` · ${data.total}` : ""}</p>
            <label className="ad-field"><span className="ad-label">Buscar por nombre, mail o teléfono</span>
                <input className="ad-input" value={q} maxLength={60} onChange={(e) => { setQ(e.target.value); setPage(1); }} /></label>
            {!data ? <p className="ad-meta">Cargando…</p> : !data.list.length ? <p className="ad-meta">Sin resultados.</p> : (
                <div className="ad-rows">
                    {data.list.map((m) => (
                        <div key={m.id} className="ad-row">
                            <div className="ad-row-main">
                                <p className="ad-row-name">{m.name}</p>
                                <p className="ad-row-sub">{m.email}{m.phone ? ` · ${m.phone}` : ""} · {MARKETING[m.marketing] ?? "—"}</p>
                            </div>
                            <p className="ad-row-cell">{m.visits} visitas · {m.stamps} sellos · {m.points} puntos{m.lastVisitAt ? ` · última ${fmtDate(m.lastVisitAt)}` : ""}</p>
                        </div>
                    ))}
                </div>
            )}
            {data && data.pages > 1 && (
                <div className="ad-pager">
                    <button type="button" className="ad-line" disabled={page <= 1} onClick={() => setPage(page - 1)}>Anterior</button>
                    <span className="ad-meta">{page} / {data.pages}</span>
                    <button type="button" className="ad-line" disabled={page >= data.pages} onClick={() => setPage(page + 1)}>Siguiente</button>
                </div>
            )}
            <p className="ad-meta">{currency} · los datos de los socios son para gestionar el club: no los uses para otra cosa sin su permiso.</p>
        </div>
    );
}