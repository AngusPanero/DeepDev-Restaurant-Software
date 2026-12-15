import { useCallback, useEffect, useMemo, useRef, useState, type ButtonHTMLAttributes, type ChangeEvent, type CSSProperties, type ReactNode } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import "maplibre-gl/dist/maplibre-gl.css"; // estilos del mapa en vivo del reparto
import "./online.css";
import { UseTheme } from "../contexts/ThemeContext";
import { UseSession } from "../contexts/SessionContext";
import RegisterMinimal from "../navbar/RegisterMinimal";
import { loadStripe, type Appearance, type Stripe } from "@stripe/stripe-js";
import { Elements, PaymentElement, useElements, useStripe } from "@stripe/react-stripe-js";

// ─────────────────────────────────────────────────────────────────────────────
// Pedidos online del restaurante (/onlineOrders) y estado del pedido (/onlineOrders/estado).
//
//   1. Local y forma de entrega (retiro o envío), con el horario de cada uno.
//   2. Carta: platos, variantes con su foto, alérgenos, agotados y menús.
//   3. Carrito (queda en este navegador: si te registras a mitad, no se pierde).
//   4. Pago con Stripe: la tarjeta se AUTORIZA y se cobra recién cuando el
//      restaurante confirma. Si lo rechaza o no responde a tiempo, no se cobra.
//   5. Estado: confirmado / rechazado (con el motivo) y volver a pedir sin lo
//      que faltaba.
//
// Seguridad: esto es solo la interfaz. Precios, disponibilidad, horario,
// descuentos y estado los decide el servidor; acá solo viajan ids y cantidades.
// El link del estado lleva el token en el fragmento (#): no llega a ningún
// servidor ni queda en logs o en el Referer.
// ─────────────────────────────────────────────────────────────────────────────

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");
const TURNSTILE_SITE_KEY = String(import.meta.env.VITE_TURNSTILE_SITE_KEY || "");
// Clave PÚBLICA de Stripe (pk_…): la secreta vive solo en el back
const STRIPE_PK = String(import.meta.env.VITE_STRIPE_PUBLIC_KEY || "");
let stripePromise: Promise<Stripe | null> | null = null;
// Si js.stripe.com no carga (bloqueador, CSP o red), queda en null y el formulario lo explica
const getStripe = () => (stripePromise ??= /^pk_(test|live)_/.test(STRIPE_PK) ? loadStripe(STRIPE_PK).catch((e) => { console.error("Stripe.js no cargó:", e?.message); return null; }) : Promise.resolve(null));
const LANGS = ["es", "en", "de", "it", "fr"];

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
type I18n = Record<string, string | undefined>;
type Channel = "retiro" | "delivery";
export type OrderingState =
    | { open: true; until: string; lastOrderAt: string }
    | { open: false; reason: "disabled" | "paused" | "closed"; until?: string; note?: string; next?: { date: string; time: string; today: boolean; tomorrow: boolean } | null };
interface ClubSummary { name: string; points: { earnPerUnit: number; pointValueCents: number; minRedeemPoints: number } | null; stamps: { target: number } | null }
interface BranchInfo {
    id: string; name: string; address: string; timezone: string; languages: string[];
    retiro: OrderingState; delivery: OrderingState; deliveryFeeCents: number; minOrderCents: number; readyMin: number;
    deliveryZone: { radiusKm: number; allowUnverified: boolean } | null; // envío solo dentro de un radio
}
interface Config { restaurant: string; currency: string; stripe: boolean; club: ClubSummary | null; branches: BranchInfo[] }
interface Option { key: string; names: I18n; priceDeltaCents: number; imageUrl: string | null }
interface Group { key: string; names: I18n; min: number; max: number; options: Option[] }
interface Item {
    id: string; categoryId: string; names: I18n; descriptions: I18n; priceCents: number; course: string;
    allergens: string[]; diet: { vegetarian?: boolean; vegan?: boolean; glutenFree?: boolean };
    imageUrl: string | null; images: string[]; soldOut: boolean; modifierGroups: Group[];
}
interface SetStep { key: string; names: I18n; min: number; max: number; itemIds: string[] }
interface MenuSet { id: string; names: I18n; descriptions: I18n; priceCents: number; steps: SetStep[] }
interface Menu { currency: string; languages: string[]; categories: { id: string; names: I18n }[]; items: Item[]; sets: MenuSet[] }
interface Problem { index: number; indexes?: number[]; code: string; itemId?: string; name: string }
interface Coupon { id: string; label: string; code: string; expiresAt: string | null; amountCents: number; problem: string | null; minSpendCents: number; itemName: string }
type Club =
    | { status: "guest" | "not_member"; summary: ClubSummary }
    | { status: "member"; summary: ClubSummary; points: number; pointsDiscount: { amountCents: number; points: number } | null; coupons: Coupon[] };
interface Quote {
    problems: Problem[]; subtotalCents: number; deliveryFeeCents: number; totalCents: number; minOrderCents: number;
    ordering: OrderingState; busy: boolean; maxCents: number; club: Club | null;
    delivery: ZoneCheck | null;
}
// Lo que responde el servidor sobre la zona de envío (él calcula la distancia)
interface ZoneCheck { radiusKm: number; allowUnverified: boolean; distanceKm: number | null; verified: boolean; allowed: boolean; reason: "LOCATION_REQUIRED" | "OUT_OF_RANGE" | "LOCATION_INACCURATE" | null }
type GeoLoc = { lat: number; lng: number; accuracy: number };
type GeoState = { status: "idle" | "asking" | "denied" | "unavailable" | "timeout" | "unsupported" } | { status: "ok"; loc: GeoLoc };
export interface PublicOrder {
    id: string; code: string; status: "payment" | "pending" | "accepted" | "ready" | "completed" | "rejected" | "expired" | "cancelled" | "review";
    channel: Channel; createdAt: string; currency: string;
    branch: { id: string; name: string; address: string } | null; customerName: string;
    delivery: { street: string; floor: string; city: string } | null;
    lines: { itemId: string; name: string; qty: number; unitCents: number; kind: "item" | "set"; options: string[]; note: string; set: { instanceKey: string; setName: string; stepName: string } | null }[];
    cart: CartLine[];
    subtotalCents: number; deliveryFeeCents: number; discountCents: number; totalCents: number; discountLabel: string | null;
    charged: boolean; released: boolean; acceptBy: string | null; readyAt: string | null;
    reason: { code: string; text: string; unavailable: { itemId: string; name: string }[] } | null;
    // Reparto (solo envíos de restaurantes con repartidores). El PIN solo lo ve el cliente.
    tracking?: Tracking | null;
}
interface Tracking {
    status: "preparing" | "on_route" | "absent" | "returned" | "pickup" | "delivered" | "failed" | "cancelled";
    pin: string | null; pinUsed: boolean; driverName: string | null; driverKm: number | null; driverAt: string | null;
    pickedUpAt: string | null; absentAt: string | null; deliveredAt: string | null;
    place: "hand" | "reception" | "door" | "other" | "local" | null; receiverName: string; hasPhoto: boolean; localPhone: string;
    // Fotos del reparto (entrega, visita sin nadie, incidencias): se borran a los 15 días
    photos?: { kind: "delivery" | "visit" | "evidence" | "absent" | "incident"; id: string | null; label: string; at: string; expiresAt: string }[];
    // Mapa en vivo (si el dueño lo activó): el repartidor solo si este pedido es su próxima entrega
    map: { next: boolean; driver: { lat: number; lng: number; at: string } | null; dest: { lat: number; lng: number } | null } | null;
}

