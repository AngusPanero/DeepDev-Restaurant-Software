import { useCallback, useEffect, useMemo, useState } from "react";
import { todayIn, type FullReservation, type ReservationSettings } from "../local/deviceApi";
import "./reservations.css";

// ─────────────────────────────────────────────────────────────────────────────
// Agenda de reservas: la usan la pantalla de caja (Caja / dueño con SU clave)
// y el panel del dueño (/admin, con su clave de firma). Cada uno pasa su "api".
//
//   - Lista del día con estado; "No llegó" pasados los minutos de tolerancia.
//   - Alta y edición: mesas, hora, duración, comensales, nombre, teléfono, nota.
//   - Menú especial (opcional): precio por persona y pasos con platos de la
//     carta o creados para esta reserva (estación y alérgenos obligatorios).
//   - Cancelar y "No vino": con clave; la reserva no se borra.
//
// Nada de esto decide: el back valida mesas, choques (30 min entre reservas),
// precios, alérgenos y permisos. Acá solo se arma y se muestra.
// ─────────────────────────────────────────────────────────────────────────────
export interface ResTable { key: string; label: string; seats: number; floor: string }
export interface ResMenuItem { id: string; name: string; priceCents: number; course: string; station: string; allergens: string[]; category: string }
export interface DayList { date: string; timezone: string; gapMin: number; settings: ReservationSettings; now: string; currency: string; reservations: FullReservation[] }
export interface ReservationBody {
    date: string; time: string; durationMin?: number; tableKeys: string[]; guests: number; name: string; phone: string; note: string;
    special: SpecialBody | null;
}
interface SpecialBody { title: string; pricePerPersonCents: number; steps: { key: string; name: string; items: ItemBody[] }[] }
interface ItemBody {
    key: string; menuItemId: string | null; name?: string; station?: "cocina" | "barra"; drink?: boolean; allergens?: string[]; noAllergens?: boolean;
    perPerson: boolean; qty: number; extraCents?: number; note: string;
}
export interface ReservationsApi {
    list: (date: string) => Promise<DayList>;
    save: (id: string | null, body: ReservationBody, pin: string) => Promise<{ reservation: FullReservation; overSeats?: boolean }>;
    close: (id: string, action: "cancel" | "no-show", pin: string) => Promise<void>;
    saveSettings?: (s: ReservationSettings, pin: string) => Promise<ReservationSettings>; // solo el dueño
}

const ALLERGENS: Record<string, string> = {
    gluten: "Gluten", crustaceos: "Crustáceos", huevo: "Huevo", pescado: "Pescado", cacahuetes: "Cacahuetes",
    soja: "Soja", lacteos: "Lácteos", frutos_cascara: "Frutos de cáscara", apio: "Apio", mostaza: "Mostaza",
    sesamo: "Sésamo", sulfitos: "Sulfitos", altramuces: "Altramuces", moluscos: "Moluscos",
};
const STATUS: Record<FullReservation["status"], string> = { confirmada: "Confirmada", sentada: "Sentada", no_vino: "No vino", cancelada: "Cancelada" };
const DURATIONS = [60, 90, 120, 150, 180, 240, 300, 360];
const PIN_RE = /^\d{4,6}$/;

// Mensajes de los códigos de reservas (los dos lados los usan)
export function reservationMessage(code: unknown, data: Record<string, unknown> = {}): string | null {
    switch (code) {
        case "RESERVATION_CONFLICT": {
            const c = Array.isArray(data.conflicts) ? (data.conflicts as { tables: string[]; from: string; to: string }[])[0] : null;
            return c ? `Choca con otra reserva de la mesa ${c.tables.join(", ")} (${c.from}–${c.to}). Entre reservas tiene que haber al menos ${data.gapMin ?? 30} min.` : "Choca con otra reserva de esa mesa.";
        }
        case "RESERVATIONS_BUSY": return "Se está guardando otra reserva. Probá de nuevo en un momento.";
        case "RESERVATION_IN_PAST": return "Esa hora ya pasó.";
        case "RESERVATION_TOO_FAR": return "Solo se puede reservar hasta un año adelante.";
        case "RESERVATION_NOT_EDITABLE": return "La reserva ya no está confirmada (la sentaron, la cancelaron o no vino).";
        case "NO_SHOW_TOO_EARLY": return "Todavía no es la hora de la reserva: si no vienen, cancelala.";
        case "TABLE_NOT_FOUND": return "Alguna mesa ya no está en el plano.";
        case "ALLERGENS_REQUIRED": return `Marcá los alérgenos de ${typeof data.itemName === "string" ? data.itemName : "cada plato creado"} (o “Sin alérgenos”).`;
        case "ITEM_UNAVAILABLE": return "Un plato de la carta ya no está disponible en este local.";
    }
    return null;
}

