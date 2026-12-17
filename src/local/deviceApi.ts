// ─────────────────────────────────────────────────────────────────────────────
// Equipos del local: llave del equipo (IndexedDB), pedidos firmados, tipos de
// lo que devuelve el back y textos de error. Lo usan todas las piezas de /local.
// Nada de esto decide permisos: el back valida cada pedido.
// ─────────────────────────────────────────────────────────────────────────────

import { cacheGet, cachePut, isCacheable } from "./outbox";

export const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
export type Role = "camarero" | "caja" | "cocina" | "barra" | "encargado" | "admin";
export type DeviceKind = "sala" | "caja";
export interface Signer { id: string; name: string; role: Role }
export interface StaffItem { id: string; name: string; role: Role; locked: boolean }
// offShift: fuera de su turno (y sin la entrada fichada): solo ve su horario y ficha
export interface NextShift { date: string; start: string; end: string; opensAt: string }
export interface Current { id: string; name: string; role: Role; idleMinutes: number; offShift?: boolean; nextShift?: NextShift | null }
export interface Me {
    device: { name: string; kind?: DeviceKind; personal?: boolean };
    restaurant: { name: string };
    branch: { name: string; timezone: string; physicallyClosed: boolean };
    staff: StaffItem[];
    signers?: Signer[]; // en caja: quiénes pueden firmar lo que cargan o mueven
    current: Current | null;
    // Horarios: si están activos, si se ficha en este local y si Caja / Encargado los gestionan acá
    scheduling?: { enabled: boolean; clock: boolean; fixedOnly?: boolean; managersHere: boolean };
    clockStaff?: StaffItem[]; // quiénes pueden fichar en este local
    tasks?: { managersHere: boolean }; // Caja / Encargado pueden crear tareas en este local
    cash?: { managersHere: boolean; viewer: boolean }; // Caja / Encargado hacen el arqueo acá; quien está tiene permiso de balances
}
export type Shape = "square" | "rect2" | "rect3" | "round" | "single" | "bar";
export interface PlanTable { key: string; label: string; shape: Shape; x: number; y: number; rot: 0 | 90; seats: number }
export interface PlanFloor {
    key: string; name: string; width: number; height: number; tables: PlanTable[];
    walls: { x1: number; y1: number; x2: number; y2: number }[]; labels: { x: number; y: number; text: string }[];
}

export const ROLE_LABELS: Record<Role, string> = { camarero: "Sala", caja: "Caja", cocina: "Cocina", barra: "Barra", encargado: "Encargado", admin: "Dueño" };

// ── Llave del equipo en IndexedDB ─────────────────────────────────────────────
export const DB_NAME = "dd-local";
export const STORE = "keys";
export const KEY_ID = "device";

export function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}
export async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
    const db = await openDb();
    try {
        return await new Promise<T>((resolve, reject) => {
            const req = fn(db.transaction(STORE, mode).objectStore(STORE));
            req.onsuccess = () => resolve(req.result as T);
            req.onerror = () => reject(req.error);
        });
    } finally {
        db.close();
    }
}
export const loadKeys = () => idb<CryptoKeyPair | undefined>("readonly", (s) => s.get(KEY_ID));
export const saveKeys = (pair: CryptoKeyPair) => idb<IDBValidKey>("readwrite", (s) => s.put(pair, KEY_ID));
export const clearKeys = () => idb<undefined>("readwrite", (s) => s.delete(KEY_ID)).catch(() => undefined);

// ── Pedidos firmados ──────────────────────────────────────────────────────────
export const enc = new TextEncoder();
export const b64url = (buf: ArrayBuffer) => {
    let s = "";
    new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
export const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

export class DeviceError extends Error {
    status: number;
    code: string;
    data: Record<string, unknown>;
    constructor(status: number, code: string, data: Record<string, unknown>) {
        super(code);
        this.status = status;
        this.code = code;
        this.data = data;
    }
}

// Versión de esta build (AAAAMMDDHHmm, la pone Vite al compilar). El back puede
// exigir una mínima (MIN_APP_BUILD): si esta es vieja responde 426 y la app
// muestra "Tenés que actualizar" (src/pwa/PwaPrompt.tsx escucha el evento).
declare const __APP_BUILD__: string | undefined; // lo define Vite (pwa.config.ts)
export const APP_BUILD: string = typeof __APP_BUILD__ === "string" ? __APP_BUILD__ : "000000000000";
export const APP_OUTDATED_EVENT = "dd:app-outdated";

export async function parse(res: Response) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 426) window.dispatchEvent(new Event(APP_OUTDATED_EVENT));
    if (!res.ok) throw new DeviceError(res.status, typeof data?.code === "string" ? data.code : "ERROR", data);
    return data;
}

// Firma  MÉTODO \n RUTA \n HORA \n NONCE \n SHA256(body)  con la llave privada
// La ruta firmada es la que ve el back: sin el prefijo de la API. Así funciona
// igual con la API en su dominio (producción) o detrás del proxy de Vite (/_api).
export const API_PREFIX = new URL(API || "/", window.location.origin).pathname.replace(/\/+$/, "");

