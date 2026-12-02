import { useCallback, useEffect, useRef, useState } from "react";
import { Sheet } from "./Sheet";
import { PinModal } from "./PinModal";
import { COUPON_SOURCES, couponBenefit, hhmm, messageFor, money, signedFetch, type ClubCard, type ClubConfig, type ClubCoupon, type TableDiscount } from "./deviceApi";

// ─────────────────────────────────────────────────────────────────────────────
// Club de fidelización en la mesa (camarero y caja).
//
// 1. Vincular: el cliente muestra el QR de su cuenta (dura 2 min y sirve una
//    vez) y se escanea con la cámara, o se tipea el código de 8 letras.
// 2. Tarjeta: sellos, puntos y cupones del cliente.
// 3. Descuento: UNO por cuenta (cupón o puntos), antes del primer cobro.
//
// El camarero no suma visitas ni puntos: los calcula el servidor al cerrar la
// mesa pagada. Todo lo que mueve plata va con la clave del empleado, y el back
// vuelve a validar cada regla: esto es solo la pantalla.
// ─────────────────────────────────────────────────────────────────────────────
const QR_PREFIX = "DDCLUB1.";
const CODE_RE = /^[23456789A-HJ-NP-Z]{8}$/;

// Config del club: una vez cada 5 min por equipo (no cambia en el día)
let configCache: { at: number; value: ClubConfig } | null = null;
export async function loadClubConfig(keys: CryptoKeyPair): Promise<ClubConfig> {
    if (configCache && Date.now() - configCache.at < 5 * 60_000) return configCache.value;
    const value = await signedFetch<ClubConfig>(keys, "GET", "/device/club/config");
    configCache = { at: Date.now(), value };
    return value;
}

interface ClubState { linked: boolean; card?: ClubCard | null; discount: TableDiscount | null; linkedBy?: string; linkedAt?: string }
type Pending = { kind: "coupon"; coupon: ClubCoupon } | { kind: "points" } | { kind: "remove" } | { kind: "unlink" } | null;

