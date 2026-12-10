import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./schedule.css";
import "./onlineOrders.css";
import { DeviceError, messageFor, money, signedFetch } from "../local/deviceApi";
import { audioReady, playChime, unlockAudio } from "../local/chime";

// ─────────────────────────────────────────────────────────────────────────────
// Pedidos online en la caja (Caja, Encargado y el dueño).
//
//   useOnlineOrders  cuenta los pendientes cada pocos segundos y hace sonar la
//                    alarma SIN PARAR mientras haya alguno sin responder.
//   OnlineBadge      botón de la barra con el número de pendientes.
//   OnlineDesk       la bandeja: aceptar (se cobra y sale a cocina), rechazar
//                    con motivo (no se cobra), marcar listo y entregado, pausar.
//
// Aceptar, rechazar y pausar piden la clave de quien lo hace. El back valida
// rol, local, estado y plazo en cada pedido: esto es solo la interfaz.
// ─────────────────────────────────────────────────────────────────────────────
type Channel = "retiro" | "delivery";
interface DeskLine { itemId: string; name: string; qty: number; unitCents: number; kind: "item" | "set"; options: string[]; note: string; set: { instanceKey: string; setName: string; stepName: string } | null }
export interface DeskOrder {
    id: string; code: string; status: "pending" | "accepting" | "accepted" | "ready" | "completed" | "rejected" | "expired" | "review" | "rejecting";
    channel: Channel; createdAt: string; currency: string; lines: DeskLine[];
    subtotalCents: number; deliveryFeeCents: number; discountCents: number; totalCents: number; discountLabel: string | null;
    acceptBy: string | null; readyAt: string | null;
    reason: { code: string; text: string; unavailable: { itemId: string; name: string }[] } | null;
    customer: { name: string; phone: string; email: string; member: boolean };
    delivery: { street: string; floor?: string; city: string; postalCode?: string; notes?: string } | null; notes: string;
    decision: { by: string; at: string; readyMinutes: number | null; reasonCode: string | null; reason: string } | null;
    readyMarkedAt: string | null; completedAt: string | null; kitchen: { total: number; ready: number; missing: number } | null; timeoutMin: number;
}
interface DeskData { currency: string; timezone: string; defaultReadyMin: number; paused: { until: string; reason: string } | null; enabled: boolean; open: DeskOrder[]; done: DeskOrder[] }
interface Count { pending: number; active: number; nextDeadline: string | null }

const REASONS: { code: string; label: string; hint: string }[] = [
    { code: "sin_stock", label: "Falta un producto", hint: "Marca qué falta: al cliente le llega y puede volver a pedir sin eso. Se marca agotado en este local." },
    { code: "cerrado", label: "No podemos tomar pedidos", hint: "El local cerró o hay un problema en la cocina." },
    { code: "demora", label: "Demasiada demora", hint: "La cocina está desbordada." },
    { code: "direccion", label: "No llegamos a la dirección", hint: "Fuera de la zona de envío." },
    { code: "otro", label: "Otro motivo", hint: "Escribe el motivo: el cliente lo lee en el email." },
];
const READY = [10, 15, 20, 30, 45, 60];
const PIN_RE = /^\d{4,6}$/;
const POLL_MS = 8000;

const deskMessage = (e: unknown): string => {
    if (e instanceof DeviceError) {
        switch (e.code) {
            case "ORDER_EXPIRED": return "Se venció el plazo para responder: el pedido se rechazó solo y al cliente no se le cobró.";
            case "ORDER_CHANGED": return "Otro equipo ya respondió este pedido. Se actualizó la lista.";
            case "PAYMENT_FAILED": return "La tarjeta ya no se puede cobrar (la autorización venció o se canceló). El pedido se cerró sin cobrar y se avisó al cliente.";
            case "STRIPE_ERROR": return "El servicio de pago no respondió. El pedido sigue pendiente: prueba de nuevo.";
            case "ONLINE_UNAVAILABLE": return "Los pedidos online no están activos en este restaurante.";
            case "VALIDATION_ERROR": return "Revisa los datos (motivo, productos que faltan o la clave).";
        }
    }
    return messageFor(e);
};
const hhmm = (iso: string | null, tz: string) => (iso ? new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso)) : "");
const leftText = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;

