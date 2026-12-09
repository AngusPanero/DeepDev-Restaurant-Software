import { useState, type ReactNode } from "react";
import axios from "axios";

// ─────────────────────────────────────────────────────────────────────────────
// Piezas compartidas del panel del dueño: cliente HTTP, tipos del back, textos
// de error, clave de firma y avisos. Cada sección importa solo lo que usa.
// Nada de esto decide permisos: el back vuelve a validar todo.
// ─────────────────────────────────────────────────────────────────────────────

export const API = import.meta.env.VITE_API_URL;
export const http = axios.create({ baseURL: API, withCredentials: true, timeout: 20000 });

// ── Tipos de lo que devuelve el back ──────────────────────────────────────────
export type Country = "ES" | "CH" | "AR";
export interface Slot { channel: "pickup" | "delivery"; day: number; open: string; close: string }
export interface Ordering {
    enabled: boolean; slots: Slot[]; specialDays: unknown[]; lastOrderMinutes: number;
    maxOrdersPer15Min: number | null; pausedUntil: string | null; pauseReason: string | null;
}
export interface Branch {
    id: string; name: string; timezone: string; languages: string[]; physicallyClosed: boolean; status: "active" | "inactive";
    address: { street: string; city: string; postalCode: string | null; country: Country }; ordering: Ordering;
    floors: { key: string; name: string }[]; // plantas del plano
    duplicateCheck: { windowMin: number; skipCategoryIds: string[] }; // aviso de pedido repetido (0 = apagado)
    printRouting: { defaultPrinterId: string | null; routes: { floorKey: string; station: "cocina" | "barra"; printerId: string }[] };
}
export interface Printer {
    id: string; branchId: string; name: string; station: string; model: string; keyPrefix: string;
    floorKeys: string[]; primary: boolean; // plantas que atiende (vacío = todas) y si es la principal de su estación
    status: "active" | "revoked"; lastSeenAt: string | null; lastJobAt: string | null; failedJobs: number;
}
export interface Employee {
    id: string; name: string; role: string; branchIds: string[]; active: boolean; pinLocked: boolean;
    contractMinutesWeek: number | null; // horas semanales por contrato, en minutos (null = sin definir)
}
// Horas de contrato: "40 h 30 min" ↔ minutos
export const contractText = (min: number | null | undefined) => (min ? `${Math.floor(min / 60)} h${min % 60 ? ` ${String(min % 60).padStart(2, "0")} min` : ""} por semana` : "Sin horas de contrato");
export type DeviceKind = "sala" | "caja";
export const DEVICE_KINDS: Record<DeviceKind, { label: string; hint: string }> = {
    sala: { label: "Sala", hint: "Tablets y móviles de los camareros (y pantallas de cocina)." },
    caja: { label: "Caja", hint: "Pantalla principal del local: plano y cuenta de cada mesa. Solo entran Caja y el dueño." },
};
export interface Device {
    id: string; branchId: string; name: string; status: "pending" | "active"; kind: DeviceKind;
    personal: boolean; // celular personal de un empleado (no es del local)
    pairingExpiresAt: string | null; pairedAt: string | null; lastSeenAt: string | null;
}
export interface Overview {
    currency: string;
    limits: { printersPerBranch: number; devicesPerBranch: number };
    restaurant: { name: string; country: Country; product: "web" | "web_app"; modules: string[]; maxBranches: number; branchCount: number };
    owner: { name: string; hasPin: boolean; pinLocked: boolean };
    branches: Branch[]; printers: Printer[]; employees: Employee[]; devices: Device[];
}