export function ClubPanel({ keys, tableKey, tableLabel, currency, config, paidCents, pendingCents, desk, onChanged, onClose }: {
    keys: CryptoKeyPair; tableKey: string; tableLabel: string; currency: string; config: ClubConfig;
    paidCents: number; pendingCents: number;
    desk: boolean; // pantalla de caja con Caja o el dueño (puede quitar un descuento después de cobrar)
    onChanged: () => void; onClose: () => void;
}) {
    const tk = encodeURIComponent(tableKey);
    const [state, setState] = useState<ClubState | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [code, setCode] = useState("");
    const [camera, setCamera] = useState(true);
    const [pending, setPending] = useState<Pending>(null);
    const m = (c: number) => money(c, currency);

    const load = useCallback(async () => {
        try {
            setState(await signedFetch<ClubState>(keys, "GET", `/device/tables/${tk}/club`));
        } catch (e) { setError(messageFor(e)); }
    }, [keys, tk]);
    useEffect(() => { load(); }, [load]);

    const link = async (body: { qr: string } | { code: string }) => {
        if (busy) return;
        setBusy(true); setError(null); setOk(null);
        try {
            const d = await signedFetch<ClubState>(keys, "POST", `/device/tables/${tk}/club/link`, body);
            setState(d);
            setCode("");
            setOk(`Listo: ${d.card?.name ?? "el cliente"} quedó vinculado a la mesa ${tableLabel}. La visita se suma sola al cerrar la mesa pagada.`);
            onChanged();
        } catch (e) { setError(messageFor(e)); }
        finally { setBusy(false); }
    };
    const onScan = (value: string) => { link({ qr: value }); };
    const submitCode = () => {
        const clean = code.toUpperCase().replace(/[\s-]/g, "");
        if (!CODE_RE.test(clean)) return setError("El código tiene 8 letras y números (por ejemplo K7QM-2XPA).");
        link({ code: clean });
    };

    // Acciones con clave (el modal muestra el error si falla y se puede reintentar)
    const confirm = async (pin: string) => {
        if (!pending) return;
        if (pending.kind === "coupon") {
            const d = await signedFetch<{ discount: TableDiscount }>(keys, "POST", `/device/tables/${tk}/club/coupon`, { couponId: pending.coupon.id, pin });
            setOk(`Cupón aplicado: −${m(d.discount.amountCents)}.`);
        } else if (pending.kind === "points") {
            const d = await signedFetch<{ discount: TableDiscount }>(keys, "POST", `/device/tables/${tk}/club/points`, { pin });
            setOk(`${d.discount.points} puntos canjeados: −${m(d.discount.amountCents)}.`);
        } else if (pending.kind === "remove") {
            await signedFetch(keys, "POST", `/device/tables/${tk}/club/discount/remove`, { pin });
            setOk("Descuento quitado. Si era un cupón, vuelve a estar disponible para el cliente.");
        } else {
            await signedFetch(keys, "POST", `/device/tables/${tk}/club/unlink`, { pin });
            setOk("Cliente desvinculado de la mesa.");
        }
        setPending(null);
        setError(null);
        onChanged();
        await load();
    };

    const card = state?.card ?? null;
    const discount = state?.discount ?? null;
    // Antes del primer cobro se puede aplicar; después, solo quitar (y desde caja)
    const canApply = !discount && paidCents === 0 && pendingCents === 0;
    const canRemove = !!discount && pendingCents === 0 && (paidCents === 0 || desk);
    const pendingTitle = pending?.kind === "coupon" ? `Aplicar cupón · ${couponBenefit(pending.coupon, currency)}`
        : pending?.kind === "points" ? `Canjear puntos · −${m(card?.points?.usableCents ?? 0)}`
            : pending?.kind === "remove" ? "Quitar el descuento" : "Desvincular cliente";

    return (
        <Sheet title={`${config.name ?? "Club"} · Mesa ${tableLabel}`} onClose={onClose}>
            <div className="lc-club">
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {ok && <p className="lc-tp-ok" role="status">{ok}</p>}
                {!state && !error && <p className="lc-meta">Cargando…</p>}

                {state && !state.linked && (
                    <div className="lc-club-link">
                        <p className="lc-tp-label">Pedile al cliente el QR del club en su cuenta</p>
                        {camera
                            ? <Scanner onScan={onScan} paused={busy} onUnavailable={(msg) => { setCamera(false); setError(msg); }} />
                            : <button type="button" className="lc-line" onClick={() => { setError(null); setCamera(true); }}>Usar la cámara</button>}
                        <form className="lc-club-code" onSubmit={(e) => { e.preventDefault(); submitCode(); }}>
                            <label className="lc-tp-label" htmlFor="lc-club-code">O escribí el código que aparece debajo del QR</label>
                            <div className="lc-club-code-row">
                                <input id="lc-club-code" className="lc-club-input" value={code} maxLength={9} autoComplete="off" autoCapitalize="characters" spellCheck={false}
                                    inputMode="text" placeholder="K7QM-2XPA" onChange={(e) => setCode(e.target.value.toUpperCase().replace(/[^0-9A-Z-]/g, ""))} />
                                <button type="submit" className="lc-line lc-line--main" disabled={busy || code.replace(/-/g, "").length < 8}>Vincular</button>
                            </div>
                        </form>
                        {discount && <p className="lc-meta">La cuenta tiene un descuento: {discount.label} (−{m(discount.amountCents)}).</p>}
                    </div>
                )}

                {state?.linked && !card && <p className="lc-notice">El cliente ya no está en el club. Desvinculalo para seguir.</p>}

                {state?.linked && card && (
                    <>
                        <header className="lc-club-head">
                            <p className="lc-club-name">{card.name}</p>
                            <p className="lc-meta">Vinculado por {state.linkedBy || "—"}{state.linkedAt ? ` a las ${hhmm(state.linkedAt)}` : ""}</p>
                        </header>

                        {card.stamps && (
                            <section className="lc-club-block" aria-label="Sellos">
                                <p className="lc-tp-label">Visitas · {card.stamps.count} de {card.stamps.target}</p>
                                <ol className="lc-club-stamps" aria-hidden="true">
                                    {Array.from({ length: card.stamps.target }, (_, i) => <li key={i} className={i < card.stamps!.count ? "lc-club-stamp lc-club-stamp--on" : "lc-club-stamp"} />)}
                                </ol>
                                <p className="lc-meta">
                                    {card.stamps.stampedToday
                                        ? "Hoy ya sumó su visita (una por día)."
                                        : `La visita se suma sola al cerrar la mesa pagada${card.stamps.minSpendCents ? `, con un consumo de al menos ${m(card.stamps.minSpendCents)}` : ""}.`}
                                </p>
                            </section>
                        )}

                        {card.points && (
                            <section className="lc-club-block" aria-label="Puntos">
                                <p className="lc-tp-label">Puntos · {card.points.balance} <span className="lc-meta">(valen {m(card.points.valueCents)})</span></p>
                                {canApply && card.points.usableCents > 0 && (
                                    <button type="button" className="lc-line" onClick={() => setPending({ kind: "points" })}>
                                        Usar {card.points.usablePoints} puntos · −{m(card.points.usableCents)}
                                    </button>
                                )}
                                {canApply && card.points.usableCents === 0 && (
                                    <p className="lc-meta">{card.points.balance < card.points.minRedeemPoints ? `Canjea desde ${card.points.minRedeemPoints} puntos.` : "Sin consumo para canjear todavía."}</p>
                                )}
                            </section>
                        )}

                        <section className="lc-club-block" aria-label="Cupones">
                            <p className="lc-tp-label">Cupones</p>
                            {!card.coupons.length && <p className="lc-meta">No tiene cupones disponibles.</p>}
                            <ul className="lc-club-coupons">
                                {card.coupons.map((c) => (
                                    <li key={c.id} className="lc-club-coupon">
                                        <div>
                                            <p className="lc-club-benefit">{couponBenefit(c, currency)}</p>
                                            <p className="lc-meta">
                                                {COUPON_SOURCES[c.source]}
                                                {c.minSpendCents ? ` · consumo mínimo ${m(c.minSpendCents)}` : ""}
                                                {c.expiresAt ? ` · vence ${new Date(c.expiresAt).toLocaleDateString("es-ES")}` : ""}
                                                {c.status === "reserved" ? " · aplicado en esta cuenta" : ""}
                                            </p>
                                        </div>
                                        {c.status === "active" && canApply && (
                                            <button type="button" className="lc-line lc-line--main" onClick={() => setPending({ kind: "coupon", coupon: c })}>Aplicar</button>
                                        )}
                                    </li>
                                ))}
                            </ul>
                            {!canApply && !discount && paidCents > 0 && <p className="lc-meta">Los descuentos se aplican antes del primer cobro.</p>}
                        </section>
                    </>
                )}

                {discount && (
                    <section className="lc-club-discount" aria-label="Descuento aplicado">
                        <p><span className="lc-tp-label">{discount.label}</span> <strong>−{m(discount.amountCents)}</strong></p>
                        <p className="lc-meta">Un solo descuento por cuenta: no se acumula con otros cupones, puntos ni rebajas de precio.</p>
                        {canRemove && <button type="button" className="lc-line lc-line--danger" onClick={() => setPending({ kind: "remove" })}>Quitar descuento</button>}
                        {!canRemove && paidCents > 0 && !desk && <p className="lc-meta">Ya hay algo cobrado: lo quita Caja o el dueño.</p>}
                    </section>
                )}

                {state?.linked && !discount && (
                    <button type="button" className="lc-tp-act lc-club-unlink" onClick={() => setPending({ kind: "unlink" })}>Desvincular cliente</button>
                )}
            </div>
            {pending && <PinModal title={pendingTitle} confirmLabel="Confirmar" onConfirm={confirm} onClose={() => setPending(null)} />}
        </Sheet>
    );
}