// ── Carrito en este navegador ─────────────────────────────────────────────────
// Solo ids, cantidades y claves (lo mismo que se manda al back). El nombre y el
// precio se guardan para mostrarlo rápido; el total que vale es el del servidor.
export interface CartLine {
    itemId: string; qty: number; note: string;
    options: { groupKey: string; optionKeys: string[] }[];
    set: { setId: string; instanceKey: string; stepKey: string } | null;
}
interface StoredLine extends CartLine { uid: string; name: string; detail: string; unitCents: number }
export interface StoredCart { v: 1; branchId: string | null; channel: Channel; lines: StoredLine[]; orderId: string | null; savedAt: number }
export const CART_KEY = "dd_online_cart_v1";
const LAST_KEY = "dd_online_last_v1";
const CART_TTL = 7 * 864e5;
const emptyCart = (): StoredCart => ({ v: 1, branchId: null, channel: "retiro", lines: [], orderId: null, savedAt: Date.now() });
const ID = /^[a-f0-9]{24}$/;
const KEY_RE = /^[a-z0-9-]{1,24}$/;
const INST_RE = /^[a-z0-9-]{6,36}$/i;
// Lo que se lee del navegador se valida igual que lo que viene de afuera
function cleanLine(l: unknown): StoredLine | null {
    const x = l as Partial<StoredLine>;
    if (!x || typeof x !== "object" || typeof x.itemId !== "string" || !ID.test(x.itemId)) return null;
    const qty = Number(x.qty);
    if (!Number.isInteger(qty) || qty < 1 || qty > 20) return null;
    const options = Array.isArray(x.options) ? x.options.filter((o) => o && KEY_RE.test(String(o.groupKey)) && Array.isArray(o.optionKeys) && o.optionKeys.every((k) => KEY_RE.test(String(k)))).slice(0, 20) : [];
    const set = x.set && ID.test(String(x.set.setId)) && INST_RE.test(String(x.set.instanceKey)) && KEY_RE.test(String(x.set.stepKey)) ? { setId: x.set.setId, instanceKey: x.set.instanceKey, stepKey: x.set.stepKey } : null;
    return {
        uid: typeof x.uid === "string" ? x.uid.slice(0, 40) : uid(), itemId: x.itemId, qty, options, set,
        note: typeof x.note === "string" ? x.note.replace(/[\u0000-\u001f\u007f]/g, " ").slice(0, 200) : "",
        name: typeof x.name === "string" ? x.name.slice(0, 80) : "", detail: typeof x.detail === "string" ? x.detail.slice(0, 200) : "",
        unitCents: Number.isInteger(x.unitCents) ? Number(x.unitCents) : 0,
    };
}
export function loadCart(): StoredCart {
    try {
        const raw = JSON.parse(localStorage.getItem(CART_KEY) || "null") as Partial<StoredCart> | null;
        if (!raw || raw.v !== 1 || Date.now() - Number(raw.savedAt || 0) > CART_TTL) return emptyCart();
        return {
            v: 1, branchId: typeof raw.branchId === "string" && ID.test(raw.branchId) ? raw.branchId : null,
            channel: raw.channel === "delivery" ? "delivery" : "retiro",
            lines: (Array.isArray(raw.lines) ? raw.lines : []).map(cleanLine).filter((l): l is StoredLine => !!l).slice(0, 40),
            orderId: typeof raw.orderId === "string" && ID.test(raw.orderId) ? raw.orderId : null, savedAt: Number(raw.savedAt) || Date.now(),
        };
    } catch { return emptyCart(); }
}
export function saveCart(c: StoredCart) { try { localStorage.setItem(CART_KEY, JSON.stringify({ ...c, savedAt: Date.now() })); } catch { /* sin storage */ } }
export function clearCart() { try { localStorage.removeItem(CART_KEY); } catch { /* sin storage */ } }
// "Repetir pedido" / "volver a pedir": arma un carrito nuevo desde las líneas de un pedido
export function cartFromOrder(order: PublicOrder, without: string[] = []): StoredCart {
    const skip = new Set(without);
    const dropSets = new Set(order.cart.filter((l) => l.set && skip.has(l.itemId)).map((l) => l.set!.instanceKey));
    const named = new Map(order.lines.filter((l) => l.kind === "item").map((l) => [l.itemId, l.name]));
    const lines = order.cart
        .filter((l) => !skip.has(l.itemId) && !(l.set && dropSets.has(l.set.instanceKey)))
        .map((l) => cleanLine({ ...l, uid: uid(), name: named.get(l.itemId) ?? "", detail: "", unitCents: 0 }))
        .filter((l): l is StoredLine => !!l);
    return { v: 1, branchId: order.branch?.id ?? null, channel: order.channel, lines, orderId: null, savedAt: Date.now() };
}
const uid = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 10)}`);

// ── Utilidades ────────────────────────────────────────────────────────────────
const nameIn = (t: I18n | undefined, langs: string[]) => [...langs, ...LANGS].map((l) => t?.[l]).find(Boolean) ?? "";
const money = (cents: number, currency: string) => new Intl.NumberFormat("es-ES", { style: "currency", currency: currency || "EUR" }).format(cents / 100);
const ALLERGENS: Record<string, string> = {
    gluten: "Gluten", crustaceos: "Crustáceos", huevo: "Huevo", pescado: "Pescado", cacahuetes: "Cacahuetes", soja: "Soja", lacteos: "Lácteos",
    frutos_cascara: "Frutos de cáscara", apio: "Apio", mostaza: "Mostaza", sesamo: "Sésamo", sulfitos: "Sulfitos", altramuces: "Altramuces", moluscos: "Moluscos",
};
const dietText = (d: Item["diet"]) => [d?.vegan ? "Vegano" : d?.vegetarian ? "Vegetariano" : "", d?.glutenFree ? "Sin gluten" : ""].filter(Boolean).join(" · ");
const timeOf = (iso: string | null, tz?: string) => (iso ? new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", timeZone: tz }).format(new Date(iso)) : "");
const dateOf = (ymd: string) => new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(`${ymd}T12:00:00Z`));

export function stateText(s: OrderingState): string {
    if (s.open) return `Abierto · último pedido a las ${s.lastOrderAt}`;
    if (s.reason === "disabled") return "No disponible en este local";
    if (s.reason === "paused") return `En pausa un momento (cocina completa) · vuelve a las ${timeOf(s.until ?? null)}`;
    if (!s.next) return "Cerrado";
    return `Cerrado · abre ${s.next.today ? "hoy" : s.next.tomorrow ? "mañana" : `el ${dateOf(s.next.date)}`} a las ${s.next.time}`;
}

// Errores del back → texto para el cliente (nunca el detalle interno)
const ERRORS: Record<string, string> = {
    ONLINE_UNAVAILABLE: "Este restaurante no tiene pedidos online por ahora.",
    NOT_FOUND: "No encontramos lo que buscabas. Recarga la página.",
    VALIDATION_ERROR: "Revisa los datos del pedido.",
    TOO_MANY_REQUESTS: "Demasiados intentos seguidos. Espera un momento y vuelve a probar.",
    CAPTCHA_FAILED: "No pudimos comprobar que no eres un robot. Vuelve a intentarlo.",
    ORDERING_CLOSED: "El local no está tomando pedidos en este momento.",
    ORDERING_BUSY: "La cocina está completa en este momento. Prueba en unos minutos.",
    MIN_ORDER: "No llegas al pedido mínimo.",
    TOO_MANY_ORDERS: "Tienes varios pedidos sin terminar. Espera a que el restaurante responda o prueba más tarde.",
    CLUB_REQUIRED: "Para usar puntos o cupones tienes que entrar con tu cuenta de socio.",
    POINTS_BELOW_MIN: "Todavía no tienes puntos suficientes para canjear.",
    POINTS_CHANGED: "Tus puntos cambiaron. Vuelve a elegir el descuento.",
    COUPON_NOT_ACTIVE: "Ese cupón ya no está disponible.",
    MIN_SPEND: "Ese cupón pide un gasto mínimo mayor.",
    ITEM_NOT_IN_ORDER: "Para ese cupón tienes que tener el producto de regalo en el pedido.",
    DISCOUNT_ZERO: "Ese descuento no aplica a este pedido.",
    ORDER_TOO_LARGE: "El pedido supera el máximo para pagar online. Llama al restaurante.",
    OUT_OF_RANGE: "Estás fuera de la zona de envío de este local. Puedes recogerlo en el local.",
    LOCATION_REQUIRED: "Para el envío necesitamos comprobar tu ubicación.",
    LOCATION_INACCURATE: "Tu ubicación es poco precisa. Activa el GPS (ubicación precisa) y vuelve a comprobarla.",
    AMOUNT_TOO_SMALL: "El importe es demasiado bajo para pagar con tarjeta.",
    STRIPE_DISABLED: "El pago online no está disponible ahora mismo.",
    STRIPE_ERROR: "El servicio de pago no respondió. No se te cobró nada; vuelve a intentarlo.",
    DUPLICATE_OPERATION: "Ese pedido ya se envió. Revisa tu email.",
    CART_PROBLEMS: "Algunos productos ya no se pueden pedir. Revisa tu pedido.",
};
const PROBLEM_TEXT: Record<string, string> = {
    ITEM_UNAVAILABLE: "Ya no está en la carta", ITEM_SOLD_OUT: "Agotado por hoy", INVALID_OPTIONS: "Revisa las opciones",
    INVALID_SET: "El menú está incompleto", SET_UNAVAILABLE: "Este menú no se ofrece ahora",
};
class ApiError extends Error {
    status: number; code: string; data: Record<string, unknown>;
    constructor(status: number, data: Record<string, unknown>) { super(String(data.code || status)); this.status = status; this.code = String(data.code || ""); this.data = data; }
}
async function api<T>(method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const res = await fetch(`${API}${path}`, {
        method, credentials: "include", cache: "no-store",
        headers: body === undefined ? undefined : { "Content-Type": "application/json" },
        body: body === undefined ? undefined : JSON.stringify(body), signal: AbortSignal.timeout(20000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    if (!res.ok) throw new ApiError(res.status, data);
    return data as T;
}
const errText = (e: unknown) => {
    if (e instanceof ApiError) return ERRORS[e.code] ?? (e.status >= 500 ? "El servidor no respondió. Prueba de nuevo." : "No se pudo completar.");
    return "Sin conexión. Revisa tu internet y vuelve a probar.";
};

// ── Turnstile (anti-bot): mismo widget que el registro ────────────────────────
type TurnstileApi = { render: (el: HTMLElement, o: Record<string, unknown>) => string; reset: (id: string) => void; remove: (id: string) => void };
const ts = () => (window as unknown as { turnstile?: TurnstileApi }).turnstile;
let tsLoader: Promise<TurnstileApi> | null = null;
function loadTurnstile(): Promise<TurnstileApi> {
    const t = ts();
    if (t) return Promise.resolve(t);
    if (tsLoader) return tsLoader;
    tsLoader = new Promise((resolve, reject) => {
        const s = document.createElement("script");
        s.src = "https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit";
        s.async = true; s.defer = true;
        s.onload = () => { const x = ts(); if (x) resolve(x); else reject(new Error("turnstile")); };
        s.onerror = () => { tsLoader = null; reject(new Error("turnstile")); };
        document.head.appendChild(s);
    });
    return tsLoader;
}
function Captcha({ onToken, theme, resetKey }: { onToken: (t: string) => void; theme: string; resetKey: number }) {
    const box = useRef<HTMLDivElement>(null);
    const wid = useRef<string | null>(null);
    const [err, setErr] = useState("");
    useEffect(() => {
        if (!TURNSTILE_SITE_KEY) return;
        let alive = true;
        loadTurnstile().then((t) => {
            if (!alive || !box.current || wid.current) return;
            wid.current = t.render(box.current, {
                sitekey: TURNSTILE_SITE_KEY, action: "online_checkout", theme: theme === "light" ? "light" : "dark", language: "es", size: "flexible",
                appearance: "interaction-only", callback: (tk: string) => { onToken(tk); setErr(""); },
                "expired-callback": () => onToken(""), "error-callback": () => { onToken(""); setErr("No pudimos verificar el navegador. Recarga la página."); },
            });
        }).catch(() => alive && setErr("No se pudo cargar la verificación anti-robots. Revisa tu conexión o el bloqueador de anuncios."));
        return () => { alive = false; const t = ts(); if (wid.current && t) t.remove(wid.current); wid.current = null; };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => { const t = ts(); if (resetKey && wid.current && t) { onToken(""); t.reset(wid.current); } }, [resetKey]); // eslint-disable-line react-hooks/exhaustive-deps
    return <div className="on-captcha"><div ref={box} />{err && <p className="on-notice" role="alert">{err}</p>}</div>;
}

// ── Ubicación para la zona de envío (sin APIs: la da el navegador) ────────────
// Se pide solo al tocar "Comprobar mi ubicación", se guarda en memoria (no en el
// navegador) y viaja únicamente con un pedido de envío. El servidor calcula la
// distancia y decide; acá solo se muestra.
function readLocation(): Promise<GeoState> {
    if (!window.isSecureContext || !("geolocation" in navigator)) return Promise.resolve({ status: "unsupported" });
    return new Promise((resolve) => {
        navigator.geolocation.getCurrentPosition(
            (p) => resolve({ status: "ok", loc: { lat: p.coords.latitude, lng: p.coords.longitude, accuracy: Math.min(100000, Math.max(0, Math.round(p.coords.accuracy || 0))) } }),
            (e) => resolve({ status: e.code === 1 ? "denied" : e.code === 3 ? "timeout" : "unavailable" }),
            { enableHighAccuracy: true, timeout: 15000, maximumAge: 120000 },
        );
    });
}
const km = (n: number) => `${n.toLocaleString("es-ES", { maximumFractionDigits: 1 })} km`;
function zoneText(z: ZoneCheck | null, geo: GeoState): { ok: boolean; text: string } | null {
    if (geo.status === "asking") return { ok: false, text: "Comprobando tu ubicación…" };
    if (geo.status === "denied") return { ok: false, text: "No diste permiso de ubicación. Puedes activarlo en los ajustes del navegador (el candado junto a la dirección) y volver a comprobar." };
    if (geo.status === "unsupported") return { ok: false, text: "Este navegador no permite comprobar la ubicación (o la página no es segura)." };
    if (geo.status === "timeout" || geo.status === "unavailable") return { ok: false, text: "No pudimos obtener tu ubicación. Activa la ubicación del móvil y vuelve a intentarlo." };
    if (!z) return null;
    if (z.reason === "OUT_OF_RANGE") return { ok: false, text: `Estás a ${km(z.distanceKm ?? 0)} y el envío llega hasta ${km(z.radiusKm)}. Puedes recogerlo en el local.` };
    if (z.reason === "LOCATION_INACCURATE") return { ok: false, text: "Tu ubicación es poco precisa (sin GPS). Activa la ubicación precisa y vuelve a comprobar." };
    if (z.reason === "LOCATION_REQUIRED") return { ok: false, text: `El envío llega hasta ${km(z.radiusKm)} del local. Comprueba tu ubicación para poder pedirlo.` };
    return { ok: true, text: `Estás a ${km(z.distanceKm ?? 0)}: llegamos (envío hasta ${km(z.radiusKm)}).` };
}

// ── Piezas chicas ─────────────────────────────────────────────────────────────
function Line({ children, main, danger, ...rest }: { children: ReactNode; main?: boolean; danger?: boolean } & ButtonHTMLAttributes<HTMLButtonElement>) {
    return <button type="button" {...rest} className={`on-line ${main ? "on-line--main" : ""} ${danger ? "on-line--danger" : ""} ${rest.className ?? ""}`}>{children}</button>;
}
function Stepper({ value, onChange, min = 1, max = 20, label }: { value: number; onChange: (n: number) => void; min?: number; max?: number; label: string }) {
    return (
        <div className="on-step" role="group" aria-label={label}>
            <button type="button" aria-label="Uno menos" disabled={value <= min} onClick={() => onChange(Math.max(min, value - 1))}>−</button>
            <output aria-live="polite">{value}</output>
            <button type="button" aria-label="Uno más" disabled={value >= max} onClick={() => onChange(Math.min(max, value + 1))}>+</button>
        </div>
    );
}
// Hoja inferior (mobile) / panel lateral (escritorio). Escape cierra, foco adentro.
function Sheet({ title, onClose, children, foot, wide }: { title: string; onClose: () => void; children: ReactNode; foot?: ReactNode; wide?: boolean }) {
    const ref = useRef<HTMLDivElement>(null);
    const close = useRef(onClose);
    close.current = onClose;
    // Una sola vez al abrir (si dependiera de onClose, cada render robaría el foco del campo)
    useEffect(() => {
        const prev = document.activeElement as HTMLElement | null;
        ref.current?.focus();
        const k = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".on-register")) close.current(); };
        window.addEventListener("keydown", k);
        const ov = document.body.style.overflow;
        document.body.style.overflow = "hidden";
        return () => { window.removeEventListener("keydown", k); document.body.style.overflow = ov; prev?.focus?.(); };
    }, []);
    return (
        <Layer>
        <div className="on-sheet-wrap" role="presentation" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose(); }}>
            <div ref={ref} className={`on-sheet ${wide ? "on-sheet--wide" : ""}`} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}>
                <header className="on-sheet-head">
                    <h2 className="on-sheet-title">{title}</h2>
                    <Line onClick={onClose}>Cerrar</Line>
                </header>
                <div className="on-sheet-body">{children}</div>
                {foot && <footer className="on-sheet-foot">{foot}</footer>}
            </div>
        </div>
        </Layer>
    );
}
// "Túnel" a <body>: la hoja y el registro quedan por encima de la navbar y de todo
// el sitio (fuera de cualquier z-index de la página). Lleva el tema y las variables.
function Layer({ children }: { children: ReactNode }) {
    const { theme } = UseTheme();
    return createPortal(<div className={`on-layer theme-${theme}`}>{children}</div>, document.body);
}

// ═════════════════════════════════════════════════════════════════════════════
//  Plato: fotos, variantes (con su foto), nota y cantidad
// ═════════════════════════════════════════════════════════════════════════════
function ItemSheet({ item, langs, currency, onAdd, onClose }: {
    item: Item; langs: string[]; currency: string; onAdd: (l: Omit<StoredLine, "uid">) => void; onClose: () => void;
}) {
    const [chosen, setChosen] = useState<Record<string, string[]>>(() =>
        Object.fromEntries(item.modifierGroups.map((g) => [g.key, g.min === 1 && g.max === 1 && g.options[0] ? [g.options[0].key] : []])));
    const [qty, setQty] = useState(1);
    const [note, setNote] = useState("");
    const [photo, setPhoto] = useState(0);
    const [tried, setTried] = useState(false);
    // La foto de la última variante elegida manda (si tiene)
    const variantPhoto = useMemo(() => {
        for (const g of [...item.modifierGroups].reverse()) for (const k of chosen[g.key] ?? []) { const o = g.options.find((x) => x.key === k); if (o?.imageUrl) return o.imageUrl; }
        return null;
    }, [chosen, item.modifierGroups]);
    const gallery = item.images.length ? item.images : item.imageUrl ? [item.imageUrl] : [];
    const shown = variantPhoto ?? gallery[photo] ?? null;
    const unit = item.priceCents + item.modifierGroups.reduce((s, g) => s + (chosen[g.key] ?? []).reduce((a, k) => a + (g.options.find((o) => o.key === k)?.priceDeltaCents ?? 0), 0), 0);
    const missing = item.modifierGroups.filter((g) => (chosen[g.key]?.length ?? 0) < g.min);
    const toggle = (g: Group, k: string) => setChosen((c) => {
        const cur = c[g.key] ?? [];
        if (g.max === 1) return { ...c, [g.key]: cur[0] === k && g.min === 0 ? [] : [k] };
        if (cur.includes(k)) return { ...c, [g.key]: cur.filter((x) => x !== k) };
        if (cur.length >= g.max) return c;
        return { ...c, [g.key]: [...cur, k] };
    });
    const add = () => {
        setTried(true);
        if (missing.length || item.soldOut) return;
        const detail = item.modifierGroups.flatMap((g) => (chosen[g.key] ?? []).map((k) => nameIn(g.options.find((o) => o.key === k)?.names, langs))).filter(Boolean).join(" · ");
        onAdd({
            itemId: item.id, qty, note: note.trim(), set: null, name: nameIn(item.names, langs), detail, unitCents: unit,
            options: item.modifierGroups.filter((g) => (chosen[g.key] ?? []).length).map((g) => ({ groupKey: g.key, optionKeys: chosen[g.key] })),
        });
    };
    const groupHint = (g: Group) => (g.min === g.max ? (g.min === 1 ? "Elige una" : `Elige ${g.min}`) : g.min > 0 ? `Elige de ${g.min} a ${g.max}` : g.max === 1 ? "Opcional" : `Opcional · hasta ${g.max}`);
    return (
        <Sheet title={nameIn(item.names, langs)} onClose={onClose} wide foot={
            <div className="on-add">
                <Stepper value={qty} onChange={setQty} label="Cantidad" />
                <Line main onClick={add} disabled={item.soldOut}>{item.soldOut ? "Agotado por hoy" : `Agregar · ${money(unit * qty, currency)}`}</Line>
            </div>
        }>
            {shown && (
                <figure className="on-photo">
                    <img src={shown} alt={nameIn(item.names, langs)} loading="eager" decoding="async" />
                    {!variantPhoto && gallery.length > 1 && (
                        <div className="on-photo-dots" role="tablist" aria-label="Fotos">
                            {gallery.map((_, i) => <button key={i} type="button" role="tab" aria-selected={i === photo} aria-label={`Foto ${i + 1}`} className={i === photo ? "on" : ""} onClick={() => setPhoto(i)} />)}
                        </div>
                    )}
                </figure>
            )}
            {nameIn(item.descriptions, langs) && <p className="on-text">{nameIn(item.descriptions, langs)}</p>}
            {(item.allergens.length > 0 || dietText(item.diet)) && (
                <p className="on-meta">
                    {dietText(item.diet) && <span className="on-accent">{dietText(item.diet)}</span>}
                    {dietText(item.diet) && item.allergens.length > 0 && " · "}
                    {item.allergens.length > 0 && <>Contiene: {item.allergens.map((a) => ALLERGENS[a] ?? a).join(", ")}</>}
                </p>
            )}
            {item.modifierGroups.map((g) => (
                <fieldset key={g.key} className="on-group">
                    <legend><span>{nameIn(g.names, langs)}</span><span className={`on-group-hint ${tried && (chosen[g.key]?.length ?? 0) < g.min ? "on-danger" : ""}`}>{groupHint(g)}</span></legend>
                    {g.options.map((o) => {
                        const on = (chosen[g.key] ?? []).includes(o.key);
                        return (
                            <label key={o.key} className={`on-opt ${on ? "on-opt--on" : ""}`}>
                                <input type={g.max === 1 ? "radio" : "checkbox"} name={`opt-${g.key}`} checked={on} onChange={() => toggle(g, o.key)} />
                                <span className="on-opt-mark" aria-hidden="true" />
                                <span className="on-opt-name">{nameIn(o.names, langs)}</span>
                                {o.priceDeltaCents !== 0 && <span className="on-opt-price">{o.priceDeltaCents > 0 ? "+" : "−"}{money(Math.abs(o.priceDeltaCents), currency)}</span>}
                            </label>
                        );
                    })}
                </fieldset>
            ))}
            <label className="on-field"><span>Nota para la cocina (opcional)</span>
                <input value={note} maxLength={200} placeholder="Sin cebolla, bien hecho…" onChange={(e) => setNote(e.target.value)} />
            </label>
            {tried && missing.length > 0 && <p className="on-notice" role="alert">Elige: {missing.map((g) => nameIn(g.names, langs)).join(", ")}.</p>}
        </Sheet>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Menú con precio cerrado: un plato por paso (entre el mínimo y el máximo)
// ═════════════════════════════════════════════════════════════════════════════
function SetSheet({ set, items, langs, currency, onAdd, onClose }: {
    set: MenuSet; items: Map<string, Item>; langs: string[]; currency: string; onAdd: (lines: Omit<StoredLine, "uid">[]) => void; onClose: () => void;
}) {
    const [picked, setPicked] = useState<Record<string, string[]>>({});
    const [tried, setTried] = useState(false);
    const bad = set.steps.filter((s) => (picked[s.key]?.length ?? 0) < s.min);
    const toggle = (s: SetStep, id: string) => setPicked((p) => {
        const cur = p[s.key] ?? [];
        if (s.max === 1) return { ...p, [s.key]: cur[0] === id ? [] : [id] };
        if (cur.includes(id)) return { ...p, [s.key]: cur.filter((x) => x !== id) };
        return cur.length >= s.max ? p : { ...p, [s.key]: [...cur, id] };
    });
    const add = () => {
        setTried(true);
        if (bad.length) return;
        // Platos con opciones obligatorias no se pueden elegir sin opciones: se toma la primera
        const instanceKey = uid();
        onAdd(set.steps.flatMap((s) => (picked[s.key] ?? []).map((id) => {
            const it = items.get(id)!;
            const options = it.modifierGroups.filter((g) => g.min > 0).map((g) => ({ groupKey: g.key, optionKeys: g.options.slice(0, g.min).map((o) => o.key) }));
            return {
                itemId: id, qty: 1, note: "", options, set: { setId: set.id, instanceKey, stepKey: s.key },
                name: nameIn(it.names, langs), detail: `${nameIn(set.names, langs)} · ${nameIn(s.names, langs)}`, unitCents: 0,
            };
        })).map((l, i) => (i === 0 ? { ...l, unitCents: set.priceCents } : l)));
    };
    return (
        <Sheet title={nameIn(set.names, langs)} onClose={onClose} wide foot={<div className="on-add"><span className="on-total">{money(set.priceCents, currency)}</span><Line main onClick={add}>Agregar el menú</Line></div>}>
            {nameIn(set.descriptions, langs) && <p className="on-text">{nameIn(set.descriptions, langs)}</p>}
            {set.steps.map((s, i) => (
                <fieldset key={s.key} className="on-group">
                    <legend><span><span className="on-accent">{String(i + 1).padStart(2, "0")}</span> {nameIn(s.names, langs)}</span>
                        <span className={`on-group-hint ${tried && (picked[s.key]?.length ?? 0) < s.min ? "on-danger" : ""}`}>{s.min === s.max ? `Elige ${s.min}` : `De ${s.min} a ${s.max}`}</span></legend>
                    {s.itemIds.map((id) => items.get(id)).filter((x): x is Item => !!x).map((it) => {
                        const on = (picked[s.key] ?? []).includes(it.id);
                        return (
                            <label key={it.id} className={`on-opt ${on ? "on-opt--on" : ""} ${it.soldOut ? "on-opt--off" : ""}`}>
                                <input type={s.max === 1 ? "radio" : "checkbox"} name={`set-${s.key}`} checked={on} disabled={it.soldOut} onChange={() => toggle(s, it.id)} />
                                <span className="on-opt-mark" aria-hidden="true" />
                                <span className="on-opt-name">{nameIn(it.names, langs)}</span>
                                {it.soldOut && <span className="on-opt-price">Agotado</span>}
                            </label>
                        );
                    })}
                </fieldset>
            ))}
            {tried && bad.length > 0 && <p className="on-notice" role="alert">Falta elegir: {bad.map((s) => nameIn(s.names, langs)).join(", ")}.</p>}
        </Sheet>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Página /onlineOrders
// ═════════════════════════════════════════════════════════════════════════════
type Stage = "menu" | "cart" | "checkout";
export default function Online() {
    const { theme } = UseTheme();
    const { user } = UseSession();
    const [config, setConfig] = useState<Config | null>(null);
    const [fatal, setFatal] = useState<string | null>(null);
    const [cart, setCartState] = useState<StoredCart>(loadCart);
    const [menu, setMenu] = useState<Menu | null>(null);
    const [menuError, setMenuError] = useState<string | null>(null);
    const [item, setItem] = useState<Item | null>(null);
    const [set, setSet] = useState<MenuSet | null>(null);
    const [stage, setStage] = useState<Stage>("menu");
    const [quote, setQuote] = useState<Quote | null>(null);
    const [quoteErr, setQuoteErr] = useState<string | null>(null);
    const [added, setAdded] = useState<string | null>(null);
    const [activeCat, setActiveCat] = useState<string>("");
    const cancelled = useMemo(() => new URLSearchParams(window.location.search).get("pago") === "cancelado", []);
    // Aviso de "Repetir pedido" (lo que ya no estaba disponible)
    const [repeatNote] = useState(() => { try { const v = sessionStorage.getItem("dd_online_repeat_note"); sessionStorage.removeItem("dd_online_repeat_note"); return v ? v.slice(0, 300) : null; } catch { return null; } });

    const setCart = useCallback((f: (c: StoredCart) => StoredCart) => setCartState((c) => { const n = f(c); saveCart(n); return n; }), []);
    // Zona de envío: ubicación del móvil (en memoria) y la respuesta del servidor
    const [geo, setGeo] = useState<GeoState>({ status: "idle" });
    const [zone, setZone] = useState<ZoneCheck | null>(null);
    const [geoAsk, setGeoAsk] = useState(false);
    const locate = useCallback(async () => { setGeo({ status: "asking" }); setGeo(await readLocation()); }, []);

    // Config (locales y horarios), y se refresca cada minuto (abre / cierra / pausa)
    const loadConfig = useCallback(async () => {
        try { setConfig(await api<Config>("GET", "/online/config")); setFatal(null); }
        catch (e) { setFatal(errText(e)); }
    }, []);
    useEffect(() => { loadConfig(); const t = window.setInterval(loadConfig, 60_000); return () => window.clearInterval(t); }, [loadConfig]);

    // Un solo local: se elige solo
    useEffect(() => {
        if (!config) return;
        const ok = config.branches.some((b) => b.id === cart.branchId);
        if (!ok) setCart((c) => ({ ...c, branchId: config.branches.length === 1 ? config.branches[0].id : null, lines: config.branches.length === 1 && c.branchId === null ? c.lines : [] }));
    }, [config]); // eslint-disable-line react-hooks/exhaustive-deps

    const branch = config?.branches.find((b) => b.id === cart.branchId) ?? null;
    const zoneCfg = cart.channel === "delivery" ? branch?.deliveryZone ?? null : null;
    const location = zoneCfg && geo.status === "ok" ? geo.loc : undefined;
    // El servidor dice si llegamos (cada vez que cambia el local o la ubicación)
    useEffect(() => {
        if (!zoneCfg || !branch) { setZone(null); return; }
        let alive = true;
        api<{ delivery: ZoneCheck | null }>("POST", "/online/zone", { branchId: branch.id, ...(location ? { location } : {}) })
            .then((r) => alive && setZone(r.delivery)).catch(() => alive && setZone(null));
        return () => { alive = false; };
    }, [branch?.id, !!zoneCfg, location?.lat, location?.lng, location?.accuracy]); // eslint-disable-line react-hooks/exhaustive-deps
    const langs = branch?.languages?.length ? branch.languages : ["es"];
    const currency = menu?.currency ?? config?.currency ?? "EUR";

    useEffect(() => {
        if (!branch) { setMenu(null); return; }
        let alive = true;
        setMenuError(null);
        api<Menu>("GET", `/online/menu/${branch.id}`).then((m) => { if (alive) { setMenu(m); setActiveCat(m.categories[0]?.id ?? ""); } }).catch((e) => alive && setMenuError(errText(e)));
        return () => { alive = false; };
    }, [branch?.id]); // eslint-disable-line react-hooks/exhaustive-deps

    // Presupuesto del servidor (con el carrito abierto): precios, problemas, mínimo y club
    const payload = useMemo(() => cart.lines.map(({ itemId, qty, note, options, set }) => ({ itemId, qty, note, options, ...(set ? { set } : {}) })), [cart.lines]);
    const quoteKey = JSON.stringify([cart.branchId, cart.channel, payload, !!user, location ?? null]);
    useEffect(() => {
        if (stage === "menu" || !branch || !payload.length) { if (!payload.length) setQuote(null); return; }
        let alive = true;
        const t = window.setTimeout(() => {
            api<Quote>("POST", "/online/quote", { branchId: branch.id, channel: cart.channel, cart: payload, ...(location ? { location } : {}) })
                .then((q) => { if (alive) { setQuote(q); setQuoteErr(null); } })
                .catch((e) => alive && setQuoteErr(errText(e)));
        }, 250);
        return () => { alive = false; window.clearTimeout(t); };
    }, [quoteKey, stage]); // eslint-disable-line react-hooks/exhaustive-deps

    const itemsById = useMemo(() => new Map((menu?.items ?? []).map((i) => [i.id, i])), [menu]);
    const count = cart.lines.reduce((s, l) => s + (l.set ? 0 : l.qty), 0) + new Set(cart.lines.filter((l) => l.set).map((l) => l.set!.instanceKey)).size;
    const localTotal = cart.lines.reduce((s, l) => s + l.unitCents * l.qty, 0);

    const addLines = (ls: Omit<StoredLine, "uid">[]) => {
        setCart((c) => {
            const lines = [...c.lines];
            for (const l of ls) {
                // Mismo plato con las mismas opciones y nota: suma cantidad
                const same = !l.set && lines.find((x) => !x.set && x.itemId === l.itemId && x.note === l.note && JSON.stringify(x.options) === JSON.stringify(l.options));
                if (same) same.qty = Math.min(20, same.qty + l.qty);
                else lines.push({ ...l, uid: uid() });
            }
            return { ...c, lines: lines.slice(0, 40), orderId: null };
        });
        setItem(null); setSet(null);
        setAdded(ls.length > 1 ? "Menú agregado" : `${ls[0]?.name ?? "Producto"} agregado`);
        window.setTimeout(() => setAdded(null), 2200);
    };
    const changeQty = (uidv: string, qty: number) => setCart((c) => ({ ...c, lines: c.lines.map((l) => (l.uid === uidv ? { ...l, qty } : l)) }));
    const removeLine = (l: StoredLine) => setCart((c) => ({ ...c, lines: c.lines.filter((x) => (l.set ? x.set?.instanceKey !== l.set.instanceKey : x.uid !== l.uid)) }));
    const removeIndexes = (idx: number[]) => setCart((c) => {
        const drop = new Set(idx.map((i) => c.lines[i]).filter(Boolean).flatMap((l) => (l.set ? c.lines.filter((x) => x.set?.instanceKey === l.set!.instanceKey).map((x) => x.uid) : [l.uid])));
        return { ...c, lines: c.lines.filter((l) => !drop.has(l.uid)) };
    });
    const pickBranch = (id: string) => setCart((c) => (c.branchId === id ? c : { ...c, branchId: id, lines: [], orderId: null }));

    // Scroll de la carta: resalta la categoría visible
    const sections = useRef<Map<string, HTMLElement>>(new Map());
    useEffect(() => {
        if (!menu) return;
        const io = new IntersectionObserver((entries) => {
            const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
            if (vis) setActiveCat(vis.target.id.replace("on-cat-", ""));
        }, { rootMargin: "-140px 0px -60% 0px" });
        sections.current.forEach((el) => io.observe(el));
        return () => io.disconnect();
    }, [menu]);

    if (fatal && !config) return <main className={`on-root theme-${theme}`}><p className="on-kicker"><span>—</span> Pedidos online</p><h1 className="on-title">No disponible</h1><p className="on-text">{fatal}</p><Line onClick={loadConfig}>Reintentar</Line></main>;
    if (!config) return <main className={`on-root theme-${theme}`}><p className="on-meta">Cargando…</p></main>;
    if (!config.branches.length) return <main className={`on-root theme-${theme}`}><h1 className="on-title">{config.restaurant}</h1><p className="on-text">Ahora mismo no hay locales tomando pedidos online.</p></main>;

    const st = branch ? branch[cart.channel] : null;
    const catsWithItems = (menu?.categories ?? []).filter((c) => menu?.items.some((i) => i.categoryId === c.id));

    return (
        <main className={`on-root theme-${theme}`}>
            <header className="on-head">
                <p className="on-kicker"><span>01</span> / Pedir online</p>
                <h1 className="on-title">{config.restaurant}</h1>
                {cancelled && <p className="on-notice" role="status">El pago se canceló. No se te cobró nada: tu pedido sigue aquí.</p>}
                {repeatNote && <p className="on-notice" role="status">{repeatNote} El resto de tu pedido ya está cargado.</p>}
            </header>

            {/* ── Local ── */}
            {config.branches.length > 1 && (
                <section className="on-block" aria-labelledby="on-branch-t">
                    <h2 id="on-branch-t" className="on-label"><span className="on-accent">01</span> Local</h2>
                    <div className="on-rows" role="radiogroup" aria-label="Local">
                        {config.branches.map((b) => (
                            <button key={b.id} type="button" role="radio" aria-checked={b.id === cart.branchId} className={`on-row ${b.id === cart.branchId ? "on-row--on" : ""}`} onClick={() => pickBranch(b.id)}>
                                <span className="on-row-name">{b.name}</span>
                                <span className="on-row-sub">{b.address}</span>
                                <span className={`on-row-st ${b.retiro.open || b.delivery.open ? "on-accent" : ""}`}>{b.retiro.open || b.delivery.open ? "Tomando pedidos" : stateText(b.retiro)}</span>
                            </button>
                        ))}
                    </div>
                    {cart.lines.length > 0 && <p className="on-meta">Cambiar de local vacía el pedido (cada local tiene su carta).</p>}
                </section>
            )}

            {branch && (
                <>
                    {/* ── Entrega ── */}
                    <section className="on-block" aria-labelledby="on-ch-t">
                        <h2 id="on-ch-t" className="on-label"><span className="on-accent">{config.branches.length > 1 ? "02" : "01"}</span> Entrega</h2>
                        <div className="on-rows on-rows--2" role="radiogroup" aria-label="Forma de entrega">
                            {(["retiro", "delivery"] as Channel[]).map((ch) => {
                                const s = branch[ch];
                                if (s.open === false && s.reason === "disabled") return null;
                                return (
                                    <button key={ch} type="button" role="radio" aria-checked={cart.channel === ch} className={`on-row ${cart.channel === ch ? "on-row--on" : ""}`} onClick={() => { setCart((c) => ({ ...c, channel: ch })); if (ch === "delivery" && branch.deliveryZone && geo.status !== "ok") setGeoAsk(true); }}>
                                        <span className="on-row-name">{ch === "retiro" ? "Recoger en el local" : "Envío a domicilio"}</span>
                                        <span className="on-row-sub">{ch === "retiro" ? `Listo en unos ${branch.readyMin} min` : branch.deliveryFeeCents ? `Envío ${money(branch.deliveryFeeCents, currency)}` : "Envío sin coste"}{branch.minOrderCents ? ` · mínimo ${money(branch.minOrderCents, currency)}` : ""}</span>
                                        <span className={`on-row-st ${s.open ? "on-accent" : ""}`}>{stateText(s)}</span>
                                    </button>
                                );
                            })}
                        </div>
                        {st && !st.open && <p className="on-meta">Puedes armar tu pedido ahora y pagarlo cuando abra.</p>}
                        {zoneCfg && (() => {
                            const zt = zoneText(zone, geo);
                            return (
                                <div className="on-zone" role="status" aria-live="polite">
                                    {zt && <p className={zt.ok ? "on-ok" : "on-notice on-notice--soft"}>{zt.text}</p>}
                                    {zone?.allowUnverified && !zone.verified && zone.reason !== "OUT_OF_RANGE" && (
                                        <p className="on-meta">Si no estás en la dirección de entrega, puedes pedir igual: el restaurante revisa la dirección antes de aceptar (y no se cobra si no llega).</p>
                                    )}
                                    <div className="on-row-acts">
                                        <Line onClick={locate} disabled={geo.status === "asking"}>{geo.status === "ok" ? "Volver a comprobar" : "Comprobar mi ubicación"}</Line>
                                        {zone?.reason === "OUT_OF_RANGE" && <Line main onClick={() => setCart((c) => ({ ...c, channel: "retiro" }))}>Recoger en el local</Line>}
                                        {/* El dueño permite pedir sin ubicación: quien no está en la dirección de entrega la descarta y la caja revisa */}
                                        {zone?.allowUnverified && geo.status === "ok" && !zone.verified && <Line onClick={() => setGeo({ status: "idle" })}>No estoy en la dirección de entrega</Line>}
                                    </div>
                                </div>
                            );
                        })()}
                    </section>

                    {/* ── Carta ── */}
                    <section className="on-block on-menu" aria-label="Carta">
                        {menuError && <p className="on-notice" role="alert">{menuError}</p>}
                        {!menu && !menuError && <p className="on-meta">Cargando la carta…</p>}
                        {menu && (
                            <>
                                <nav className="on-cats" aria-label="Categorías">
                                    {menu.sets.length > 0 && <a href="#on-cat-menus" className={activeCat === "menus" ? "on" : ""}>Menús</a>}
                                    {catsWithItems.map((c) => <a key={c.id} href={`#on-cat-${c.id}`} className={activeCat === c.id ? "on" : ""}>{nameIn(c.names, langs)}</a>)}
                                </nav>
                                {menu.sets.length > 0 && (
                                    <section id="on-cat-menus" ref={(el) => { if (el) sections.current.set("menus", el); }} className="on-cat">
                                        <h2 className="on-cat-title">Menús</h2>
                                        <ul className="on-items">
                                            {menu.sets.map((s) => (
                                                <li key={s.id}>
                                                    <button type="button" className="on-item" onClick={() => setSet(s)}>
                                                        <span className="on-item-main">
                                                            <span className="on-item-name">{nameIn(s.names, langs)}</span>
                                                            <span className="on-item-desc">{nameIn(s.descriptions, langs) || s.steps.map((x) => nameIn(x.names, langs)).join(" + ")}</span>
                                                            <span className="on-item-price">{money(s.priceCents, currency)}</span>
                                                        </span>
                                                    </button>
                                                </li>
                                            ))}
                                        </ul>
                                    </section>
                                )}
                                {catsWithItems.map((c) => (
                                    <section key={c.id} id={`on-cat-${c.id}`} ref={(el) => { if (el) sections.current.set(c.id, el); }} className="on-cat">
                                        <h2 className="on-cat-title">{nameIn(c.names, langs)}</h2>
                                        <ul className="on-items">
                                            {menu.items.filter((i) => i.categoryId === c.id).map((i) => {
                                                const inCart = cart.lines.filter((l) => !l.set && l.itemId === i.id).reduce((s, l) => s + l.qty, 0);
                                                const thumb = i.images[0] ?? i.imageUrl;
                                                return (
                                                    <li key={i.id}>
                                                        <button type="button" className={`on-item ${i.soldOut ? "on-item--off" : ""}`} onClick={() => setItem(i)} aria-label={`${nameIn(i.names, langs)}, ${money(i.priceCents, currency)}${i.soldOut ? ", agotado" : ""}`}>
                                                            <span className="on-item-main">
                                                                <span className="on-item-name">{inCart > 0 && <span className="on-accent">{inCart}× </span>}{nameIn(i.names, langs)}</span>
                                                                {nameIn(i.descriptions, langs) && <span className="on-item-desc">{nameIn(i.descriptions, langs)}</span>}
                                                                <span className="on-item-price">{i.modifierGroups.some((g) => g.options.some((o) => o.priceDeltaCents > 0)) ? "Desde " : ""}{money(i.priceCents, currency)}{i.soldOut && <span className="on-item-off"> · Agotado por hoy</span>}</span>
                                                                {(i.allergens.length > 0 || dietText(i.diet)) && <span className="on-item-al">{[dietText(i.diet), i.allergens.map((a) => ALLERGENS[a] ?? a).join(", ")].filter(Boolean).join(" · ")}</span>}
                                                            </span>
                                                            {thumb && <img className="on-item-img" src={thumb} alt="" loading="lazy" decoding="async" />}
                                                        </button>
                                                    </li>
                                                );
                                            })}
                                        </ul>
                                    </section>
                                ))}
                            </>
                        )}
                    </section>
                </>
            )}

            {/* ── Barra del carrito ── */}
            {cart.lines.length > 0 && stage === "menu" && (
                <div className="on-bar">
                    <p className="on-bar-sum"><span>{count} {count === 1 ? "producto" : "productos"}</span><b>{money(localTotal, currency)}</b></p>
                    <Line main onClick={() => setStage("cart")}>Ver pedido</Line>
                </div>
            )}
            <p className="on-toast" role="status" aria-live="polite" style={{ "--on": added ? 1 : 0 } as CSSProperties}>{added ?? ""}</p>

            {geoAsk && zoneCfg && (
                <Sheet title="¿Llegamos hasta ti?" onClose={() => setGeoAsk(false)} foot={
                    <div className="on-row-acts">
                        <Line onClick={() => setGeoAsk(false)}>Ahora no</Line>
                        <Line main disabled={geo.status === "asking"} onClick={async () => { await locate(); }}>{geo.status === "asking" ? "Comprobando…" : "Usar mi ubicación"}</Line>
                    </div>
                }>
                    <p className="on-text">{branch?.name} hace envíos hasta <b>{km(zoneCfg.radiusKm)}</b> del local. Para comprobarlo, tu navegador te va a pedir permiso para usar tu ubicación.</p>
                    <p className="on-meta">Hazlo desde la dirección donde quieres recibir el pedido. Usamos la ubicación solo para calcular la distancia de este pedido; no se comparte con nadie más que con el restaurante.</p>
                    {(() => { const zt = zoneText(zone, geo); return zt && geo.status !== "idle" ? <p className={zt.ok ? "on-ok" : "on-notice on-notice--soft"} role="status">{zt.text}</p> : null; })()}
                    {geo.status === "ok" && zone?.allowed && <Line main onClick={() => setGeoAsk(false)}>Seguir con mi pedido</Line>}
                    {zone?.reason === "OUT_OF_RANGE" && <Line onClick={() => { setCart((c) => ({ ...c, channel: "retiro" })); setGeoAsk(false); }}>Cambiar a recoger en el local</Line>}
                </Sheet>
            )}
            {item && <ItemSheet item={item} langs={langs} currency={currency} onAdd={(l) => addLines([l])} onClose={() => setItem(null)} />}
            {set && <SetSheet set={set} items={itemsById} langs={langs} currency={currency} onAdd={addLines} onClose={() => setSet(null)} />}

            {stage === "cart" && branch && (
                <CartSheet cart={cart} branch={branch} currency={currency} quote={quote} quoteErr={quoteErr} onLocate={() => { setStage("menu"); setGeoAsk(true); }} onQty={changeQty} onRemove={removeLine} onRemoveIndexes={removeIndexes}
                    onClose={() => setStage("menu")} onNext={() => setStage("checkout")} />
            )}
            {stage === "checkout" && branch && (
                <CheckoutSheet cart={cart} setCart={setCart} branch={branch} currency={currency} quote={quote} payload={payload} user={user} theme={theme} config={config} location={location}
                    onBack={() => setStage("cart")} onClose={() => setStage("menu")} onProblems={() => setStage("cart")} onReloadConfig={loadConfig} />
            )}
        </main>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Carrito
