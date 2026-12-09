import { useEffect, useState, type FormEvent } from "react";
import { DEVICE_KINDS, Notice, OFFLINE_MS, PIN_RE, PinInput, ago, fmtDate, http, useAction, type Branch, type Ctx, type Device, type DeviceKind } from "../shared/adminShared";
import "./devicesSection.css";

// ═════════════════════════════════════════════════════════════════════════════
//  Equipos del local
// ═════════════════════════════════════════════════════════════════════════════
// El código de 6 dígitos vive solo en memoria: se muestra una vez y vence a
// los 10 minutos. La tablet lo escribe en /local y genera su propia llave.
export function DevicesSection({ ctx }: { ctx: Ctx }) {
    const { branches, devices, limits } = ctx.data;
    const active = branches.filter((b) => b.status === "active");
    const [reveal, setReveal] = useState<{ name: string; code: string; expiresAt: string } | null>(null);
    const localUrl = `${window.location.origin}/local`;

    return (
        <section className="ad-section" aria-labelledby="ad-dv-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>04</span> / Equipos</p>
                    <h1 id="ad-dv-title" className="ad-title">Tablets y pantallas</h1>
                </div>
            </header>
            <p className="ad-text">Solo los equipos que vinculás acá pueden abrir la sala o la cocina, y cada uno queda atado a un local. Si una tablet se pierde o la roban, revocala y deja de funcionar al instante. Hasta {limits.devicesPerBranch} por local.</p>
            <p className="ad-meta">Cada equipo es del local (tablets fijas, caja, pantallas de cocina) o el celular personal de un empleado. Si en Horarios activás “fichar solo en equipos del local”, en los celulares personales no se puede fichar.</p>
            <p className="ad-meta">Tipo Caja: es la pantalla principal (plano a un lado y la cuenta de la mesa al otro). Solo la abren las personas con rol Caja o vos, y desde ahí se cambian precios.</p>

            {reveal && <PairingCode {...reveal} url={localUrl} onClose={() => setReveal(null)} />}

            {active.map((b) => (
                <div key={b.id} className="ad-block">
                    <p className="ad-kicker"><span>—</span> {b.name}</p>
                    <ul className="ad-list">
                        {devices.filter((d) => d.branchId === b.id).map((d) => <DeviceRow key={d.id} ctx={ctx} d={d} onReveal={setReveal} />)}
                    </ul>
                    {!devices.some((d) => d.branchId === b.id) && <p className="ad-meta">Todavía no hay equipos en este local.</p>}
                    <AddDevice ctx={ctx} branch={b} onReveal={setReveal} />
                </div>
            ))}
        </section>
    );
}

function PairingCode({ name, code, expiresAt, url, onClose }: { name: string; code: string; expiresAt: string; url: string; onClose: () => void }) {
    const [now, setNow] = useState(() => Date.now());
    useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);
    const left = Math.max(0, Math.floor((new Date(expiresAt).getTime() - now) / 1000));
    const mm = String(Math.floor(left / 60)).padStart(2, "0"), ss = String(left % 60).padStart(2, "0");
    return (
        <div className="ad-reveal" role="dialog" aria-label={`Código para ${name}`}>
            <p className="ad-kicker"><span>!</span> Código para “{name}”: sirve una sola vez</p>
            <p className="ad-code" aria-label={left ? `Código ${code.split("").join(" ")}` : "Código vencido"}>
                {left ? <>{code.slice(0, 3)}<span> </span>{code.slice(3)}</> : "Vencido"}
            </p>
            <p className="ad-meta">{left ? `Vence en ${mm}:${ss}` : "Pedí un código nuevo desde la lista."}</p>
            <ol className="ad-steps">
                <li>En la tablet, abrí <b>{url}</b> (guardala como acceso directo en la pantalla de inicio).</li>
                <li>Escribí el código. La tablet genera su llave privada y queda vinculada a este local.</li>
                <li>Listo: el personal entra tocando su nombre y escribiendo su clave.</li>
            </ol>
            <div className="ad-actions"><button type="button" className="ad-line" onClick={onClose}>Cerrar</button></div>
        </div>
    );
}

