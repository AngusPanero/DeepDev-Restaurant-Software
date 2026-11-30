import { useState, type FormEvent } from "react";
import { BranchChecks, Notice, PIN_RE, PinInput, ROLES_WITH_ACCOUNT, ROLE_LABELS, ROLE_MODULE, http, useAction, type Ctx, type Employee } from "../shared/adminShared";
import "./staffSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Personal
// ═════════════════════════════════════════════════════════════════════════════
export function StaffSection({ ctx }: { ctx: Ctx }) {
    const { employees, branches } = ctx.data;
    const [creating, setCreating] = useState(false);
    const [filter, setFilter] = useState<string>("todos");
    const branchName = (id: string) => branches.find((b) => b.id === id)?.name ?? "—";
    const list = employees.filter((e) => filter === "todos" || e.branchIds.includes(filter));

    return (
        <section className="ad-section" aria-labelledby="ad-st-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>06</span> / Personal</p>
                    <h1 id="ad-st-title" className="ad-title">Tu equipo</h1>
                </div>
                {!creating && <button type="button" className="ad-line" onClick={() => setCreating(true)}>Nuevo empleado →</button>}
            </header>
            <p className="ad-text">Camarero, cocina y barra entran desde los equipos del local con su clave. Encargado y repartidor además tienen cuenta propia: les llega un mail para elegir su contraseña.</p>
            {creating && <CreateEmployee ctx={ctx} onClose={() => setCreating(false)} />}

            <div className="ad-filters">
                <label className="ad-field"><span className="ad-label">Local</span>
                    <select className="ad-input" value={filter} onChange={(e) => setFilter(e.target.value)}>
                        <option value="todos">Todos</option>
                        {branches.filter((b) => b.status === "active").map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select></label>
            </div>
            <ul className="ad-list">
                {list.map((e) => <EmployeeRow key={e.id} ctx={ctx} e={e} branchName={branchName} />)}
            </ul>
        </section>
    );
}


function CreateEmployee({ ctx, onClose }: { ctx: Ctx; onClose: () => void }) {
    const modules = ctx.data.restaurant.modules;
    const roles = Object.keys(ROLE_LABELS).filter((r) => !ROLE_MODULE[r] || modules.includes(ROLE_MODULE[r] as string));
    const firstBranch = ctx.data.branches.find((b) => b.status === "active")?.id;
    const [name, setName] = useState("");
    const [role, setRole] = useState(roles[0] ?? "encargado");
    const [branchIds, setBranchIds] = useState<string[]>(firstBranch ? [firstBranch] : []);
    const [email, setEmail] = useState("");
    const [signPin, setSignPin] = useState("");
    const [again, setAgain] = useState("");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const needsEmail = ROLES_WITH_ACCOUNT.includes(role);

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!branchIds.length) return act.setError("Elegí al menos un local.");
        if (!PIN_RE.test(signPin)) return act.setError("La clave del empleado tiene de 4 a 6 dígitos.");
        if (signPin !== again) return act.setError("Las claves del empleado no coinciden.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const done = await act.run(async () => {
            await http.post("/admin/employees", { name: name.trim(), role, branchIds, signPin, ...(needsEmail ? { email: email.trim() } : {}), pin });
            return needsEmail ? "Empleado creado. Le llegó un mail para elegir su contraseña." : "Empleado creado.";
        });
        setPin(""); setSignPin(""); setAgain("");
        if (done) onClose();
    };

    return (
        <form className="ad-sign" onSubmit={submit}>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Nombre</span><input className="ad-input" maxLength={80} value={name} onChange={(e) => setName(e.target.value)} /></label>
                <label className="ad-field"><span className="ad-label">Rol</span>
                    <select className="ad-input" value={role} onChange={(e) => setRole(e.target.value)}>{roles.map((r) => <option key={r} value={r}>{ROLE_LABELS[r]}</option>)}</select></label>
                {needsEmail && <label className="ad-field"><span className="ad-label">Mail (sin cuenta previa)</span><input className="ad-input" type="email" maxLength={254} value={email} onChange={(e) => setEmail(e.target.value)} /></label>}
                <BranchChecks ctx={ctx} value={branchIds} onChange={setBranchIds} prefix="ad-ne" />
                <PinInput id="ad-ne-pin" label="Clave del empleado (4 a 6 dígitos)" value={signPin} onChange={setSignPin} />
                <PinInput id="ad-ne-pin2" label="Repetila" value={again} onChange={setAgain} />
            </div>
            <p className="ad-text">La clave del empleado la elige él con vos al lado: con ella firma cada acción en el local. Nadie la puede ver después, tampoco vos.</p>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="ad-ne-owner" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y crear</button>
                <button type="button" className="ad-line" onClick={onClose}>Cancelar</button>
            </div>
        </form>
    );
}

