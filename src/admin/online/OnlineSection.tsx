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
//
// Zona de envío: ubicación del local (coordenadas) y radio máximo en km. Sin
// APIs: las coordenadas se pegan desde Google Maps o se toman con el GPS estando
// en el local. Al cliente se le pide la ubicación de su móvil y el SERVIDOR
// calcula la distancia en línea recta; la caja ve esa distancia antes de aceptar.
//
// Reparto (solo si el restaurante tiene el módulo de repartidores): cuántos
// pedidos lleva cada repartidor, a cuántos metros del local tiene que estar para
// aceptar, el teléfono del local que ve el cliente si no lo encontraron, y los
// extras que el dueño decide usar (lo que esté apagado no aparece en ninguna pantalla).
interface Origin { lat: number; lng: number }
interface BranchCfg {
    id: string; name: string; orderingEnabled: boolean; acceptTimeoutMin: number; deliveryFeeCents: number; minOrderCents: number; defaultReadyMin: number;
    origin: Origin | null; deliveryRadiusKm: number; allowUnverified: boolean;
}
interface Resp { currency: string; stripe: boolean; setsEnabled: boolean; branches: BranchCfg[] }
interface Draft { acceptTimeoutMin: string; deliveryFee: string; minOrder: string; defaultReadyMin: string; coords: string; radius: string; allowUnverified: boolean }

// "40.4168, -3.7038", "40.4168 -3.7038" o un link de Google Maps con "@40.4168,-3.7038"
function parseCoords(v: string): Origin | null | "invalid" {
    const t = v.trim();
    if (!t) return null;
    const m = /@(-?\d{1,2}(?:\.\d+)?),(-?\d{1,3}(?:\.\d+)?)/.exec(t) ?? /^(-?\d{1,2}(?:\.\d+)?)\s*[,;\s]\s*(-?\d{1,3}(?:\.\d+)?)$/.exec(t);
    if (!m) return "invalid";
    const lat = Number(m[1]), lng = Number(m[2]);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180 || (lat === 0 && lng === 0)) return "invalid";
    return { lat: Math.round(lat * 1e6) / 1e6, lng: Math.round(lng * 1e6) / 1e6 };
}
const coordsText = (o: Origin | null) => (o ? `${o.lat}, ${o.lng}` : "");
const parseKm = (v: string) => { const n = Number(v.trim().replace(",", ".") || "0"); return Number.isFinite(n) ? Math.round(n * 10) / 10 : NaN; };