// opts.offline: operación hecha sin internet que sube ahora (hora en que pasó y número del equipo)
async function signRequest(keys: CryptoKeyPair, method: "GET" | "POST", path: string, bodyStr: string) {
    const url = new URL(API + path, window.location.origin);
    const ts = String(Date.now());
    const nonce = b64url(crypto.getRandomValues(new Uint8Array(18)).buffer as ArrayBuffer);
    const bodyHash = hex(await crypto.subtle.digest("SHA-256", enc.encode(bodyStr)));
    const signedPath = url.pathname.slice(API_PREFIX.length) + url.search;
    const message = [method, signedPath, ts, nonce, bodyHash].join("\n");
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, enc.encode(message));
    const headers: Record<string, string> = { "X-Device-Ts": ts, "X-Device-Nonce": nonce, "X-Device-Sig": b64url(sig), "X-App-Build": APP_BUILD };
    if (bodyStr) headers["Content-Type"] = "application/json";
    return { url, headers };
}

export async function signedFetch<T>(keys: CryptoKeyPair, method: "GET" | "POST", path: string, body?: unknown, opts?: { offline?: { at: number; seq: number } }): Promise<T> {
    const bodyStr = body === undefined ? "" : JSON.stringify(body);
    const { url, headers } = await signRequest(keys, method, path, bodyStr);
    if (opts?.offline) { headers["X-Offline-At"] = String(Math.round(opts.offline.at)); headers["X-Offline-Seq"] = String(opts.offline.seq); }
    const cacheable = method === "GET" && isCacheable(path);
    let res: Response;
    try {
        res = await fetch(url, { method, credentials: "include", cache: "no-store", headers, body: bodyStr || undefined, signal: AbortSignal.timeout(netOnline ? 15000 : 5000) });
    } catch (e) {
        netResult(false); // no llegó al servidor (sin red, servidor caído o muy lento)
        // Sin conexión: las lecturas del local muestran la última foto guardada en el equipo
        if (cacheable) {
            const cached = await cacheGet<T>(path);
            if (cached !== null) return cached;
        }
        throw e;
    }
    netResult(true); // cualquier respuesta, aunque sea un error, prueba que hay conexión
    const data = await parse(res);
    if (cacheable) void cachePut(path, data);
    return data as T;
}

// Archivo firmado (por ejemplo el PDF del balance): POST con el cuerpo en JSON, vuelve un Blob.
// Sin caché ni modo sin conexión: si falla, falla.
export async function signedFetchBlob(keys: CryptoKeyPair, path: string, body: unknown): Promise<Blob> {
    const bodyStr = JSON.stringify(body);
    const { url, headers } = await signRequest(keys, "POST", path, bodyStr);
    let res: Response;
    try {
        res = await fetch(url, { method: "POST", credentials: "include", cache: "no-store", headers, body: bodyStr, signal: AbortSignal.timeout(30000) });
    } catch (e) { netResult(false); throw e; }
    netResult(true);
    if (!res.ok) await parse(res); // tira el DeviceError con el código del back
    return res.blob();
}

// ── Conexión con el servidor ─────────────────────────────────────────────────
// navigator.onLine no sirve (dice "conectado" con wifi sin internet): se mide con
// los pedidos reales. Dos fallos seguidos = sin conexión; la primera respuesta = volvió.
// Las pantallas escuchan NET_EVENT (useNetOnline en LocalDevice).
export const NET_EVENT = "dd:net";
let netFails = 0;
let netOnline = true;
export const isNetOnline = () => netOnline;
function netResult(ok: boolean) {
    netFails = ok ? 0 : netFails + 1;
    const next = ok || (netFails < 2 && navigator.onLine);
    if (next === netOnline) return;
    netOnline = next;
    window.dispatchEvent(new CustomEvent(NET_EVENT, { detail: { online: next } }));
}
if (typeof window !== "undefined") {
    // El sistema avisa que se fue la red: se marca al instante (la vuelta la confirma un pedido real)
    window.addEventListener("offline", () => { netFails = Math.max(netFails, 1); netResult(false); });
}