type EmpMode = null | "branches" | "pin" | "status";
function EmployeeRow({ ctx, e, branchName }: { ctx: Ctx; e: Employee; branchName: (id: string) => string }) {
    const [mode, setMode] = useState<EmpMode>(null);
    const [branchIds, setBranchIds] = useState<string[]>(e.branchIds);
    const [newPin, setNewPin] = useState("");
    const [again, setAgain] = useState("");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);

    const submit = async (ev: FormEvent) => {
        ev.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const url = `/admin/employees/${encodeURIComponent(e.id)}`;
        if (mode === "pin") {
            if (!PIN_RE.test(newPin)) return act.setError("La clave nueva tiene de 4 a 6 dígitos.");
            if (newPin !== again) return act.setError("Las claves no coinciden.");
        }
        if (mode === "branches" && !branchIds.length) return act.setError("Elegí al menos un local.");
        const done = await act.run(async () => {
            if (mode === "branches") { await http.patch(url, { branchIds, pin }); return "Locales actualizados."; }
            if (mode === "pin") { await http.post(`${url}/sign-pin`, { newPin, pin }); return "Clave del empleado cambiada."; }
            await http.post(`${url}/status`, { active: !e.active, pin });
            return e.active ? "Empleado dado de baja: ya no puede entrar." : "Empleado reactivado.";
        });
        setPin(""); setNewPin(""); setAgain("");
        if (done) setMode(null);
    };

    return (
        <li className="ad-item">
            <div className="ad-item-row">
                <div>
                    <p className={`ad-row-name ${e.active ? "" : "ad-dim"}`}>{e.name}</p>
                    <p className="ad-row-sub">{ROLE_LABELS[e.role] ?? e.role} · {e.branchIds.map(branchName).join(", ")}</p>
                </div>
                <span className={`ad-row-cell ${e.active ? "" : "ad-danger"}`}>{e.active ? (e.pinLocked ? "Clave bloqueada" : "Activo") : "Baja"}</span>
                <div className="ad-actions ad-actions--tight">
                    {e.active && <button type="button" className="ad-line" onClick={() => setMode(mode === "branches" ? null : "branches")}>Locales</button>}
                    {e.active && <button type="button" className="ad-line" onClick={() => setMode(mode === "pin" ? null : "pin")}>Clave nueva</button>}
                    <button type="button" className={`ad-line ${e.active ? "ad-line--danger" : ""}`} onClick={() => setMode(mode === "status" ? null : "status")}>{e.active ? "Dar de baja" : "Reactivar"}</button>
                </div>
            </div>
            {mode && (
                <form className="ad-sign ad-editor" onSubmit={submit}>
                    {mode === "branches" && <BranchChecks ctx={ctx} value={branchIds} onChange={setBranchIds} prefix={`ad-eb-${e.id}`} />}
                    {mode === "pin" && (
                        <div className="ad-sign-bar">
                            <PinInput id={`ad-ep-${e.id}`} label="Clave nueva del empleado" value={newPin} onChange={setNewPin} />
                            <PinInput id={`ad-ep2-${e.id}`} label="Repetila" value={again} onChange={setAgain} />
                        </div>
                    )}
                    {mode === "status" && <p className="ad-text">{e.active ? "No puede volver a entrar ni firmar. Si tiene cuenta, se cierran sus sesiones al instante." : "Vuelve a poder entrar con su clave."}</p>}
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    <div className="ad-sign-bar">
                        <PinInput id={`ad-eo-${e.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                        <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y guardar</button>
                    </div>
                </form>
            )}
            {act.ok && !mode && <Notice kind="ok">{act.ok}</Notice>}
        </li>
    );
}