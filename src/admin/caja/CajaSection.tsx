import { useCallback, useEffect, useState, type FormEvent } from "react";
import { Notice, PIN_RE, PinInput, http, readApiError, toggle, type Ctx } from "../shared/adminShared";
import { BalanceView, RangePicker, cashMessage, centsText, saveBlob, toCents, useRange, type BalanceData, type BalanceSession } from "../../encargado/Cash";
import "../../encargado/schedule.css";
import "../../encargado/cash.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Caja (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// Arriba: quién hace el arqueo, cómo abre cada local (contando o con monto fijo),
// avisos por mail, doble firma y quién ve balances (con su CLAVE DE BALANCES,
// distinta de la de trabajo). Abajo, por local: balance por fechas, PDF / CSV
// y ajustes con motivo sobre cajas cerradas. Todo con tu clave de firma.
interface Opening { branchId: string; mode: "counted" | "fixed"; fixedCents: number }
interface CashSettings {
    managers: "admin" | "admin_encargado"; managerBranchIds: string[]; openings: Opening[]; diffAlertCents: number; twoSigCents: number;
    alertEmail: string | null; balanceViewerIds: string[]; blockOpenTables: boolean; updatedAt: string | null;
}
interface CashBranch { id: string; name: string; timezone: string; today: string }
interface CashPerson { id: string; name: string; role: string; branchIds: string[]; hasBalancePin: boolean }
interface CashData { settings: CashSettings; currency: string; branches: CashBranch[]; people: CashPerson[] }

const ROLE_TEXT: Record<string, string> = { admin: "Dueño", encargado: "Encargado", caja: "Caja" };
const OWN_CODES: Record<string, string> = {
    SAME_AS_WORK_PIN: "La clave de balances tiene que ser distinta de su clave de trabajo.",
    WEAK_PIN: "Clave muy fácil (1234, 0000…). Elegí otra.",
    INVALID_BRANCHES: "Algún local ya no está activo. Recargá.",
    INVALID_EMPLOYEES: "Alguna persona ya no está activa o no es Caja / Encargado. Recargá.",
};
const errorOf = (e: unknown) => {
    const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data ?? {};
    const code = typeof data.code === "string" ? data.code : "";
    return OWN_CODES[code] ?? cashMessage(code, data) ?? readApiError(e).message;
};
const money = (c: number, currency: string) => new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(c / 100);