// Errores → texto (nunca se loguea el body: puede llevar la clave)
export function messageFor(err: unknown): string {
    if (!(err instanceof DeviceError)) {
        // Sin datos sensibles: solo el tipo de error, para diagnosticar desde la consola
        const name = err instanceof Error ? err.name : typeof err;
        console.error("Local sin respuesta:", name, err instanceof Error ? err.message : "");
        if (name === "TimeoutError" || name === "AbortError") return "El servidor tardó demasiado en responder. Probá de nuevo.";
        if (name === "OperationError" || name === "InvalidAccessError" || name === "NotSupportedError") return "Este navegador no pudo firmar con la llave del equipo. Probá con Safari o Chrome actualizados.";
        return "Sin conexión con el servidor. Revisá la wifi y probá de nuevo.";
    }
    console.error("Local API:", err.status, err.code);
    switch (err.code) {
        // Mensaje armado en el equipo (validaciones antes de llamar al servidor)
        case "LOCAL_MESSAGE": return typeof err.data.text === "string" ? err.data.text : "Revisá los datos.";
        case "PIN_INVALID": {
            const left = Number(err.data.remaining);
            return Number.isFinite(left) ? `Clave incorrecta. ${left === 1 ? "Queda 1 intento" : `Quedan ${left} intentos`}.` : "Clave incorrecta.";
        }
        case "PIN_LOCKED": return `Demasiados intentos: esta persona queda bloqueada ${err.data.retryAfterMinutes ?? 15} min. El dueño puede darle una clave nueva.`;
        case "PAIRING_INVALID": return "Código incorrecto o vencido. Pedile al dueño uno nuevo.";
        case "PAIRING_LOCKED": return "Se pausó la vinculación por muchos intentos fallidos. Probá en 15 minutos.";
        case "DEVICE_SIGNATURE": return "El servidor no reconoce la firma de este equipo. Si se repite, pedile al dueño que lo revoque y vinculalo de nuevo.";
        case "DEVICE_REPLAY": return "Se repitió un pedido. Tocá Reintentar.";
        case "APP_OUTDATED": return "Hay una versión nueva de la app y hace falta actualizar para seguir.";
        case "DEVICE_CLOCK": return "La hora de este equipo está mal. Activá “Fecha y hora automáticas” en los ajustes.";
        case "BRANCH_CLOSED": return "El local está cerrado al público: solo pueden entrar el encargado y el dueño.";
        case "RESTAURANT_DISABLED": return "El restaurante está desactivado temporalmente. Contactá a DeepDev.";
        case "BRANCH_INACTIVE": return "Este local está dado de baja.";
        case "TOO_MANY_REQUESTS": return "Demasiados intentos desde esta conexión. Esperá unos minutos.";
        case "STAFF_SESSION_EXPIRED": return "Tu sesión se cerró por inactividad.";
        case "TABLE_BUSY": return "Otro camarero acaba de abrir esa mesa. Ya la ves abierta.";
        case "TABLE_NOT_OPEN": return "La mesa ya no está abierta (la cerraron o la liberaron).";
        case "TABLE_CHANGED": return "La mesa cambió mientras tanto (alguien cobró o agregó). Revisá y probá de nuevo.";
        case "ITEM_UNAVAILABLE": return "Un plato ya no está disponible en la carta. Quitalo de la vista previa.";
        case "INVALID_OPTIONS": return "Hay opciones que no cuadran con la carta (por ejemplo, falta el punto). Revisá la vista previa.";
        case "AMOUNT_EXCEEDS_DUE": return "El importe es mayor a lo que resta pagar.";
        case "NOT_FULLY_PAID": return "Todavía falta cobrar parte de la cuenta.";
        case "NOTHING_TO_CLOSE": return "La mesa no tiene consumo: usá Liberar mesa.";
        case "TABLE_HAS_CONSUMPTION": return "La mesa tiene consumo o cobros: no se puede liberar.";
        case "VOID_BELOW_PAID": return "No se puede anular: el total quedaría por debajo de lo ya cobrado.";
        case "ALREADY_VOIDED": return "Esa línea ya estaba anulada.";
        case "INVALID_QTY": return `Solo quedan ${err.data.remaining} sin anular.`;
        case "NOTHING_CHANGED": return "No se pudo marcar: esa línea está en espera, anulada o ya cambió. Recargá la mesa.";
        case "MODULE_REQUIRED": return err.data.module === "fidelizacion" ? "Este restaurante no tiene el club de fidelización." : "Este restaurante no tiene el módulo de sala.";
        case "FORBIDDEN": return "Tu rol no puede hacer esto.";
        case "PRICE_BELOW_PAID": return "No se puede: la cuenta quedaría por debajo de lo ya cobrado.";
        case "MOVE_BELOW_PAID": return "No se puede mover: esa parte ya está cobrada (la cuenta quedaría por debajo de lo abonado).";
        case "SAME_TABLE": return "Elegí otra mesa.";
        case "ITEM_SOLD_OUT": return `${typeof err.data.itemName === "string" ? err.data.itemName : "Un plato"} está agotado. Sacalo de la vista previa.`;
        case "TARGET_HAS_ITEMS": case "TARGET_OPEN_EMPTY": return "La mesa destino cambió mientras tanto. Volvé a elegirla para ver cómo queda.";
        case "BILL_PENDING": return "Esa mesa tiene el recibo impreso y no pagó nada.";
        case "NOTHING_TO_PRINT": return "La mesa todavía no tiene consumo para el recibo.";
        case "STRIPE_DISABLED": return "Los cobros con QR no están configurados en este local (falta Stripe).";
        case "STRIPE_ERROR": return "Stripe no respondió. Probá de nuevo en un momento.";
        case "AMOUNT_TOO_SMALL": return "El importe es muy chico para cobrar con Stripe (mínimo 0,50).";
        case "PAYMENT_PENDING": return "Hay un cobro con QR esperando pago en esta mesa: cancelalo o esperá a que se pague.";
        case "NOT_PENDING": return "Ese QR ya no está pendiente (se pagó, venció o se canceló).";
        case "REFUND_EXCEEDS": return "No se puede devolver más de lo cobrado.";
        case "NOT_REFUNDABLE": return "Ese cobro no se puede devolver (no está cobrado).";
        case "ALREADY_REFUNDED": return "Ese cobro ya se devolvió entero.";
        case "REPRINT_LIMIT": return "Esa comanda ya se reimprimió demasiadas veces.";
        case "REPRINT_TOO_SOON": return "Recién se reimprimió: esperá unos segundos.";
        case "DUPLICATE_SUSPECT": return "Parte de esta comanda ya se pidió para esta mesa hace muy poco.";
        case "ORDER_BUSY": return "Están mandando varias comandas a esta mesa a la vez. Probá de nuevo.";
        case "TIP_WINDOW_CLOSED": return "Pasaron más de 24 h desde que se cerró la mesa: ya no se puede cargar ni anular propina.";
        case "TIP_LIMIT": return "Esa venta ya tiene el máximo de propinas cargadas.";
        case "PAYMENT_CHANGED": return "El cobro cambió mientras tanto (otra devolución). Revisalo y probá de nuevo.";
        case "TOO_MANY_REFUNDS": return "Ese cobro ya tiene demasiadas devoluciones.";
        case "DUPLICATE_OPERATION": return "Esa operación ya se registró.";
        case "RESERVATION_CONFLICT": {
            const c = Array.isArray(err.data.conflicts) ? (err.data.conflicts as { tables: string[]; from: string; to: string }[])[0] : null;
            return c ? `Choca con otra reserva de la mesa ${c.tables.join(", ")} (${c.from}–${c.to}). Entre reservas tiene que haber al menos ${err.data.gapMin ?? 30} min.` : "Choca con otra reserva de esa mesa.";
        }
        case "RESERVATIONS_BUSY": return "Se está guardando otra reserva. Probá de nuevo en un momento.";
        case "RESERVATION_IN_PAST": return "Esa hora ya pasó.";
        case "RESERVATION_TOO_FAR": return "Solo se puede reservar hasta un año adelante.";
        case "RESERVATION_NOT_EDITABLE": return "La reserva ya no está confirmada (la sentaron, la cancelaron o no vino).";
        case "NO_SHOW_TOO_EARLY": return "Todavía no es la hora de la reserva: si no vienen, cancelala.";
        case "TABLE_NOT_FOUND": return "Esa mesa ya no está en el plano.";
        case "ALLERGENS_REQUIRED": return `Marcá los alérgenos de ${typeof err.data.itemName === "string" ? err.data.itemName : "cada plato creado"} (o “Sin alérgenos”).`;
        case "SEAT_OUT_OF_TIME": return "Solo se puede sentar desde 3 h antes hasta que termina la reserva.";
        case "RESERVATION_MENU_UNAVAILABLE": return "Esa mesa no tiene ese menú especial.";
        case "SPECIAL_NEEDS_DESK": return "El menú especial solo lo quita Caja o el dueño.";
        case "SPECIAL_NOT_MOVABLE": return "El menú especial no se mueve de mesa.";
        // ── Club de fidelización ──
        case "CLUB_TOKEN_INVALID": return "QR o código inválido o vencido (dura 2 minutos y sirve una vez). Pedile al cliente que genere otro.";
        case "CLUB_LINK_LOCKED": return `Demasiados códigos incorrectos desde este equipo. Probá en ${err.data.retryAfterMinutes ?? 15} min.`;
        case "CLUB_ALREADY_LINKED": return `La mesa ya está a nombre de ${typeof err.data.name === "string" ? err.data.name : "otro cliente"}. Desvinculalo primero.`;
        case "CLUB_NOT_LINKED": return "Primero escaneá el QR del cliente.";
        case "DISCOUNT_ALREADY_APPLIED": return "La cuenta ya tiene un descuento: no son acumulables. Quitá el actual para usar otro.";
        case "DISCOUNT_AFTER_PAYMENT": return "Los descuentos se aplican antes del primer cobro.";
        case "DISCOUNT_APPLIED": return "La cuenta tiene un descuento del club: quitalo antes de anular, mover o cambiar precios.";
        case "DISCOUNT_NEEDS_DESK": return "Con algo ya cobrado, el descuento lo quita Caja o el dueño.";
        case "NOTHING_TO_DISCOUNT": return "La mesa todavía no tiene consumo.";
        case "OTHER_DISCOUNT": return "La cuenta ya tiene un precio rebajado como descuento o invitación: no se acumula con el club.";
        case "MIN_SPEND": return `El cupón pide un consumo mínimo de ${((Number(err.data.minSpendCents) || 0) / 100).toFixed(2).replace(".", ",")}.`;
        case "ITEM_NOT_IN_ORDER": return `${typeof err.data.itemName === "string" && err.data.itemName ? err.data.itemName : "El producto del cupón"} tiene que estar en la cuenta. El cupón no se usó.`;
        case "COUPON_NOT_ACTIVE": return "Ese cupón ya se usó, está aplicado en otra mesa o fue anulado.";
        case "COUPON_EXPIRED": return "Ese cupón está vencido.";
        case "COUPON_ONLINE_ONLY": return "Ese cupón es solo para pedidos online.";
        case "DISCOUNT_ZERO": return "Ese cupón no descuenta nada en esta cuenta.";
        case "POINTS_DISABLED": return "El canje de puntos no está activo.";
        case "POINTS_BELOW_MIN": return `Hacen falta al menos ${err.data.minRedeemPoints ?? ""} puntos para canjear.`;
        case "POINTS_ZERO": return "No hay puntos para canjear en esta cuenta.";
        case "POINTS_CHANGED": return "Los puntos del cliente cambiaron. Probá de nuevo.";
        case "NO_DISCOUNT": return "La cuenta no tiene descuento.";
        // ── Horarios y fichaje ──
        case "TASK_NOT_DUE": return "Esa tarea ya no está vigente. Se actualizó la lista.";
        case "TASK_ALREADY_DONE": return err.data.by ? `Ya la hizo ${err.data.by}.` : "Ya está realizada.";
        case "TASK_LIMIT": return `Máximo ${err.data.max ?? 200} tareas activas por local.`;
        case "OFF_SHIFT": return "Estás fuera de tu horario: podés ver tu horario y fichar. Si te piden quedarte, fichá la entrada.";
        case "CLOCK_FIXED_ONLY": return "En este equipo no se ficha: es un celular personal. Fichá en una tablet o en la caja del local.";
        case "CLOCK_DISABLED": return "El fichaje no está activado. Lo activa el dueño desde su panel.";
        case "CLOCK_NEEDS_INTERNET": return "Sin internet no se puede fichar: la hora la pone el servidor. Probá cuando vuelva la conexión.";
        case "BRANCH_NO_LOCATION": return "El dueño todavía no guardó la ubicación del local: así no se puede fichar.";
        case "OUT_OF_RANGE": return `Estás a ${err.data.distanceM ?? "?"} m del local y se ficha a menos de ${err.data.radiusM ?? "?"} m. Fichá cuando llegues.`;
        case "LOCATION_INACCURATE": return `La ubicación del equipo es poco precisa (±${err.data.accuracyM ?? "?"} m; hace falta ±${err.data.maxM ?? "?"} m o menos). Activá la ubicación precisa o el GPS y probá de nuevo.`;
        case "ALREADY_IN": return "Ya tenés la entrada fichada.";
        case "NOT_IN": return err.data.staleSince ? "Tu última entrada quedó sin salida (es de hace más de 16 h): avisale al dueño para que la corrija. Ahora fichá la entrada." : "No tenés una entrada fichada.";
        case "SCHEDULING_DISABLED": return "Los horarios no están activados.";
        case "NEEDS_INTERNET": return "Sin internet no se pueden cambiar horarios.";
        case "PAST_LOCKED": return "Los días que ya pasaron solo los puede cambiar el dueño.";
    }
    return "No se pudo completar. Probá de nuevo.";
}


