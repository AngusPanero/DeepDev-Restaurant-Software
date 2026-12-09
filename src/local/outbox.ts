import { useEffect, useState } from "react";
import { DeviceError, NET_EVENT, isNetOnline, opId, signedFetch } from "./deviceApi";

// ─────────────────────────────────────────────────────────────────────────────
// Modo sin internet: lo que el equipo guarda para seguir trabajando.
//
// Dos cosas en IndexedDB (aguanta más que localStorage, no bloquea la pantalla
// y sobrevive a recargas y a cerrar la app):
//
//   cache → la última respuesta de las lecturas del local (mesas, una mesa, la
//           carta, el tablero de cocina). Sin internet, las pantallas muestran
//           eso ("foto" de la última vez que hubo conexión). Vence a las 12 h.
//   ops   → la COLA: comandas, aperturas, anulaciones, marchas, servidos y
//           estados de cocina hechos sin conexión, en orden. Al volver suben
//           solas por las MISMAS rutas de siempre (el servidor valida igual),
//           con la hora en que pasaron y un número correlativo del equipo.
//
// Reglas:
//   - Cada operación tiene su clientOpId: si sube dos veces, el servidor la
//     aplica una sola (no hay duplicados).
//   - Nunca se guarda una clave (PIN): lo que sube después va sin clave y el
//     servidor lo marca para revisar.
//   - Cada operación sube con la sesión de quien la hizo: si ahora hay otra
//     persona en el equipo, espera a que vuelva a entrar (no se atribuye a otro).
//   - Lo que el servidor rechaza no se borra: queda como "no se pudo subir" a
//     la vista, y se informa como conflicto para el encargado.
//   - Quitar algo que esperaba subir también se informa (op_dropped) y conserva
//     su número, así el servidor no ve un salto.
// ─────────────────────────────────────────────────────────────────────────────
export type OpKind = "open" | "order" | "void" | "fire" | "served" | "kitchen" | "drop";
export interface QueuedOp {
    id: string;          // clientOpId
    seq: number;         // correlativo del equipo
    kind: OpKind;
    path: string;
    body: Record<string, unknown>;
    tableKey?: string;
    tableLabel?: string;
    staffId: string;
    staffName: string;
    at: number;          // cuándo pasó (ms, con el reloj corregido)
    label: string;       // "Comanda · 2× Café, 1× Entrecot"
    lines?: { name: string; qty: number }[];
    status: "pending" | "failed";
    error?: string;      // código del servidor si falló
    reported?: boolean;  // el conflicto ya se informó al servidor
    okCodes?: string[];  // respuestas que cuentan como hecho (p. ej. ya estaba marcado)
    dependsOn?: string;  // id de la apertura de mesa sin internet de la que depende
    totalCents?: number; // comandas: total de la vista previa (para mostrar)
    guests?: number;     // aperturas
}
export type NewOp = Omit<QueuedOp, "seq" | "status" | "staffId" | "staffName" | "at"> & { at?: number };

const DB_NAME = "dd_local";
const CACHE_TTL_MS = 12 * 60 * 60 * 1000;
const MAX_QUEUE = 500;
export const OUTBOX_EVENT = "dd:outbox";

// ── IndexedDB ────────────────────────────────────────────────────────────────
let dbp: Promise<IDBDatabase> | null = null;
function db(): Promise<IDBDatabase> {
    if (!dbp) {
        dbp = new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = () => {
                const d = req.result;
                if (!d.objectStoreNames.contains("ops")) d.createObjectStore("ops", { keyPath: "id" });
                if (!d.objectStoreNames.contains("cache")) d.createObjectStore("cache", { keyPath: "key" });
                if (!d.objectStoreNames.contains("meta")) d.createObjectStore("meta", { keyPath: "k" });
            };
            req.onsuccess = () => resolve(req.result);
            req.onerror = () => { dbp = null; reject(req.error); };
        });
    }
    return dbp;
}
function tx<T>(store: string, mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T> | void): Promise<T | undefined> {
    return db().then((d) => new Promise<T | undefined>((resolve, reject) => {
        const t = d.transaction(store, mode);
        const r = fn(t.objectStore(store));
        t.oncomplete = () => resolve(r ? r.result : undefined);
        t.onerror = () => reject(t.error);
        t.onabort = () => reject(t.error);
    }));
}

// ── Caché de lecturas ────────────────────────────────────────────────────────
// Solo lecturas del trabajo del local (nada de cobros ni del club con datos personales)
const CACHEABLE = [/^\/device\/me$/, /^\/device\/menu$/, /^\/device\/tables$/, /^\/device\/tables\/[a-z0-9-]{1,24}$/, /^\/device\/kitchen(\?station=[a-z]+)?$/];
export const isCacheable = (path: string) => CACHEABLE.some((re) => re.test(path));
let cacheAt = 0; // hora de la foto que se está mostrando (0 = datos en vivo)
export const cachedSince = () => cacheAt;