const pad = (n: number) => String(n).padStart(2, "0");
const ymdOf = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const addDays = (ymd: string, n: number) => { const [y, m, d] = ymd.split("-").map(Number); return ymdOf(new Date(y, m - 1, d + n)); };
const dayTitle = (ymd: string) => {
    const [y, m, d] = ymd.split("-").map(Number);
    return new Intl.DateTimeFormat("es-ES", { weekday: "long", day: "numeric", month: "long" }).format(new Date(y, m - 1, d));
};
const money = (c: number, cur: string) => new Intl.NumberFormat("es-ES", { style: "currency", currency: cur }).format(c / 100);
const parseCents = (v: string): number | null => {
    const t = v.trim().replace(",", ".");
    if (!/^\d{1,6}(\.\d{1,2})?$/.test(t)) return null;
    const [a, b = ""] = t.split(".");
    return Number(a) * 100 + Number(b.padEnd(2, "0"));
};
const toInput = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const newKey = (p: string) => `${p}-${Math.random().toString(36).slice(2, 9)}`;
const hm = (iso: string, tz: string) => new Intl.DateTimeFormat("es-ES", { timeZone: tz, hour: "2-digit", minute: "2-digit" }).format(new Date(iso));
const telHref = (p: string) => { const d = p.replace(/[^\d+]/g, ""); return /^\+?\d{6,15}$/.test(d) ? `tel:${d}` : null; };

// ── Formulario (estado local) ─────────────────────────────────────────────────
interface FItem {
    key: string; menuItemId: string | null; name: string; station: "cocina" | "barra"; drink: boolean; allergens: string[]; noAllergens: boolean;
    perPerson: boolean; qty: number; extra: string; note: string;
}
interface FStep { key: string; name: string; items: FItem[] }
interface Form {
    id: string | null; date: string; time: string; duration: number | null; tableKeys: string[]; guests: number;
    name: string; phone: string; note: string; hasSpecial: boolean; title: string; price: string; steps: FStep[];
}
const blank = (date: string): Form => ({
    id: null, date, time: "21:00", duration: null, tableKeys: [], guests: 2, name: "", phone: "", note: "",
    hasSpecial: false, title: "", price: "", steps: [],
});
const fromReservation = (r: FullReservation): Form => ({
    id: r.id, date: r.date, time: r.time, duration: r.durationMin, tableKeys: [...r.tableKeys], guests: r.guests,
    name: r.name, phone: r.phone, note: r.note, hasSpecial: !!r.special, title: r.special?.title ?? "",
    price: r.special ? toInput(r.special.pricePerPersonCents) : "",
    steps: (r.special?.steps ?? []).map((s) => ({
        key: s.key, name: s.name,
        items: s.items.map((i) => ({
            key: i.key, menuItemId: i.menuItemId, name: i.name, station: i.station, drink: i.drink, allergens: [...i.allergens],
            noAllergens: !i.menuItemId && !i.allergens.length, perPerson: i.perPerson, qty: i.qty, extra: toInput(i.extraCents), note: i.note,
        })),
    })),
});