// ── Catálogos ─────────────────────────────────────────────────────────────────
export const MODULE_LABELS: Record<string, string> = {
    sala: "Sala", cocina: "Cocina / barra", pedidos_online: "Pedidos online", delivery: "Delivery", reservas: "Reservas", fidelizacion: "Fidelización",
};
export const ROLE_LABELS: Record<string, string> = { encargado: "Encargado", caja: "Caja", camarero: "Camarero", cocina: "Cocina", barra: "Barra", repartidor: "Repartidor" };
// Qué módulo habilita cada rol (el back lo vuelve a validar)
export const ROLE_MODULE: Record<string, string | null> = { encargado: null, caja: "sala", camarero: "sala", cocina: "cocina", barra: "cocina", repartidor: "delivery" };
export const ROLES_WITH_ACCOUNT = ["encargado", "repartidor"];
export const STATIONS: Record<string, string> = { general: "General", cocina: "Cocina", barra: "Barra", caja: "Caja" };
export const LANGUAGES = ["es", "en", "de", "it", "fr"] as const;
export const TIMEZONES: Record<Country, string[]> = {
    ES: ["Europe/Madrid", "Atlantic/Canary"],
    CH: ["Europe/Zurich"],
    AR: ["America/Argentina/Buenos_Aires", "America/Argentina/Cordoba", "America/Argentina/Mendoza"],
};
export const PIN_RE = /^\d{4,6}$/;
export const OFFLINE_MS = 2 * 60 * 1000;

export const FIELD_LABELS: Record<string, string> = {
    name: "nombre", "address.street": "dirección", "address.city": "ciudad", "address.postalCode": "código postal",
    timezone: "zona horaria", languages: "idiomas", email: "mail", signPin: "clave del empleado", newPin: "clave nueva",
    branchIds: "locales", role: "rol", station: "estación", minutes: "minutos", reason: "motivo",
    "ordering.lastOrderMinutes": "último pedido", "ordering.maxOrdersPer15Min": "tope de pedidos", "ordering.slots": "horarios (se superponen o son más de 42)",
    names: "nombre", descriptions: "descripción", priceCents: "precio", allergens: "alérgenos", modifierGroups: "opciones y extras",
    categoryId: "categoría", steps: "pasos del menú", days: "días", from: "desde", to: "hasta", course: "tiempo",
};

// ── Días de la semana (horarios, menús) ───────────────────────────────────────
export const WEEK = [1, 2, 3, 4, 5, 6, 0]; // orden de la semana, lunes primero (0 = domingo)
export const DAY_SHORT: Record<number, string> = { 1: "Lun", 2: "Mar", 3: "Mié", 4: "Jue", 5: "Vie", 6: "Sáb", 0: "Dom" };
export const DAY_PRESETS: { label: string; days: number[] }[] = [
    { label: "Lun a Vie", days: [1, 2, 3, 4, 5] },
    { label: "Lun a Sáb", days: [1, 2, 3, 4, 5, 6] },
    { label: "Fin de semana", days: [6, 0] },
    { label: "Todos", days: WEEK },
];

// "Lun a Sáb", "Lun, Mié, Vie", "Todos los días"
export function daysLabel(days: number[]) {
    const idx = WEEK.map((d) => days.includes(d));
    if (idx.every(Boolean)) return "Todos los días";
    const parts: string[] = [];
    let i = 0;
    while (i < 7) {
        if (!idx[i]) { i++; continue; }
        let j = i;
        while (j + 1 < 7 && idx[j + 1]) j++;
        parts.push(j - i >= 2 ? `${DAY_SHORT[WEEK[i]]} a ${DAY_SHORT[WEEK[j]]}` : WEEK.slice(i, j + 1).map((d) => DAY_SHORT[d]).join(", "));
        i = j + 1;
    }
    return parts.join(", ");
}


// ── Dinero: siempre en la unidad mínima (céntimos) y como entero ──────────────
// "8,50" o "8.50" → 850. Devuelve null si no es un precio válido.
export function parseCents(v: string): number | null {
    const t = v.trim().replace(",", ".");
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
    const [ent, dec = ""] = t.split(".");
    return Number(ent) * 100 + Number(dec.padEnd(2, "0"));
}
export const centsToInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");
export const fmtMoney = (c: number, currency: string) =>
    new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(c / 100);