export async function cachePut(key: string, data: unknown) {
    try { await tx("cache", "readwrite", (s) => s.put({ key, data, at: Date.now() })); cacheAt = 0; } catch { /* sin espacio: se sigue sin caché */ }
}
export async function cacheGet<T>(key: string): Promise<T | null> {
    try {
        const row = await tx<{ key: string; data: T; at: number }>("cache", "readonly", (s) => s.get(key));
        if (!row || Date.now() - row.at > CACHE_TTL_MS) return null;
        cacheAt = cacheAt ? Math.min(cacheAt, row.at) : row.at;
        return row.data;
    } catch { return null; }
}
// Al desvincular el equipo: no queda nada del local guardado
export async function clearLocalData() {
    try {
        await tx("cache", "readwrite", (s) => s.clear());
        await tx("ops", "readwrite", (s) => s.clear());
    } catch { /* nada */ }
    emit();
}

// ── Quién está en el equipo (lo setea LocalDevice) ───────────────────────────
let staff: { id: string; name: string } | null = null;
export const setOutboxStaff = (s: { id: string; name: string } | null) => { staff = s; emit(); };
// Diferencia del reloj del equipo con el del servidor (se aprende con internet)
let clockOffset = 0;
export const setClockOffset = (ms: number) => { if (Number.isFinite(ms) && Math.abs(ms) < 24 * 3600_000) clockOffset = ms; };
const now = () => Date.now() + clockOffset;

// ── Cola ─────────────────────────────────────────────────────────────────────
export async function listOps(): Promise<QueuedOp[]> {
    try {
        const all = (await tx<QueuedOp[]>("ops", "readonly", (s) => s.getAll())) ?? [];
        return all.sort((a, b) => a.seq - b.seq);
    } catch { return []; }
}
async function nextSeq(): Promise<number> {
    const d = await db();
    return new Promise((resolve, reject) => {
        const t = d.transaction("meta", "readwrite");
        const s = t.objectStore("meta");
        const g = s.get("seq");
        let n = 1;
        g.onsuccess = () => { n = ((g.result?.v as number) || 0) + 1; s.put({ k: "seq", v: n }); };
        t.oncomplete = () => resolve(n);
        t.onerror = () => reject(t.error);
    });
}

export class QueueFullError extends Error {}
export async function enqueue(op: NewOp): Promise<QueuedOp> {
    if (!staff) throw new Error("Sin empleado en el equipo");
    const current = await listOps();
    if (current.length >= MAX_QUEUE) throw new QueueFullError("Cola llena");
    const full: QueuedOp = { ...op, at: op.at ?? now(), seq: await nextSeq(), status: "pending", staffId: staff.id, staffName: staff.name };
    await tx("ops", "readwrite", (s) => s.put(full));
    emit();
    return full;
}
async function putOp(op: QueuedOp) { await tx("ops", "readwrite", (s) => s.put(op)); }
async function deleteOp(id: string) { await tx("ops", "readwrite", (s) => s.delete(id)); }

// Quitar algo que esperaba subir: se reemplaza por un aviso para el encargado con el mismo número
export async function dropOp(id: string) {
    const op = (await listOps()).find((o) => o.id === id);
    if (!op) return;
    // Lo que falló ya se informó: solo se saca del equipo
    if (op.status === "failed" && op.reported) { await deleteOp(id); emit(); return; }
    // Una apertura con comandas detrás: se quitan juntas
    const deps = op.kind === "open" ? (await listOps()).filter((o) => o.dependsOn === op.id) : [];
    for (const d of deps) await dropOp(d.id);
    const by = staff?.name || op.staffName;
    const drop: QueuedOp = {
        ...op, kind: "drop", status: "pending", okCodes: [], dependsOn: undefined,
        path: "/device/conflicts",
        body: {
            clientOpId: op.id, kind: "op_dropped",
            ...(op.tableKey ? { tableKey: op.tableKey } : {}), ...(op.tableLabel ? { tableLabel: op.tableLabel } : {}),
            summary: `${by} quitó algo que estaba esperando para subir${op.tableLabel ? ` (mesa ${op.tableLabel})` : ""}: ${op.label}.`,
            lines: (op.lines || []).slice(0, 30),
        },
        label: `Quitado: ${op.label}`,
    };
    await putOp(drop);
    emit();
}
export async function retryOp(id: string) {
    const op = (await listOps()).find((o) => o.id === id);
    if (!op || op.status !== "failed") return;
    await putOp({ ...op, status: "pending", error: undefined });
    emit();
}