export function Reservations({ api, tables, menu, errorText, onFatal, title = "Reservas", timezone }: {
    api: ReservationsApi; tables: ResTable[]; menu: { currency: string; items: ResMenuItem[] } | null;
    errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; title?: string;
    timezone?: string; // zona del local: "hoy" es el día del local, no el del equipo
}) {
    const [date, setDate] = useState(() => todayIn(timezone));
    const [day, setDay] = useState<DayList | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [form, setForm] = useState<Form | null>(null);
    const [acting, setActing] = useState<{ id: string; action: "cancel" | "no-show" } | null>(null);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [settings, setSettings] = useState<ReservationSettings | null>(null);
    const currency = day?.currency ?? menu?.currency ?? "EUR";
    const tz = day?.timezone ?? timezone ?? Intl.DateTimeFormat().resolvedOptions().timeZone;
    const today = todayIn(tz);

    const fail = useCallback((e: unknown) => { onFatal?.(e); setError(errorText(e)); }, [errorText, onFatal]);
    const load = useCallback(async () => {
        try {
            const d = await api.list(date);
            setDay(d);
            setError(null);
        } catch (e) { fail(e); }
    }, [api, date, fail]);
    useEffect(() => { setDay(null); load(); }, [load]);
    useEffect(() => {
        const id = window.setInterval(() => { if (document.visibilityState === "visible" && !form) load(); }, 30_000);
        return () => window.clearInterval(id);
    }, [load, form]);

    const now = day ? new Date(day.now).getTime() : Date.now();
    const byFloor = useMemo(() => {
        const m = new Map<string, ResTable[]>();
        for (const t of tables) m.set(t.floor, [...(m.get(t.floor) ?? []), t]);
        for (const list of m.values()) list.sort((a, b) => a.label.localeCompare(b.label, "es", { numeric: true }));
        return [...m.entries()];
    }, [tables]);

    const runClose = async () => {
        if (!acting || !PIN_RE.test(pin)) return setError("Escribí la clave.");
        const sent = pin;
        setPin(""); setBusy(true); setError(null); setOk(null);
        try {
            await api.close(acting.id, acting.action, sent);
            setOk(acting.action === "cancel" ? "Reserva cancelada." : "Marcada como “no vino”. La mesa queda libre de esa reserva.");
            setActing(null);
            await load();
        } catch (e) { fail(e); } finally { setBusy(false); }
    };

    if (form) return (
        <ReservationForm form={form} setForm={setForm} tables={tables} byFloor={byFloor} menu={menu} currency={currency}
            settings={day?.settings ?? null} busy={busy} error={error} gapMin={day?.gapMin ?? 30}
            onCancel={() => { setForm(null); setError(null); }}
            onSave={async (body, sentPin) => {
                setBusy(true); setError(null); setOk(null);
                try {
                    const r = await api.save(form.id, body, sentPin);
                    setForm(null);
                    setOk(`${form.id ? "Reserva actualizada" : "Reserva guardada"}: ${r.reservation.name}, ${r.reservation.time}, mesa ${r.reservation.tableLabels.join(", ")}.${r.overSeats ? " Ojo: hay más comensales que lugares en esas mesas." : ""}`);
                    if (r.reservation.date !== date) setDate(r.reservation.date); else await load();
                } catch (e) { fail(e); } finally { setBusy(false); }
            }} />
    );

    const list = [...(day?.reservations ?? [])].sort((a, b) => new Date(a.startAt).getTime() - new Date(b.startAt).getTime());
    const active = list.filter((r) => r.status === "confirmada" || r.status === "sentada");
    return (
        <section className="rv" aria-label={title}>
            <header className="rv-head">
                <h2 className="rv-title">{title}</h2>
                <div className="rv-day">
                    <button type="button" className="rv-act" onClick={() => setDate(addDays(date, -1))} aria-label="Día anterior">←</button>
                    <label className="rv-date"><span className="rv-sr">Día</span>
                        <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} /></label>
                    <button type="button" className="rv-act" onClick={() => setDate(addDays(date, 1))} aria-label="Día siguiente">→</button>
                    {date !== today && <button type="button" className="rv-act" onClick={() => setDate(today)}>Hoy</button>}
                </div>
                <button type="button" className="rv-line rv-line--main" onClick={() => { setOk(null); setError(null); setForm(blank(date)); }}>Nueva reserva</button>
            </header>
            <p className="rv-meta rv-daytitle">{dayTitle(date)} · {active.length} {active.length === 1 ? "reserva" : "reservas"} · {active.reduce((n, r) => n + r.guests, 0)} comensales</p>
            {error && <p className="rv-notice" role="alert">{error}</p>}
            {ok && <p className="rv-ok" role="status">{ok}</p>}
            {!day ? <p className="rv-meta">Cargando…</p> : !list.length ? <p className="rv-meta">No hay reservas para este día.</p> : (
                <ul className="rv-list">
                    {list.map((r) => {
                        const late = r.status === "confirmada" && now >= new Date(r.noShowAlertAt).getTime();
                        const started = now >= new Date(r.startAt).getTime();
                        const tel = telHref(r.phone);
                        return (
                            <li key={r.id} className={`rv-row rv-row--${r.status} ${late ? "rv-row--late" : ""} ${r.special ? "rv-row--event" : ""}`}>
                                <div className="rv-row-time">
                                    <span className="rv-row-hour">{r.time}</span>
                                    <span className="rv-meta">hasta {hm(r.endAt, tz)}</span>
                                </div>
                                <div className="rv-row-main">
                                    <p className="rv-row-name">{r.name} · {r.guests} pers. · Mesa {r.tableLabels.join(", ")}</p>
                                    <p className="rv-row-sub">
                                        <span className="rv-row-status">{late ? `No llegó · ${Math.round((now - new Date(r.startAt).getTime()) / 60000)} min` : STATUS[r.status]}</span>
                                        {r.special && <span className="rv-row-event"> · Evento: {r.special.title} · {money(r.special.pricePerPersonCents, currency)} por persona</span>}
                                        {r.phone && (tel ? <> · <a className="rv-tel" href={tel}>{r.phone}</a></> : ` · ${r.phone}`)}
                                    </p>
                                    {r.note && <p className="rv-row-sub">“{r.note}”</p>}
                                    <p className="rv-row-sub rv-meta">Cargó {r.createdBy}{r.updatedBy ? ` · editó ${r.updatedBy}` : ""}{r.closedBy ? ` · ${STATUS[r.status].toLowerCase()} por ${r.closedBy.name}` : ""}</p>
                                    {acting?.id === r.id && (
                                        <div className="rv-confirm">
                                            <label className="rv-field rv-field--pin"><span>Clave</span>
                                                <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} autoFocus
                                                    onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))}
                                                    onKeyDown={(e) => { if (e.key === "Enter") runClose(); }} /></label>
                                            <button type="button" className="rv-line rv-line--danger" disabled={busy} onClick={runClose}>{acting.action === "cancel" ? "Cancelar reserva" : "Marcar no vino"}</button>
                                            <button type="button" className="rv-act" onClick={() => { setActing(null); setPin(""); }}>Volver</button>
                                        </div>
                                    )}
                                </div>
                                {r.status === "confirmada" && acting?.id !== r.id && (
                                    <div className="rv-row-acts">
                                        <button type="button" className="rv-act" onClick={() => { setOk(null); setError(null); setForm(fromReservation(r)); }}>Editar</button>
                                        {started
                                            ? <button type="button" className="rv-act rv-act--danger" onClick={() => { setActing({ id: r.id, action: "no-show" }); setPin(""); }}>No vino</button>
                                            : <button type="button" className="rv-act rv-act--danger" onClick={() => { setActing({ id: r.id, action: "cancel" }); setPin(""); }}>Cancelar</button>}
                                    </div>
                                )}
                            </li>
                        );
                    })}
                </ul>
            )}
            {api.saveSettings && day && (
                <SettingsForm value={settings ?? day.settings} busy={busy} onSave={async (s, sent) => {
                    setBusy(true); setError(null); setOk(null);
                    try {
                        const saved = await api.saveSettings!(s, sent);
                        setSettings(saved);
                        setOk("Ajustes de reservas guardados.");
                        await load();
                    } catch (e) { fail(e); } finally { setBusy(false); }
                }} />
            )}
        </section>
    );
}