// ── Lector de QR con la cámara ────────────────────────────────────────────────
// BarcodeDetector donde existe (Chrome en Android); en iPhone (Safari no lo
// trae) se usa jsQR, que corre en el teléfono. Solo acepta QR del club.
type Detector = { detect: (src: CanvasImageSource) => Promise<{ rawValue: string }[]> };
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

function Scanner({ onScan, paused, onUnavailable }: { onScan: (value: string) => void; paused: boolean; onUnavailable: (msg: string) => void }) {
    const video = useRef<HTMLVideoElement>(null);
    const canvas = useRef<HTMLCanvasElement | null>(null);
    const last = useRef<{ value: string; at: number } | null>(null);
    const pausedRef = useRef(paused);
    pausedRef.current = paused;
    // Callbacks en refs: la cámara se abre una sola vez aunque el padre se vuelva a dibujar
    const scanRef = useRef(onScan);
    scanRef.current = onScan;
    const unavailableRef = useRef(onUnavailable);
    unavailableRef.current = onUnavailable;
    const [ready, setReady] = useState(false);

    useEffect(() => {
        let stream: MediaStream | null = null;
        let timer = 0;
        let alive = true;
        const start = async () => {
            if (!navigator.mediaDevices?.getUserMedia) {
                unavailableRef.current("Este navegador no da acceso a la cámara (hace falta https). Escribí el código.");
                return;
            }
            try {
                stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" }, audio: false });
            } catch (e) {
                const name = e instanceof Error ? e.name : "";
                unavailableRef.current(name === "NotAllowedError"
                    ? "No hay permiso para la cámara. Habilitalo en los ajustes del navegador o escribí el código."
                    : "No se pudo abrir la cámara. Escribí el código.");
                return;
            }
            if (!alive || !video.current) { stream.getTracks().forEach((t) => t.stop()); return; }
            video.current.srcObject = stream;
            await video.current.play().catch(() => undefined);
            setReady(true);

            const Ctor = (window as unknown as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
            const native = Ctor ? new Ctor({ formats: ["qr_code"] }) : null;
            const jsQR = native ? null : (await import("jsqr")).default;

            const tick = async () => {
                if (!alive) return;
                const v = video.current;
                if (v && v.readyState >= 2 && !pausedRef.current) {
                    let value: string | null = null;
                    try {
                        if (native) {
                            value = (await native.detect(v))[0]?.rawValue ?? null;
                        } else if (jsQR) {
                            const w = 480, h = Math.round((v.videoHeight / Math.max(1, v.videoWidth)) * 480) || 360;
                            const c = canvas.current ?? (canvas.current = document.createElement("canvas"));
                            c.width = w; c.height = h;
                            const ctx = c.getContext("2d", { willReadFrequently: true });
                            if (ctx) {
                                ctx.drawImage(v, 0, 0, w, h);
                                value = jsQR(ctx.getImageData(0, 0, w, h).data, w, h, { inversionAttempts: "dontInvert" })?.data ?? null;
                            }
                        }
                    } catch { value = null; }
                    // Solo QR del club, y el mismo no se manda dos veces seguidas
                    if (value && value.startsWith(QR_PREFIX) && value.length < 80) {
                        const now = Date.now();
                        if (!last.current || last.current.value !== value || now - last.current.at > 4000) {
                            last.current = { value, at: now };
                            scanRef.current(value);
                        }
                    }
                }
                timer = window.setTimeout(tick, 250);
            };
            tick();
        };
        start();
        return () => {
            alive = false;
            window.clearTimeout(timer);
            stream?.getTracks().forEach((t) => t.stop());
        };
    }, []);

    return (
        <div className="lc-club-cam">
            <video ref={video} className="lc-club-video" playsInline muted aria-label="Cámara para leer el QR del cliente" />
            <span className="lc-club-frame" aria-hidden="true" />
            <p className="lc-meta" role="status">{ready ? (paused ? "Verificando…" : "Apuntá al QR del cliente") : "Abriendo la cámara…"}</p>
        </div>
    );
}