// ¿Esto se puede guardar para después? Solo si no llegó al servidor (sin red / servidor caído)
export const isOfflineError = (e: unknown) => !(e instanceof DeviceError);

// Manda ya, o guarda para después si no hay conexión. queueBody = lo que se guarda (sin claves).
export async function sendOrQueue<T>(keys: CryptoKeyPair, op: NewOp & { liveBody?: Record<string, unknown> }): Promise<{ queued: false; data: T } | { queued: true; op: QueuedOp }> {
    const { liveBody, ...rest } = op;
    if (!isNetOnline()) return { queued: true, op: await enqueue(rest) };
    try {
        const data = await signedFetch<T>(keys, "POST", op.path, liveBody ?? op.body);
        return { queued: false, data };
    } catch (e) {
        if (!isOfflineError(e)) throw e;
        // No llegó (o no llegó la respuesta): se guarda con el mismo id; si el servidor ya lo
        // tenía, al subir contesta "ya estaba" y no se duplica
        return { queued: true, op: await enqueue(rest) };
    }
}

// ── Subir la cola ────────────────────────────────────────────────────────────
// Errores que significan "todavía no": se corta y se reintenta después
const RETRY_LATER = new Set(["STAFF_LOGIN_REQUIRED", "STAFF_SESSION_EXPIRED", "DEVICE_NOT_PAIRED", "DEVICE_CLOCK", "DEVICE_SIGNATURE", "DEVICE_REPLAY", "APP_OUTDATED", "BRANCH_CLOSED", "RATE_LIMITED"]);
let flushing = false;

export async function flushOutbox(keys: CryptoKeyPair): Promise<void> {
    if (flushing || !staff || !isNetOnline()) return;
    const run = async () => {
        flushing = true;
        try {
            const ops = await listOps();
            const blocked = new Set<string>();
            const done = new Set<string>();
            for (const op of ops) {
                if (!isNetOnline()) return;
                // Lo que falló y todavía no se informó: se informa
                if (op.status === "failed") {
                    if (!op.reported) await reportFailed(keys, op);
                    blocked.add(op.id);
                    continue;
                }
                // Depende de una apertura de mesa que todavía no subió (o falló): espera
                if (op.dependsOn && !done.has(op.dependsOn) && ops.some((o) => o.id === op.dependsOn)) { blocked.add(op.id); continue; }
                // Cada cosa sube con la sesión de quien la hizo (los avisos de "quitado", con cualquiera)
                if (op.kind !== "drop" && op.staffId !== staff!.id) { blocked.add(op.id); continue; }
                try {
                    await signedFetch(keys, "POST", op.path, op.body, { offline: { at: op.at, seq: op.seq } });
                    await deleteOp(op.id);
                    done.add(op.id);
                    emit();
                } catch (e) {
                    if (!(e instanceof DeviceError)) return; // se cortó de nuevo
                    if (e.status === 401 || e.status === 426 || e.status === 429 || e.status >= 500 || RETRY_LATER.has(e.code)) return;
                    if (op.okCodes?.includes(e.code)) { await deleteOp(op.id); done.add(op.id); emit(); continue; }
                    const failed: QueuedOp = { ...op, status: "failed", error: e.code || `HTTP_${e.status}`, reported: op.kind === "drop" };
                    await putOp(failed);
                    if (op.kind !== "drop") await reportFailed(keys, failed);
                    blocked.add(op.id);
                    emit();
                }
            }
        } finally {
            flushing = false;
        }
    };
    // Una sola pestaña sube a la vez
    const locks = (navigator as Navigator & { locks?: { request: (n: string, o: { ifAvailable: boolean }, cb: (l: unknown) => Promise<void>) => Promise<void> } }).locks;
    if (locks) await locks.request("dd-outbox", { ifAvailable: true }, async (lock) => { if (lock) await run(); });
    else await run();
}

const FAIL_TEXT: Record<string, string> = {
    TABLE_NOT_OPEN: "la mesa ya estaba cerrada",
    SESSION_CHANGED: "la mesa ya era otra cuenta (se había cobrado)",
    TABLE_BUSY: "la mesa estaba ocupada",
    PAYMENT_PENDING: "había un pago con QR en curso",
    DISCOUNT_APPLIED: "la mesa tenía un descuento del club",
    ALREADY_VOIDED: "ya estaba anulado",
    VOID_BELOW_PAID: "quedaba menos que lo ya cobrado",
    TABLE_CHANGED: "la mesa cambió en el medio",
    NOT_FOUND: "ya no existe",
    OFFLINE_TOO_OLD: "pasaron más de 12 horas",
    ITEM_UNAVAILABLE: "un plato ya no está en la carta",
    VALIDATION_ERROR: "datos inválidos",
};
export const failText = (code?: string) => (code && FAIL_TEXT[code]) || "el servidor no lo aceptó";