// ── Mesas, carta y comandas (tipos de /device/tables y /device/menu) ─────────
export type I18n = Partial<Record<"es" | "en" | "de" | "it" | "fr", string>>;
export interface MenuOption { key: string; names: I18n; priceDeltaCents: number }
export interface MenuGroup { key: string; names: I18n; min: number; max: number; options: MenuOption[] }
export interface MenuItem {
    id: string; categoryId: string; names: I18n; descriptions: I18n; priceCents: number; course: string;
    allergens: string[]; diet: { vegetarian?: boolean; vegan?: boolean; glutenFree?: boolean }; modifierGroups: MenuGroup[]; imageUrl: string | null;
    soldOut?: boolean; // lo marcó cocina o barra: no se puede pedir
    station?: string; // cocina | barra
}
// Los 14 alérgenos UE, para que el camarero los vea al pedir (mismas claves que el back)
export const ALLERGEN_LABELS: Record<string, string> = {
    gluten: "Gluten", crustaceos: "Crustáceos", huevo: "Huevo", pescado: "Pescado", cacahuetes: "Cacahuetes",
    soja: "Soja", lacteos: "Lácteos", frutos_cascara: "Frutos de cáscara", apio: "Apio", mostaza: "Mostaza",
    sesamo: "Sésamo", sulfitos: "Sulfitos", altramuces: "Altramuces", moluscos: "Moluscos",
};
export interface MenuSetStep { key: string; names: I18n; min: number; max: number; itemIds: string[] }
export interface MenuSet {
    id: string; names: I18n; descriptions: I18n; priceCents: number; days: number[]; from: string | null; to: string | null;
    availableNow: boolean; steps: MenuSetStep[];
}
export interface DeviceMenu {
    currency: string; languages: string[]; categories: { id: string; names: I18n }[]; items: MenuItem[]; sets: MenuSet[];
    printing?: PrintingConfig; // comanderas del local y sus reglas (para "Se imprime en…")
}
// Comanderas del local (sin datos técnicos): estación general = cocina y barra; floorKeys vacío = todas las plantas
export interface PrintingPrinter { id: string; name: string; station: "general" | "cocina" | "barra"; floorKeys: string[]; primary: boolean }
export interface PrintingConfig {
    printers: PrintingPrinter[];
    routes: { floorKey: string; station: PrintStation; printerId: string }[];
    defaultPrinterId: string | null;
}
// Lo que ya se pidió hace poco para la mesa (409 DUPLICATE_SUSPECT)
export interface DuplicateRepeat { sig: string; name: string; qty: number; prevQty: number; minutesAgo: number; by: string }
export interface Payment { id: string; method: PayMethod; amountCents: number; tipCents: number; at: string; by: string; paymentId?: string | null; refundedCents?: number }
export interface TableSession {
    id: string; tableKey: string; tableLabel: string; guests: number; totalCents: number; paidCents: number; tipCents: number;
    openedAt: string; openedBy: string; payments?: Payment[];
    floorKey?: string | null; // planta de la mesa (para saber a qué comandera va)
    pendingCents?: number; // QR de Stripe esperando pago (reservado: no se puede cobrar dos veces)
    billRequest?: { method: PayMethod | null; at: string; by: string; printCount?: number } | null;
    touchedAt?: string | null; idleReleaseMs?: number; // mesa vacía: se libera sola pasado este tiempo
    openedById?: string | null;
    reservationId?: string | null; // reserva sentada en esta mesa
    // Club: cliente vinculado y descuento (totalCents ya viene con el descuento restado)
    club?: { name: string; linkedBy: string } | null;
    discount?: TableDiscount | null;
    grossCents?: number;
}
export interface TableDiscount { kind: "coupon" | "points"; label: string; amountCents: number; points: number; by: string }