function DeviceRow({ ctx, d, onReveal }: { ctx: Ctx; d: Device; onReveal: (r: { name: string; code: string; expiresAt: string }) => void }) {
    const [open, setOpen] = useState(false);
    const [pin, setPin] = useState("");
    const [name, setName] = useState(d.name);
    const act = useAction(ctx);
    const expired = d.status === "pending" && (!d.pairingExpiresAt || new Date(d.pairingExpiresAt).getTime() < Date.now());
    const online = d.status === "active" && !!(d.lastSeenAt && Date.now() - new Date(d.lastSeenAt).getTime() < OFFLINE_MS);

    const signed = async (path: string, after?: (data: any) => void) => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin;
        setPin("");
        await act.run(async () => { const { data } = await http.post(path, { pin: sent }); after?.(data); });
    };
    const [kind, setKind] = useState<DeviceKind>(d.kind ?? "sala");
    const [personal, setPersonal] = useState<boolean>(!!d.personal);
    const changePersonal = () => signedBody(`/admin/devices/${encodeURIComponent(d.id)}/personal`, { personal }, personal ? "Marcado como celular personal." : "Marcado como equipo del local.");
    const changeKind = () => signedBody(`/admin/devices/${encodeURIComponent(d.id)}/kind`, { kind }, "Tipo cambiado. Quien estaba adentro tiene que volver a entrar.");
    const signedBody = async (path: string, body: Record<string, unknown>, okMsg: string) => {
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin;
        setPin("");
        await act.run(async () => { await http.post(path, { ...body, pin: sent }); return okMsg; });
    };
    const rename = async () => {
        if (name.trim().length < 2) return act.setError("El nombre tiene que tener al menos 2 letras.");
        await act.run(async () => { await http.patch(`/admin/devices/${encodeURIComponent(d.id)}`, { name: name.trim() }); return "Nombre guardado."; });
    };

    return (
        <li className="ad-item">
            <div className="ad-item-row">
                <div><p className="ad-row-name">{d.name}</p><p className="ad-row-sub">{DEVICE_KINDS[d.kind ?? "sala"].label} · {d.personal ? "Celular personal" : "Del local"} · {d.status === "active" ? `Vinculado ${fmtDate(d.pairedAt, ctx.data.branches.find((b) => b.id === d.branchId)?.timezone)}` : "Sin vincular"}</p></div>
                <span className={`ad-row-cell ${online ? "ad-accent" : d.status === "active" ? "" : "ad-danger"}`}>
                    {d.status === "active" ? (online ? "En uso ahora" : `Visto ${ago(d.lastSeenAt, ctx.data.branches.find((b) => b.id === d.branchId)?.timezone)}`) : expired ? "Código vencido" : "Esperando el código"}
                </span>
                <button type="button" className="ad-line" onClick={() => setOpen(!open)}>{open ? "Cerrar" : "Gestionar"}</button>
            </div>
            {open && (
                <div className="ad-editor">
                    <div className="ad-sign-bar">
                        <label className="ad-field ad-field--grow"><span className="ad-label">Nombre</span>
                            <input className="ad-input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} /></label>
                        <button type="button" className="ad-line" disabled={act.busy || name.trim() === d.name} onClick={rename}>Guardar nombre</button>
                    </div>
                    <KindPicker value={kind} onChange={setKind} name={`ad-kind-${d.id}`} />
                    <OwnerPicker value={personal} onChange={setPersonal} name={`ad-own-${d.id}`} />
                    <div className="ad-sign-bar">
                        <PinInput id={`ad-d-${d.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                        {kind !== (d.kind ?? "sala") && (
                            <button type="button" className="ad-line ad-line--main" disabled={act.busy} onClick={changeKind}>Cambiar a {DEVICE_KINDS[kind].label}</button>
                        )}
                        {personal !== !!d.personal && (
                            <button type="button" className="ad-line ad-line--main" disabled={act.busy} onClick={changePersonal}>{personal ? "Guardar como celular personal" : "Guardar como equipo del local"}</button>
                        )}
                        {d.status === "pending" && (
                            <button type="button" className="ad-line ad-line--main" disabled={act.busy}
                                onClick={() => signed(`/admin/devices/${encodeURIComponent(d.id)}/code`, (data) => {
                                    if (typeof data?.code === "string") onReveal({ name: d.name, code: data.code, expiresAt: data.expiresAt });
                                })}>Código nuevo</button>
                        )}
                        <button type="button" className="ad-line ad-line--danger" disabled={act.busy}
                            onClick={() => signed(`/admin/devices/${encodeURIComponent(d.id)}/revoke`)}>{d.status === "active" ? "Revocar equipo" : "Cancelar"}</button>
                    </div>
                    {act.error && <Notice kind="error">{act.error}</Notice>}
                    {act.ok && <Notice kind="ok">{act.ok}</Notice>}
                </div>
            )}
        </li>
    );
}

function AddDevice({ ctx, branch, onReveal }: { ctx: Ctx; branch: Branch; onReveal: (r: { name: string; code: string; expiresAt: string }) => void }) {
    const [open, setOpen] = useState(false);
    const [name, setName] = useState("");
    const [kind, setKind] = useState<DeviceKind>("sala");
    const [personal, setPersonal] = useState(false);
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const submit = async (e: FormEvent) => {
        e.preventDefault();
        if (name.trim().length < 2) return act.setError("Poné un nombre, por ejemplo “Tablet barra”.");
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const sent = pin;
        setPin("");
        const done = await act.run(async () => {
            const { data } = await http.post(`/admin/branches/${encodeURIComponent(branch.id)}/devices`, { name: name.trim(), kind, personal, pin: sent });
            if (typeof data?.code === "string") onReveal({ name: name.trim(), code: data.code, expiresAt: data.expiresAt });
        });
        if (done) { setOpen(false); setName(""); setKind("sala"); setPersonal(false); }
    };
    if (!open) return <button type="button" className="ad-line" onClick={() => setOpen(true)}>Vincular equipo →</button>;
    return (
        <form className="ad-sign" onSubmit={submit}>
            <label className="ad-field"><span className="ad-label">Nombre del equipo</span>
                <input className="ad-input" maxLength={60} value={name} onChange={(e) => setName(e.target.value)} placeholder={kind === "caja" ? "Caja principal" : "Tablet sala 1"} /></label>
            <KindPicker value={kind} onChange={setKind} name={`ad-nkind-${branch.id}`} />
            <OwnerPicker value={personal} onChange={setPersonal} name={`ad-nown-${branch.id}`} />
            {act.error && <Notice kind="error">{act.error}</Notice>}
            <div className="ad-sign-bar">
                <PinInput id={`ad-nd-${branch.id}`} label="Tu clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>Firmar y generar código</button>
                <button type="button" className="ad-line" onClick={() => setOpen(false)}>Cancelar</button>
            </div>
        </form>
    );
}

// Tipo de equipo: texto con raya en el elegido (sin radios redondos)
function KindPicker({ value, onChange, name }: { value: DeviceKind; onChange: (k: DeviceKind) => void; name: string }) {
    return (
        <div className="ad-dv-kind" role="radiogroup" aria-label="Tipo de equipo" id={name}>
            {(Object.keys(DEVICE_KINDS) as DeviceKind[]).map((k) => (
                <button key={k} type="button" role="radio" aria-checked={value === k} className={`ad-dv-kind-opt ${value === k ? "ad-dv-kind-opt--on" : ""}`} onClick={() => onChange(k)}>
                    <span className="ad-dv-kind-name">{DEVICE_KINDS[k].label}</span>
                    <span className="ad-dv-kind-hint">{DEVICE_KINDS[k].hint}</span>
                </button>
            ))}
        </div>
    );
}

// Del local o personal: mismo estilo que el tipo (texto con raya en el elegido)
function OwnerPicker({ value, onChange, name }: { value: boolean; onChange: (v: boolean) => void; name: string }) {
    const opts: [boolean, string, string][] = [
        [false, "Del local", "Tablet fija, caja o pantalla que queda en el local."],
        [true, "Celular personal", "El teléfono de un empleado vinculado para trabajar."],
    ];
    return (
        <div className="ad-dv-kind" role="radiogroup" aria-label="De quién es el equipo" id={name}>
            {opts.map(([v, label, hint]) => (
                <button key={label} type="button" role="radio" aria-checked={value === v} className={`ad-dv-kind-opt ${value === v ? "ad-dv-kind-opt--on" : ""}`} onClick={() => onChange(v)}>
                    <span className="ad-dv-kind-name">{label}</span>
                    <span className="ad-dv-kind-hint">{hint}</span>
                </button>
            ))}
        </div>
    );
}