async function reportFailed(keys: CryptoKeyPair, op: QueuedOp) {
    try {
        await signedFetch(keys, "POST", "/device/conflicts", {
            clientOpId: op.id, kind: "op_failed", code: (op.error || "").replace(/[^A-Z_]/g, "").slice(0, 40) || undefined,
            ...(op.tableKey ? { tableKey: op.tableKey } : {}), ...(op.tableLabel ? { tableLabel: op.tableLabel } : {}),
            summary: `No se pudo subir algo cargado sin internet${op.tableLabel ? ` en la mesa ${op.tableLabel}` : ""} (${op.staffName}): ${op.label}. Motivo: ${failText(op.error)}.`,
            lines: (op.lines || []).slice(0, 30),
        });
        await putOp({ ...op, reported: true });
    } catch { /* se informa en el próximo intento */ }
}

// ── Avisos a las pantallas ───────────────────────────────────────────────────
function emit() { if (typeof window !== "undefined") window.dispatchEvent(new Event(OUTBOX_EVENT)); }

export interface OutboxState { ops: QueuedOp[]; pending: number; failed: number; waitingOther: number; others: string[] }
export function useOutbox(): OutboxState {
    const [ops, setOps] = useState<QueuedOp[]>([]);
    useEffect(() => {
        let alive = true;
        const load = () => { listOps().then((o) => { if (alive) setOps(o); }); };
        load();
        window.addEventListener(OUTBOX_EVENT, load);
        return () => { alive = false; window.removeEventListener(OUTBOX_EVENT, load); };
    }, []);
    const pending = ops.filter((o) => o.status === "pending" && o.kind !== "drop");
    const waiting = pending.filter((o) => staff && o.staffId !== staff.id);
    return {
        ops,
        pending: pending.length,
        failed: ops.filter((o) => o.status === "failed").length,
        waitingOther: waiting.length,
        others: [...new Set(waiting.map((o) => o.staffName))],
    };
}

// ── Lo que todavía no subió, encima de lo que dice el servidor ───────────────
// Mesa abierta sin internet que el servidor todavía no conoce
export function localOpen(ops: QueuedOp[], tableKey: string) {
    return ops.find((o) => o.kind === "open" && o.tableKey === tableKey);
}
export function pendingForTable(ops: QueuedOp[], tableKey: string) {
    return ops.filter((o) => o.tableKey === tableKey && o.kind !== "kitchen");
}
// Función (no copia del valor): outbox y deviceApi se importan entre sí y, según qué
// pantalla cargue primero, opId todavía no existe cuando se evalúa este archivo
export const newOpId = () => opId();

// ¿Hay conexión con el servidor? (se actualiza con cada pedido real)
export function useNetOnline() {
    const [online, setOnline] = useState(isNetOnline());
    useEffect(() => {
        const on = (e: Event) => setOnline(!!(e as CustomEvent<{ online: boolean }>).detail?.online);
        window.addEventListener(NET_EVENT, on);
        return () => window.removeEventListener(NET_EVENT, on);
    }, []);
    return online;
}

// Lo que todavía no subió aplicado sobre las comandas que devolvió el servidor
// (o la foto guardada): servido, marchado y anulaciones se ven al instante.
interface LineLike { id: string; qty: number; voidedQty?: number; voided?: unknown; held?: boolean; served?: unknown }
export function applyPendingToOrders<O extends { id: string; lines: LineLike[] }>(orders: O[], ops: QueuedOp[], tableKey: string): O[] {
    const mine = ops.filter((o) => o.tableKey === tableKey && o.status === "pending");
    if (!mine.length) return orders;
    return orders.map((order) => ({
        ...order,
        lines: order.lines.map((l) => {
            let line = { ...l };
            for (const op of mine) {
                const ids = (op.body.lineIds as string[] | undefined) ?? [];
                if (op.kind === "served" && ids.includes(l.id)) line = { ...line, served: op.body.served ? { at: new Date(op.at).toISOString(), by: op.staffName } : null };
                if (op.kind === "fire" && ids.includes(l.id)) line = { ...line, held: false };
                if (op.kind === "void" && op.path.includes(`/orders/${order.id}/lines/${l.id}/void`)) {
                    const n = (op.body.qty as number | undefined) ?? (line.qty - (line.voidedQty || 0));
                    line = { ...line, voidedQty: (line.voidedQty || 0) + n };
                }
            }
            return line;
        }),
    }));
}