import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./localDevice.css";
import { UseTheme } from "../contexts/ThemeContext";

// ─────────────────────────────────────────────────────────────────────────────
// Pantalla de los equipos del local (ruta /local): tablet de sala, cocina, barra.
//
// El equipo no usa cuenta de Firebase. Al vincularlo con el código que da el
// dueño, genera una llave ECDSA P-256 NO exportable (ni este código puede
// leerla) y la guarda en IndexedDB. El servidor le da una credencial en una
// cookie httpOnly (tampoco se puede leer desde acá) y cada pedido sale firmado
// con la llave. Una cookie copiada a otra computadora no sirve sin la llave.
//
// Todo lo que decide quién entra (equipo vinculado, clave del empleado,
// bloqueo a los 5 fallos, local cerrado, inactividad) lo vuelve a validar el
// servidor en cada pedido: esta pantalla es solo la interfaz.
// ─────────────────────────────────────────────────────────────────────────────

const API = String(import.meta.env.VITE_API_URL || "").replace(/\/+$/, "");

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
type Role = "camarero" | "cocina" | "barra" | "encargado" | "admin";
interface StaffItem { id: string; name: string; role: Role; locked: boolean }
interface Current { id: string; name: string; role: Role; idleMinutes: number }
interface Me {
    device: { name: string };
    restaurant: { name: string };
    branch: { name: string; timezone: string; physicallyClosed: boolean };
    staff: StaffItem[];
    current: Current | null;
}
type Shape = "square" | "rect2" | "rect3" | "round" | "single" | "bar";
interface PlanTable { key: string; label: string; shape: Shape; x: number; y: number; rot: 0 | 90; seats: number }
interface PlanFloor {
    key: string; name: string; width: number; height: number; tables: PlanTable[];
    walls: { x1: number; y1: number; x2: number; y2: number }[]; labels: { x: number; y: number; text: string }[];
}

const ROLE_LABELS: Record<Role, string> = { camarero: "Sala", cocina: "Cocina", barra: "Barra", encargado: "Encargado", admin: "Dueño" };

// ── Llave del equipo en IndexedDB ─────────────────────────────────────────────
const DB_NAME = "dd-local";
const STORE = "keys";
const KEY_ID = "device";