// ── Club de fidelización ────────────────────────────────────────────────────
export interface ClubConfig { enabled: boolean; name?: string; stamps?: { target: number; minSpendCents: number } | null; points?: boolean; coupons?: boolean }
export interface ClubCoupon {
    id: string; source: "welcome" | "birthday" | "winback" | "stamps"; type: "percent" | "fixed" | "item";
    percent: number | null; capCents: number | null; fixedCents: number | null; itemName: string; minSpendCents: number;
    status: "active" | "reserved" | "redeemed" | "expired" | "revoked"; code: string; expiresAt: string | null;
}
export interface ClubCard {
    name: string;
    stamps: { count: number; target: number; minSpendCents: number; stampedToday: boolean } | null;
    points: { balance: number; valueCents: number; minRedeemPoints: number; usableCents: number; usablePoints: number } | null;
    coupons: ClubCoupon[];
}
export const COUPON_SOURCES: Record<ClubCoupon["source"], string> = { welcome: "Bienvenida", birthday: "Cumpleaños", winback: "Te extrañamos", stamps: "Premio de sellos" };
export function couponBenefit(c: Pick<ClubCoupon, "type" | "percent" | "capCents" | "fixedCents" | "itemName">, currency: string) {
    if (c.type === "item") return `${c.itemName || "Producto"} de regalo`;
    if (c.type === "fixed") return `${money(c.fixedCents ?? 0, currency)} de descuento`;
    return `${c.percent ?? 0}% de descuento${c.capCents ? ` (hasta ${money(c.capCents, currency)})` : ""}`;
}

