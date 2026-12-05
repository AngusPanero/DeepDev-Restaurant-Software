import { useState, type FormEvent } from "react";
import { resolvePrinter } from "../../local/printRouting";
import type { PrintingConfig, PrintStation } from "../../local/deviceApi";
import { Notice, OFFLINE_MS, PIN_RE, PinInput, STATIONS, ago, http, useAction, type Branch, type Ctx, type Printer } from "../shared/adminShared";
import "./printersSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Impresoras
// ═════════════════════════════════════════════════════════════════════════════
export function PrintersSection({ ctx }: { ctx: Ctx }) {
    const { branches, printers, limits } = ctx.data;
    const active = branches.filter((b) => b.status === "active");
    // La URL con la clave vive solo en memoria y se borra al cerrar el aviso
    const [reveal, setReveal] = useState<{ title: string; url: string } | null>(null);

    return (
        <section className="ad-section" aria-labelledby="ad-pr-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>05</span> / Impresoras</p>
                    <h1 id="ad-pr-title" className="ad-title">Comanderas</h1>
                </div>
            </header>
            <p className="ad-text">Cada impresora pertenece a un local: los pedidos y comandas de ese local salen solo por sus impresoras. Hasta {limits.printersPerBranch} por local. Con una sola impresora para todo, cada comanda sale en dos tickets: uno de barra y otro de cocina.</p>

            {reveal && <RevealUrl title={reveal.title} url={reveal.url} onClose={() => setReveal(null)} />}

            {active.map((b) => (
                <div key={b.id} className="ad-block">
                    <p className="ad-kicker"><span>—</span> {b.name}</p>
                    <ul className="ad-list">
                        {printers.filter((p) => p.branchId === b.id && p.status === "active").map((p) => (
                            <PrinterRow key={p.id} ctx={ctx} p={p} branch={b} onReveal={setReveal} />
                        ))}
                    </ul>
                    <AddPrinter ctx={ctx} branch={b} onReveal={setReveal} />
                    {printers.some((p) => p.branchId === b.id && p.status === "active" && p.station !== "caja") && <RoutingEditor ctx={ctx} branch={b} />}
                </div>
            ))}
        </section>
    );
}

function RevealUrl({ title, url, onClose }: { title: string; url: string; onClose: () => void }) {
    const [copied, setCopied] = useState(false);
    const copy = async () => {
        try { await navigator.clipboard.writeText(url); setCopied(true); } catch { setCopied(false); }
    };
    return (
        <div className="ad-reveal" role="dialog" aria-label={title}>
            <p className="ad-kicker"><span>!</span> {title}: se muestra una sola vez</p>
            <p className="ad-url">{url}</p>
            <div className="ad-actions">
                <button type="button" className="ad-line ad-line--main" onClick={copy}>{copied ? "Copiada" : "Copiar dirección"}</button>
                <button type="button" className="ad-line" onClick={onClose}>Ya la pegué, cerrar</button>
            </div>
            <ol className="ad-steps">
                <li>Conectá la Epson a la red del local y abrí su página de configuración (escribí la IP de la impresora en el navegador).</li>
                <li>Entrá a <b>Server Direct Print</b>, activalo y pegá esta dirección en <b>URL</b>.</li>
                <li>Guardá. En el panel vas a ver "conectada" cuando la impresora consulte por primera vez.</li>
                <li>No compartas esta dirección: si se filtra, usá "Clave nueva" y la anterior deja de servir.</li>
            </ol>
        </div>
    );
}

