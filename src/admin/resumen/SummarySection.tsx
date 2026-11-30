import { useState, type FormEvent, type ReactNode } from "react";
import { MODULE_LABELS, Notice, PIN_RE, PinInput, http, useAction, type Ctx } from "../shared/adminShared";
import "./summarySection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Resumen y clave de firma
// ═════════════════════════════════════════════════════════════════════════════
export function SummarySection({ ctx }: { ctx: Ctx }) {
    const { restaurant: r, owner, branches, employees, printers, currency } = ctx.data;
    const [current, setCurrent] = useState("");
    const [pin, setPin] = useState("");
    const [again, setAgain] = useState("");
    const act = useAction(ctx);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("La clave tiene de 4 a 6 dígitos.");
        if (pin !== again) return act.setError("Las claves no coinciden.");
        const done = await act.run(async () => {
            await http.post("/admin/sign-pin", owner.hasPin ? { newPin: pin, currentPin: current } : { newPin: pin });
            return owner.hasPin ? "Clave de firma cambiada." : "Clave de firma creada.";
        });
        setCurrent(""); setPin(""); setAgain("");
        return done;
    };

    const activeBranches = branches.filter((b) => b.status === "active").length;
    const facts: [string, ReactNode][] = [
        ["Producto", r.product === "web_app" ? "Web + App" : "Web"],
        ["Locales", <>{activeBranches} <span className="ad-dim">/ {r.maxBranches}</span></>],
        ["Personal activo", employees.filter((e) => e.active).length],
        ["Impresoras", printers.filter((p) => p.status === "active").length],
    ];

    return (
        <section className="ad-section" aria-labelledby="ad-sum-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>01</span> / Resumen · {currency}</p>
                    <h1 id="ad-sum-title" className="ad-title">{r.name}</h1>
                </div>
                <p className="ad-meta">Hola, {owner.name}</p>
            </header>

            <div className="ad-facts">
                {facts.map(([l, v]) => <div key={l}><p className="ad-label">{l}</p><p className="ad-fact">{v}</p></div>)}
            </div>
            <p className="ad-text">Módulos: {r.modules.map((m) => MODULE_LABELS[m] ?? m).join(" · ") || "—"}</p>

            <div className="ad-block">
                <p className="ad-kicker"><span>02</span> / Tu clave de firma</p>
                <p className="ad-text">
                    {owner.hasPin
                        ? "La pedimos para dar de alta locales, impresoras y personal. Si la escribís mal 5 veces, se bloquea 15 minutos."
                        : "Todavía no tenés clave de firma. La necesitás para dar de alta locales, impresoras y personal. Por seguridad, se crea dentro de los 10 minutos posteriores a tu ingreso."}
                </p>
                {owner.pinLocked && <Notice kind="error">Tu clave está bloqueada por intentos fallidos. Esperá unos minutos.</Notice>}
                <form className="ad-sign" onSubmit={submit}>
                    <div className="ad-sign-bar">
                        {owner.hasPin && <PinInput id="ad-cur" label="Clave actual" value={current} onChange={setCurrent} />}
                        <PinInput id="ad-new" label="Clave nueva (4 a 6 dígitos)" value={pin} onChange={setPin} />
                        <PinInput id="ad-rep" label="Repetila" value={again} onChange={setAgain} />
                        <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{owner.hasPin ? "Cambiar clave" : "Crear clave"}</button>
                    </div>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    {act.ok && <Notice kind="ok">{act.ok}</Notice>}
                </form>
            </div>
        </section>
    );
}