import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { Notice, PIN_RE, PinInput, http, readApiError, toggle, useAction, type Ctx } from "../shared/adminShared";
import { Tasks, taskMessage, type Board, type TasksApi } from "../../encargado/Tasks";

// ═════════════════════════════════════════════════════════════════════════════
//  Tareas (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// Arriba: si Caja / Encargado también crean tareas y en qué locales (con tu
// clave). Abajo, por local: el día (quién hizo qué y cuántas veces pospuso),
// las tareas activas y "Nueva tarea". El back valida todo.
interface TaskSettings { managers: "admin" | "admin_encargado"; managerBranchIds: string[]; updatedAt: string | null }
interface TaskBranch { id: string; name: string; timezone: string; today: string }

const errorText = (e: unknown) => {
    const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data ?? {};
    return taskMessage(data.code, data) ?? readApiError(e).message;
};

export function TareasSection({ ctx }: { ctx: Ctx }) {
    const [data, setData] = useState<{ settings: TaskSettings; branches: TaskBranch[] } | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [branchId, setBranchId] = useState("");
    const [showSettings, setShowSettings] = useState(false);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<{ settings: TaskSettings; branches: TaskBranch[] }>("/admin/tasks/settings");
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
    const branch = data.branches.find((b) => b.id === branchId) ?? null;
    const s = data.settings;

    return (
        <section className="ad-section" aria-labelledby="ad-tk-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>12</span> / Tareas</p>
                    <h1 id="ad-tk-title" className="ad-title">Tareas del personal</h1>
                </div>
                <button type="button" className="ad-line" onClick={() => setShowSettings((v) => !v)}>{showSettings ? "Cerrar" : "Quién crea tareas"}</button>
            </header>
            <p className="ad-text">
                {s.managers === "admin"
                    ? "Las tareas las creás solo vos."
                    : `También las crean Caja y Encargado en: ${data.branches.filter((b) => s.managerBranchIds.includes(b.id)).map((b) => b.name).join(", ") || "ningún local"}.`}
            </p>
            {showSettings && <SettingsForm ctx={ctx} value={s} branches={data.branches} onSaved={() => { setShowSettings(false); load(); }} />}
            {data.branches.length > 1 && (
                <label className="ad-field"><span className="ad-label">Local</span>
                    <select className="ad-input" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                        {data.branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                    </select></label>
            )}
            {branch && <OwnerTasks key={branch.id} ctx={ctx} branch={branch} />}
        </section>
    );
}

function SettingsForm({ ctx, value, branches, onSaved }: { ctx: Ctx; value: TaskSettings; branches: TaskBranch[]; onSaved: () => void }) {
    const [managers, setManagers] = useState(value.managers);
    const [ids, setIds] = useState<string[]>(value.managerBranchIds);
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (managers === "admin_encargado" && !ids.length) return act.setError("Elegí en qué locales.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin; setPin("");
        const ok = await act.run(async () => {
            await http.put("/admin/tasks/settings", { managers, managerBranchIds: managers === "admin_encargado" ? ids : [], pin: sent });
            return "Guardado.";
        });
        if (ok) onSaved();
    };
    return (
        <form className="ad-sign" onSubmit={submit}>
            <fieldset className="ad-field ad-field--wide ad-choices">
                <legend className="ad-label">Quién crea y edita tareas</legend>
                <label className="ad-choice"><input type="radio" name="tk-mgr" checked={managers === "admin"} onChange={() => setManagers("admin")} /><span>Solo yo</span></label>
                <label className="ad-choice"><input type="radio" name="tk-mgr" checked={managers === "admin_encargado"} onChange={() => setManagers("admin_encargado")} /><span>Yo, y también Caja y Encargado desde el equipo del local</span></label>
            </fieldset>
            {managers === "admin_encargado" && (
                <fieldset className="ad-field ad-field--wide ad-choices">
                    <legend className="ad-label">{branches.length > 1 ? "En qué locales" : "Local"}</legend>
                    {branches.map((b) => (
                        <label key={b.id} className="ad-choice"><input type="checkbox" checked={ids.includes(b.id)} onChange={() => setIds(toggle(ids, b.id))} /><span>{b.name}</span></label>
                    ))}
                </fieldset>
            )}
            <p className="ad-text">Caja y Encargado crean, editan y archivan tareas de su local y ven el historial de los últimos 30 días. Esta configuración la cambiás solo vos.</p>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id="tk-set-pin" label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y guardar</button>
            </div>
        </form>
    );
}

function OwnerTasks({ ctx, branch }: { ctx: Ctx; branch: TaskBranch }) {
    const onFatal = useCallback((e: unknown) => { const r = readApiError(e); if (r.sessionLost) ctx.onApiError(r); }, [ctx]);
    const api: TasksApi = useMemo(() => {
        const b = `/admin/tasks/${encodeURIComponent(branch.id)}`;
        return {
            board: async (date) => (await http.get<Board>(`${b}/board`, { params: { date } })).data,
            save: async (id, body, pin) => { await http.post(id ? `${b}/${encodeURIComponent(id)}` : b, { ...body, pin }); },
            archive: async (id, pin) => { await http.post(`${b}/${encodeURIComponent(id)}/archive`, { pin }); },
        };
    }, [branch.id]);
    return <Tasks api={api} errorText={errorText} onFatal={onFatal} title={`Tareas · ${branch.name}`} timezone={branch.timezone} isOwner maxHistoryDays={400} />;
}