function PrinterRow({ ctx, p, branch, onReveal }: { ctx: Ctx; p: Printer; branch: Branch; onReveal: (r: { title: string; url: string }) => void }) {
    const [pin, setPin] = useState("");
    const [open, setOpen] = useState(false);
    const act = useAction(ctx);
    const edit = useAction(ctx);
    const [station, setStation] = useState(p.station);
    const [floorKeys, setFloorKeys] = useState<string[]>(p.floorKeys);
    const [primary, setPrimary] = useState(p.primary);
    const floorNames = p.floorKeys.map((k) => branch.floors.find((f) => f.key === k)?.name).filter(Boolean);
    const toggleFloor = (k: string) => setFloorKeys((v) => (v.includes(k) ? v.filter((x) => x !== k) : [...v, k]));
    const saveSetup = () => edit.run(async () => {
        await http.patch(`/admin/printers/${encodeURIComponent(p.id)}`, { station, floorKeys, primary: station !== "caja" && primary });
        return "Impresora guardada.";
    });
    const online = !!(p.lastSeenAt && Date.now() - new Date(p.lastSeenAt).getTime() < OFFLINE_MS);

    const rotate = async () => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        await act.run(async () => {
            const { data } = await http.post(`/admin/printers/${encodeURIComponent(p.id)}/rotate`, { pin });
            if (typeof data?.sdpUrl === "string") onReveal({ title: `Clave nueva de ${p.name}`, url: data.sdpUrl });
        });
        setPin("");
    };
    const revoke = async () => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        await act.run(async () => { await http.post(`/admin/printers/${encodeURIComponent(p.id)}/revoke`, { pin }); });
        setPin("");
    };

    return (
        <li className="ad-item">
            <div className="ad-item-row">
                <div><p className="ad-row-name">{p.name}</p><p className="ad-row-sub">{STATIONS[p.station] ?? p.station}{p.station !== "caja" ? ` · ${floorNames.length ? floorNames.join(", ") : "todas las plantas"}` : ""}{p.primary ? " · principal" : ""} · {p.model} · clave {p.keyPrefix}…</p></div>
                <span className={`ad-row-cell ${online ? "ad-accent" : "ad-danger"}`}>
                    {online ? "Conectada" : p.lastSeenAt ? `Sin conexión · ${ago(p.lastSeenAt, ctx.data.branches.find((x) => x.id === p.branchId)?.timezone)}` : "Esperando primera conexión"}
                    {p.failedJobs > 0 && <> · {p.failedJobs} fallidos</>}
                </span>
                <button type="button" className="ad-line" onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Gestionar"}</button>
            </div>
            {open && (
                <div className="ad-block ad-editor">
                    <div className="ad-grid">
                        <label className="ad-field"><span className="ad-label">Qué imprime</span>
                            <select className="ad-input" value={station} onChange={(e) => setStation(e.target.value)}>{Object.entries(STATIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
                    </div>
                    {station !== "caja" && branch.floors.length > 1 && (
                        <div className="ad-choices">
                            <span className="ad-label">Plantas que atiende (ninguna marcada = todas)</span>
                            {branch.floors.map((f) => (
                                <label key={f.key} className="ad-choice"><input type="checkbox" checked={floorKeys.includes(f.key)} onChange={() => toggleFloor(f.key)} /><span>{f.name}</span></label>
                            ))}
                        </div>
                    )}
                    {station !== "caja" && (
                        <label className="ad-choice"><input type="checkbox" checked={primary} onChange={(e) => setPrimary(e.target.checked)} /><span>Principal: si en una planta hay dos de {STATIONS[station]?.toLowerCase() ?? station}, las comandas van a esta</span></label>
                    )}
                    {station === "caja" && <p className="ad-text">Las de caja imprimen recibos: nunca reciben comandas.</p>}
                    {edit.error && <Notice kind="error">{edit.error}</Notice>}
                    {edit.ok && <Notice kind="ok">{edit.ok}</Notice>}
                    <div className="ad-sign-bar"><button type="button" className="ad-line ad-line--main" disabled={edit.busy} onClick={saveSetup}>Guardar</button></div>
                </div>
            )}
            {open && (
                <div className="ad-sign-bar ad-editor">
                    <PinInput id={`ad-p-${p.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                    <button type="button" className="ad-line" disabled={act.busy} onClick={rotate}>Clave nueva</button>
                    <button type="button" className="ad-line ad-line--danger" disabled={act.busy} onClick={revoke}>Revocar</button>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                </div>
            )}
        </li>
    );
}

function AddPrinter({ ctx, branch, onReveal }: { ctx: Ctx; branch: Branch; onReveal: (r: { title: string; url: string }) => void }) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [station, setStation] = useState("cocina");
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const done = await act.run(async () => {
            const { data } = await http.post(`/admin/branches/${encodeURIComponent(branch.id)}/printers`, { name: name.trim(), station, pin });
            if (typeof data?.sdpUrl === "string") onReveal({ title: `Dirección de ${name.trim()}`, url: data.sdpUrl });
        });
        setPin("");
        if (done) { setOpen(false); setName(""); }
    };
    if (!open) return <button type="button" className="ad-line" onClick={() => setOpen(true)}>Agregar impresora →</button>;
    return (
        <form className="ad-sign" onSubmit={submit}>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Nombre</span><input className="ad-input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder="Cocina planta baja" /></label>
                <label className="ad-field"><span className="ad-label">Estación</span>
                    <select className="ad-input" value={station} onChange={(e) => setStation(e.target.value)}>{Object.entries(STATIONS).map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
            </div>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id={`ad-np-${branch.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y generar dirección</button>
                <button type="button" className="ad-line" onClick={() => setOpen(false)}>Cancelar</button>
            </div>
        </form>
    );
}

// ── Destinos: a qué impresora va cada planta y estación ──────────────────────
// Por defecto se resuelve solo (estación y plantas de cada impresora). Acá el
// dueño puede fijar a mano una planta + estación a una impresora (por ejemplo,
// la terraza de arriba que se atiende desde la barra de abajo) y elegir la
// impresora por defecto. La tabla muestra adónde va hoy cada combinación.
const COMANDA_STATIONS: PrintStation[] = ["cocina", "barra"];
function RoutingEditor({ ctx, branch }: { ctx: Ctx; branch: Branch }) {
    const printers = ctx.data.printers.filter((p) => p.branchId === branch.id && p.status === "active" && p.station !== "caja");
    const [open, setOpen] = useState(false);
    const [def, setDef] = useState<string>(branch.printRouting.defaultPrinterId ?? "");
    const [routes, setRoutes] = useState(branch.printRouting.routes.filter((r) => printers.some((p) => p.id === r.printerId)));
    const save = useAction(ctx);
    const floors = branch.floors.length ? branch.floors : [{ key: "", name: "Todo el local" }];
    const cfg: PrintingConfig = {
        printers: printers.map((p) => ({ id: p.id, name: p.name, station: p.station as PrintingConfig["printers"][number]["station"], floorKeys: p.floorKeys, primary: p.primary })),
        routes: routes.filter((r) => r.floorKey),
        defaultPrinterId: def || null,
    };
    const ruleOf = (floorKey: string, station: PrintStation) => routes.find((r) => r.floorKey === floorKey && r.station === station)?.printerId ?? "";
    const setRule = (floorKey: string, station: PrintStation, printerId: string) =>
        setRoutes((v) => [...v.filter((r) => !(r.floorKey === floorKey && r.station === station)), ...(printerId ? [{ floorKey, station, printerId }] : [])]);
    const submit = () => save.run(async () => {
        await http.patch(`/admin/branches/${encodeURIComponent(branch.id)}`, { printRouting: { defaultPrinterId: def || null, routes: routes.filter((r) => r.floorKey) } });
        return "Destinos guardados.";
    });
    if (!open) return <button type="button" className="ad-line" onClick={() => setOpen(true)}>Destinos de las comandas →</button>;
    return (
        <div className="ad-block ad-editor">
            <p className="ad-kicker"><span>—</span> Destinos de las comandas</p>
            <p className="ad-text">Cada comanda va sola a la impresora de su estación y de la planta de la mesa. Fijá un destino solo si querés otra cosa.</p>
            <table className="ad-route">
                <thead><tr><th scope="col">Planta</th>{COMANDA_STATIONS.map((st) => <th key={st} scope="col">{st === "cocina" ? "Cocina" : "Barra"}</th>)}</tr></thead>
                <tbody>
                    {floors.map((f) => (
                        <tr key={f.key || "all"}>
                            <th scope="row">{f.name}</th>
                            {COMANDA_STATIONS.map((st) => {
                                const auto = resolvePrinter({ ...cfg, routes: cfg.routes.filter((r) => !(r.floorKey === f.key && r.station === st)) }, f.key || null, st);
                                return (
                                    <td key={st} data-label={st === "cocina" ? "Cocina" : "Barra"}>
                                        {f.key ? (
                                            <select className="ad-input" aria-label={`${f.name}, ${st}`} value={ruleOf(f.key, st)} onChange={(e) => setRule(f.key, st, e.target.value)}>
                                                <option value="">Automático · {auto.printer?.name ?? "sin impresora"}{auto.ambiguous ? " (hay dos: marcá una principal)" : ""}</option>
                                                {printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                                            </select>
                                        ) : <span className="ad-row-cell">{auto.printer?.name ?? "Sin impresora"}</span>}
                                    </td>
                                );
                            })}
                        </tr>
                    ))}
                </tbody>
            </table>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Si no hay ninguna que corresponda</span>
                    <select className="ad-input" value={def} onChange={(e) => setDef(e.target.value)}>
                        <option value="">La primera que se agregó</option>
                        {printers.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}
                    </select></label>
            </div>
            {save.error && <Notice kind="error">{save.error}</Notice>}
            {save.ok && <Notice kind="ok">{save.ok}</Notice>}
            <div className="ad-sign-bar">
                <button type="button" className="ad-line ad-line--main" disabled={save.busy} onClick={submit}>Guardar destinos</button>
                <button type="button" className="ad-line" onClick={() => setOpen(false)}>Cerrar</button>
            </div>
        </div>
    );
}