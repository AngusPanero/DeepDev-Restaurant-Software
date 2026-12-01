import { useState, type FormEvent } from "react";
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
            <p className="ad-text">Cada impresora pertenece a un local: los pedidos y comandas de ese local salen solo por sus impresoras. Hasta {limits.printersPerBranch} por local.</p>

            {reveal && <RevealUrl title={reveal.title} url={reveal.url} onClose={() => setReveal(null)} />}

            {active.map((b) => (
                <div key={b.id} className="ad-block">
                    <p className="ad-kicker"><span>—</span> {b.name}</p>
                    <ul className="ad-list">
                        {printers.filter((p) => p.branchId === b.id && p.status === "active").map((p) => (
                            <PrinterRow key={p.id} ctx={ctx} p={p} onReveal={setReveal} />
                        ))}
                    </ul>
                    <AddPrinter ctx={ctx} branch={b} onReveal={setReveal} />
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

function PrinterRow({ ctx, p, onReveal }: { ctx: Ctx; p: Printer; onReveal: (r: { title: string; url: string }) => void }) {
    const [pin, setPin] = useState("");
    const [open, setOpen] = useState(false);
    const act = useAction(ctx);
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
                <div><p className="ad-row-name">{p.name}</p><p className="ad-row-sub">{STATIONS[p.station] ?? p.station} · {p.model} · clave {p.keyPrefix}…</p></div>
                <span className={`ad-row-cell ${online ? "ad-accent" : "ad-danger"}`}>
                    {online ? "Conectada" : p.lastSeenAt ? `Sin conexión · ${ago(p.lastSeenAt, ctx.data.branches.find((x) => x.id === p.branchId)?.timezone)}` : "Esperando primera conexión"}
                    {p.failedJobs > 0 && <> · {p.failedJobs} fallidos</>}
                </span>
                <button type="button" className="ad-line" onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Gestionar"}</button>
            </div>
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