// ── Errores del back → texto ──────────────────────────────────────────────────
// Nunca se loguea el error entero: error.config.data lleva las claves.
export type ApiError = { message: string; sessionLost: boolean; disabled?: boolean };
export function readApiError(err: any): ApiError {
    const data = err?.response?.data;
    const status: number | undefined = err?.response?.status;
    console.error("Admin API:", status, data?.code);
    switch (data?.code) {
        case "PIN_INVALID": return { message: `Clave de firma incorrecta. ${data.remaining === 1 ? "Queda 1 intento" : `Quedan ${data.remaining} intentos`}.`, sessionLost: false };
        case "PIN_LOCKED": return { message: `Demasiados intentos: la firma queda bloqueada ${data.retryAfterMinutes ?? 15} min.`, sessionLost: false };
        case "PIN_NOT_SET": return { message: "Primero creá tu clave de firma en Resumen.", sessionLost: false };
        case "WEAK_PIN": return { message: "Esa clave es demasiado fácil (1234, 0000, repetidas o en escalera). Elegí otra.", sessionLost: false };
        case "REAUTH_REQUIRED": return { message: "Por seguridad, la primera clave se crea con un ingreso reciente: cerrá sesión y volvé a entrar.", sessionLost: false };
        case "BRANCH_LIMIT": return { message: `Ya usás los ${data.maxBranches} locales comprados. Para sumar más, contactá a DeepDev.`, sessionLost: false };
        case "BRANCH_NAME_IN_USE": return { message: "Ya hay un local con ese nombre.", sessionLost: false };
        case "LAST_BRANCH": return { message: "Tiene que quedar al menos un local activo.", sessionLost: false };
        case "MODULE_REQUIRED": return { message: `Necesitás el módulo ${MODULE_LABELS[data.module] ?? data.module}. Consultalo con DeepDev.`, sessionLost: false };
        case "PRINTER_LIMIT": return { message: `Máximo ${data.max} impresoras por local.`, sessionLost: false };
        case "PRINTER_NAME_IN_USE": return { message: "Ese local ya tiene una impresora con ese nombre.", sessionLost: false };
        case "EMAIL_IN_USE": return { message: "Ese mail ya tiene una cuenta. Usá un mail que no esté registrado.", sessionLost: false };
        case "INVALID_BRANCHES": return { message: "Elegí locales activos de tu restaurante.", sessionLost: false };
        case "DEVICE_LIMIT": return { message: `Máximo ${data.max} equipos por local. Revocá uno que ya no uses.`, sessionLost: false };
        case "INVALID_CATEGORY": return { message: "Elegí una categoría de tu carta.", sessionLost: false };
        case "INVALID_ITEMS": return { message: "Hay platos que ya no existen en tu carta. Recargá y volvé a elegir.", sessionLost: false };
        case "ITEM_IN_SET": return { message: `Ese plato está en ${data.sets === 1 ? "un menú" : `${data.sets} menús`}. Sacalo de ahí antes de borrarlo.`, sessionLost: false };
        case "CATEGORY_NOT_EMPTY": return { message: "La categoría tiene platos: movelos o borralos antes.", sessionLost: false };
        case "CATEGORY_LIMIT": return { message: `Máximo ${data.max} categorías.`, sessionLost: false };
        case "ITEM_LIMIT": return { message: `Máximo ${data.max} platos en la carta.`, sessionLost: false };
        case "SET_LIMIT": return { message: `Máximo ${data.max} menús.`, sessionLost: false };
        case "ORDER_MISMATCH": return { message: "La carta cambió mientras ordenabas. Recargá la página.", sessionLost: false };
        case "IMAGES_DISABLED": return { message: "Las fotos no están configuradas en el servidor. Avisale a DeepDev.", sessionLost: false };
        case "IMAGE_NOT_FOUND": return { message: "La foto no terminó de subirse. Probá de nuevo.", sessionLost: false };
        case "IMAGE_REJECTED": return { message: "La foto no sirve: tiene que ser JPG, PNG o WebP de hasta 4 MB.", sessionLost: false };
        case "IMAGE_INVALID": case "IMAGE_IN_USE": return { message: "Esa foto no se puede usar. Subí otra.", sessionLost: false };
        case "IMAGE_SERVICE_ERROR": return { message: "El servicio de fotos no respondió. Probá en un rato.", sessionLost: false };
        case "PUBLIC_API_URL_MISSING": return { message: "Falta configurar la dirección pública del servidor. Avisale a DeepDev.", sessionLost: false };
        case "NOT_FOUND": return { message: "Ya no existe o no está disponible.", sessionLost: false };
        case "RESTAURANT_DISABLED": return { message: "El restaurante está desactivado.", sessionLost: true, disabled: true };
        case "VALIDATION_ERROR": {
            const fields: { path: string }[] = Array.isArray(data.fields) ? data.fields : [];
            const names = [...new Set(fields.map((f) => FIELD_LABELS[f.path] ?? f.path))];
            return { message: names.length ? `Revisá: ${names.join(", ")}.` : "Hay datos inválidos.", sessionLost: false };
        }
    }
    if (status === 401 || status === 403) return { message: "Tu sesión ya no es válida. Volvé a iniciar sesión.", sessionLost: true };
    if (err?.code === "ECONNABORTED") return { message: "El servidor tardó demasiado. Probá de nuevo.", sessionLost: false };
    return { message: "No se pudo completar la acción. Probá de nuevo.", sessionLost: false };
}