// ── Reservas ────────────────────────────────────────────────────────────────
export type ReservationStatus = "confirmada" | "sentada" | "no_vino" | "cancelada";
export const RESERVATION_STATUS: Record<ReservationStatus, string> = { confirmada: "Confirmada", sentada: "Sentada", no_vino: "No vino", cancelada: "Cancelada" };
// Lo que ve todo el personal en el plano (sin teléfono ni nota)
export interface PlanReservation {
    id: string; tableKeys: string[]; tableLabels: string[]; startAt: string; endAt: string; durationMin: number;
    date: string; time: string; guests: number; name: string; status: ReservationStatus; seatedAt: string | null;
    noShowAlertAt: string; special: { title: string } | null; sessionId?: string | null;
}
export interface SpecialItem {
    key: string; menuItemId: string | null; name: string; station: "cocina" | "barra"; drink: boolean; allergens: string[];
    perPerson: boolean; qty: number; extraCents: number; note: string;
}
export interface SpecialMenu { title: string; pricePerPersonCents: number; steps: { key: string; name: string; items: SpecialItem[] }[] }
// Completa: solo Caja y el dueño (agenda)
export interface FullReservation extends Omit<PlanReservation, "special"> {
    phone: string; note: string; createdBy: string; updatedBy: string | null; closedBy: { name: string; at: string } | null;
    special: SpecialMenu | null;
}
export interface ReservationSettings { durationMin: number; specialDurationMin: number; noShowAlertMin: number; keepDays: number }
// Menú especial de la mesa sentada (para sumar extras)
export interface TableSpecial {
    id: string; name: string; guests: number;
    special: { title: string; pricePerPersonCents: number; items: { key: string; name: string; stepName: string; extraCents: number; drink: boolean; perPerson: boolean; allergens: string[] }[] } | null;
}
// Próxima reserva confirmada de una mesa (la más cercana)
export function nextReservation(list: PlanReservation[] | undefined, tableKey: string) {
    return (list || []).filter((r) => r.status === "confirmada" && r.tableKeys.includes(tableKey))
        .sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime())[0];
}
export const minutesUntil = (iso: string, now: number) => Math.round((new Date(iso).getTime() - now) / 60000);
export const durationText = (min: number) => {
    const m = Math.max(0, Math.round(min));
    return m < 60 ? `${m} min` : `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}`;
};

// Estado de una mesa (mismo criterio en sala y en caja): pinta el plano
export type TableState = "libre" | "ocupada" | "cuenta" | "parcial" | "pagada";
export const TABLE_STATES: Record<TableState, string> = {
    libre: "Libre", ocupada: "Ocupada", cuenta: "Esperando cobro", parcial: "Pago parcial", pagada: "Pagada, sin liberar",
};
export function tableState(s: TableSession | null | undefined): TableState {
    if (!s) return "libre";
    if (s.totalCents > 0 && s.paidCents >= s.totalCents) return "pagada";
    if (s.paidCents > 0) return "parcial";
    if (s.billRequest) return "cuenta";
    return "ocupada";
}
export interface OrderLine {
    id: string; itemId: string; name: string; qty: number; unitCents: number; note: string; course: string;
    options: { name: string; deltaCents: number }[]; voided: { at: string; by: string; reason: string } | null;
    kind: "item" | "set";
    set: { instanceKey: string; setName: string; stepKey?: string; stepName?: string } | null;
    held: boolean; firedAt: string | null; served: { at: string; by: string } | null;
    voidedQty: number; voids: { qty: number; reason: string; at: string; by: string }[];
    priceChanges?: { fromCents: number; toCents: number; reason: string; at: string; by: string }[];
    moves?: { qty: number; toTableLabel: string; at: string; by: string }[];
    movedFrom?: { tableLabel: string } | null;
    kitchen?: { status: "nuevo" | "preparando" | "listo" | "sin_stock"; at: string } | null; // estado en cocina / barra (sin_stock = no hay)
    special?: "menu" | "extra" | null; // menú especial de una reserva: solo Caja o el dueño lo quitan
    station?: "cocina" | "barra" | null; // a qué comandera va (null = renglón de precio de un menú)
}
// Unidades que siguen en pie (lo que se cobra y se sirve)
export const activeQty = (l: OrderLine) => (l.voided ? 0 : l.qty - (l.voidedQty || 0));