function openDb(): Promise<IDBDatabase> {
    return new Promise((resolve, reject) => {
        const req = indexedDB.open(DB_NAME, 1);
        req.onupgradeneeded = () => req.result.createObjectStore(STORE);
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => reject(req.error);
    });
}
async function idb<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest): Promise<T> {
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
const loadKeys = () => idb<CryptoKeyPair | undefined>("readonly", (s) => s.get(KEY_ID));
const saveKeys = (pair: CryptoKeyPair) => idb<IDBValidKey>("readwrite", (s) => s.put(pair, KEY_ID));
const clearKeys = () => idb<undefined>("readwrite", (s) => s.delete(KEY_ID)).catch(() => undefined);

// ── Pedidos firmados ──────────────────────────────────────────────────────────
const enc = new TextEncoder();
const b64url = (buf: ArrayBuffer) => {
    let s = "";
    new Uint8Array(buf).forEach((b) => { s += String.fromCharCode(b); });
    return btoa(s).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
};
const hex = (buf: ArrayBuffer) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

class DeviceError extends Error {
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

async function parse(res: Response) {
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new DeviceError(res.status, typeof data?.code === "string" ? data.code : "ERROR", data);
    return data;
}

// Firma  MÉTODO \n RUTA \n HORA \n NONCE \n SHA256(body)  con la llave privada
// La ruta firmada es la que ve el back: sin el prefijo de la API. Así funciona
// igual con la API en su dominio (producción) o detrás del proxy de Vite (/_api).
const API_PREFIX = new URL(API || "/", window.location.origin).pathname.replace(/\/+$/, "");

async function signedFetch<T>(keys: CryptoKeyPair, method: "GET" | "POST", path: string, body?: unknown): Promise<T> {
    const url = new URL(API + path, window.location.origin);
    const bodyStr = body === undefined ? "" : JSON.stringify(body);
    const ts = String(Date.now());
    const nonce = b64url(crypto.getRandomValues(new Uint8Array(18)).buffer as ArrayBuffer);
    const bodyHash = hex(await crypto.subtle.digest("SHA-256", enc.encode(bodyStr)));
    const signedPath = url.pathname.slice(API_PREFIX.length) + url.search;
    const message = [method, signedPath, ts, nonce, bodyHash].join("\n");
    const sig = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, keys.privateKey, enc.encode(message));
    const headers: Record<string, string> = { "X-Device-Ts": ts, "X-Device-Nonce": nonce, "X-Device-Sig": b64url(sig) };
    if (bodyStr) headers["Content-Type"] = "application/json";
    const res = await fetch(url, { method, credentials: "include", cache: "no-store", headers, body: bodyStr || undefined, signal: AbortSignal.timeout(15000) });
    return parse(res) as Promise<T>;
}

// Errores → texto (nunca se loguea el body: puede llevar la clave)
function messageFor(err: unknown): string {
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
        case "PIN_INVALID": {
            const left = Number(err.data.remaining);
            return Number.isFinite(left) ? `Clave incorrecta. ${left === 1 ? "Queda 1 intento" : `Quedan ${left} intentos`}.` : "Clave incorrecta.";
        }
        case "PIN_LOCKED": return `Demasiados intentos: esta persona queda bloqueada ${err.data.retryAfterMinutes ?? 15} min. El dueño puede darle una clave nueva.`;
        case "PAIRING_INVALID": return "Código incorrecto o vencido. Pedile al dueño uno nuevo.";
        case "PAIRING_LOCKED": return "Se pausó la vinculación por muchos intentos fallidos. Probá en 15 minutos.";
        case "DEVICE_CLOCK": return "La hora de este equipo está mal. Activá “Fecha y hora automáticas” en los ajustes.";
        case "BRANCH_CLOSED": return "El local está cerrado al público: solo pueden entrar el encargado y el dueño.";
        case "RESTAURANT_DISABLED": return "El restaurante está desactivado temporalmente. Contactá a DeepDev.";
        case "BRANCH_INACTIVE": return "Este local está dado de baja.";
        case "TOO_MANY_REQUESTS": return "Demasiados intentos desde esta conexión. Esperá unos minutos.";
        case "STAFF_SESSION_EXPIRED": return "Tu sesión se cerró por inactividad.";
    }
    return "No se pudo completar. Probá de nuevo.";
}

// ── Piezas ────────────────────────────────────────────────────────────────────
function Keypad({ length, min, value, onChange, onSubmit, busy, submitLabel }: {
    length: number; min: number; value: string; onChange: (v: string) => void; onSubmit: () => void; busy: boolean; submitLabel: string;
}) {
    const press = (d: string) => { if (value.length < length) onChange(value + d); };
    useEffect(() => {
        const onKey = (e: KeyboardEvent) => {
            if (/^\d$/.test(e.key)) press(e.key);
            else if (e.key === "Backspace") onChange(value.slice(0, -1));
            else if (e.key === "Enter") onSubmit();
        };
        window.addEventListener("keydown", onKey);
        return () => window.removeEventListener("keydown", onKey);
    });
    return (
        <div className="lc-keypad">
            <p className="lc-dots" aria-label={`${value.length} de ${length} dígitos`}>
                {Array.from({ length }, (_, i) => <span key={i} className={i < value.length ? "lc-dot lc-dot--on" : "lc-dot"} />)}
            </p>
            <div className="lc-keys">
                {["1", "2", "3", "4", "5", "6", "7", "8", "9"].map((d) => (
                    <button key={d} type="button" className="lc-key" onClick={() => press(d)}>{d}</button>
                ))}
                <button type="button" className="lc-key lc-key--soft" onClick={() => onChange("")} aria-label="Borrar todo">Borrar</button>
                <button type="button" className="lc-key" onClick={() => press("0")}>0</button>
                <button type="button" className="lc-key lc-key--soft" onClick={() => onChange(value.slice(0, -1))} aria-label="Borrar un dígito">←</button>
            </div>
            <button type="button" className="lc-line lc-line--main" disabled={busy || value.length < min} onClick={onSubmit}>{busy ? "Verificando…" : submitLabel}</button>
        </div>
    );
}