// ── Contexto de las secciones ─────────────────────────────────────────────────
export type Ctx = { data: Overview; reload: () => Promise<void>; onApiError: (e: ApiError) => void };

// ── Piezas comunes ────────────────────────────────────────────────────────────
// Fechas en la zona del LOCAL (tz) cuando se conoce: el dueño puede mirar desde otro país
export const fmtDate = (iso: string | null, tz?: string) => {
    if (!iso) return "—";
    try { return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short", timeZone: tz }).format(new Date(iso)); }
    catch { return new Intl.DateTimeFormat("es-ES", { dateStyle: "medium", timeStyle: "short" }).format(new Date(iso)); }
};
export const ago = (iso: string | null, tz?: string) => {
    if (!iso) return "nunca";
    const s = Math.round((Date.now() - new Date(iso).getTime()) / 1000);
    if (s < 60) return `hace ${s} s`;
    if (s < 3600) return `hace ${Math.round(s / 60)} min`;
    return fmtDate(iso, tz);
};
export const toggle = (list: string[], id: string) => (list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
export const onlyDigits = (v: string) => v.replace(/\D/g, "").slice(0, 6);

export function PinInput({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (v: string) => void }) {
    return (
        <label className="ad-field ad-field--pin" htmlFor={id}>
            <span className="ad-label">{label}</span>
            <input id={id} className="ad-input" type="password" inputMode="numeric" autoComplete="off" maxLength={6}
                value={value} onChange={(e) => onChange(onlyDigits(e.target.value))} />
        </label>
    );
}

export function Notice({ kind, children }: { kind: "error" | "ok"; children: ReactNode }) {
    return <p className={`ad-notice ad-notice--${kind}`} role={kind === "error" ? "alert" : "status"}>{children}</p>;
}

// Hook para acciones: estado ocupado, error, ok y manejo de sesión
export function useAction(ctx: Ctx) {
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const run = async (fn: () => Promise<string | void>) => {
        if (busy) return false;
        setBusy(true); setError(null); setOk(null);
        try {
            const msg = await fn();
            if (msg) setOk(msg);
            await ctx.reload();
            return true;
        } catch (err) {
            const e = readApiError(err);
            if (e.sessionLost) ctx.onApiError(e);
            else setError(e.message);
            return false;
        } finally {
            setBusy(false);
        }
    };
    return { busy, error, ok, setError, setOk, run };
}

export function BranchChecks({ ctx, value, onChange, prefix, label = "Locales donde trabaja" }: { ctx: Ctx; value: string[]; onChange: (v: string[]) => void; prefix: string; label?: string }) {
    return (
        <fieldset className="ad-field ad-field--wide ad-choices">
            <legend className="ad-label">{label}</legend>
            {ctx.data.branches.filter((b) => b.status === "active").map((b) => (
                <label key={b.id} className="ad-choice" htmlFor={`${prefix}-${b.id}`}>
                    <input id={`${prefix}-${b.id}`} type="checkbox" checked={value.includes(b.id)} onChange={() => onChange(toggle(value, b.id))} />
                    <span>{b.name}</span>
                </label>
            ))}
        </fieldset>
    );
}