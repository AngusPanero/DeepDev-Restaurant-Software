import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import "./online.css";
import { cartFromOrder, loadCart, saveCart, type PublicOrder } from "./Online";

// ─────────────────────────────────────────────────────────────────────────────
// Historial de pedidos online del cliente (pestaña "Pedidos" de /dashboard).
// Cada pedido con su detalle y lo pagado. "Repetir pedido" pregunta al servidor
// qué sigue disponible (en la carta y sin agotar) antes de cargar el carrito.
// Solo lee: el back devuelve únicamente los pedidos del uid del token.
// ─────────────────────────────────────────────────────────────────────────────
const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const money = (c: number, cur: string) => new Intl.NumberFormat("es-AR", { style: "currency", currency: cur || "ARS" }).format(c / 100);
const when = (iso: string) => new Intl.DateTimeFormat("es-AR", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const STATUS: Record<PublicOrder["status"], string> = {
    payment: "Pago sin terminar", pending: "Esperando confirmación", accepted: "Confirmado", ready: "Listo", completed: "Entregado",
    rejected: "Rechazado · no se cobró", expired: "Sin respuesta · no se cobró", cancelled: "Cancelado", review: "Pago en revisión · no se cobró",
};
interface Quote { problems: { index: number; indexes?: number[]; code: string; name: string }[] }

async function post<T>(path: string, body: unknown): Promise<T> {
    const r = await fetch(`${API}${path}`, { method: "POST", credentials: "include", cache: "no-store", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: AbortSignal.timeout(20000) });
    const d = await r.json().catch(() => ({}));
    if (!r.ok) throw Object.assign(new Error("api"), { status: r.status, code: d?.code });
    return d as T;
}

export function OnlineHistory() {
    const navigate = useNavigate();
    const [orders, setOrders] = useState<PublicOrder[] | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState<string | null>(null);
    const [msg, setMsg] = useState<{ id: string; text: string } | null>(null);
    const pendingCart = loadCart();

    const load = useCallback(async () => {
        try {
            const r = await fetch(`${API}/online/me/orders`, { credentials: "include", cache: "no-store", signal: AbortSignal.timeout(20000) });
            if (r.status === 404) { setOrders([]); return; }
            if (!r.ok) throw new Error(String(r.status));
            const d = await r.json();
            setOrders(Array.isArray(d.orders) ? d.orders : []);
            setError(null);
        } catch { setError("No pudimos cargar tus pedidos. Probá de nuevo en un momento."); }
    }, []);
    useEffect(() => { load(); }, [load]);

    // Repetir: arma el carrito, lo presupuesta y saca lo que ya no está (avisando qué)
    const repeat = async (o: PublicOrder) => {
        if (!o.branch) return;
        setBusy(o.id); setMsg(null);
        try {
            const cart = cartFromOrder(o);
            if (!cart.lines.length) throw Object.assign(new Error("empty"), { code: "EMPTY" });
            const q = await post<Quote>("/online/quote", { branchId: o.branch.id, channel: o.channel, cart: cart.lines.map(({ itemId, qty, note, options, set }) => ({ itemId, qty, note, options, ...(set ? { set } : {}) })) });
            const bad = new Set(q.problems.flatMap((p) => p.indexes ?? [p.index]));
            const badSets = new Set(cart.lines.filter((_, i) => bad.has(i)).map((l) => l.set?.instanceKey).filter(Boolean));
            const kept = cart.lines.filter((l, i) => !bad.has(i) && !(l.set && badSets.has(l.set.instanceKey)));
            const missing = [...new Set(cart.lines.filter((_, i) => bad.has(i)).map((l) => l.name).filter(Boolean))];
            if (!kept.length) { setMsg({ id: o.id, text: "Nada de este pedido está disponible ahora mismo." }); return; }
            saveCart({ ...cart, lines: kept });
            if (missing.length) sessionStorage.setItem("dd_online_repeat_note", `No está disponible ahora: ${missing.join(", ")}.`);
            navigate("/onlineOrders");
        } catch (e) {
            const code = (e as { code?: string }).code;
            setMsg({ id: o.id, text: code === "NOT_FOUND" ? "Ese local ya no toma pedidos online." : code === "ONLINE_UNAVAILABLE" ? "Los pedidos online no están disponibles ahora." : code === "EMPTY" ? "Este pedido no se puede repetir." : "No pudimos comprobar la carta. Probá de nuevo." });
        } finally { setBusy(null); }
    };

    return (
        <div className="on-hist">
            {pendingCart.lines.length > 0 && (
                <p className="on-ok">Tenés un pedido sin terminar ({pendingCart.lines.length} {pendingCart.lines.length === 1 ? "producto" : "productos"}). <a className="on-accent" href="/onlineOrders">Seguir con el pedido</a></p>
            )}
            {error && <p className="on-notice" role="alert">{error}</p>}
            {!orders && !error && <p className="on-meta">Cargando…</p>}
            {orders && !orders.length && <p className="on-meta">Todavía no hiciste pedidos online. <a className="on-accent" href="/onlineOrders">Hacer un pedido</a></p>}
            {orders && orders.length > 0 && (
                <ul className="on-hist-list">
                    {orders.map((o) => {
                        const shown = new Set<string>();
                        return (
                            <li key={o.id} className="on-hist-row">
                                <details>
                                    <summary className="on-hist-sum">
                                        <span className="on-hist-code">#{o.code}</span>
                                        <span className="on-hist-main">
                                            <span className="on-hist-name">{o.branch?.name ?? "Pedido"} · {o.channel === "delivery" ? "Envío" : "Retiro"}</span>
                                            <span className="on-hist-st">{when(o.createdAt)} · {STATUS[o.status]}</span>
                                        </span>
                                        <span className="on-hist-amount">{["rejected", "expired", "cancelled", "review"].includes(o.status) ? <span className="on-hist-st">No cobrado</span> : money(o.totalCents, o.currency)}</span>
                                    </summary>
                                    <div className="on-hist-body">
                                        <ul className="on-cart">
                                            {o.lines.map((l, i) => {
                                                if (l.kind === "item" && l.set) return null;
                                                if (l.set) shown.add(l.set.instanceKey);
                                                const parts = l.kind === "set" && l.set ? o.lines.filter((x) => x.kind === "item" && x.set?.instanceKey === l.set!.instanceKey).map((x) => x.name) : [];
                                                return (
                                                    <li key={i} className="on-cart-line">
                                                        <div className="on-cart-main">
                                                            <p className="on-cart-name">{l.qty}× {l.name}</p>
                                                            {(parts.length > 0 || l.options.length > 0 || l.note) && <p className="on-cart-sub">{[parts.join(" + "), l.options.join(" · "), l.note && `“${l.note}”`].filter(Boolean).join(" · ")}</p>}
                                                        </div>
                                                        <div className="on-cart-side"><span className="on-cart-price">{money(l.unitCents * l.qty, o.currency)}</span></div>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                        <dl className="on-sum">
                                            {o.deliveryFeeCents > 0 && <div><dt>Envío</dt><dd>{money(o.deliveryFeeCents, o.currency)}</dd></div>}
                                            {o.discountCents > 0 && <div><dt>{o.discountLabel ?? "Descuento"}</dt><dd>−{money(o.discountCents, o.currency)}</dd></div>}
                                            <div className="on-sum-total"><dt>{o.charged ? "Pagado" : "No cobrado"}</dt><dd>{money(o.charged ? o.totalCents : 0, o.currency)}</dd></div>
                                        </dl>
                                        {o.reason && <p className="on-meta">Motivo: {o.reason.text || (o.reason.unavailable.length ? `no había ${o.reason.unavailable.map((u) => u.name).join(", ")}` : "el restaurante no pudo aceptarlo")}.</p>}
                                        <div className="on-row-acts">
                                            <button type="button" className="on-line on-line--main" disabled={busy === o.id} onClick={() => repeat(o)}><span>{busy === o.id ? "Comprobando la carta…" : "Repetir pedido"}</span><svg className="on-arrow" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.4" aria-hidden="true"><path d="M4 12h16M14 6l6 6-6 6" /></svg></button>
                                        </div>
                                        {msg?.id === o.id && <p className="on-notice" role="status">{msg.text}</p>}
                                    </div>
                                </details>
                            </li>
                        );
                    })}
                </ul>
            )}
        </div>
    );
}