// ── Alta / edición ────────────────────────────────────────────────────────────
function ReservationForm({ form, setForm, byFloor, tables, menu, currency, settings, busy, error, gapMin, onCancel, onSave }: {
    form: Form; setForm: (f: Form) => void; byFloor: [string, ResTable[]][]; tables: ResTable[];
    menu: { currency: string; items: ResMenuItem[] } | null; currency: string; settings: ReservationSettings | null;
    busy: boolean; error: string | null; gapMin: number;
    onCancel: () => void; onSave: (body: ReservationBody, pin: string) => void;
}) {
    const [pin, setPin] = useState("");
    const [local, setLocal] = useState<string | null>(null);
    const [query, setQuery] = useState<Record<string, string>>({});
    const set = (patch: Partial<Form>) => setForm({ ...form, ...patch });
    const seats = tables.filter((t) => form.tableKeys.includes(t.key)).reduce((n, t) => n + t.seats, 0);
    const defDuration = form.hasSpecial ? settings?.specialDurationMin ?? 180 : settings?.durationMin ?? 90;
    const setStep = (key: string, patch: Partial<FStep>) => set({ steps: form.steps.map((s) => (s.key === key ? { ...s, ...patch } : s)) });
    const setItem = (sk: string, ik: string, patch: Partial<FItem>) =>
        set({ steps: form.steps.map((s) => (s.key === sk ? { ...s, items: s.items.map((i) => (i.key === ik ? { ...i, ...patch } : i)) } : s)) });
    const addCarta = (sk: string, m: ResMenuItem) => setStep(sk, {
        items: [...(form.steps.find((s) => s.key === sk)?.items ?? []), {
            key: newKey("i"), menuItemId: m.id, name: m.name, station: m.station === "barra" ? "barra" : "cocina", drink: m.course === "bebida",
            allergens: m.allergens, noAllergens: false, perPerson: true, qty: 1, extra: toInput(m.priceCents), note: "",
        }],
    });
    const addCustom = (sk: string) => setStep(sk, {
        items: [...(form.steps.find((s) => s.key === sk)?.items ?? []), {
            key: newKey("i"), menuItemId: null, name: "", station: "cocina", drink: false, allergens: [], noAllergens: false, perPerson: true, qty: 1, extra: "", note: "",
        }],
    });
    const toggleSpecial = () => set({
        hasSpecial: !form.hasSpecial,
        steps: !form.hasSpecial && !form.steps.length ? [{ key: newKey("s"), name: "Entrada", items: [] }, { key: newKey("s"), name: "Principal", items: [] }, { key: newKey("s"), name: "Postre", items: [] }] : form.steps,
    });
    const price = parseCents(form.price);

    // Misma revisión que el back, para avisar antes de pedir la clave
    const build = (): ReservationBody | string => {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(form.date)) return "Elegí el día.";
        if (!/^([01]\d|2[0-3]):[0-5]\d$/.test(form.time)) return "Elegí la hora.";
        if (!form.tableKeys.length) return "Elegí al menos una mesa.";
        if (!form.name.trim()) return "Escribí el nombre de la reserva.";
        if (form.phone && !/^[+0-9 ()-]{0,24}$/.test(form.phone)) return "El teléfono solo puede tener números, espacios, + ( ) y -.";
        let special: SpecialBody | null = null;
        if (form.hasSpecial) {
            if (!form.title.trim()) return "Poné un nombre al menú especial.";
            if (price === null) return "Escribí el precio por persona del menú.";
            const steps = form.steps.filter((s) => s.items.length);
            if (!steps.length) return "El menú especial necesita al menos un plato.";
            const out: SpecialBody["steps"] = [];
            for (const s of steps) {
                if (!s.name.trim()) return "Cada paso del menú necesita un nombre.";
                const items: ItemBody[] = [];
                for (const i of s.items) {
                    const extra = parseCents(i.extra);
                    if (!i.menuItemId) {
                        if (!i.name.trim()) return `Escribí el nombre del plato creado en “${s.name}”.`;
                        if (extra === null) return `Escribí el precio de un extra de ${i.name}.`;
                        if (!i.allergens.length && !i.noAllergens) return `Marcá los alérgenos de ${i.name} (o “Sin alérgenos”).`;
                        items.push({ key: i.key, menuItemId: null, name: i.name.trim(), station: i.station, drink: i.drink, allergens: i.allergens, noAllergens: i.noAllergens, perPerson: i.perPerson, qty: i.qty, extraCents: extra, note: i.note.trim() });
                    } else {
                        items.push({ key: i.key, menuItemId: i.menuItemId, perPerson: i.perPerson, qty: i.qty, ...(extra !== null ? { extraCents: extra } : {}), note: i.note.trim() });
                    }
                }
                out.push({ key: s.key, name: s.name.trim(), items });
            }
            special = { title: form.title.trim(), pricePerPersonCents: price, steps: out };
        }
        return {
            date: form.date, time: form.time, ...(form.duration ? { durationMin: form.duration } : {}), tableKeys: form.tableKeys, guests: form.guests,
            name: form.name.trim(), phone: form.phone.trim(), note: form.note.trim(), special,
        };
    };
    const submit = () => {
        const b = build();
        if (typeof b === "string") return setLocal(b);
        if (!PIN_RE.test(pin)) return setLocal("Escribí la clave para guardar.");
        setLocal(null);
        const sent = pin;
        setPin("");
        onSave(b, sent);
    };

    return (
        <section className="rv" aria-label={form.id ? "Editar reserva" : "Nueva reserva"}>
            <header className="rv-head">
                <h2 className="rv-title">{form.id ? "Editar reserva" : "Nueva reserva"}</h2>
                <button type="button" className="rv-act" onClick={onCancel}>Volver a la agenda</button>
            </header>
            <div className="rv-grid">
                <label className="rv-field"><span>Día</span><input type="date" value={form.date} onChange={(e) => set({ date: e.target.value })} /></label>
                <label className="rv-field"><span>Hora</span><input type="time" step={300} value={form.time} onChange={(e) => set({ time: e.target.value })} /></label>
                <label className="rv-field"><span>Duración</span>
                    <select value={form.duration ?? ""} onChange={(e) => set({ duration: e.target.value ? Number(e.target.value) : null })}>
                        <option value="">La del local ({defDuration} min)</option>
                        {DURATIONS.map((d) => <option key={d} value={d}>{d >= 60 ? `${Math.floor(d / 60)} h${d % 60 ? ` ${d % 60} min` : ""}` : `${d} min`}</option>)}
                    </select></label>
                <div className="rv-field"><span>Comensales</span>
                    <div className="rv-qty" role="group" aria-label="Comensales">
                        <button type="button" onClick={() => set({ guests: Math.max(1, form.guests - 1) })} aria-label="Uno menos">−</button>
                        <span>{form.guests}</span>
                        <button type="button" onClick={() => set({ guests: Math.min(50, form.guests + 1) })} aria-label="Uno más">+</button>
                    </div>
                </div>
                <label className="rv-field rv-field--wide"><span>Nombre</span><input maxLength={60} value={form.name} onChange={(e) => set({ name: e.target.value })} autoComplete="off" /></label>
                <label className="rv-field" title="Lo ven solo Caja y el dueño"><span>Teléfono · solo Caja y dueño</span><input inputMode="tel" maxLength={24} value={form.phone} onChange={(e) => set({ phone: e.target.value })} autoComplete="off" /></label>
                <label className="rv-field rv-field--wide"><span>Nota</span><input maxLength={200} value={form.note} onChange={(e) => set({ note: e.target.value })} placeholder="Cumpleaños, trona, terraza…" /></label>
            </div>

            <fieldset className="rv-tables">
                <legend className="rv-label">Mesas {form.tableKeys.length > 0 && <span className="rv-meta"> · {seats} lugares{form.guests > seats ? " · faltan lugares para todos" : ""}</span>}</legend>
                {byFloor.map(([floor, list]) => (
                    <div key={floor} className="rv-floor">
                        {byFloor.length > 1 && <p className="rv-meta">{floor}</p>}
                        <div className="rv-checks">
                            {list.map((t) => (
                                <label key={t.key} className="rv-check">
                                    <input type="checkbox" checked={form.tableKeys.includes(t.key)}
                                        onChange={() => set({ tableKeys: form.tableKeys.includes(t.key) ? form.tableKeys.filter((k) => k !== t.key) : form.tableKeys.length < 6 ? [...form.tableKeys, t.key] : form.tableKeys })} />
                                    <span>Mesa {t.label} <span className="rv-meta">· {t.seats}</span></span>
                                </label>
                            ))}
                        </div>
                    </div>
                ))}
                <p className="rv-meta">La misma mesa no puede tener otra reserva a menos de {gapMin} min del fin de esta. Hasta 6 mesas por reserva.</p>
            </fieldset>

            <label className="rv-check rv-check--big">
                <input type="checkbox" checked={form.hasSpecial} onChange={toggleSpecial} />
                <span>Menú especial (evento): precio cerrado por persona</span>
            </label>
            {form.hasSpecial && (
                <div className="rv-special">
                    <div className="rv-grid">
                        <label className="rv-field rv-field--wide"><span>Nombre del menú</span><input maxLength={60} value={form.title} onChange={(e) => set({ title: e.target.value })} placeholder="Cena aniversario" /></label>
                        <label className="rv-field"><span>Precio por persona</span><input inputMode="decimal" value={form.price} onChange={(e) => set({ price: e.target.value })} placeholder="45,00" /></label>
                        <p className="rv-meta rv-field--wide">{price !== null ? `${form.guests} × ${money(price, currency)} = ${money(price * form.guests, currency)}. Lo que pidan fuera del menú se cobra aparte.` : "Lo que pidan fuera del menú se cobra aparte."}</p>
                    </div>
                    {form.steps.map((s, si) => {
                        const q = (query[s.key] ?? "").trim().toLowerCase();
                        const found = q && menu ? menu.items.filter((m) => m.name.toLowerCase().includes(q)).slice(0, 8) : [];
                        return (
                            <div key={s.key} className="rv-step">
                                <div className="rv-step-head">
                                    <label className="rv-field rv-step-name"><span>Paso {si + 1}</span><input maxLength={40} value={s.name} onChange={(e) => setStep(s.key, { name: e.target.value })} /></label>
                                    <button type="button" className="rv-act rv-act--danger" onClick={() => set({ steps: form.steps.filter((x) => x.key !== s.key) })}>Quitar paso</button>
                                </div>
                                <ul className="rv-items">
                                    {s.items.map((i) => (
                                        <li key={i.key} className="rv-item">
                                            <div className="rv-item-row">
                                                {i.menuItemId
                                                    ? <p className="rv-item-name">{i.name} <span className="rv-meta">· de la carta · {i.station === "barra" ? "barra" : "cocina"}{i.allergens.length ? ` · ${i.allergens.map((a) => ALLERGENS[a] ?? a).join(", ")}` : ""}</span></p>
                                                    : <label className="rv-field rv-item-grow"><span>Plato creado para esta reserva</span><input maxLength={60} value={i.name} onChange={(e) => setItem(s.key, i.key, { name: e.target.value })} /></label>}
                                                <button type="button" className="rv-act rv-act--danger" onClick={() => setStep(s.key, { items: s.items.filter((x) => x.key !== i.key) })}>Quitar</button>
                                            </div>
                                            <div className="rv-item-opts">
                                                <label className="rv-check"><input type="checkbox" checked={i.perPerson} onChange={() => setItem(s.key, i.key, { perPerson: !i.perPerson })} /><span>Uno por persona</span></label>
                                                {!i.perPerson && (
                                                    <div className="rv-qty" role="group" aria-label={`Cantidad de ${i.name || "plato"}`}>
                                                        <button type="button" onClick={() => setItem(s.key, i.key, { qty: Math.max(1, i.qty - 1) })} aria-label="Uno menos">−</button>
                                                        <span>{i.qty}</span>
                                                        <button type="button" onClick={() => setItem(s.key, i.key, { qty: Math.min(50, i.qty + 1) })} aria-label="Uno más">+</button>
                                                    </div>
                                                )}
                                                <label className="rv-field rv-field--small"><span>Precio de un extra</span><input inputMode="decimal" value={i.extra} onChange={(e) => setItem(s.key, i.key, { extra: e.target.value })} /></label>
                                                {!i.menuItemId && (
                                                    <>
                                                        <label className="rv-field rv-field--small"><span>Va a</span>
                                                            <select value={i.station} onChange={(e) => setItem(s.key, i.key, { station: e.target.value === "barra" ? "barra" : "cocina" })}>
                                                                <option value="cocina">Cocina</option><option value="barra">Barra</option>
                                                            </select></label>
                                                        <label className="rv-check"><input type="checkbox" checked={i.drink} onChange={() => setItem(s.key, i.key, { drink: !i.drink })} /><span>Es bebida (sale al sentar)</span></label>
                                                    </>
                                                )}
                                                <label className="rv-field rv-item-grow"><span>Nota para cocina</span><input maxLength={120} value={i.note} onChange={(e) => setItem(s.key, i.key, { note: e.target.value })} /></label>
                                            </div>
                                            {!i.menuItemId && (
                                                <fieldset className="rv-allergens">
                                                    <legend className="rv-label">Alérgenos (obligatorio)</legend>
                                                    <div className="rv-checks">
                                                        {Object.entries(ALLERGENS).map(([k, label]) => (
                                                            <label key={k} className="rv-check">
                                                                <input type="checkbox" checked={i.allergens.includes(k)} disabled={i.noAllergens}
                                                                    onChange={() => setItem(s.key, i.key, { allergens: i.allergens.includes(k) ? i.allergens.filter((x) => x !== k) : [...i.allergens, k] })} />
                                                                <span>{label}</span>
                                                            </label>
                                                        ))}
                                                        <label className="rv-check rv-check--strong">
                                                            <input type="checkbox" checked={i.noAllergens} onChange={() => setItem(s.key, i.key, { noAllergens: !i.noAllergens, allergens: [] })} />
                                                            <span>Sin alérgenos</span>
                                                        </label>
                                                    </div>
                                                </fieldset>
                                            )}
                                        </li>
                                    ))}
                                </ul>
                                <div className="rv-add">
                                    <label className="rv-field rv-item-grow"><span>Sumar de la carta</span>
                                        <input type="search" value={query[s.key] ?? ""} onChange={(e) => setQuery({ ...query, [s.key]: e.target.value })} placeholder="Buscar plato…" /></label>
                                    <button type="button" className="rv-act" onClick={() => addCustom(s.key)}>Crear plato nuevo</button>
                                </div>
                                {found.length > 0 && (
                                    <ul className="rv-found">
                                        {found.map((m) => (
                                            <li key={m.id}><button type="button" className="rv-found-item" onClick={() => { addCarta(s.key, m); setQuery({ ...query, [s.key]: "" }); }}>
                                                <span>{m.name} <span className="rv-meta">· {m.category}</span></span><span>{money(m.priceCents, currency)}</span>
                                            </button></li>
                                        ))}
                                    </ul>
                                )}
                                {q && !found.length && <p className="rv-meta">Nada coincide en la carta. Podés crear el plato.</p>}
                            </div>
                        );
                    })}
                    {form.steps.length < 6 && <button type="button" className="rv-line" onClick={() => set({ steps: [...form.steps, { key: newKey("s"), name: "", items: [] }] })}>Sumar paso</button>}
                </div>
            )}

            <div className="rv-save">
                <label className="rv-field rv-field--pin"><span>Clave</span>
                    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin}
                        onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} onKeyDown={(e) => { if (e.key === "Enter") submit(); }} /></label>
                <button type="button" className="rv-line rv-line--main" disabled={busy} onClick={submit}>{busy ? "Guardando…" : form.id ? "Guardar cambios" : "Guardar reserva"}</button>
                <button type="button" className="rv-act" onClick={onCancel}>Cancelar</button>
            </div>
            {(local || error) && <p className="rv-notice" role="alert">{local ?? error}</p>}
        </section>
    );
}