// ═════════════════════════════════════════════════════════════════════════════
//  Contador + alarma (vive en LocalDevice: suena aunque la bandeja esté cerrada)
// ═════════════════════════════════════════════════════════════════════════════
export function useOnlineOrders(keys: CryptoKeyPair | null, enabled: boolean) {
    const [available, setAvailable] = useState(false);
    const [count, setCount] = useState<Count>({ pending: 0, active: 0, nextDeadline: null });
    const [soundReady, setSoundReady] = useState(audioReady);
    const timer = useRef<number | null>(null);

    const refresh = useCallback(async () => {
        if (!keys || !enabled) return;
        try {
            const c = await signedFetch<Count>(keys, "GET", "/device/online/count");
            setCount(c); setAvailable(true);
        } catch (e) {
            // Sin el módulo (404) o sin permiso (403): no se muestra nada
            if (e instanceof DeviceError && (e.status === 404 || e.status === 403)) { setAvailable(false); setCount({ pending: 0, active: 0, nextDeadline: null }); }
        }
    }, [keys, enabled]);

    useEffect(() => {
        if (!keys || !enabled) { setAvailable(false); return; }
        refresh();
        const id = window.setInterval(() => { if (document.visibilityState === "visible" || available) refresh(); }, available ? POLL_MS : 5 * 60_000);
        return () => window.clearInterval(id);
    }, [keys, enabled, available, refresh]);

    // La alarma suena cada 2,5 s hasta que no quede ninguno sin responder (no se puede silenciar)
    useEffect(() => {
        if (timer.current) { window.clearInterval(timer.current); timer.current = null; }
        if (!available || count.pending <= 0) return;
        const ring = () => { playChime("caja"); setSoundReady(audioReady()); };
        ring();
        timer.current = window.setInterval(ring, 2500);
        return () => { if (timer.current) window.clearInterval(timer.current); timer.current = null; };
    }, [available, count.pending]);

    // Título de la pestaña con el número (se ve aunque el equipo esté en otra pestaña)
    useEffect(() => {
        if (!available) return;
        const base = document.title.replace(/^\(\d+\)\s*/, "");
        document.title = count.pending > 0 ? `(${count.pending}) ${base}` : base;
        return () => { document.title = document.title.replace(/^\(\d+\)\s*/, ""); };
    }, [available, count.pending]);

    const enableSound = useCallback(() => { unlockAudio(); window.setTimeout(() => { playChime("caja"); setSoundReady(audioReady()); }, 60); }, []);
    return { available, count, refresh, soundReady, enableSound };
}