export function OnlineSection({ ctx }: { ctx: Ctx }) {
    const [resp, setResp] = useState<Resp | null>(null);
    const [loadError, setLoadError] = useState<string | null>(null);
    const [sets, setSets] = useState(false);
    const [drafts, setDrafts] = useState<Record<string, Draft>>({});
    const [pin, setPin] = useState("");
    const [locating, setLocating] = useState<string | null>(null);
    const [accuracy, setAccuracy] = useState<Record<string, number>>({});
    const act = useAction(ctx);

    const load = useCallback(async () => {
        try {
            const { data } = await http.get<Resp>("/admin/online/settings");
            setResp(data); setSets(data.setsEnabled);
            setDrafts(Object.fromEntries(data.branches.map((b) => [b.id, {
                acceptTimeoutMin: String(b.acceptTimeoutMin), deliveryFee: centsToInput(b.deliveryFeeCents), minOrder: centsToInput(b.minOrderCents), defaultReadyMin: String(b.defaultReadyMin),
                coords: coordsText(b.origin), radius: b.deliveryRadiusKm ? String(b.deliveryRadiusKm).replace(".", ",") : "0", allowUnverified: !!b.allowUnverified,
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
    const set = <K extends keyof Draft>(id: string, k: K, v: Draft[K]) => setDrafts((d) => ({ ...d, [id]: { ...d[id], [k]: v } }));
    // GPS del dispositivo del dueño (si está en el local). Solo rellena el campo: se guarda con la clave.
    const here = (id: string) => {
        if (!window.isSecureContext || !("geolocation" in navigator)) return act.setError("Este navegador no permite leer la ubicación. Pega las coordenadas desde Google Maps.");
        setLocating(id);
        navigator.geolocation.getCurrentPosition(
            (p) => { setLocating(null); set(id, "coords", `${p.coords.latitude.toFixed(6)}, ${p.coords.longitude.toFixed(6)}`); setAccuracy((a) => ({ ...a, [id]: Math.round(p.coords.accuracy) })); },
            (e) => { setLocating(null); act.setError(e.code === 1 ? "No diste permiso de ubicación al navegador." : "No se pudo leer la ubicación. Pega las coordenadas desde Google Maps."); },
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 0 },
        );
    };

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
            const origin = parseCoords(d.coords);
            if (origin === "invalid") return act.setError(`${b.name}: las coordenadas tienen que ser como 40.4168, -3.7038.`);
            const radius = parseKm(d.radius);
            if (!Number.isFinite(radius) || radius < 0 || radius > 50) return act.setError(`${b.name}: el radio de envío va de 0 a 50 km (0 = sin límite).`);
            if (radius > 0 && radius < 0.5) return act.setError(`${b.name}: el radio mínimo es 0,5 km.`);
            if (radius > 0 && !origin) return act.setError(`${b.name}: para limitar el envío por distancia falta la ubicación del local.`);
            branches.push({ branchId: b.id, acceptTimeoutMin: t, deliveryFeeCents: fee, minOrderCents: min, defaultReadyMin: r, origin, deliveryRadiusKm: radius, allowUnverified: d.allowUnverified });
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
                            <ZoneFields d={d} name={b.name} accuracy={accuracy[b.id]} locating={locating === b.id}
                                onCoords={(v) => { set(b.id, "coords", v); setAccuracy((a) => { const n = { ...a }; delete n[b.id]; return n; }); }}
                                onRadius={(v) => set(b.id, "radius", v)} onAllow={(v) => set(b.id, "allowUnverified", v)} onHere={() => here(b.id)} />
                        </fieldset>
                    );
                })}
                <p className="ad-meta">Si nadie de caja responde en ese tiempo, el pedido se rechaza solo, la tarjeta se libera y el cliente recibe un mail. Con menos de 5 minutos conviene tener siempre a alguien en caja.</p>
                <p className="ad-meta">Zona de envío: la distancia es en línea recta desde el local hasta donde está el móvil del cliente al pedir (no por calles). La ubicación la da el navegador del cliente y se puede falsear: sirve para filtrar, y la caja ve la distancia y el mapa antes de aceptar. Si un pedido no corresponde, se rechaza con “No llegamos a la dirección” y no se cobra.</p>

                <div className="ad-sign-bar">
                    <PinInput id="ad-on-pin" label="Clave de firma" value={pin} onChange={setPin} />
                    <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{act.busy ? "Guardando…" : "Guardar"}</button>
                </div>
                {act.error && <Notice kind="error">{act.error}</Notice>}
                {act.ok && <Notice kind="ok">{act.ok}</Notice>}
            </form>
            <DeliveryBlock ctx={ctx} />
        </section>
    );
}

// ── Reparto ──────────────────────────────────────────────────────────────────
type Features = { checklist: boolean; route: boolean; nearNotice: boolean; emergency: boolean; tracking: boolean; liveMap: boolean };
interface DeliveryResp { maxActive: number; acceptRadiusM: number; features: Features; phones: { branchId: string; name: string; phone: string }[] }
const FEATURES: { key: keyof Features; label: string; hint: string }[] = [
    { key: "tracking", label: "El cliente ve a cuánto está el repartidor", hint: "Solo la distancia (no el punto exacto) y solo mientras lleva su pedido. El móvil del repartidor manda su posición cada pocos segundos." },
    { key: "liveMap", label: "Seguimiento en el mapa", hint: "El cliente ve al repartidor moverse en un mapa, solo cuando su pedido es la próxima entrega (si lleva otro antes, no ve hacia dónde va)." },
    { key: "nearNotice", label: "Aviso “está llegando”", hint: "Email al cliente cuando el repartidor está a menos de 800 m." },
    { key: "route", label: "Orden de reparto", hint: "Con varios pedidos, el repartidor puede dejar uno para el final." },
    { key: "checklist", label: "Checklist de bultos al salir", hint: "Antes de marcar “Retirado del local”, el repartidor tilda cada producto." },
    { key: "emergency", label: "Botón de emergencia", hint: "Avisa a la caja con la ubicación del repartidor. No reemplaza al 112." },
];
const PHONE_RE = /^\+?[0-9 ()-]{6,30}$/;
function DeliveryBlock({ ctx }: { ctx: Ctx }) {
    const [resp, setResp] = useState<DeliveryResp | null>(null);
    const [hidden, setHidden] = useState(false);
    const [max, setMax] = useState("5");
    const [radius, setRadius] = useState("300");
    const [features, setFeatures] = useState<Features>({ checklist: false, route: true, nearNotice: false, emergency: false, tracking: true, liveMap: false });
    const [phones, setPhones] = useState<Record<string, string>>({});
    const [pin, setPin] = useState("");
    const act = useAction(ctx);
    const load = useCallback(async () => {
        try {
            const { data } = await http.get<DeliveryResp>("/admin/delivery/settings");
            setResp(data); setMax(String(data.maxActive)); setRadius(String(data.acceptRadiusM)); setFeatures(data.features);
            setPhones(Object.fromEntries(data.phones.map((p) => [p.branchId, p.phone])));
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setHidden(true); // sin el módulo de reparto (409) no se muestra nada
        }
    }, [ctx]);
    useEffect(() => { load(); }, [load]);
    if (hidden || !resp) return null;

    const submit = async (e: FormEvent) => {
        e.preventDefault();
        const m = Number(max), r = Number(radius);
        if (!Number.isInteger(m) || m < 1 || m > 12) return act.setError("Pedidos por repartidor: de 1 a 12.");
        if (!Number.isInteger(r) || r < 0 || r > 2000) return act.setError("Distancia para aceptar: de 0 a 2000 m (0 = no se controla).");
        const list = resp.phones.map((p) => ({ branchId: p.branchId, phone: (phones[p.branchId] ?? "").trim() }));
        const badPhone = list.find((p) => p.phone && !PHONE_RE.test(p.phone));
        if (badPhone) return act.setError(`${resp.phones.find((p) => p.branchId === badPhone.branchId)?.name}: revisá el teléfono.`);
        if (!PIN_RE.test(pin)) return act.setError("Escribí tu clave de firma.");
        const body = { maxActive: m, acceptRadiusM: r, features, phones: list, pin };
        setPin("");
        await act.run(async () => { await http.put("/admin/delivery/settings", body); await load(); return "Configuración del reparto guardada."; });
    };

    return (
        <form className="ad-block" onSubmit={submit} noValidate style={{ marginTop: 40 }}>
            <p className="ad-kicker"><span>04</span> / Reparto</p>
            <p className="ad-text">
                Desde la caja del local (caja, encargado o vos) se asigna cada envío a un repartidor del local. El repartidor lo acepta en el local con su clave, marca “Retirado” y lo entrega siempre con el
                PIN de 4 dígitos que solo tiene el cliente (si lo deja en recepción o en la puerta, además saca una foto que se borra a los 15 días).
                Si no hay nadie, el cliente recibe un email y el encargado decide: nuevo intento, que lo retire en el local con el mismo PIN o que no se entregue.
            </p>
            <div className="ad-grid">
                <label className="ad-field"><span className="ad-label">Pedidos a la vez por repartidor (1–12)</span>
                    <input className="ad-input" inputMode="numeric" maxLength={2} value={max} onChange={(e) => setMax(e.target.value.replace(/\D/g, ""))} /></label>
                <label className="ad-field"><span className="ad-label">Distancia máxima al local para aceptar (m, 0 = sin control)</span>
                    <input className="ad-input" inputMode="numeric" maxLength={4} value={radius} onChange={(e) => setRadius(e.target.value.replace(/\D/g, ""))} /></label>
            </div>
            <p className="ad-meta">La distancia se mide contra la ubicación del local que cargaste arriba. Si un local no tiene ubicación, no se controla.</p>

            <p className="ad-label" style={{ marginTop: 22 }}>Teléfono del local que ve el cliente si no lo encontraron</p>
            <div className="ad-grid">
                {resp.phones.map((p) => (
                    <label key={p.branchId} className="ad-field"><span className="ad-label">{p.name}</span>
                        <input className="ad-input" inputMode="tel" maxLength={30} placeholder="+34 600 000 000" value={phones[p.branchId] ?? ""} onChange={(e) => setPhones((x) => ({ ...x, [p.branchId]: e.target.value.replace(/[^\d+ ()-]/g, "") }))} /></label>
                ))}
            </div>

            <p className="ad-label" style={{ marginTop: 22 }}>Extras (lo que esté apagado no aparece en ninguna pantalla)</p>
            {FEATURES.map((f) => (
                <label key={f.key} className="ad-choice">
                    <input type="checkbox" checked={features[f.key]} onChange={(e) => setFeatures((x) => ({ ...x, [f.key]: e.target.checked }))} />
                    <span>{f.label} <span className="ad-meta">· {f.hint}</span></span>
                </label>
            ))}

            <div className="ad-sign-bar">
                <PinInput id="ad-dl-pin" label="Clave de firma" value={pin} onChange={setPin} />
                <button type="submit" className="ad-line ad-line--main" disabled={act.busy}>{act.busy ? "Guardando…" : "Guardar reparto"}</button>
            </div>
            {act.error && <Notice kind="error">{act.error}</Notice>}
            {act.ok && <Notice kind="ok">{act.ok}</Notice>}
        </form>
    );
}

// ── Zona de envío de un local ────────────────────────────────────────────────
function ZoneFields({ d, name, accuracy, locating, onCoords, onRadius, onAllow, onHere }: {
    d: Draft; name: string; accuracy?: number; locating: boolean;
    onCoords: (v: string) => void; onRadius: (v: string) => void; onAllow: (v: boolean) => void; onHere: () => void;
}) {
    const origin = parseCoords(d.coords);
    const radius = parseKm(d.radius);
    const limited = Number.isFinite(radius) && radius > 0;
    return (
        <div className="ad-grid" style={{ marginTop: 14 }}>
            <label className="ad-field ad-field--wide"><span className="ad-label">Ubicación del local (latitud, longitud)</span>
                <input className="ad-input" inputMode="decimal" maxLength={200} placeholder="40.4168, -3.7038" value={d.coords}
                    aria-invalid={origin === "invalid"} onChange={(e) => onCoords(e.target.value)} /></label>
            <p className="ad-meta ad-field--wide" style={{ margin: 0 }}>
                {origin === "invalid" ? <span className="ad-notice--error">No se entienden las coordenadas. </span> : null}
                En Google Maps: clic derecho sobre {name} → clic en los números de arriba (se copian) → pegalos acá. También sirve pegar el link de Google Maps.{" "}
                <button type="button" className="ad-line" disabled={locating} onClick={onHere}>{locating ? "Leyendo el GPS…" : "Usar mi ubicación actual"}</button>
                {accuracy !== undefined && <span> · precisión ±{accuracy} m{accuracy > 50 ? " (poco precisa: mejor pegar las de Google Maps)" : ""}</span>}
                {origin && origin !== "invalid" && <> · <a className="ad-line" href={`https://www.google.com/maps/search/?api=1&query=${origin.lat},${origin.lng}`} target="_blank" rel="noopener noreferrer">Ver en Google Maps</a></>}
            </p>
            <label className="ad-field"><span className="ad-label">Radio máximo de envío (km, 0 = sin límite)</span>
                <input className="ad-input" inputMode="decimal" maxLength={4} value={d.radius} onChange={(e) => onRadius(e.target.value.replace(/[^\d.,]/g, ""))} /></label>
            {limited && (
                <label className="ad-choice ad-field--wide"><input type="checkbox" checked={d.allowUnverified} onChange={(e) => onAllow(e.target.checked)} />
                    <span>Si el cliente no comparte su ubicación (o pide desde otro lugar), dejar que pida igual y que la caja revise la dirección. Fuera del radio nunca se deja pedir.</span></label>
            )}
        </div>
    );
}