export function CajaSection({ ctx }: { ctx: Ctx }) {
    const [data, setData] = useState<CashData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [branchId, setBranchId] = useState("");
    const [panel, setPanel] = useState<null | "settings" | "pins">(null);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<CashData>("/admin/cash/settings");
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
    const viewers = data.people.filter((p) => s.balanceViewerIds.includes(p.id));

    return (
        <section className="ad-section" aria-labelledby="ad-ca-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>13</span> / Caja</p>
                    <h1 id="ad-ca-title" className="ad-title">Arqueo y balances</h1>
                </div>
                <div className="hs-row">
                    <button type="button" className="ad-line" onClick={() => setPanel(panel === "settings" ? null : "settings")}>{panel === "settings" ? "Cerrar" : "Configuración"}</button>
                    <button type="button" className="ad-line" onClick={() => setPanel(panel === "pins" ? null : "pins")}>{panel === "pins" ? "Cerrar" : "Claves de balances"}</button>
                </div>
            </header>
            <p className="ad-text">
                {s.managers === "admin" ? "El arqueo lo hacés solo vos (desde un equipo de caja, con tu clave)." : `También hacen el arqueo Caja y Encargado en: ${data.branches.filter((b) => s.managerBranchIds.includes(b.id)).map((b) => b.name).join(", ") || "ningún local"}.`}
                {" "}Ven balances desde el equipo: {viewers.length ? viewers.map((v) => `${v.name}${v.hasBalancePin ? "" : " (sin clave todavía)"}`).join(", ") : "nadie más que vos"}.
            </p>
            {panel === "settings" && <SettingsForm ctx={ctx} data={data} onSaved={() => { setPanel(null); load(); }} />}
            {panel === "pins" && <BalancePins ctx={ctx} people={viewers} onChanged={load} />}
            {data.branches.length > 1 && (
                <label className="ad-field"><span className="ad-label">Local</span>
                    <select className="ad-input" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                        {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select></label>
            )}
            {branch && <OwnerBalance key={branch.id} ctx={ctx} branch={branch} currency={data.currency} />}
        </section>
    );
}

function SettingsForm({ ctx, data, onSaved }: { ctx: Ctx; data: CashData; onSaved: () => void }) {
    const s = data.settings;
    const [managers, setManagers] = useState(s.managers);
    const [ids, setIds] = useState<string[]>(s.managerBranchIds);
    const [openings, setOpenings] = useState<Record<string, { mode: "counted" | "fixed"; fixed: string }>>(() =>
        Object.fromEntries(data.branches.map((b) => { const o = s.openings.find((x) => x.branchId === b.id); return [b.id, { mode: o?.mode ?? "counted", fixed: o && o.mode === "fixed" ? centsText(o.fixedCents) : "" }]; })));
    const [diff, setDiff] = useState(centsText(s.diffAlertCents));
    const [twoSig, setTwoSig] = useState(s.twoSigCents ? centsText(s.twoSigCents) : "");
    const [email, setEmail] = useState(s.alertEmail ?? "");
    const [viewers, setViewers] = useState<string[]>(s.balanceViewerIds);
    const [block, setBlock] = useState(s.blockOpenTables);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (managers === "admin_encargado" && !ids.length) return setError("Elegí en qué locales.");
        const ops: Opening[] = [];
        for (const b of data.branches) {
            const o = openings[b.id];
            if (o.mode === "fixed") {
                const c = toCents(o.fixed);
                if (c === null) return setError(`Escribí el monto fijo de ${b.name}.`);
                ops.push({ branchId: b.id, mode: "fixed", fixedCents: c });
            } else ops.push({ branchId: b.id, mode: "counted", fixedCents: 0 });
        }
        const diffC = toCents(diff || "0"), twoC = twoSig.trim() ? toCents(twoSig) : 0;
        if (diffC === null || twoC === null) return setError("Revisá los importes.");
        if (email.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) return setError("Revisá el mail de avisos.");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave de firma.");
        const sent = pin; setPin(""); setBusy(true); setError(null);
        try {
            await http.put("/admin/cash/settings", {
                managers, managerBranchIds: managers === "admin_encargado" ? ids : [], openings: ops, diffAlertCents: diffC, twoSigCents: twoC,
                alertEmail: email.trim() || null, balanceViewerIds: viewers, blockOpenTables: block, pin: sent,
            });
            onSaved();
        } catch (err) { const r = readApiError(err); if (r.sessionLost) ctx.onApiError(r); else setError(errorOf(err)); } finally { setBusy(false); }
    };

    return (
        <form className="ad-sign" onSubmit={submit}>
            <fieldset className="ad-field ad-field--wide ad-choices">
                <legend className="ad-label">Quién hace el arqueo</legend>
                <label className="ad-choice"><input type="radio" name="ca-mgr" checked={managers === "admin"} onChange={() => setManagers("admin")} /><span>Solo yo</span></label>
                <label className="ad-choice"><input type="radio" name="ca-mgr" checked={managers === "admin_encargado"} onChange={() => setManagers("admin_encargado")} /><span>Yo, y también Caja y Encargado desde el equipo del local</span></label>
            </fieldset>
            {managers === "admin_encargado" && (
                <fieldset className="ad-field ad-field--wide ad-choices">
                    <legend className="ad-label">{data.branches.length > 1 ? "En qué locales" : "Local"}</legend>
                    {data.branches.map((b) => <label key={b.id} className="ad-choice"><input type="checkbox" checked={ids.includes(b.id)} onChange={() => setIds(toggle(ids, b.id))} /><span>{b.name}</span></label>)}
                </fieldset>
            )}
            {data.branches.map((b) => (
                <fieldset key={b.id} className="ad-field ad-field--wide ad-choices">
                    <legend className="ad-label">Apertura{data.branches.length > 1 ? ` · ${b.name}` : ""}</legend>
                    <label className="ad-choice"><input type="radio" name={`ca-op-${b.id}`} checked={openings[b.id].mode === "counted"} onChange={() => setOpenings({ ...openings, [b.id]: { ...openings[b.id], mode: "counted" } })} /><span>Se cuenta el dinero al abrir (se compara con lo que quedó)</span></label>
                    <label className="ad-choice"><input type="radio" name={`ca-op-${b.id}`} checked={openings[b.id].mode === "fixed"} onChange={() => setOpenings({ ...openings, [b.id]: { ...openings[b.id], mode: "fixed" } })} /><span>Siempre abre con un monto fijo (al cerrar queda ese monto y el resto se saca)</span></label>
                    {openings[b.id].mode === "fixed" && (
                        <label className="ad-field"><span className="ad-label">Monto fijo ({data.currency})</span>
                            <input className="ad-input" inputMode="decimal" value={openings[b.id].fixed} placeholder="150,00" onChange={(e) => setOpenings({ ...openings, [b.id]: { ...openings[b.id], fixed: e.target.value.replace(/[^\d.,]/g, "") } })} /></label>
                    )}
                </fieldset>
            ))}
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Margen de diferencia sin explicación ({data.currency})</span>
                    <input className="ad-input" inputMode="decimal" value={diff} onChange={(e) => setDiff(e.target.value.replace(/[^\d.,]/g, ""))} /></label>
                <label className="ad-field"><span className="ad-label">Retiros con doble firma desde ({data.currency}, vacío = nunca)</span>
                    <input className="ad-input" inputMode="decimal" value={twoSig} onChange={(e) => setTwoSig(e.target.value.replace(/[^\d.,]/g, ""))} /></label>
                <label className="ad-field"><span className="ad-label">Mail para avisos (vacío = sin avisos)</span>
                    <input className="ad-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} placeholder="caja@turestaurante.com" /></label>
            </div>
            <p className="ad-text">Se avisa por mail: cierre con diferencia mayor al margen, retiro con doble firma y caja abierta más de 16 horas.</p>
            <label className="ad-choice"><input type="checkbox" checked={block} onChange={() => setBlock(!block)} /><span>No dejar cerrar la última caja con mesas abiertas</span></label>
            <fieldset className="ad-field ad-field--wide ad-choices">
                <legend className="ad-label">Quién ve balances desde el equipo (además de vos)</legend>
                {data.people.filter((p) => p.role !== "admin").map((p) => (
                    <label key={p.id} className="ad-choice"><input type="checkbox" checked={viewers.includes(p.id)} onChange={() => setViewers(toggle(viewers, p.id))} /><span>{p.name} · {ROLE_TEXT[p.role] ?? p.role}</span></label>
                ))}
            </fieldset>
            <p className="ad-text">A cada persona le ponés su clave de balances en “Claves de balances”, con ella al lado. Es distinta de la de trabajo: aunque un camarero sepa la clave del encargado, no puede ver los balances.</p>
            {error && <Notice kind="error">{error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="ca-set-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={busy}>Firmar y guardar</button>
            </div>
        </form>
    );
}

function BalancePins({ ctx, people, onChanged }: { ctx: Ctx; people: CashPerson[]; onChanged: () => void }) {
    const [who, setWho] = useState<string | null>(null);
    const [a, setA] = useState("");
    const [b, setB] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const reset = () => { setA(""); setB(""); setPin(""); };
    const run = async (fn: () => Promise<unknown>, msg: string) => {
        setBusy(true); setError(null); setOk(null);
        try { await fn(); setOk(msg); setWho(null); onChanged(); }
        catch (e) { const r = readApiError(e); if (r.sessionLost) ctx.onApiError(r); else setError(errorOf(e)); }
        finally { setBusy(false); reset(); }
    };
    const save = (id: string, name: string) => {
        if (!/^\d{4,6}$/.test(a)) return setError("La clave de balances es de 4 a 6 números.");
        if (a !== b) return setError("Las dos claves no coinciden.");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave de firma.");
        const body = { newPin: a, pin };
        run(() => http.post(`/admin/cash/balance-pin/${encodeURIComponent(id)}`, body), `Clave de balances de ${name} guardada.`);
    };
    const remove = (id: string, name: string) => {
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave de firma.");
        const body = { pin };
        run(() => http.post(`/admin/cash/balance-pin/${encodeURIComponent(id)}/remove`, body), `Clave de balances de ${name} quitada.`);
    };
    return (
        <div className="ad-sign">
            {!people.length && <p className="ad-text">Primero elegí en Configuración quién ve balances.</p>}
            <ul className="hs-list">
                {people.map((p) => (
                    <li key={p.id} className="hs-item">
                        <div className="hs-item-main">
                            <p className="hs-item-name">{p.name} <span className="hs-dim">· {ROLE_TEXT[p.role] ?? p.role}</span></p>
                            <p className="hs-item-sub">{p.hasBalancePin ? "Tiene clave de balances" : "Sin clave de balances: todavía no puede verlos"}</p>
                        </div>
                        {who === p.id ? (
                            <div className="ad-sign-bar">
                                <PinInput id={`ca-bp-a-${p.id}`} label="Clave de balances nueva" value={a} onChange={setA} />
                                <PinInput id={`ca-bp-b-${p.id}`} label="Repetila" value={b} onChange={setB} />
                                <PinInput id={`ca-bp-o-${p.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                                <button type="button" className="ad-line ad-line--main" disabled={busy} onClick={() => save(p.id, p.name)}>Guardar</button>
                                {p.hasBalancePin && <button type="button" className="ad-line" disabled={busy} onClick={() => remove(p.id, p.name)}>Quitar clave</button>}
                                <button type="button" className="ad-line" onClick={() => { setWho(null); reset(); setError(null); }}>Volver</button>
                            </div>
                        ) : <button type="button" className="ad-line" onClick={() => { setWho(p.id); reset(); setError(null); setOk(null); }}>{p.hasBalancePin ? "Cambiar clave" : "Poner clave"}</button>}
                    </li>
                ))}
            </ul>
            <p className="ad-text">Que la escriba la persona, no vos. Si alguien se la olvida, le ponés una nueva acá.</p>
            {error && <Notice kind="error">{error}</Notice>}
            {ok && <Notice kind="ok">{ok}</Notice>}
        </div>
    );
}

function OwnerBalance({ ctx, branch, currency }: { ctx: Ctx; branch: CashBranch; currency: string }) {
    const range = useRange(branch.timezone);
    const [data, setData] = useState<BalanceData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [adjusting, setAdjusting] = useState<string | null>(null);
    const base = `/admin/cash/${encodeURIComponent(branch.id)}`;

    const fail = (e: unknown) => { const r = readApiError(e); if (r.sessionLost) ctx.onApiError(r); else setError(errorOf(e)); };
    const load = useCallback(async () => {
        if (!range.valid) return;
        try { setData((await http.get<BalanceData>(`${base}/balance`, { params: { from: range.from, to: range.to } })).data); setError(null); } catch (e) { fail(e); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [base, range.from, range.to, range.valid]);
    useEffect(() => { load(); }, [load]);

    const download = async (kind: "pdf" | "csv") => {
        setBusy(true);
        try {
            const res = await http.get(`${base}/balance.${kind}`, { params: { from: range.from, to: range.to }, responseType: "blob" });
            saveBlob(res.data as Blob, `balance-caja-${branch.name.replace(/[^\w-]+/g, "-")}-${range.from}-a-${range.to}.${kind}`);
        } catch (e) { fail(e); } finally { setBusy(false); }
    };

    return (
        <div className="hs ca">
            <h2 className="hs-sub">Balance · {branch.name}</h2>
            <RangePicker range={range} idPrefix={`ca-own-${branch.id}`} />
            <div className="hs-row">
                <button type="button" className="hs-line" disabled={busy || !range.valid} onClick={() => download("pdf")}>Descargar PDF</button>
                <button type="button" className="hs-line" disabled={busy || !range.valid} onClick={() => download("csv")}>Descargar CSV</button>
            </div>
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {ok && <p className="hs-ok" role="status">{ok}</p>}
            {!data ? <p className="hs-meta">Cargando…</p> : (
                <BalanceView data={data} sessionExtra={(s) => s.status !== "closed" ? null : adjusting === s.id
                    ? <AdjustForm session={s} currency={currency} onCancel={() => setAdjusting(null)} onError={fail}
                        onDone={(msg) => { setAdjusting(null); setOk(msg); load(); }} />
                    : <button type="button" className="hs-act" onClick={() => { setAdjusting(s.id); setOk(null); }}>Ajustar</button>} />
            )}
        </div>
    );
}

// Ajuste después del cierre: el cierre firmado no cambia, queda un movimiento aparte con motivo
function AdjustForm({ session, currency, onCancel, onDone, onError }: { session: BalanceSession; currency: string; onCancel: () => void; onDone: (msg: string) => void; onError: (e: unknown) => void }) {
    const [dir, setDir] = useState<"in" | "out">("in");
    const [amount, setAmount] = useState("");
    const [reason, setReason] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const submit = async () => {
        const c = toCents(amount);
        if (!c) return setError("Escribí el importe.");
        if (reason.trim().length < 3) return setError("Escribí el motivo.");
        if (!PIN_RE.test(pin)) return setError("Tu clave de firma.");
        const sent = pin; setPin(""); setBusy(true); setError(null);
        try {
            await http.post(`/admin/cash/sessions/${encodeURIComponent(session.id)}/adjust`, { direction: dir, amountCents: c, reason: reason.trim(), pin: sent });
            onDone(`Ajuste de ${money(c, currency)} en ${session.register}.`);
        } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <span className="ca-adjust">
            <span className="hs-checks">
                <label className="hs-check"><input type="radio" name={`adj-${session.id}`} checked={dir === "in"} onChange={() => setDir("in")} /><span>Entra</span></label>
                <label className="hs-check"><input type="radio" name={`adj-${session.id}`} checked={dir === "out"} onChange={() => setDir("out")} /><span>Sale</span></label>
            </span>
            <label className="hs-field"><span>Importe</span><input inputMode="decimal" value={amount} onChange={(e) => setAmount(e.target.value.replace(/[^\d.,]/g, ""))} /></label>
            <label className="hs-field"><span>Motivo</span><input maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
            <label className="hs-field hs-field--pin"><span>Tu clave de firma</span><input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
            {error && <span className="hs-notice" role="alert">{error}</span>}
            <span className="hs-row">
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={submit}>Firmar ajuste</button>
                <button type="button" className="hs-act" onClick={onCancel}>Volver</button>
            </span>
        </span>
    );
}