function Shell({ top, children }: { top?: ReactNode; children: ReactNode }) {
    const { theme } = UseTheme();
    return (
        <main className={`lc-root ${theme === "light" ? "theme-light" : "theme-dark"}`}>
            {top && <header className="lc-top">{top}</header>}
            <div className="lc-body">{children}</div>
        </main>
    );
}

// ── Plano en solo lectura ─────────────────────────────────────────────────────
const SIZES: Record<Shape, [number, number]> = { square: [2, 2], rect2: [4, 2], rect3: [6, 2], round: [2, 2], single: [1, 1], bar: [1, 1] };
const sizeOf = (t: PlanTable) => (t.rot === 90 ? { w: SIZES[t.shape][1], h: SIZES[t.shape][0] } : { w: SIZES[t.shape][0], h: SIZES[t.shape][1] });
function chairsOf(t: PlanTable) {
    const { w, h } = sizeOf(t);
    const out: { x: number; y: number }[] = [];
    if (t.shape === "round") {
        for (let i = 0; i < t.seats; i++) {
            const a = -Math.PI / 2 + (i / t.seats) * Math.PI * 2;
            out.push({ x: t.x + w / 2 + Math.cos(a) * (w / 2 + 0.32), y: t.y + h / 2 + Math.sin(a) * (h / 2 + 0.32) });
        }
        return out;
    }
    if (w === 1 && h === 1) {
        out.push({ x: t.x + 0.5, y: t.y + 1.32 });
        if (t.seats > 1) out.push({ x: t.x + 0.5, y: t.y - 0.32 });
        return out;
    }
    const per = 2 * (w + h);
    for (let i = 0; i < t.seats; i++) {
        let d = ((i + 0.5) / t.seats) * per;
        if (d < w) { out.push({ x: t.x + d, y: t.y - 0.32 }); continue; }
        d -= w;
        if (d < h) { out.push({ x: t.x + w + 0.32, y: t.y + d }); continue; }
        d -= h;
        if (d < w) { out.push({ x: t.x + w - d, y: t.y + h + 0.32 }); continue; }
        d -= w;
        out.push({ x: t.x - 0.32, y: t.y + h - d });
    }
    return out;
}

// Cómo ve el plano cada camarero: se recuerda en ESTE equipo (solo preferencia
// visual, nada de seguridad; si el navegador no deja guardar, usa la vertical)
type PlanView = "vertical" | "horizontal" | "list";
const VIEW_KEY = "dd_local_plan_view";
const VIEWS: { id: PlanView; label: string }[] = [
    { id: "vertical", label: "Vertical" },
    { id: "horizontal", label: "Horizontal" },
    { id: "list", label: "Lista" },
];
const readView = (): PlanView => {
    try {
        const v = localStorage.getItem(VIEW_KEY);
        return v === "horizontal" || v === "list" ? v : "vertical";
    } catch {
        return "vertical";
    }
};
// Planta en la que trabaja cada empleado: se recuerda por persona en este
// equipo, así al entrar ya está en su planta (tablet compartida incluida)
const floorKeyFor = (employeeId: string) => `dd_local_plan_floor:${employeeId}`;
const readFloor = (employeeId: string) => {
    try { return localStorage.getItem(floorKeyFor(employeeId)) ?? ""; } catch { return ""; }
};
const byLabel = (a: PlanTable, b: PlanTable) => a.label.localeCompare(b.label, "es", { numeric: true });