// ═════════════════════════════════════════════════════════════════════════════
function CartSheet({ cart, branch, currency, quote, quoteErr, onLocate, onQty, onRemove, onRemoveIndexes, onClose, onNext }: {
    cart: StoredCart; branch: BranchInfo; currency: string; quote: Quote | null; quoteErr: string | null; onLocate: () => void;
    onQty: (uid: string, n: number) => void; onRemove: (l: StoredLine) => void; onRemoveIndexes: (i: number[]) => void; onClose: () => void; onNext: () => void;
}) {
    const probs = new Map<number, Problem>();
    for (const p of quote?.problems ?? []) for (const i of p.indexes ?? [p.index]) probs.set(i, p);
    const shownSets = new Set<string>();
    const st = branch[cart.channel];
    const belowMin = !!quote && quote.subtotalCents + quote.deliveryFeeCents < quote.minOrderCents;
    const tooBig = !!quote && quote.totalCents > quote.maxCents;
    const zoneBlocked = !!quote?.delivery && !quote.delivery.allowed;
    const canGo = !!quote && !quote.problems.length && !belowMin && !tooBig && quote.ordering.open && !quote.busy && !zoneBlocked && cart.lines.length > 0;
    // Por qué no se puede seguir (siempre a la vista, nunca un botón apagado sin explicación)
    const blocker = canGo ? null
        : !cart.lines.length ? "Agrega algo de la carta para continuar."
        : !quote ? (quoteErr ?? "Calculando el total…")
        : quote.problems.length ? "Quita los productos que ya no se pueden pedir para continuar."
        : !quote.ordering.open ? `${stateText(quote.ordering)}. Puedes dejar el pedido armado y pagarlo cuando abra.`
        : quote.busy ? "La cocina está completa en este momento. Prueba en unos minutos."
        : belowMin ? `El pedido mínimo es ${money(quote.minOrderCents, currency)}: te faltan ${money(quote.minOrderCents - quote.subtotalCents - quote.deliveryFeeCents, currency)}.`
        : tooBig ? `El máximo para pagar online es ${money(quote.maxCents, currency)}.`
        : zoneBlocked ? (zoneText(quote.delivery, { status: "idle" })?.text ?? "Comprueba tu ubicación para el envío.")
        : null;
    return (
        <Sheet title="Tu pedido" onClose={onClose} foot={
            <div className="on-foot">
                <dl className="on-sum">
                    <div><dt>Productos</dt><dd>{quote ? money(quote.subtotalCents, currency) : "…"}</dd></div>
                    {cart.channel === "delivery" && <div><dt>Envío</dt><dd>{quote ? (quote.deliveryFeeCents ? money(quote.deliveryFeeCents, currency) : "Sin coste") : "…"}</dd></div>}
                    <div className="on-sum-total"><dt>Total</dt><dd>{quote ? money(quote.totalCents, currency) : "…"}</dd></div>
                </dl>

                {blocker && <p className="on-meta" role="status">{blocker}</p>}
                {zoneBlocked && quote?.delivery?.reason !== "OUT_OF_RANGE" && <Line onClick={onLocate}>Comprobar mi ubicación</Line>}
                {quote?.delivery?.verified && <p className="on-meta">Envío: estás a {km(quote.delivery.distanceKm ?? 0)} del local.</p>}
                <Line main disabled={!canGo} onClick={onNext}>Continuar al pago</Line>
            </div>
        }>
            <p className="on-meta">{branch.name} · {cart.channel === "retiro" ? "Recoger en el local" : "Envío a domicilio"} · {stateText(st)}</p>
            {quoteErr && <p className="on-notice" role="alert">{quoteErr}</p>}
            {!cart.lines.length && <p className="on-text">Tu pedido está vacío.</p>}
            <ul className="on-cart">
                {cart.lines.map((l, i) => {
                    if (l.set && shownSets.has(l.set.instanceKey)) return null;
                    const p = probs.get(i);
                    if (l.set) {
                        shownSets.add(l.set.instanceKey);
                        const parts = cart.lines.filter((x) => x.set?.instanceKey === l.set!.instanceKey);
                        return (
                            <li key={l.uid} className={`on-cart-line ${p ? "on-cart-line--bad" : ""}`}>
                                <div className="on-cart-main">
                                    <p className="on-cart-name">{l.detail.split(" · ")[0] || "Menú"}</p>
                                    <p className="on-cart-sub">{parts.map((x) => x.name).join(" + ")}</p>
                                    {p && <p className="on-cart-bad">{PROBLEM_TEXT[p.code] ?? "No disponible"}</p>}
                                </div>
                                <div className="on-cart-side"><span className="on-cart-price">{money(l.unitCents, currency)}</span><Line danger onClick={() => onRemove(l)}>Quitar</Line></div>
                            </li>
                        );
                    }
                    return (
                        <li key={l.uid} className={`on-cart-line ${p ? "on-cart-line--bad" : ""}`}>
                            <div className="on-cart-main">
                                <p className="on-cart-name">{l.name || "Producto"}</p>
                                {(l.detail || l.note) && <p className="on-cart-sub">{[l.detail, l.note && `“${l.note}”`].filter(Boolean).join(" · ")}</p>}
                                {p && <p className="on-cart-bad">{PROBLEM_TEXT[p.code] ?? "No disponible"}</p>}
                            </div>
                            <div className="on-cart-side">
                                <span className="on-cart-price">{money(l.unitCents * l.qty, currency)}</span>
                                {p ? <Line danger onClick={() => onRemove(l)}>Quitar</Line> : <Stepper value={l.qty} onChange={(n) => onQty(l.uid, n)} label={`Cantidad de ${l.name}`} min={0} />}
                            </div>
                        </li>
                    );
                })}
            </ul>
            {quote && quote.problems.length > 0 && (
                <div className="on-row-acts">
                    <p className="on-meta">Algunos productos ya no se pueden pedir.</p>
                    <Line onClick={() => onRemoveIndexes(quote.problems.flatMap((p) => p.indexes ?? [p.index]))}>Quitar los no disponibles</Line>
                </div>
            )}
            <ZeroCleaner cart={cart} onRemove={onRemove} />
        </Sheet>
    );
}
// La cantidad en 0 saca la línea (el stepper deja bajar a 0)
function ZeroCleaner({ cart, onRemove }: { cart: StoredCart; onRemove: (l: StoredLine) => void }) {
    useEffect(() => { const z = cart.lines.find((l) => l.qty === 0); if (z) onRemove(z); }, [cart.lines, onRemove]);
    return null;
}