// Motivos de anulación (el back acepta solo estos códigos; "otro" pide detalle)
export const VOID_REASONS: { code: string; label: string }[] = [
    { code: "cliente", label: "Solicitud del cliente" },
    { code: "error_comanda", label: "Error al tomar la comanda" },
    { code: "demora", label: "Demora de cocina" },
    { code: "devuelto", label: "Plato devuelto" },
    { code: "agotado", label: "Producto agotado" },
    { code: "invitacion", label: "Invitación de la casa" },
    { code: "otro", label: "Otro" },
];
export type PrintStation = "cocina" | "barra";
export const STATION_LABELS: Record<PrintStation, string> = { cocina: "Cocina", barra: "Salón · barra" };
export interface Order {
    id: string; sentAt: string; sentBy: string; totalCents: number; lines: OrderLine[]; movedFrom?: { tableLabel: string } | null;
    reprints?: { stations: PrintStation[]; at: string; by: string }[];
    print?: { station: PrintStation; printerName: string | null; how: string }[]; // a qué comandera fue cada estación
    duplicateConfirmed?: boolean; // se avisó que parecía repetida y se envió igual
}
// Lo que el servidor armó para reimprimir (lo vigente de la comanda, por estación)
export interface ReprintTicket {
    tableLabel: string; sentAt: string; sentBy: string;
    tickets: { station: PrintStation; lines: { name: string; qty: number; note: string; course: string; options: string[]; setStep: string | null; held: boolean }[] }[];
}

// Recibo (precuenta) que arma el back para llevar a la mesa
export interface ReceiptLine {
    name: string; qty: number; unitCents: number; totalCents: number; options: string[]; note: string;
    priceNote: string; fromCents: number | null;
    items: { name: string; step: string; options: string[]; extraCents: number }[];
}
export interface Receipt {
    restaurant: string; legalName: string; branch: string; address: string; timezone: string; currency: string;
    table: string; guests: number; openedAt: string; printedAt: string; printedBy: string; printCount: number; copy: boolean;
    lines: ReceiptLine[]; totalCents: number; paidCents: number; dueCents: number;
    subtotalCents?: number; discount?: { label: string; amountCents: number } | null; clubName?: string;
    payments: { method: PayMethod; amountCents: number }[];
}

// Motivos de un cambio de precio desde caja (el back acepta solo estos códigos)
export const PRICE_REASONS: { code: string; label: string }[] = [
    { code: "descuento", label: "Descuento" },
    { code: "invitacion", label: "Invitación de la casa" },
    { code: "agregado", label: "Agregado que no está en la carta" },
    { code: "sin", label: "Se quitó algo del plato" },
    { code: "error_precio", label: "Precio mal cargado" },
    { code: "otro", label: "Otro" },
];
export type PayMethod = "cash" | "card" | "qr" | "other";
export const PAY_LABELS: Record<PayMethod, string> = { cash: "Efectivo", card: "Tarjeta (datáfono)", qr: "QR Stripe", other: "Otro" };

// ── Registro de cobros (Payment) ────────────────────────────────────────────
export type PaymentStatus = "pending" | "succeeded" | "failed" | "expired" | "cancelled" | "review";
export const PAYMENT_STATUS: Record<PaymentStatus, string> = {
    pending: "Esperando pago", succeeded: "Cobrado", failed: "No se cobró", expired: "QR vencido", cancelled: "Cancelado", review: "A revisar (devuelto)",
};
export type RefundReason = "cliente" | "error" | "duplicado" | "anulacion" | "producto" | "otro";
export const REFUND_REASONS: Record<RefundReason, string> = {
    cliente: "Lo pidió el cliente", error: "Error al cobrar", duplicado: "Cobro duplicado", anulacion: "Anulación", producto: "Problema con el producto", otro: "Otro",
};
export const REFUND_STATUS: Record<string, string> = { pending: "en curso", succeeded: "devuelto", failed: "falló", cancelled: "cancelada" };
export interface LedgerRefund { id: string; amountCents: number; reason: RefundReason; note: string; status: string; by: string; at: string; doneAt: string | null }
export interface LedgerPayment {
    id: string; method: PayMethod; provider: "manual" | "stripe"; status: PaymentStatus;
    amountCents: number; tipCents: number; refundedCents: number; refundableCents: number;
    tableKey: string; tableLabel: string; reference: string; by: string; at: string; paidAt: string | null; sessionId: string;
    closed: boolean; disputed: boolean; lastError: string | null;
    qr: { url: string; expiresAt: string } | null;
    via?: "qr" | "email"; emailSends?: number; emailedAt?: string | null;
    refunds: LedgerRefund[];
}

// Mesa cerrada (venta) con la propina que quedó en la mesa y caja cargó después
export type TableTipMethod = "cash" | "card";
export const TABLE_TIP_LABELS: Record<TableTipMethod, string> = { cash: "Efectivo", card: "Tarjeta (datáfono)" };
export interface TableTip { id: string; amountCents: number; method: TableTipMethod; at: string; by: string; voided: boolean; voidedAt: string | null; voidedBy: string }
export interface SaleRow {
    id: string; tableLabel: string; guests: number | null; openedAt: string; closedAt: string;
    paidCents: number; refundedCents: number; discountCents: number;
    tipCents: number; chargeTipCents: number; tableTipCents: number;
    openedBy: string; tableTips: TableTip[]; canTip: boolean; tipUntil: string;
}