function FloorView({ keys, employeeId, onError }: { keys: CryptoKeyPair; employeeId: string; onError: (e: unknown) => void }) {
    const [floors, setFloors] = useState<PlanFloor[] | null>(null);
    const [floorKey, setFloorKey] = useState("");
    const [picked, setPicked] = useState<PlanTable | null>(null);
    const [view, setView] = useState<PlanView>(readView);

    useEffect(() => {
        let alive = true;
        signedFetch<{ floors: PlanFloor[] }>(keys, "GET", "/device/floor-plan")
            .then((d) => {
                if (!alive) return;
                const list = Array.isArray(d.floors) ? d.floors : [];
                // La planta guardada solo vale si sigue existiendo en el plano
                const saved = readFloor(employeeId);
                setFloors(list);
                setFloorKey(list.some((f) => f.key === saved) ? saved : list[0]?.key ?? "");
            })
            .catch((e) => { if (alive) onError(e); });
        return () => { alive = false; };
    }, [keys, employeeId, onError]);

    const chooseFloor = (key: string) => {
        setFloorKey(key);
        setPicked(null);
        try { localStorage.setItem(floorKeyFor(employeeId), key); } catch { /* sin storage: no se recuerda */ }
    };

    const chooseView = (v: PlanView) => {
        setView(v);
        try { localStorage.setItem(VIEW_KEY, v); } catch { /* sin storage: no se recuerda */ }
    };

    if (!floors) return <p className="lc-meta">Cargando el plano…</p>;
    if (!floors.length) return <p className="lc-meta">El dueño todavía no dibujó el plano de este local.</p>;
    const floor = floors.find((f) => f.key === floorKey) ?? floors[0];

    // Vertical = el plano girado 90° a la derecha. Se giran las posiciones, no
    // el dibujo entero, para que los números de mesa queden derechos.
    const vertical = view === "vertical";
    const W = vertical ? floor.height : floor.width;
    const H = vertical ? floor.width : floor.height;
    const pt = (x: number, y: number) => (vertical ? { x: floor.height - y, y: x } : { x, y });
    const box = (t: PlanTable) => {
        const { w, h } = sizeOf(t);
        return vertical ? { x: floor.height - (t.y + h), y: t.x, w: h, h: w } : { x: t.x, y: t.y, w, h };
    };
    const pick = (t: PlanTable) => setPicked(t);

    return (
        <section className="lc-floor" aria-label="Plano del local">
            <div className="lc-floor-bar">
                {floors.length > 1 ? (
                    <nav className="lc-tabs" aria-label="Plantas">
                        {floors.map((f) => (
                            <button key={f.key} type="button" aria-pressed={f.key === floor.key} className={`lc-tab ${f.key === floor.key ? "lc-tab--on" : ""}`}
                                onClick={() => chooseFloor(f.key)}>{f.name}</button>
                        ))}
                    </nav>
                ) : <p className="lc-floor-name">{floor.name}</p>}
                <div className="lc-views" role="group" aria-label="Cómo ver el plano">
                    {VIEWS.map((v) => (
                        <button key={v.id} type="button" aria-pressed={view === v.id} className={`lc-view ${view === v.id ? "lc-view--on" : ""}`}
                            onClick={() => chooseView(v.id)}>{v.label}</button>
                    ))}
                </div>
            </div>

            {view === "list" ? (
                <ul className="lc-tables">
                    {[...floor.tables].sort(byLabel).map((t) => (
                        <li key={t.key}>
                            <button type="button" className={`lc-person ${picked?.key === t.key ? "lc-person--on" : ""}`} onClick={() => pick(t)}>
                                <span className="lc-person-name">Mesa {t.label}</span>
                                <span className="lc-person-role">{t.seats} {t.seats === 1 ? "comensal" : "comensales"}</span>
                            </button>
                        </li>
                    ))}
                    {!floor.tables.length && <li className="lc-meta">Esta planta no tiene mesas.</li>}
                </ul>
            ) : (
                <svg className={`lc-plan lc-plan--${view}`} viewBox={`-1 -1 ${W + 2} ${H + 2}`} role="img" aria-label={`Plano de ${floor.name}`}>
                    <rect className="lc-plan-floor" x={0} y={0} width={W} height={H} />
                    {floor.walls.map((w, i) => {
                        const a = pt(w.x1, w.y1), b = pt(w.x2, w.y2);
                        return <line key={i} className="lc-plan-wall" x1={a.x} y1={a.y} x2={b.x} y2={b.y} />;
                    })}
                    {floor.tables.map((t) => {
                        const r = box(t);
                        const on = picked?.key === t.key;
                        const round = t.shape === "round" || t.shape === "bar";
                        return (
                            <g key={t.key} className={`lc-plan-table ${on ? "lc-plan-table--on" : ""}`} role="button" tabIndex={0}
                                aria-label={`Mesa ${t.label}, ${t.seats} comensales`} onClick={() => pick(t)}
                                onKeyDown={(e) => { if (e.key === "Enter" || e.key === " ") pick(t); }}>
                                {chairsOf(t).map((c, i) => { const q = pt(c.x, c.y); return <circle key={i} className="lc-plan-chair" cx={q.x} cy={q.y} r={0.18} />; })}
                                {round
                                    ? <ellipse className="lc-plan-top" cx={r.x + r.w / 2} cy={r.y + r.h / 2} rx={r.w / 2 - 0.08} ry={r.h / 2 - 0.08} />
                                    : <rect className="lc-plan-top" x={r.x + 0.08} y={r.y + 0.08} width={r.w - 0.16} height={r.h - 0.16} rx={0.12} />}
                                <text className="lc-plan-name" x={r.x + r.w / 2} y={r.y + r.h / 2} fontSize={Math.min(r.w, r.h) === 1 ? 0.42 : 0.62}>{t.label}</text>
                            </g>
                        );
                    })}
                    {floor.labels.map((l, i) => { const q = pt(l.x, l.y); return <text key={i} className="lc-plan-label" x={q.x} y={q.y}>{l.text}</text>; })}
                </svg>
            )}
            <p className="lc-meta" aria-live="polite">
                {picked ? <><b>Mesa {picked.label}</b> · {picked.seats} comensales · la toma de comandas llega en la próxima etapa</> : "Tocá una mesa."}
            </p>
        </section>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Pantalla
// ═════════════════════════════════════════════════════════════════════════════
type Stage = "boot" | "unsupported" | "pair" | "home" | "blocked";

export default function LocalDevice() {
    const [stage, setStage] = useState<Stage>("boot");
    const [keys, setKeys] = useState<CryptoKeyPair | null>(null);
    const [me, setMe] = useState<Me | null>(null);
    const [code, setCode] = useState("");
    const [pin, setPin] = useState("");
    const [who, setWho] = useState<StaffItem | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [blocked, setBlocked] = useState<string>("");
    const [confirmForget, setConfirmForget] = useState(false);
    const lastTouch = useRef(Date.now());

    // Equipo sin vincular o revocado → se borra la llave y se pide código
    const toPairing = useCallback(async () => {
        await clearKeys();
        setKeys(null); setMe(null); setWho(null); setPin(""); setCode("");
        setStage("pair");
    }, []);

    const handleError = useCallback((err: unknown) => {
        if (err instanceof DeviceError) {
            if (["DEVICE_NOT_PAIRED", "DEVICE_SIGNATURE"].includes(err.code)) { toPairing(); return; }
            if (["RESTAURANT_DISABLED", "BRANCH_INACTIVE", "DEVICE_CLOCK"].includes(err.code)) { setBlocked(messageFor(err)); setStage("blocked"); return; }
            if (["STAFF_SESSION_EXPIRED", "STAFF_LOGIN_REQUIRED", "BRANCH_CLOSED"].includes(err.code)) {
                setMe((m) => (m ? { ...m, current: null } : m));
                setError(messageFor(err));
                return;
            }
        }
        setError(messageFor(err));
    }, [toPairing]);

    const refresh = useCallback(async (k: CryptoKeyPair) => {
        try {
            const data = await signedFetch<Me>(k, "GET", "/device/me");
            setMe(data);
            setStage("home");
        } catch (err) {
            handleError(err);
            if (!(err instanceof DeviceError)) setStage((s) => (s === "boot" ? "home" : s));
        }
    }, [handleError]);

    // Arranque: navegador apto + llave guardada
    useEffect(() => {
        (async () => {
            if (!window.isSecureContext || !crypto?.subtle || !("indexedDB" in window)) { setStage("unsupported"); return; }
            try {
                const k = await loadKeys();
                if (!k?.privateKey) { setStage("pair"); return; }
                setKeys(k);
                await refresh(k);
            } catch {
                setStage("unsupported");
            }
        })();
    }, [refresh]);

    // Mientras está la lista de personal, se refresca cada minuto (local cerrado, altas, bajas)
    useEffect(() => {
        if (stage !== "home" || !keys || me?.current) return;
        const id = window.setInterval(() => refresh(keys), 60_000);
        return () => window.clearInterval(id);
    }, [stage, keys, me?.current, refresh]);

    // Inactividad: el servidor corta a los N min; acá se cierra la pantalla un poco antes
    const logout = useCallback(async (msg?: string) => {
        if (!keys) return;
        try { await signedFetch(keys, "POST", "/device/staff/logout"); } catch { /* el servidor igual la vence */ }
        setMe((m) => (m ? { ...m, current: null } : m));
        setWho(null); setPin(""); setConfirmForget(false);
        if (msg) setError(msg);
        refresh(keys);
    }, [keys, refresh]);

    useEffect(() => {
        if (!me?.current) return;
        const touch = () => { lastTouch.current = Date.now(); };
        touch();
        window.addEventListener("pointerdown", touch);
        window.addEventListener("keydown", touch);
        const limit = Math.max(1, me.current.idleMinutes - 0.5) * 60_000;
        const id = window.setInterval(() => { if (Date.now() - lastTouch.current > limit) logout("Se cerró tu sesión por inactividad."); }, 10_000);
        return () => { window.removeEventListener("pointerdown", touch); window.removeEventListener("keydown", touch); window.clearInterval(id); };
    }, [me?.current, logout]);

    // ── Vincular ──────────────────────────────────────────────────────────────
    const pair = async () => {
        if (busy || !/^\d{6}$/.test(code)) return;
        setBusy(true); setError(null);
        try {
            // Llave nueva en cada vinculación; la privada no se puede exportar
            const pairKeys = await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, false, ["sign", "verify"]) as CryptoKeyPair;
            const jwk = await crypto.subtle.exportKey("jwk", pairKeys.publicKey);
            await saveKeys(pairKeys); // si el navegador no deja guardar, se corta antes de gastar el código
            navigator.storage?.persist?.().catch(() => false);
            const res = await fetch(new URL(`${API}/device/pair`, window.location.origin), {
                method: "POST", credentials: "include", cache: "no-store", headers: { "Content-Type": "application/json" },
                body: JSON.stringify({ code, publicKey: { kty: "EC", crv: "P-256", x: jwk.x, y: jwk.y } }), signal: AbortSignal.timeout(15000),
            });
            await parse(res);
            // Ya quedó vinculado (el código se gastó): aunque lo siguiente falle,
            // no se vuelve a la pantalla del código sino a "Reintentar"
            setKeys(pairKeys);
            setCode("");
            setStage("home");
            setBusy(false);
            await refresh(pairKeys);
            return;
        } catch (err) {
            await clearKeys();
            setCode("");
            setError(err instanceof DeviceError ? messageFor(err) : "No se pudo guardar la llave en este navegador (¿modo incógnito?) o no hay conexión.");
        } finally {
            setBusy(false);
        }
    };

    // ── Entrar ────────────────────────────────────────────────────────────────
    const login = async () => {
        if (!keys || !who || busy || !/^\d{4,6}$/.test(pin)) return;
        setBusy(true); setError(null);
        const sent = pin;
        setPin("");
        try {
            const data = await signedFetch<{ current: Current }>(keys, "POST", "/device/staff/login", { employeeId: who.id, pin: sent });
            setMe((m) => (m ? { ...m, current: data.current } : m));
            setWho(null);
        } catch (err) {
            handleError(err);
            if (err instanceof DeviceError && err.code === "PIN_LOCKED") { setWho(null); refresh(keys); }
        } finally {
            setBusy(false);
        }
    };

    const forget = async () => {
        if (!keys) return;
        if (!confirmForget) { setConfirmForget(true); return; }
        try { await signedFetch(keys, "POST", "/device/forget"); } catch (err) { handleError(err); return; }
        toPairing();
    };

    // ── Render ────────────────────────────────────────────────────────────────
    if (stage === "boot") return <Shell><p className="lc-meta">Preparando el equipo…</p></Shell>;

    if (stage === "unsupported") return (
        <Shell>
            <h1 className="lc-title">Este navegador no sirve como equipo del local</h1>
            <p className="lc-text">Hace falta una conexión segura (https) y un navegador que guarde datos: Chrome, Safari o Edge actualizados, fuera del modo incógnito.</p>
        </Shell>
    );

    if (stage === "blocked") return (
        <Shell>
            <h1 className="lc-title">No disponible</h1>
            <p className="lc-text">{blocked}</p>
            <button type="button" className="lc-line" onClick={() => keys && refresh(keys)}>Reintentar</button>
        </Shell>
    );

    if (stage === "pair") return (
        <Shell top={<p className="lc-kicker"><span>—</span> Equipo sin vincular</p>}>
            <div className="lc-split">
                <div>
                    <h1 className="lc-title">Vinculá este equipo</h1>
                    <p className="lc-text">El dueño genera un código de 6 dígitos en su panel, en <b>Equipos</b>. Sirve una sola vez y vence a los 10 minutos.</p>
                    {error && <p className="lc-notice" role="alert">{error}</p>}
                </div>
                <Keypad length={6} min={6} value={code} onChange={setCode} onSubmit={pair} busy={busy} submitLabel="Vincular" />
            </div>
        </Shell>
    );

    if (!me) return (
        <Shell>
            <p className="lc-notice" role="alert">{error ?? "Sin conexión con el servidor."}</p>
            <button type="button" className="lc-line" onClick={() => keys && refresh(keys)}>Reintentar</button>
        </Shell>
    );

    const top = (
        <>
            <p className="lc-kicker"><span>{me.restaurant.name}</span> / {me.branch.name} · {me.device.name}</p>
            {me.current && (
                <div className="lc-who">
                    <span>{me.current.name} <span className="lc-dim">· {ROLE_LABELS[me.current.role]}</span></span>
                    <button type="button" className="lc-line" onClick={() => logout()}>Salir</button>
                </div>
            )}
        </>
    );

    // Con alguien adentro: su vista
    if (me.current) {
        const c = me.current;
        const canManage = c.role === "encargado" || c.role === "admin";
        return (
            <Shell top={top}>
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {me.branch.physicallyClosed && <p className="lc-meta">El local está cerrado al público.</p>}
                {c.role === "cocina" || c.role === "barra"
                    ? <><h1 className="lc-title">{ROLE_LABELS[c.role]}</h1><p className="lc-text">La pantalla de comandas llega en la próxima etapa. Por ahora las comandas salen por la impresora de tu estación.</p></>
                    : <FloorView keys={keys!} employeeId={c.id} onError={handleError} />}
                {canManage && (
                    <div className="lc-foot">
                        <button type="button" className="lc-line lc-line--danger" onClick={forget}>{confirmForget ? "Tocá de nuevo para desvincular" : "Desvincular este equipo"}</button>
                        {confirmForget && <button type="button" className="lc-line" onClick={() => setConfirmForget(false)}>Cancelar</button>}
                    </div>
                )}
            </Shell>
        );
    }

    // Nadie adentro: elegir nombre y escribir la clave
    return (
        <Shell top={top}>
            <div className="lc-split">
                <div>
                    <h1 className="lc-title">{who ? `Hola, ${who.name}` : "¿Quién entra?"}</h1>
                    {me.branch.physicallyClosed && <p className="lc-text">El local está cerrado al público: solo entran el encargado y el dueño.</p>}
                    {error && <p className="lc-notice" role="alert">{error}</p>}
                    {!who && (
                        <ul className="lc-staff">
                            {me.staff.map((s) => (
                                <li key={s.id}>
                                    <button type="button" className="lc-person" disabled={s.locked} onClick={() => { setWho(s); setPin(""); setError(null); }}>
                                        <span className="lc-person-name">{s.name}</span>
                                        <span className="lc-person-role">{s.locked ? "Bloqueado" : ROLE_LABELS[s.role]}</span>
                                    </button>
                                </li>
                            ))}
                            {!me.staff.length && <li className="lc-meta">No hay personal habilitado en este local.</li>}
                        </ul>
                    )}
                    {who && <button type="button" className="lc-line" onClick={() => { setWho(null); setPin(""); }}>← No soy yo</button>}
                </div>
                {who && <Keypad length={6} min={4} value={pin} onChange={setPin} onSubmit={login} busy={busy} submitLabel="Entrar" />}
            </div>
        </Shell>
    );
}