// ═════════════════════════════════════════════════════════════════════════════
//  Pago: datos, club, verificación y salto a Stripe
// ═════════════════════════════════════════════════════════════════════════════
const DATA_KEY = "dd_online_contact_v1";
interface Contact { name: string; email: string; phone: string; street: string; floor: string; city: string; postalCode: string; deliveryNotes: string }
const loadContact = (): Contact => {
    const empty = { name: "", email: "", phone: "", street: "", floor: "", city: "", postalCode: "", deliveryNotes: "" };
    try { const r = JSON.parse(localStorage.getItem(DATA_KEY) || "null"); return r && typeof r === "object" ? Object.fromEntries(Object.keys(empty).map((k) => [k, typeof r[k] === "string" ? String(r[k]).slice(0, 160) : ""])) as unknown as Contact : empty; } catch { return empty; }
};
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:"]{2,}$/;
const PHONE = /^\+?[0-9 ()-]{6,30}$/;

// Formulario de pago de Stripe (Payment Element) con el diseño DeepDev: campos
// con línea abajo, sin cajas, Geist. Los datos de la tarjeta van en un iframe de
// Stripe: nunca pasan por el front ni por el back.
function stripeAppearance(light: boolean): Appearance {
    const fg = light ? "10, 20, 33" : "231, 243, 247";
    const accent = light ? "#2F78E8" : "#4B92F4";
    return {
        theme: light ? "flat" : "night",
        variables: {
            colorPrimary: accent, colorBackground: light ? "#E7F3F7" : "#0A1421", colorText: light ? "#0A1421" : "#E7F3F7",
            colorTextSecondary: `rgba(${fg}, 0.66)`, colorDanger: "#F2795A", fontFamily: '"Geist", system-ui, sans-serif',
            fontSizeBase: "16px", borderRadius: "2px", spacingUnit: "4px",
        },
        rules: {
            ".Input": { backgroundColor: "transparent", border: "0", borderBottom: `1px solid rgba(${fg}, 0.24)`, borderRadius: "0", boxShadow: "none", padding: "10px 0" },
            ".Input:focus": { borderBottomColor: accent, boxShadow: "none" },
            ".Input--invalid": { borderBottomColor: "#F2795A", boxShadow: "none" },
            ".Label": { fontWeight: "500", fontSize: "13px", color: `rgba(${fg}, 0.66)` },
            ".Tab": { backgroundColor: "transparent", border: `1px solid rgba(${fg}, 0.14)`, borderRadius: "2px", boxShadow: "none" },
            ".Tab--selected": { borderColor: accent, boxShadow: `inset 0 -2px 0 ${accent}` },
            ".Block": { backgroundColor: "transparent", boxShadow: "none", border: `1px solid rgba(${fg}, 0.14)` },
        },
    };
}