// Línea de la vista previa: solo vive en este equipo hasta que se envía
export interface DraftLine {
    uid: string; itemId: string; qty: number; options: { groupKey: string; optionKeys: string[] }[]; note: string;
    hold?: boolean; // en espera hasta "marchar"
    set?: { instanceKey: string; setId: string; stepKey: string }; // plato dentro de un menú por pasos
    // Extra del menú especial de la reserva sentada (itemId = id de la reserva). Precio y nombre solo para mostrar
    res?: { itemKey: string; name: string; unitCents: number };
}

export const nameIn = (t: I18n, langs: string[]) =>
    [...langs, "es", "en", "de", "it", "fr"].map((l) => t[l as keyof I18n]).find(Boolean) ?? "—";
export const money = (cents: number, currency: string) =>
    new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(cents / 100);
// Agotados al instante: aplica la lista de ids que manda el servidor (sin recargar la carta).
// Devuelve el mismo objeto si nada cambió (no re-renderiza de más).
export function applySoldOut(menu: DeviceMenu | null, ids: unknown): DeviceMenu | null {
    if (!menu || !Array.isArray(ids)) return menu;
    const out = new Set(ids.filter((x): x is string => typeof x === "string"));
    if (!menu.items.some((i) => !!i.soldOut !== out.has(i.id))) return menu;
    return { ...menu, items: menu.items.map((i) => (!!i.soldOut === out.has(i.id) ? i : { ...i, soldOut: out.has(i.id) })) };
}

// Las horas se muestran SIEMPRE en la zona del local (no la del equipo): un
// celular configurado en otro país ve la hora de Suiza si el local es de Suiza.
let branchTz: string | undefined;
export function setBranchTimezone(tz: string | undefined) {
    try {
        if (tz) new Intl.DateTimeFormat("es-ES", { timeZone: tz }).format(0); // zona válida
        branchTz = tz || undefined;
    } catch { branchTz = undefined; }
}
export const getBranchTimezone = () => branchTz;
export const hhmm = (iso: string) => {
    const d = new Date(iso);
    return Number.isNaN(d.getTime()) ? "—" : new Intl.DateTimeFormat("es-ES", { hour: "2-digit", minute: "2-digit", hourCycle: "h23", timeZone: branchTz }).format(d);
};
// Fecha de hoy (AAAA-MM-DD) en una zona horaria
export const todayIn = (tz?: string) => {
    const p = new Intl.DateTimeFormat("en-CA", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
    const g = (t: string) => p.find((x) => x.type === t)?.value ?? "";
    return `${g("year")}-${g("month")}-${g("day")}`;
};
// Id de operación (el back lo usa para no guardar dos veces lo mismo)
export const opId = () => crypto.randomUUID();

// Precio de una línea de la vista previa, con la misma cuenta que hace el back
// (es solo para mostrar: el back recalcula todo al enviar). Dentro de un menú
// el plato va a 0 y suman solo los suplementos.
export function draftUnitCents(item: MenuItem, options: DraftLine["options"], inSet = false) {
    let unit = inSet ? 0 : item.priceCents;
    for (const g of item.modifierGroups) {
        const keys = options.find((o) => o.groupKey === g.key)?.optionKeys ?? [];
        for (const k of keys) unit += g.options.find((o) => o.key === k)?.priceDeltaCents ?? 0;
    }
    return Math.max(0, unit);
}

// "8,50" o "8.50" → 850 (null si no es un importe válido)
export function parseCents(v: string): number | null {
    const t = v.trim().replace(",", ".");
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
    const [ent, dec = ""] = t.split(".");
    return Number(ent) * 100 + Number(dec.padEnd(2, "0"));
}
export const centsToInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");

// Errores que sacan al empleado de la pantalla (equipo, sesión, local): los
// maneja LocalDevice. El resto lo muestra cada pieza en su lugar.
const FATAL = new Set(["DEVICE_NOT_PAIRED", "DEVICE_SIGNATURE", "DEVICE_REPLAY", "DEVICE_CLOCK", "RESTAURANT_DISABLED", "BRANCH_INACTIVE",
    "STAFF_SESSION_EXPIRED", "STAFF_LOGIN_REQUIRED", "BRANCH_CLOSED"]);
export const isFatal = (e: unknown) => e instanceof DeviceError && FATAL.has(e.code);

// Total de la vista previa: platos sueltos + cada menú pedido (su precio una vez) + suplementos
export function draftTotal(draft: DraftLine[], menu: DeviceMenu) {
    const items = new Map(menu.items.map((i) => [i.id, i]));
    const sets = new Map(menu.sets.map((s) => [s.id, s]));
    let total = 0;
    const seen = new Set<string>();
    for (const d of draft) {
        if (d.res) { total += d.res.unitCents * d.qty; continue; }
        const it = items.get(d.itemId);
        if (it) total += draftUnitCents(it, d.options, !!d.set) * d.qty;
        if (d.set && !seen.has(d.set.instanceKey)) {
            seen.add(d.set.instanceKey);
            total += sets.get(d.set.setId)?.priceCents ?? 0;
        }
    }
    return total;
}
export const instanceKey = () => `m-${Math.random().toString(36).slice(2, 10)}`;
export const DAY_SHORT: Record<number, string> = { 1: "Lun", 2: "Mar", 3: "Mié", 4: "Jue", 5: "Vie", 6: "Sáb", 0: "Dom" };