// ── Ajustes (solo el dueño) ──────────────────────────────────────────────────
function SettingsForm({ value, busy, onSave }: { value: ReservationSettings; busy: boolean; onSave: (s: ReservationSettings, pin: string) => void }) {
    const [s, setS] = useState(value);
    const [pin, setPin] = useState("");
    useEffect(() => setS(value), [value]);
    const num = (k: keyof ReservationSettings, v: string) => setS({ ...s, [k]: Number(v.replace(/\D/g, "").slice(0, 3)) || 0 });
    const fields: [keyof ReservationSettings, string][] = [
        ["durationMin", "Duración normal (min)"], ["specialDurationMin", "Con menú especial (min)"],
        ["noShowAlertMin", "Aviso de “no llegó” (min)"], ["keepDays", "Días que se guardan"],
    ];
    return (
        <details className="rv-settings">
            <summary className="rv-label">Ajustes de reservas de este local</summary>
            <div className="rv-grid">
                {fields.map(([k, label]) => (
                    <label key={k} className="rv-field rv-field--small"><span>{label}</span><input inputMode="numeric" value={String(s[k])} onChange={(e) => num(k, e.target.value)} /></label>
                ))}
            </div>
            <p className="rv-meta">Pasados los días, la reserva se borra sola con el nombre y el teléfono (datos personales).</p>
            <div className="rv-save">
                <label className="rv-field rv-field--pin"><span>Clave de firma</span>
                    <input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
                <button type="button" className="rv-line rv-line--main" disabled={busy || !PIN_RE.test(pin)} onClick={() => { const p = pin; setPin(""); onSave(s, p); }}>Guardar ajustes</button>
            </div>
        </details>
    );
}