type CheckoutProps = {
    cart: StoredCart; setCart: (f: (c: StoredCart) => StoredCart) => void; branch: BranchInfo; currency: string; quote: Quote | null;
    payload: unknown[]; user: unknown; theme: string; config: Config; location: GeoLoc | undefined; onBack: () => void; onClose: () => void; onProblems: () => void; onReloadConfig: () => void;
};
function CheckoutSheet(props: CheckoutProps) {
    // El importe acá solo sirve para que Stripe muestre los métodos posibles:
    // lo que se cobra es el PaymentIntent que crea el back con SU total.
    const options = useMemo(() => ({
        mode: "payment" as const, currency: props.currency.toLowerCase(), amount: Math.max(50, props.quote?.totalCents ?? 50),
        captureMethod: "manual" as const, locale: "es" as const,
        // Sin excludedPaymentMethodTypes: con esa opción Stripe no llega a armar el formulario en esta cuenta.
        // Link se apaga en el Dashboard (Payment methods → Link) y con wallets.link "never" en el PaymentElement.
        appearance: stripeAppearance(props.theme === "light"),
        fonts: [{ cssSrc: "https://fonts.googleapis.com/css2?family=Geist:wght@400;500&display=swap" }],
    }), [props.currency, props.theme]); // eslint-disable-line react-hooks/exhaustive-deps
    // Sin clave pública en el build (VITE_STRIPE_PUBLIC_KEY) o sin Stripe.js, Elements no dibuja nada:
    // se avisa en vez de quedar "cargando" para siempre
    const [stripeIssue, setStripeIssue] = useState<"" | "key" | "blocked">(/^pk_(test|live)_/.test(STRIPE_PK) ? "" : "key");
    useEffect(() => {
        if (stripeIssue === "key") { console.error("Falta VITE_STRIPE_PUBLIC_KEY (pk_test_… o pk_live_…) en el build del front"); return; }
        getStripe().then((s) => { if (!s) setStripeIssue("blocked"); });
    }, [stripeIssue]);
    return <Elements stripe={getStripe()} options={options}><CheckoutInner {...props} stripeIssue={stripeIssue} /></Elements>;
}