// Botón de la barra: "Online" + número de pendientes con una raya que late
export function OnlineBadge({ pending, active, onClick }: { pending: number; active: number; onClick: () => void }) {
    return (
        <button type="button" className={`oo-badge ${pending > 0 ? "oo-badge--alert" : ""}`} onClick={onClick}
            aria-label={pending > 0 ? `Pedidos online: ${pending} sin responder` : `Pedidos online${active ? `: ${active} en curso` : ""}`}>
            <span className="oo-badge-label">Online</span>
            <span className="oo-badge-n" aria-hidden="true">{pending > 0 ? pending : active || ""}</span>
        </button>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Bandeja
// ═════════════════════════════════════════════════════════════════════════════
export function OnlineDesk({ keys, onChanged, soundReady, onEnableSound, onFatal }: {
    keys: CryptoKeyPair; onChanged: () => void; soundReady: boolean; onEnableSound: () => void; onFatal: (e: unknown) => void;
}) {
    const [data, setData] = useState<DeskData | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [now, setNow] = useState(Date.now());
    const [open, setOpen] = useState<{ id: string; mode: "accept" | "reject" } | null>(null);
    const [tab, setTab] = useState<"open" | "done">("open");
    const known = useRef<Set<string>>(new Set());
    const [fresh, setFresh] = useState<Set<string>>(new Set());

    const load = useCallback(async () => {
        try {
            const d = await signedFetch<DeskData>(keys, "GET", "/device/online/orders");
            const ids = d.open.filter((o) => o.status === "pending").map((o) => o.id);
            const isNew = ids.filter((id) => !known.current.has(id));
            if (known.current.size && isNew.length) setFresh((f) => new Set([...f, ...isNew]));
            ids.forEach((id) => known.current.add(id));
            setData(d); setError(null);
        } catch (e) {
            if (e instanceof DeviceError && (e.status === 401 || e.code === "STAFF_SESSION_EXPIRED")) onFatal(e);
            else setError(deskMessage(e));
        }
    }, [keys, onFatal]);
    useEffect(() => { load(); const id = window.setInterval(load, POLL_MS); return () => window.clearInterval(id); }, [load]);
    useEffect(() => { const id = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(id); }, []);

    const done = (msg: string) => { setOk(msg); setOpen(null); load(); onChanged(); window.setTimeout(() => setOk(null), 6000); };
    const fail = (e: unknown) => { setError(deskMessage(e)); if (e instanceof DeviceError && ["ORDER_CHANGED", "ORDER_EXPIRED", "PAYMENT_FAILED"].includes(e.code)) { setOpen(null); load(); onChanged(); } };
    const post = <T,>(path: string, body: unknown) => signedFetch<T>(keys, "POST", path, body);

    if (!data) return <section className="hs oo"><p className="hs-meta">{error ?? "Cargando pedidos…"}</p></section>;
    const pending = data.open.filter((o) => o.status === "pending" || o.status === "accepting");
    const working = data.open.filter((o) => o.status === "accepted" || o.status === "ready");

    return (
        <section className="hs oo" aria-label="Pedidos online">
            <header className="hs-head">
                <div>
                    <h2 className="hs-title">Pedidos online</h2>
                    <p className="hs-meta">{pending.length ? `${pending.length} sin responder · ` : ""}{working.length} en curso</p>
                </div>
                <nav className="hs-tabs" aria-label="Vistas">
                    <button type="button" className={`hs-tab ${tab === "open" ? "hs-tab--on" : ""}`} onClick={() => setTab("open")}>En curso</button>
                    <button type="button" className={`hs-tab ${tab === "done" ? "hs-tab--on" : ""}`} onClick={() => setTab("done")}>Terminados hoy</button>
                </nav>
            </header>
            {!soundReady && pending.length > 0 && (
                <p className="oo-sound"><span>El navegador no deja sonar la alarma todavía.</span><button type="button" className="hs-line hs-line--main" onClick={onEnableSound}>Activar sonido</button></p>
            )}
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {ok && <p className="hs-ok" role="status">{ok}</p>}
            {!data.enabled && <p className="hs-meta">Los pedidos online están apagados en este local (el dueño los activa en Locales → Pedidos online).</p>}
            <Pause keys={keys} paused={data.paused} timezone={data.timezone} onDone={(m) => done(m)} onError={fail} />

            {tab === "open" ? (
                <>
                    {!data.open.length && <p className="hs-meta">No hay pedidos online en curso. Cuando entre uno, suena la alarma hasta que lo aceptes o lo rechaces.</p>}
                    {pending.length > 0 && <h3 className="hs-label">Sin responder</h3>}
                    <ul className="oo-list">
                        {pending.map((o) => {
                            const left = o.acceptBy ? Math.max(0, Math.round((new Date(o.acceptBy).getTime() - now) / 1000)) : 0;
                            const isOpen = open?.id === o.id;
                            return (
                                <li key={o.id} className={`oo-order oo-order--pending ${fresh.has(o.id) ? "oo-order--new" : ""}`} onAnimationEnd={() => setFresh((f) => { const n = new Set(f); n.delete(o.id); return n; })}>
                                    <OrderHead o={o} tz={data.timezone} right={
                                        <span className={`oo-left ${left < 120 ? "oo-left--late" : ""}`} aria-label={`Quedan ${leftText(left)} para responder`}>{o.status === "accepting" ? "Cobrando…" : leftText(left)}</span>
                                    } />
                                    <OrderBody o={o} />
                                    {o.status === "pending" && !isOpen && (
                                        <div className="hs-row">
                                            <button type="button" className="hs-line hs-line--main" onClick={() => { setOpen({ id: o.id, mode: "accept" }); setError(null); }}>Aceptar y cobrar</button>
                                            <button type="button" className="hs-line hs-line--danger" onClick={() => { setOpen({ id: o.id, mode: "reject" }); setError(null); }}>Rechazar</button>
                                        </div>
                                    )}
                                    {isOpen && open.mode === "accept" && <AcceptForm o={o} defaultMin={data.defaultReadyMin} onCancel={() => setOpen(null)}
                                        onSubmit={async (readyMinutes, pin) => { try { await post(`/device/online/orders/${o.id}/accept`, { readyMinutes, pin }); done(`Pedido #${o.code} aceptado: se cobraron ${money(o.totalCents, o.currency)} y salió a cocina.`); } catch (e) { fail(e); } }} />}
                                    {isOpen && open.mode === "reject" && <RejectForm o={o} onCancel={() => setOpen(null)}
                                        onSubmit={async (body) => { try { await post(`/device/online/orders/${o.id}/reject`, body); done(`Pedido #${o.code} rechazado. No se cobró y el cliente recibió el motivo.`); } catch (e) { fail(e); } }} />}
                                </li>
                            );
                        })}
                    </ul>
                    {working.length > 0 && <h3 className="hs-label">En preparación</h3>}
                    <ul className="oo-list">
                        {working.map((o) => (
                            <li key={o.id} className="oo-order">
                                <OrderHead o={o} tz={data.timezone} right={<span className="oo-ready">{o.status === "ready" ? (o.channel === "delivery" ? "Listo para salir" : "Listo para recoger") : o.readyAt ? `Para las ${hhmm(o.readyAt, data.timezone)}` : ""}</span>} />
                                <OrderBody o={o} />
                                {o.kitchen && o.kitchen.total > 0 && <p className="hs-meta">Cocina: {o.kitchen.ready} de {o.kitchen.total} listos{o.kitchen.missing ? ` · ${o.kitchen.missing} sin stock` : ""}</p>}
                                <div className="hs-row">
                                    {o.status === "accepted" && <Act label={o.channel === "delivery" ? "Listo para salir" : "Listo para recoger"} main onRun={async () => { try { await post(`/device/online/orders/${o.id}/ready`, {}); done(`#${o.code} listo. Se avisó al cliente por email.`); } catch (e) { fail(e); } }} />}
                                    <Act label="Entregado" onRun={async () => { try { await post(`/device/online/orders/${o.id}/complete`, {}); done(`#${o.code} entregado.`); } catch (e) { fail(e); } }} />
                                </div>
                            </li>
                        ))}
                    </ul>
                </>
            ) : (
                <ul className="oo-list">
                    {!data.done.length && <li className="hs-meta">Todavía no hay pedidos terminados hoy.</li>}
                    {data.done.map((o) => (
                        <li key={o.id} className="oo-order oo-order--done">
                            <OrderHead o={o} tz={data.timezone} right={<span className={`oo-st oo-st--${o.status}`}>{o.status === "completed" ? "Entregado" : o.status === "review" ? "Pago en revisión" : o.status === "expired" ? "Sin respuesta" : "Rechazado"}</span>} />
                            {o.reason && <p className="hs-meta">{REASONS.find((r) => r.code === o.reason!.code)?.label ?? (o.reason.code === "sin_respuesta" ? "Nadie respondió a tiempo" : o.reason.code === "pago" ? "La autorización del pago venció" : "Rechazado")}{o.reason.text ? ` · “${o.reason.text}”` : ""}{o.reason.unavailable.length ? ` · faltaba: ${o.reason.unavailable.map((u) => u.name).join(", ")}` : ""}{o.decision?.by ? ` · ${o.decision.by}` : ""}</p>}
                        </li>
                    ))}
                </ul>
            )}
            <p className="hs-meta">Al aceptar se cobra la tarjeta y la comanda sale a cocina y barra. Si nadie responde en {data.open[0]?.timeoutMin ?? "unos"} minutos, el pedido se rechaza solo y no se cobra. Las devoluciones de un pedido ya cobrado se hacen desde Cobros, como las de mesa.</p>
        </section>
    );
}

function OrderHead({ o, tz, right }: { o: DeskOrder; tz: string; right: ReactNode }) {
    return (
        <div className="oo-head">
            <div className="oo-head-main">
                <p className="oo-code"><span>#{o.code}</span> {o.channel === "delivery" ? "Envío" : "Recoger"} · {hhmm(o.createdAt, tz)}</p>
                <p className="oo-name">{o.customer.name}{o.customer.member && <span className="oo-member"> · socio del club</span>}</p>
            </div>
            <div className="oo-head-side">
                {right}
                <span className="oo-total">{money(o.totalCents, o.currency)}</span>
            </div>
        </div>
    );
}
function OrderBody({ o }: { o: DeskOrder }) {
    return (
        <div className="oo-body">
            <ul className="oo-lines">
                {o.lines.filter((l) => !(l.kind === "item" && l.set)).map((l, i) => {
                    const parts = l.kind === "set" && l.set ? o.lines.filter((x) => x.kind === "item" && x.set?.instanceKey === l.set!.instanceKey) : [];
                    return (
                        <li key={i}>
                            <span className="oo-qty">{l.qty}×</span>
                            <span className="oo-line-name">{l.name}
                                {(l.options.length > 0 || parts.length > 0) && <span className="oo-line-sub"> {[...parts.map((p) => `${p.name}${p.options.length ? ` (${p.options.join(", ")})` : ""}`), ...l.options].join(" · ")}</span>}
                                {l.note && <span className="oo-line-note"> “{l.note}”</span>}
                            </span>
                        </li>
                    );
                })}
            </ul>
            <p className="oo-contact">
                <a href={`tel:${o.customer.phone.replace(/[^\d+]/g, "")}`}>{o.customer.phone}</a>
                {o.delivery && <> · {[o.delivery.street, o.delivery.floor, o.delivery.postalCode, o.delivery.city].filter(Boolean).join(", ")}</>}
            </p>
            {o.delivery?.notes && <p className="hs-meta">Para el repartidor: “{o.delivery.notes}”</p>}
            {o.notes && <p className="oo-note">Nota: “{o.notes}”</p>}
            {o.discountCents > 0 && <p className="hs-meta">{o.discountLabel} · −{money(o.discountCents, o.currency)}</p>}
        </div>
    );
}
function PinField({ id, value, onChange }: { id: string; value: string; onChange: (v: string) => void }) {
    return (
        <label className="hs-field hs-field--pin" htmlFor={id}><span>Tu clave</span>
            <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
    );
}
function Act({ label, main, onRun }: { label: string; main?: boolean; onRun: () => Promise<void> }) {
    const [busy, setBusy] = useState(false);
    return <button type="button" className={`hs-line ${main ? "hs-line--main" : ""}`} disabled={busy} onClick={async () => { setBusy(true); try { await onRun(); } finally { setBusy(false); } }}>{label}</button>;
}

function AcceptForm({ o, defaultMin, onCancel, onSubmit }: { o: DeskOrder; defaultMin: number; onCancel: () => void; onSubmit: (min: number, pin: string) => Promise<void> }) {
    const [min, setMin] = useState(READY.includes(defaultMin) ? defaultMin : 20);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    const submit = async () => {
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        await onSubmit(min, p);
        setBusy(false);
    };
    return (
        <div className="hs-editor oo-form">
            <p className="hs-label">{o.channel === "delivery" ? "Sale en" : "Listo en"}</p>
            <div className="oo-mins" role="radiogroup" aria-label="Tiempo">
                {READY.map((m) => <button key={m} type="button" role="radio" aria-checked={m === min} className={`oo-min ${m === min ? "oo-min--on" : ""}`} onClick={() => setMin(m)}>{m}<span> min</span></button>)}
            </div>
            <p className="hs-meta">Se cobran {money(o.totalCents, o.currency)} de la tarjeta del cliente y la comanda sale a cocina. Le llega un email con la hora estimada.</p>
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <PinField id={`oo-acc-${o.id}`} value={pin} onChange={setPin} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={submit}>{busy ? "Cobrando…" : "Aceptar y cobrar"}</button>
                <button type="button" className="hs-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

function RejectForm({ o, onCancel, onSubmit }: { o: DeskOrder; onCancel: () => void; onSubmit: (body: { reasonCode: string; note: string; unavailableItemIds: string[]; pin: string }) => Promise<void> }) {
    const [code, setCode] = useState("");
    const [note, setNote] = useState("");
    const [missing, setMissing] = useState<string[]>([]);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState("");
    // Productos del pedido (sin repetir): los platos de un menú también se pueden marcar
    const items = [...new Map(o.lines.filter((l) => l.kind === "item").map((l) => [l.itemId, l.name])).entries()];
    const submit = async () => {
        if (!code) return setErr("Elige el motivo.");
        if (code === "sin_stock" && !missing.length) return setErr("Marca qué producto falta.");
        if (code === "otro" && note.trim().length < 3) return setErr("Escribe el motivo.");
        if (!PIN_RE.test(pin)) return setErr("Escribe tu clave.");
        setBusy(true); setErr("");
        const p = pin; setPin("");
        await onSubmit({ reasonCode: code, note: note.trim(), unavailableItemIds: code === "sin_stock" ? missing : [], pin: p });
        setBusy(false);
    };
    const hint = REASONS.find((r) => r.code === code)?.hint;
    return (
        <div className="hs-editor oo-form">
            <fieldset className="oo-reasons">
                <legend className="hs-label">Motivo (lo lee el cliente)</legend>
                {REASONS.map((r) => (
                    <label key={r.code} className={`oo-reason ${code === r.code ? "oo-reason--on" : ""}`}>
                        <input type="radio" name={`oo-rs-${o.id}`} checked={code === r.code} onChange={() => setCode(r.code)} />
                        <span className="oo-mark" aria-hidden="true" /><span>{r.label}</span>
                    </label>
                ))}
            </fieldset>
            {hint && <p className="hs-meta">{hint}</p>}
            {code === "sin_stock" && (
                <fieldset className="oo-reasons">
                    <legend className="hs-label">¿Qué falta?</legend>
                    {items.map(([id, name]) => (
                        <label key={id} className={`oo-reason ${missing.includes(id) ? "oo-reason--on" : ""}`}>
                            <input type="checkbox" checked={missing.includes(id)} onChange={() => setMissing((m) => (m.includes(id) ? m.filter((x) => x !== id) : [...m, id]))} />
                            <span className="oo-mark" aria-hidden="true" /><span>{name}</span>
                        </label>
                    ))}
                </fieldset>
            )}
            <label className="hs-field hs-field--wide"><span>{code === "otro" ? "Motivo" : "Detalle para el cliente (opcional)"}</span>
                <input maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} placeholder={code === "sin_stock" ? "Se terminó hace un momento" : ""} />
            </label>
            <p className="hs-meta">No se cobra nada: se libera la reserva de la tarjeta, vuelve el descuento del club si lo usó y el cliente recibe un email con el motivo{code === "sin_stock" ? " y un botón para volver a pedir sin lo que falta" : ""}.</p>
            {err && <p className="hs-notice" role="alert">{err}</p>}
            <div className="hs-row">
                <PinField id={`oo-rej-${o.id}`} value={pin} onChange={setPin} />
                <button type="button" className="hs-line hs-line--danger" disabled={busy} onClick={submit}>{busy ? "Rechazando…" : "Rechazar pedido"}</button>
                <button type="button" className="hs-line" disabled={busy} onClick={onCancel}>Cancelar</button>
            </div>
        </div>
    );
}

// Pausa: la cocina se llenó (los clientes ven "en pausa" y no pueden pagar)
function Pause({ keys, paused, timezone, onDone, onError }: { keys: CryptoKeyPair; paused: DeskData["paused"]; timezone: string; onDone: (m: string) => void; onError: (e: unknown) => void }) {
    const [open, setOpen] = useState(false);
    const [min, setMin] = useState(30);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const send = async (minutes: number) => {
        if (!PIN_RE.test(pin)) return onError(new DeviceError(400, "VALIDATION_ERROR", {}));
        setBusy(true);
        const p = pin; setPin("");
        try { await signedFetch(keys, "POST", "/device/online/pause", { minutes, pin: p }); setOpen(false); onDone(minutes ? `Pedidos online en pausa ${minutes} min.` : "Pedidos online reanudados."); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="oo-pause">
            <p className="hs-text">{paused ? <><b className="oo-paused">En pausa</b> hasta las {hhmm(paused.until, timezone)}: los clientes no pueden pagar pedidos nuevos.</> : "Recibiendo pedidos."}</p>
            {!open ? <button type="button" className="hs-line" onClick={() => setOpen(true)}>{paused ? "Reanudar o cambiar" : "Pausar pedidos"}</button> : (
                <div className="hs-row">
                    <div className="oo-mins" role="radiogroup" aria-label="Minutos de pausa">
                        {[15, 30, 60, 120].map((m) => <button key={m} type="button" role="radio" aria-checked={m === min} className={`oo-min ${m === min ? "oo-min--on" : ""}`} onClick={() => setMin(m)}>{m}<span> min</span></button>)}
                    </div>
                    <PinField id="oo-pause-pin" value={pin} onChange={setPin} />
                    <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={() => send(min)}>Pausar {min} min</button>
                    {paused && <button type="button" className="hs-line" disabled={busy} onClick={() => send(0)}>Reanudar ahora</button>}
                    <button type="button" className="hs-line" disabled={busy} onClick={() => setOpen(false)}>Cancelar</button>
                </div>
            )}
        </div>
    );
}