function CheckoutInner({ cart, setCart, branch, currency, quote, payload, user, theme, config, location, onBack, onClose, onProblems, onReloadConfig, stripeIssue }: CheckoutProps & { stripeIssue: "" | "key" | "blocked" }) {
    const stripe = useStripe();
    const elements = useElements();
    const [payReady, setPayReady] = useState(false);
    // Si a los 15 s Stripe no dibujó el formulario, se explica por qué puede ser
    const [slowPay, setSlowPay] = useState(false);
    useEffect(() => { if (payReady) return; const t = window.setTimeout(() => setSlowPay(true), 15000); return () => window.clearTimeout(t); }, [payReady]);
    const [payComplete, setPayComplete] = useState(false);
    const [c, setC] = useState<Contact>(() => { const x = loadContact(); const em = (user as { email?: string } | null)?.email; return em && !x.email ? { ...x, email: em } : x; });
    const [remember, setRemember] = useState(true);
    const [notes, setNotes] = useState("");
    const [terms, setTerms] = useState(false);
    const [discount, setDiscount] = useState<"none" | "points" | string>("none");
    const [token, setToken] = useState("");
    const [resetKey, setResetKey] = useState(0);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [tried, setTried] = useState(false);
    const [register, setRegister] = useState(false);
    const [registered, setRegistered] = useState(false);
    const opId = useRef<string>(uid());
    const club = quote?.club ?? null;
    const set = (k: keyof Contact) => (e: ChangeEvent<HTMLInputElement>) => setC((x) => ({ ...x, [k]: e.target.value }));

    const discountCents = club?.status === "member" ? (discount === "points" ? club.pointsDiscount?.amountCents ?? 0 : club.coupons.find((x) => x.id === discount && !x.problem)?.amountCents ?? 0) : 0;
    const total = quote ? Math.max(0, quote.totalCents - Math.min(discountCents, quote.subtotalCents)) : 0;
    const issues = {
        name: c.name.trim().length < 2, email: !EMAIL.test(c.email.trim()), phone: !PHONE.test(c.phone.trim()),
        street: cart.channel === "delivery" && c.street.trim().length < 3, city: cart.channel === "delivery" && c.city.trim().length < 2,
        terms: !terms, captcha: !!TURNSTILE_SITE_KEY && !token,
    };
    const bad = (k: keyof typeof issues) => tried && issues[k];
    // El monto del formulario sigue al total (con el descuento elegido)
    useEffect(() => { if (elements && total >= 50) elements.update({ amount: total }); }, [elements, total]);
    // Si cambia el pedido o el descuento, es otra operación (otro pago)
    const opKey = JSON.stringify([payload, cart.channel, discount]);
    const lastKey = useRef(opKey);
    if (lastKey.current !== opKey) { lastKey.current = opKey; opId.current = uid(); }

    const pay = async () => {
        setTried(true); setError(null);
        if (Object.values(issues).some(Boolean)) return setError(issues.captcha && !Object.entries(issues).some(([k, v]) => v && k !== "captcha") ? "Espera a que termine la verificación anti-robots." : "Revisa los datos marcados.");
        if (!quote) return;
        if (!stripe || !elements) return setError("El formulario de pago todavía se está cargando.");
        if (remember) { try { localStorage.setItem(DATA_KEY, JSON.stringify(c)); } catch { /* nada */ } } else { try { localStorage.removeItem(DATA_KEY); } catch { /* nada */ } }
        setBusy(true);
        // 1) Stripe valida la tarjeta en el navegador (número, fecha, CVC) antes de crear nada
        const sub = await elements.submit();
        if (sub.error) { setBusy(false); return setError(sub.error.message ?? "Revisa los datos de la tarjeta."); }
        // 2) El back crea el pedido y el pago por SU total
        let r: { orderId: string; token: string; clientSecret: string | null };
        try {
            r = await api<{ orderId: string; token: string; clientSecret: string | null }>("POST", "/online/checkout", {
                clientOpId: opId.current, branchId: branch.id, channel: cart.channel, cart: payload,
                ...(cart.channel === "delivery" && location ? { location } : {}),
                customer: { name: c.name.trim(), email: c.email.trim(), phone: c.phone.trim() },
                ...(cart.channel === "delivery" ? { delivery: { street: c.street.trim(), floor: c.floor.trim(), city: c.city.trim(), postalCode: c.postalCode.trim(), notes: c.deliveryNotes.trim() } } : {}),
                notes: notes.trim(),
                ...(club?.status === "member" && discount !== "none" ? { discount: discount === "points" ? { kind: "points" } : { kind: "coupon", couponId: discount } } : {}),
                acceptTerms: true, ...(token ? { turnstileToken: token } : {}),
            });
        } catch (e) {
            setBusy(false);
            setResetKey((k) => k + 1); // cada token de Turnstile sirve una vez
            opId.current = uid();
            if (e instanceof ApiError && e.code === "CART_PROBLEMS") { onProblems(); return; }
            if (e instanceof ApiError && (e.code === "ORDERING_CLOSED" || e.code === "ORDERING_BUSY")) onReloadConfig();
            return setError(e instanceof ApiError && e.code === "MIN_SPEND" ? `Ese cupón pide un gasto mínimo de ${money(Number(e.data.minSpendCents) || 0, currency)}.` : errText(e));
        }
        // El carrito queda guardado (con el id del pedido) hasta que el restaurante confirme
        setCart((x) => ({ ...x, orderId: r.orderId }));
        try { localStorage.setItem(LAST_KEY, JSON.stringify({ o: r.orderId, t: r.token, at: Date.now() })); } catch { /* nada */ }
        const statusHref = `/onlineOrders/estado#o=${encodeURIComponent(r.orderId)}&t=${encodeURIComponent(r.token)}`;
        if (!r.clientSecret) { window.location.assign(statusHref); return; } // ya estaba pagado (reintento)
        // 3) Se confirma el pago acá mismo (3-D Secure se abre encima si el banco lo pide).
        //    Los métodos que necesitan salir a otra página vuelven a /onlineOrders/estado.
        const { error, paymentIntent } = await stripe.confirmPayment({
            elements, clientSecret: r.clientSecret, redirect: "if_required",
            confirmParams: {
                return_url: `${window.location.origin}/onlineOrders/estado`,
                payment_method_data: { billing_details: { name: c.name.trim(), email: c.email.trim(), phone: c.phone.trim() } },
            },
        });
        if (error) {
            // Tarjeta rechazada, fondos, 3-D Secure cancelado…: el mismo pedido se puede reintentar (misma operación)
            setBusy(false);
            return setError(error.type === "card_error" || error.type === "validation_error" ? (error.message ?? "La tarjeta fue rechazada.") : "No se pudo completar el pago. No se te cobró nada; vuelve a intentarlo.");
        }
        if (paymentIntent && !["requires_capture", "processing", "succeeded"].includes(paymentIntent.status)) {
            setBusy(false);
            return setError("El pago no se completó. No se te cobró nada; vuelve a intentarlo.");
        }
        window.location.assign(statusHref);
    };

    const summary = club?.summary ?? config.club;
    const perks = summary ? [
        summary.points ? `ganas ${summary.points.earnPerUnit.toLocaleString("es-ES")} ${summary.points.earnPerUnit === 1 ? "punto" : "puntos"} por cada ${money(100, currency)} y los canjeas como descuento` : "",
        summary.stamps ? `cada ${summary.stamps.target} pedidos o visitas tienes un premio` : "",
        "recibes cupones (platos de regalo o descuentos) para tus próximos pedidos",
    ].filter(Boolean) : [];

    return (
        <>
        <Sheet title="Datos y pago" onClose={onClose} wide>

            {/* ── Club ── */}
            {club?.status === "guest" && summary && (
                <section className="on-club" aria-labelledby="on-club-t">
                    <h3 id="on-club-t" className="on-sub">Únete al {summary.name}</h3>
                    <p className="on-text">Es gratis: {perks.join(", ")}. Puedes usar tus puntos y premios en tus próximos pedidos online.</p>
                    <p className="on-meta">Tu pedido queda guardado en este navegador mientras creas la cuenta. Después entra con tu cuenta y vuelve a esta página.</p>
                    {registered
                        ? <p className="on-ok" role="status">Te enviamos un email para verificar la cuenta. Verifícala, entra con “Iniciar sesión” y vuelve a esta página: tu pedido sigue aquí.</p>
                        : <div className="on-row-acts"><Line main onClick={() => setRegister(true)}>Crear cuenta</Line><span className="on-meta">o sigue como invitado</span></div>}
                </section>
            )}
            {club?.status === "not_member" && summary && (
                <section className="on-club">
                    <h3 className="on-sub">Todavía no eres socio del {summary.name}</h3>
                    <p className="on-text">Únete desde tu cuenta (pestaña Club) y empieza a sumar con este pedido la próxima vez.</p>
                </section>
            )}
            {club?.status === "member" && (
                <fieldset className="on-group">
                    <legend><span>{club.summary.name}</span><span className="on-group-hint">{club.points} puntos</span></legend>
                    <label className={`on-opt ${discount === "none" ? "on-opt--on" : ""}`}>
                        <input type="radio" name="on-disc" checked={discount === "none"} onChange={() => setDiscount("none")} /><span className="on-opt-mark" aria-hidden="true" />
                        <span className="on-opt-name">Sin descuento (sumo puntos)</span>
                    </label>
                    {club.pointsDiscount && (
                        <label className={`on-opt ${discount === "points" ? "on-opt--on" : ""}`}>
                            <input type="radio" name="on-disc" checked={discount === "points"} onChange={() => setDiscount("points")} /><span className="on-opt-mark" aria-hidden="true" />
                            <span className="on-opt-name">Usar {club.pointsDiscount.points} puntos</span><span className="on-opt-price">−{money(club.pointsDiscount.amountCents, currency)}</span>
                        </label>
                    )}
                    {club.coupons.map((cp) => (
                        <label key={cp.id} className={`on-opt ${discount === cp.id ? "on-opt--on" : ""} ${cp.problem ? "on-opt--off" : ""}`}>
                            <input type="radio" name="on-disc" checked={discount === cp.id} disabled={!!cp.problem} onChange={() => setDiscount(cp.id)} /><span className="on-opt-mark" aria-hidden="true" />
                            <span className="on-opt-name">{cp.label}<span className="on-opt-note">{cp.problem === "MIN_SPEND" ? ` · gasto mínimo ${money(cp.minSpendCents, currency)}` : cp.problem === "ITEM_NOT_IN_ORDER" ? ` · agrega ${cp.itemName || "el producto"} al pedido` : cp.expiresAt ? ` · vence el ${new Date(cp.expiresAt).toLocaleDateString("es-ES")}` : ""}</span></span>
                            {!cp.problem && <span className="on-opt-price">−{money(cp.amountCents, currency)}</span>}
                        </label>
                    ))}
                    {!club.pointsDiscount && !club.coupons.length && <p className="on-meta">Todavía no tienes puntos para canjear ni cupones. Con este pedido sumas.</p>}
                </fieldset>
            )}

            {/* ── Datos ── */}
            <div className="on-fields">
                <label className={`on-field ${bad("name") ? "on-field--bad" : ""}`}><span>Nombre</span><input autoComplete="name" maxLength={80} value={c.name} onChange={set("name")} /></label>
                <label className={`on-field ${bad("phone") ? "on-field--bad" : ""}`}><span>Teléfono</span><input autoComplete="tel" inputMode="tel" maxLength={30} value={c.phone} onChange={set("phone")} /></label>
                <label className={`on-field on-field--wide ${bad("email") ? "on-field--bad" : ""}`}><span>Email (te enviamos la confirmación)</span><input type="email" autoComplete="email" maxLength={120} value={c.email} onChange={set("email")} /></label>
                {cart.channel === "delivery" && (
                    <>
                        <label className={`on-field on-field--wide ${bad("street") ? "on-field--bad" : ""}`}><span>Calle y número</span><input autoComplete="address-line1" maxLength={120} value={c.street} onChange={set("street")} /></label>
                        <label className="on-field"><span>Piso / puerta</span><input autoComplete="address-line2" maxLength={40} value={c.floor} onChange={set("floor")} /></label>
                        <label className="on-field"><span>Código postal</span><input autoComplete="postal-code" maxLength={12} value={c.postalCode} onChange={set("postalCode")} /></label>
                        <label className={`on-field ${bad("city") ? "on-field--bad" : ""}`}><span>Ciudad</span><input autoComplete="address-level2" maxLength={60} value={c.city} onChange={set("city")} /></label>
                        <label className="on-field on-field--wide"><span>Indicaciones para el repartidor (opcional)</span><input maxLength={200} value={c.deliveryNotes} onChange={set("deliveryNotes")} /></label>
                    </>
                )}
                <label className="on-field on-field--wide"><span>Nota para el restaurante (opcional)</span><input maxLength={200} value={notes} onChange={(e) => setNotes(e.target.value)} /></label>
            </div>
            {/* ── Pago (Stripe dibuja solo los campos; el resto es nuestro) ── */}
            <section className="on-pay" aria-labelledby="on-pay-t">
                <h3 id="on-pay-t" className="on-label"><span className="on-accent">Pago</span> · tarjeta, Apple Pay o Google Pay</h3>
                {!payReady && !stripeIssue && !slowPay && <p className="on-meta">Cargando el formulario de pago…</p>}
                {!payReady && (stripeIssue || slowPay) && (
                    <p className="on-notice" role="alert">
                        {stripeIssue === "key" ? "El pago con tarjeta no está configurado en esta web. Avisa al restaurante."
                            : "No se pudo cargar el formulario de pago. Si tienes un bloqueador de anuncios o de rastreo, desactívalo para esta página y recarga."}
                    </p>
                )}
                <PaymentElement
                    options={{ layout: { type: "tabs" }, fields: { billingDetails: { name: "never", email: "never", phone: "never" } }, wallets: { applePay: "auto", googlePay: "auto", link: "never" } }}
                    onReady={() => setPayReady(true)} onChange={(e) => setPayComplete(e.complete)}
                    onLoadError={(e) => { console.error("Stripe Payment Element 🔴", e.error?.type, e.error?.code, e.error?.message); setError("No se pudo cargar el formulario de pago. Recarga la página."); }} />
                {tried && !payComplete && payReady && <p className="on-meta on-danger">Completa los datos de la tarjeta.</p>}
            </section>
            <label className="on-check"><input type="checkbox" checked={remember} onChange={(e) => setRemember(e.target.checked)} /><span>Recordar mis datos en este navegador</span></label>
            <label className={`on-check ${bad("terms") ? "on-field--bad" : ""}`}>
                <input type="checkbox" checked={terms} onChange={(e) => setTerms(e.target.checked)} />
                <span>Acepto los <a href="/policy-terms" target="_blank" rel="noopener noreferrer">términos</a> y la <a href="/policy-privacy" target="_blank" rel="noopener noreferrer">política de privacidad</a>. Mis datos se usan solo para este pedido.</span>
            </label>
            <Captcha onToken={setToken} theme={theme} resetKey={resetKey} />
            <div className="on-foot on-foot--end">
                {/* El detalle va al final del scroll (no fijo): deja ver el formulario */}
                {error && <p className="on-notice" role="alert">{error}</p>}
                <dl className="on-sum">
                    <div><dt>Productos</dt><dd>{quote ? money(quote.subtotalCents, currency) : "…"}</dd></div>
                    {cart.channel === "delivery" && quote && <div><dt>Envío</dt><dd>{quote.deliveryFeeCents ? money(quote.deliveryFeeCents, currency) : "Sin coste"}</dd></div>}
                    {discountCents > 0 && <div><dt>Descuento del club</dt><dd>−{money(Math.min(discountCents, quote?.subtotalCents ?? 0), currency)}</dd></div>}
                    <div className="on-sum-total"><dt>Total</dt><dd>{quote ? money(total, currency) : "…"}</dd></div>
                </dl>
                <p className="on-hold"><span className="on-accent">No se te cobra ahora.</span> Tu banco reserva el importe y se cobra solo cuando {branch.name} confirma el pedido. Si lo rechaza o no responde, la reserva se libera.</p>
                <div className="on-row-acts">
                    <Line onClick={onBack} disabled={busy}>Volver</Line>
                    <Line main onClick={pay} disabled={busy || !quote || !config.stripe || !payReady}>{busy ? "Procesando el pago…" : `Pagar ${quote ? money(total, currency) : ""}`}</Line>
                </div>
                {(!config.stripe || !STRIPE_PK) && <p className="on-notice">El pago online no está disponible ahora mismo.</p>}
            </div>
        </Sheet>
        {/* Registro (el mismo de la web): fuera de la hoja para que ocupe la pantalla */}
        {register && <Layer><div className="on-register"><RegisterMinimal openLogin={() => { setRegister(false); setRegistered(true); }} closeRegister={() => setRegister(false)} /></div></Layer>}
        </>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Página /onlineOrders/estado#o=ID&t=TOKEN  (también ?r=1 → volver a pedir)
// ═════════════════════════════════════════════════════════════════════════════
const STATUS_TITLE: Record<PublicOrder["status"], string> = {
    payment: "Esperando el pago", pending: "Esperando la confirmación", accepted: "Pedido confirmado", ready: "Tu pedido está listo",
    completed: "Pedido entregado", rejected: "Pedido rechazado", expired: "Pedido no confirmado", cancelled: "Pago no completado", review: "No pudimos procesar el pago",
};
const REASONS: Record<string, string> = {
    sin_stock: "Algunos productos no están disponibles.", cerrado: "El local está cerrado o no puede tomar pedidos ahora.", demora: "La cocina tiene demasiada demora.",
    direccion: "No llegamos a esa dirección.", otro: "", sin_respuesta: "El restaurante no respondió a tiempo.", pago: "La autorización del pago ya no era válida.",
};
function readHash() {
    const h = new URLSearchParams(window.location.hash.replace(/^#/, ""));
    const o = h.get("o") ?? "", t = h.get("t") ?? "";
    return { o: ID.test(o) ? o : "", t: /^[A-Za-z0-9_-]{20,100}$/.test(t) ? t : "", r: h.get("r") === "1" };
}

export function OnlineStatus() {
    const { theme } = UseTheme();
    const navigate = useNavigate();
    const [{ o, t, r }] = useState(() => { const x = readHash(); if (x.o) return x; try { const l = JSON.parse(localStorage.getItem(LAST_KEY) || "null"); return l && ID.test(l.o) ? { o: String(l.o), t: String(l.t), r: false } : x; } catch { return x; } });
    const [order, setOrder] = useState<PublicOrder | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const [checkedAt, setCheckedAt] = useState<Date | null>(null);
    const [now, setNow] = useState(Date.now());
    const reordered = useRef(false);

    const load = useCallback(async () => {
        if (!o || !t) return setError("Este link no es válido. Abre el link del email del pedido.");
        setBusy(true);
        try {
            const { order: x } = await api<{ order: PublicOrder }>("POST", `/online/orders/${o}/status`, { token: t });
            setOrder(x); setError(null); setCheckedAt(new Date());
            // Confirmado: el carrito de ESTE pedido ya no hace falta
            if (["accepted", "ready", "completed"].includes(x.status)) { const c = loadCart(); if (c.orderId === x.id) clearCart(); }
        } catch (e) {
            setError(e instanceof ApiError && e.status === 404 ? "No encontramos el pedido. Abre el link del email del pedido." : errText(e));
        } finally { setBusy(false); }
    }, [o, t]);
    useEffect(() => { load(); }, [load]);
    // Se actualiza solo mientras espera (con la pestaña visible); el botón actualiza al instante
    const waiting = order && ["payment", "pending", "accepted", "ready"].includes(order.status);
    const riding = order?.tracking?.status === "on_route";
    useEffect(() => {
        if (!waiting) return;
        // En reparto se actualiza más seguido (distancia del repartidor)
        const every = order?.status === "pending" || order?.status === "payment" || riding ? 12_000 : 30_000;
        const tick = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, every);
        const vis = () => { if (document.visibilityState === "visible") load(); };
        document.addEventListener("visibilitychange", vis);
        return () => { window.clearInterval(tick); document.removeEventListener("visibilitychange", vis); };
    }, [waiting, order?.status, riding, load]);
    useEffect(() => { if (order?.status !== "pending") return; const x = window.setInterval(() => setNow(Date.now()), 1000); return () => window.clearInterval(x); }, [order?.status]);

    const reorder = useCallback((x: PublicOrder) => {
        const skip = x.reason?.unavailable.map((u) => u.itemId) ?? [];
        saveCart(cartFromOrder(x, skip));
        navigate("/onlineOrders");
    }, [navigate]);
    useEffect(() => { if (r && order && !reordered.current && ["rejected", "expired", "cancelled", "review"].includes(order.status)) { reordered.current = true; reorder(order); } }, [r, order, reorder]);

    const left = order?.acceptBy ? Math.max(0, Math.round((new Date(order.acceptBy).getTime() - now) / 1000)) : 0;
    const closed = order && ["rejected", "expired", "cancelled", "review"].includes(order.status);
    const reason = order?.reason;
    const shownSets = new Set<string>();

    return (
        <main className={`on-root on-root--status theme-${theme}`}>
            <header className="on-head">
                <p className="on-kicker"><span>{order ? `#${order.code}` : "—"}</span> / Estado del pedido</p>
                <h1 className="on-title" aria-live="polite">{order ? (order.tracking && TRACK_TITLE[order.tracking.status]) || STATUS_TITLE[order.status] : error ? "No disponible" : "Cargando…"}</h1>
                {order?.branch && <p className="on-meta">{order.branch.name}{order.branch.address ? ` · ${order.branch.address}` : ""} · {order.channel === "retiro" ? "Recoger en el local" : "Envío a domicilio"}</p>}
            </header>
            {error && <p className="on-notice" role="alert">{error}</p>}

            {order && (
                <>
                    {/* Línea de progreso: pagado → confirmado → listo → entregado */}
                    {!closed && order.tracking?.status !== "failed" && (
                        <ol className="on-progress" aria-label="Progreso">
                            {(["payment", "pending", "accepted", "ready", "completed"] as const).map((s, i, all) => {
                                const at = all.indexOf(order.status as (typeof all)[number]);
                                return <li key={s} className={i < at ? "done" : i === at ? "now" : ""}><span>{["Pago", "Confirmación", "En preparación", order.channel === "delivery" ? "En camino" : "Listo", "Entregado"][i]}</span></li>;
                            })}
                        </ol>
                    )}

                    <section className="on-block on-status">
                        {order.status === "payment" && (
                            <>
                                <p className="on-text">Todavía no recibimos la confirmación del pago. Si ya pagaste, en unos segundos se actualiza. Si no terminaste el pago, no se te cobró nada.</p>
                                <div className="on-row-acts"><Line onClick={() => navigate("/onlineOrders")}>Volver a mi pedido</Line></div>
                            </>
                        )}
                        {order.status === "pending" && (
                            <>
                                <p className="on-text">Pagaste con tarjeta y tu banco reservó <b>{money(order.totalCents, order.currency)}</b>. <span className="on-accent">Todavía no se cobró:</span> se cobra cuando {order.branch?.name ?? "el restaurante"} confirme el pedido.</p>
                                {left > 0 && <p className="on-big" aria-label={`Respuesta en menos de ${Math.ceil(left / 60)} minutos`}>{Math.floor(left / 60)}:{String(left % 60).padStart(2, "0")}</p>}
                                <p className="on-meta">{left > 0 ? "Tiempo máximo para que el restaurante responda. Si no responde, no se te cobra nada." : "Estamos esperando la respuesta del restaurante…"}</p>
                            </>
                        )}
                        {(order.status === "accepted" || order.status === "ready" || order.status === "completed") && (
                            <>
                                <p className="on-text">
                                    {order.status === "accepted" && <>El restaurante confirmó tu pedido y se cobraron <b>{money(order.totalCents, order.currency)}</b>. {order.readyAt && <>Estará {order.channel === "delivery" ? "saliendo" : "listo"} sobre las <b>{timeOf(order.readyAt)}</b>.</>}</>}
                                    {order.status === "ready" && (order.channel === "delivery" ? (order.tracking ? null : <>Tu pedido salió hacia tu dirección.</>) : <>Ya puedes pasar a recogerlo{order.branch?.address ? <> en <b>{order.branch.address}</b></> : null}. Di tu nombre o el número <b>#{order.code}</b>.</>)}
                                    {order.status === "completed" && order.tracking?.status !== "failed" && <>¡Que lo disfrutes! Gracias por tu pedido.</>}
                                </p>
                            </>
                        )}
                        {closed && (
                            <>
                                <p className="on-text">
                                    {order.status === "review" ? "Hubo un problema al verificar el pago." : order.status === "cancelled" ? "El pago no se terminó." : REASONS[reason?.code ?? ""] || "El restaurante no pudo aceptar tu pedido."}
                                    {reason?.text && <> <span className="on-quote">“{reason.text}”</span></>}
                                </p>
                                {reason?.unavailable && reason.unavailable.length > 0 && (
                                    <div className="on-missing">
                                        <p className="on-label">No disponible ahora</p>
                                        <ul>{reason.unavailable.map((u) => <li key={u.itemId}>{u.name}</li>)}</ul>
                                    </div>
                                )}
                                <p className="on-ok"><b>No se te cobró nada.</b> {order.status === "cancelled" ? "" : "La reserva de tu tarjeta ya se liberó; según tu banco puede tardar unos días en desaparecer del extracto."}</p>
                                <div className="on-row-acts">
                                    <Line main onClick={() => reorder(order)}>{reason?.unavailable?.length ? "Volver a pedir sin esos productos" : "Volver a pedir"}</Line>
                                </div>
                                {reason?.unavailable?.length ? <p className="on-meta">Cargamos tu pedido sin lo que falta: puedes agregar otra cosa antes de pagar.</p> : null}
                            </>
                        )}
                    </section>

                    {order.tracking && <TrackingBlock order={order} tr={order.tracking} token={t} />}

                    <section className="on-block" aria-label="Detalle">
                        <h2 className="on-label">Detalle</h2>
                        <ul className="on-cart">
                            {order.lines.map((l, i) => {
                                if (l.kind === "item" && l.set) return null;
                                if (l.kind === "set" && l.set) shownSets.add(l.set.instanceKey);
                                const parts = l.kind === "set" && l.set ? order.lines.filter((x) => x.kind === "item" && x.set?.instanceKey === l.set!.instanceKey).map((x) => x.name) : [];
                                const missing = reason?.unavailable?.some((u) => u.itemId === l.itemId);
                                return (
                                    <li key={i} className={`on-cart-line ${missing ? "on-cart-line--bad" : ""}`}>
                                        <div className="on-cart-main">
                                            <p className="on-cart-name">{l.qty}× {l.name}</p>
                                            {(parts.length > 0 || l.options.length > 0 || l.note) && <p className="on-cart-sub">{[parts.join(" + "), l.options.join(" · "), l.note && `“${l.note}”`].filter(Boolean).join(" · ")}</p>}
                                            {missing && <p className="on-cart-bad">No disponible</p>}
                                        </div>
                                        <div className="on-cart-side"><span className="on-cart-price">{money(l.unitCents * l.qty, order.currency)}</span></div>
                                    </li>
                                );
                            })}
                        </ul>
                        <dl className="on-sum">
                            <div><dt>Productos</dt><dd>{money(order.subtotalCents, order.currency)}</dd></div>
                            {order.deliveryFeeCents > 0 && <div><dt>Envío</dt><dd>{money(order.deliveryFeeCents, order.currency)}</dd></div>}
                            {order.discountCents > 0 && <div><dt>{order.discountLabel ?? "Descuento"}</dt><dd>−{money(order.discountCents, order.currency)}</dd></div>}
                            <div className="on-sum-total"><dt>{order.charged ? "Pagado" : "Total"}</dt><dd>{money(order.totalCents, order.currency)}</dd></div>
                        </dl>
                        {order.delivery && <p className="on-meta">Entrega en {[order.delivery.street, order.delivery.floor, order.delivery.city].filter(Boolean).join(", ")}</p>}
                    </section>
                </>
            )}

            <footer className="on-block on-status-foot">
                <div className="on-row-acts">
                    <Line onClick={load} disabled={busy}>{busy ? "Actualizando…" : "Actualizar estado"}</Line>
                    {checkedAt && <span className="on-meta">Actualizado a las {timeOf(checkedAt.toISOString())}</span>}
                </div>
                <p className="on-meta">Puedes cerrar esta pestaña: te avisamos de cada cambio por email (revisa también la carpeta de spam o promociones). El link del email te trae de vuelta a esta página.</p>
            </footer>
        </main>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Reparto: PIN de entrega, repartidor, "no había nadie" y foto de la entrega
// ═════════════════════════════════════════════════════════════════════════════
const TRACK_TITLE: Partial<Record<Tracking["status"], string>> = {
    on_route: "Va en camino", absent: "Pasamos y no había nadie", returned: "Tu pedido volvió al local", pickup: "Pásalo a buscar", failed: "No se pudo entregar", delivered: "Entregado",
};
// ── Mapa en vivo ──────────────────────────────────────────────────────────────
// MapLibre con los mapas de OpenFreeMap (gratis, sin clave) y datos de OpenStreetMap.
// Se carga solo cuando hace falta (el resto de la web no paga ese peso).
// El repartidor se desliza entre una posición y la siguiente; el mapa lo sigue hasta que
// el cliente lo mueve con el dedo ("Centrar" lo vuelve a seguir).
type LL = { lat: number; lng: number };
const MAP_STYLE = { dark: "https://tiles.openfreemap.org/styles/dark", light: "https://tiles.openfreemap.org/styles/positron" };
function LiveMap({ driver, dest, name }: { driver: (LL & { at: string }) | null; dest: LL | null; name: string | null }) {
    const box = useRef<HTMLDivElement>(null);
    const api = useRef<{ map: import("maplibre-gl").Map; car: import("maplibre-gl").Marker; home: import("maplibre-gl").Marker | null } | null>(null);
    const follow = useRef(true);
    const [failed, setFailed] = useState(false);
    const [free, setFree] = useState(false);
    const { theme } = UseTheme();
    const dark = theme !== "light";

    // Crear el mapa una vez
    useEffect(() => {
        let gone = false;
        (async () => {
            try {
                // Según cómo empaquete Vite el módulo, viene como export por defecto o con nombres
                const mod = await import("maplibre-gl");
                const ml = (mod as unknown as { default?: typeof mod }).default ?? mod;
                // MapLibre 6 busca su worker al lado de su propio archivo, pero Vite lo mete en otro chunk
                // ("Worker failed to load"). Con ?worker&url Vite arma el worker (con lo que importa) y da su URL.
                const { default: workerUrl } = await import("maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url");
                ml.setWorkerUrl(workerUrl);
                if (gone || !box.current) return;
                const center = driver ?? dest;
                const map = new ml.Map({
                    container: box.current, style: dark ? MAP_STYLE.dark : MAP_STYLE.light,
                    center: center ? [center.lng, center.lat] : [0, 0], zoom: center ? 15 : 1,
                    attributionControl: { compact: true }, dragRotate: false, pitchWithRotate: false, cooperativeGestures: true,
                });
                map.touchZoomRotate.disableRotation();
                let swapped = false;
                // Si falla el estilo oscuro entero, se pasa al claro. Los errores de un mosaico suelto no cambian nada.
                map.on("error", (raw) => {
                    const ev = raw as unknown as { error?: { message?: string }; sourceId?: string; tile?: unknown };
                    console.error("Mapa 🔴", ev.sourceId ?? "estilo", ev.error?.message);
                    if (dark && !swapped && !ev.sourceId && !ev.tile && !map.isStyleLoaded()) { swapped = true; map.setStyle(MAP_STYLE.light); }
                });
                const pin = (cls: string, label: string) => { const el = document.createElement("div"); el.className = cls; el.setAttribute("aria-label", label); el.innerHTML = "<span></span>"; return el; };
                const car = new ml.Marker({ element: pin("on-map-car", name ? `${name}, tu repartidor` : "Tu repartidor") }).setLngLat(driver ? [driver.lng, driver.lat] : [0, 0]);
                if (driver) car.addTo(map);
                const home = dest ? new ml.Marker({ element: pin("on-map-home", "Tu dirección") }).setLngLat([dest.lng, dest.lat]).addTo(map) : null;
                // Si el cliente mueve el mapa, deja de seguir al repartidor
                map.on("dragstart", () => { follow.current = false; setFree(true); });
                map.on("load", () => { if (driver && dest) map.fitBounds([[Math.min(driver.lng, dest.lng), Math.min(driver.lat, dest.lat)], [Math.max(driver.lng, dest.lng), Math.max(driver.lat, dest.lat)]], { padding: 56, maxZoom: 16, duration: 0 }); });
                api.current = { map, car, home };
            } catch (e) { console.error("Mapa 🔴", (e as Error)?.message); setFailed(true); }
        })();
        return () => { gone = true; api.current?.map.remove(); api.current = null; };
    }, []); // eslint-disable-line react-hooks/exhaustive-deps

    // Cada posición nueva: el repartidor se desliza (1,2 s) y el mapa lo acompaña
    useEffect(() => {
        const a = api.current;
        if (!a || !driver) return;
        if (!a.car.getElement().isConnected) a.car.setLngLat([driver.lng, driver.lat]).addTo(a.map);
        const from = a.car.getLngLat(), to = { lng: driver.lng, lat: driver.lat };
        const t0 = performance.now(), dur = 1200;
        let raf = 0;
        const step = (t: number) => {
            const k = Math.min(1, (t - t0) / dur), e = 1 - Math.pow(1 - k, 3);
            a.car.setLngLat([from.lng + (to.lng - from.lng) * e, from.lat + (to.lat - from.lat) * e]);
            if (k < 1) raf = requestAnimationFrame(step);
        };
        raf = requestAnimationFrame(step);
        if (follow.current) a.map.easeTo({ center: [to.lng, to.lat], duration: dur });
        return () => cancelAnimationFrame(raf);
    }, [driver?.lat, driver?.lng]); // eslint-disable-line react-hooks/exhaustive-deps

    if (failed) return null;
    return (
        <figure className="on-map">
            <div ref={box} className="on-map-box" role="region" aria-label="Mapa con tu repartidor y tu dirección" />
            <figcaption className="on-map-cap">
                <span>{driver ? <><span className="on-map-dot on-map-dot--car" aria-hidden="true" /> {name ?? "Repartidor"}{dest ? <> · <span className="on-map-dot on-map-dot--home" aria-hidden="true" /> Tu dirección</> : null}</> : "Esperando la ubicación del repartidor…"}</span>
                {free && driver && <button type="button" className="on-map-center" onClick={() => { follow.current = true; setFree(false); api.current?.map.easeTo({ center: [driver.lng, driver.lat], zoom: 15 }); }}>Centrar</button>}
            </figcaption>
        </figure>
    );
}

const PLACE_TEXT: Record<string, string> = { hand: "en mano", reception: "en recepción o portería", door: "en la puerta", other: "a otra persona", local: "en el local" };
function TrackingBlock({ order, tr, token }: { order: PublicOrder; tr: Tracking; token: string }) {
    const [photo, setPhoto] = useState<{ key: string; url: string } | null>(null);
    const [photoErr, setPhotoErr] = useState<string | null>(null);
    const tel = tr.localPhone ? tr.localPhone.replace(/[^\d+]/g, "") : "";
    const photos = tr.photos ?? [];
    const keyOf = (p: (typeof photos)[number]) => `${p.kind}:${p.id ?? ""}`;
    const showPhoto = async (p: (typeof photos)[number]) => {
        setPhotoErr(null);
        try {
            const r = await api<{ dataUrl: string }>("POST", `/online/orders/${order.id}/delivery-photo`, { token, kind: p.kind, ...(p.id ? { incident: p.id } : {}) });
            if (/^data:image\/(jpeg|png|webp);base64,/.test(r.dataUrl)) setPhoto({ key: keyOf(p), url: r.dataUrl });
        } catch (e) { setPhotoErr(e instanceof ApiError && e.status === 404 ? "La foto ya no está disponible (se guarda 15 días)." : errText(e)); }
    };
    return (
        <section className="on-block on-track" aria-label="Entrega">
            {tr.pin && (
                <div className="on-pin">
                    <p className="on-label">Tu PIN de entrega</p>
                    <p className="on-big on-pin-n" aria-label={`PIN ${tr.pin.split("").join(" ")}`}>{tr.pin}</p>
                    <p className="on-meta">{"Díselo al repartidor cuando tengas el pedido en la mano (o por teléfono si lo deja en recepción o en la puerta). No lo compartas por mensaje."}</p>
                </div>
            )}
            {tr.status === "preparing" && <p className="on-text">Cuando el repartidor salga del local, lo vas a ver acá.</p>}
            {tr.status === "on_route" && tr.map && (
                tr.map.next
                    ? <LiveMap driver={tr.map.driver} dest={tr.map.dest} name={tr.driverName} />
                    : <p className="on-meta">El repartidor está entregando otro pedido antes del tuyo. Cuando vaya hacia tu dirección lo vas a ver en el mapa.</p>
            )}
            {tr.status === "on_route" && (
                <p className="on-text">
                    {tr.driverName ? <><b>{tr.driverName}</b> va con tu pedido</> : "El repartidor va con tu pedido"}{tr.pickedUpAt ? <> desde las {timeOf(tr.pickedUpAt)}</> : null}.
                    {tr.driverKm !== null && <> Está a <b>{tr.driverKm.toLocaleString("es-ES", { maximumFractionDigits: 1 })} km</b> en línea recta.</>}
                    {" "}Ten el teléfono a mano por si te llama.
                </p>
            )}
            {tr.status === "absent" && (
                <>
                    <p className="on-text">El repartidor pasó por tu dirección{tr.absentAt ? <> a las <b>{timeOf(tr.absentAt)}</b></> : null} y no había nadie. Queda registrado y te lo enviamos por email.</p>
                    <p className="on-text">{tel ? <>Llama al local al <a className="on-accent" href={`tel:${tel}`}>{tr.localPhone}</a> para coordinar un nuevo intento o pasar a buscarlo.</> : "El local se va a comunicar contigo para coordinar un nuevo intento o que lo pases a buscar."}</p>
                </>
            )}
            {tr.status === "returned" && (
                <p className="on-text">El repartidor volvió a pasar y no pudimos encontrarte, así que dejó el pedido en <b>{order.branch?.name}</b>. {tel ? <>Llama al local al <a className="on-accent" href={`tel:${tel}`}>{tr.localPhone}</a> para coordinar un nuevo envío o pasar a buscarlo.</> : "El local se va a comunicar contigo."}</p>
            )}
            {tr.status === "pickup" && (
                <p className="on-text">Tu pedido te espera en <b>{order.branch?.name}</b>{order.branch?.address ? <> ({order.branch.address})</> : null}. En el mostrador di tu nombre o el número <b>#{order.code}</b>.{tel ? <> Teléfono: <a className="on-accent" href={`tel:${tel}`}>{tr.localPhone}</a>.</> : null}</p>
            )}
            {tr.status === "failed" && <p className="on-text">No pudimos entregarte el pedido.{tel ? <> Para cualquier consulta, llama al local al <a className="on-accent" href={`tel:${tel}`}>{tr.localPhone}</a>.</> : null}</p>}
            {tr.status === "delivered" && (
                <>
                    <p className="on-text">Lo entregamos {PLACE_TEXT[tr.place ?? ""] ?? ""}{tr.place === "other" && tr.receiverName ? <> ({tr.receiverName})</> : null}{tr.deliveredAt ? <> a las <b>{timeOf(tr.deliveredAt)}</b></> : null}.</p>
                </>
            )}
            {/* Toda foto que sacó el repartidor (entrega, puerta sin nadie, incidencia) la ve el cliente */}
            {photos.length > 0 && (
                <div className="on-photos">
                    <p className="on-label">Fotos del reparto</p>
                    <ul className="on-photo-list">
                        {photos.map((p) => (
                            <li key={keyOf(p)}>
                                <button type="button" className="on-photo-row" aria-expanded={photo?.key === keyOf(p)} onClick={() => (photo?.key === keyOf(p) ? setPhoto(null) : showPhoto(p))}>
                                    <span>{p.label}</span><span className="on-meta">{timeOf(p.at)}</span>
                                </button>
                                {photo?.key === keyOf(p) && <img className="on-track-photo" src={photo.url} alt={p.label} />}
                            </li>
                        ))}
                    </ul>
                    <p className="on-meta">Las fotos se guardan 15 días.</p>
                    {photoErr && <p className="on-meta">{photoErr}</p>}
                </div>
            )}
        </section>
    );
}