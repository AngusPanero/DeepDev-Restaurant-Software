import { useCallback, useEffect, useMemo, useState } from "react";
import { http, readApiError, type Ctx } from "../shared/adminShared";
import { nameOf, useMenu } from "../carta/menuData";
import { Reservations, reservationMessage, type DayList, type ReservationsApi, type ResMenuItem, type ResTable } from "../../encargado/Reservations";
import type { FullReservation, ReservationSettings } from "../../local/deviceApi";

// ═════════════════════════════════════════════════════════════════════════════
//  Reservas de mesa (panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
// La misma agenda que la pantalla de caja, con la clave de firma del dueño.
// Mesas del plano del local y platos de la carta para armar el menú especial.
// El back valida todo (mesas, 30 min entre reservas, precios, alérgenos).
interface PlanResp { floors: { name: string; tables: { key: string; label: string; seats: number }[] }[] }

export function ReservasSection({ ctx }: { ctx: Ctx }) {
    const branches = ctx.data.branches.filter((b) => b.status === "active");
    const [branchId, setBranchId] = useState(branches[0]?.id ?? "");
    const [tables, setTables] = useState<ResTable[]>([]);
    const [planError, setPlanError] = useState<string | null>(null);
    const { data: menuData } = useMenu(ctx);

    // Errores: los de reservas con su texto; sesión vencida → afuera
    const errorText = useCallback((e: unknown) => {
        const data = (e as { response?: { data?: Record<string, unknown> } })?.response?.data ?? {};
        return reservationMessage(data.code, data) ?? readApiError(e).message;
    }, []);
    const onFatal = useCallback((e: unknown) => { const r = readApiError(e); if (r.sessionLost) ctx.onApiError(r); }, [ctx]);

    useEffect(() => {
        if (!branchId) return;
        let alive = true;
        setTables([]); setPlanError(null);
        http.get<PlanResp>(`/admin/branches/${encodeURIComponent(branchId)}/floor-plan`)
            .then(({ data }) => {
                if (!alive) return;
                setTables((data.floors || []).flatMap((f) => f.tables.map((t) => ({ key: t.key, label: t.label, seats: t.seats, floor: f.name }))));
            })
            .catch((e) => { if (alive) { onFatal(e); setPlanError(readApiError(e).message); } });
        return () => { alive = false; };
    }, [branchId, onFatal]);

    const api: ReservationsApi = useMemo(() => {
        const b = encodeURIComponent(branchId);
        return {
            list: async (date) => (await http.get<DayList>(`/admin/branches/${b}/reservations`, { params: { date } })).data,
            save: async (id, body, pin) => (await (id
                ? http.put<{ reservation: FullReservation; overSeats?: boolean }>(`/admin/reservations/${encodeURIComponent(id)}`, { ...body, pin })
                : http.post<{ reservation: FullReservation; overSeats?: boolean }>(`/admin/branches/${b}/reservations`, { ...body, pin }))).data,
            close: async (id, action, pin) => { await http.post(`/admin/reservations/${encodeURIComponent(id)}/${action}`, { pin }); },
            saveSettings: async (s, pin) => (await http.put<{ settings: ReservationSettings }>(`/admin/branches/${b}/reservation-settings`, { ...s, pin })).data.settings,
        };
    }, [branchId]);

    const menu = useMemo(() => menuData ? {
        currency: menuData.currency,
        items: menuData.items.filter((i) => i.active && (!i.branchIds.length || i.branchIds.includes(branchId))).map((i): ResMenuItem => ({
            id: i.id, name: nameOf(i.names, menuData.languages), priceCents: i.priceCents, course: i.course, station: i.station, allergens: i.allergens,
            category: nameOf(menuData.categories.find((c) => c.id === i.categoryId)?.names ?? {}, menuData.languages),
        })),
    } : null, [menuData, branchId]);

    return (
        <section className="ad-section" aria-labelledby="ad-rv-title">
            <header className="ad-head">
                <div>
                    <p className="ad-kicker"><span>09</span> / Reservas</p>
                    <h1 id="ad-rv-title" className="ad-title">Reservas de mesa</h1>
                </div>
                {branches.length > 1 && (
                    <label className="ad-field"><span className="ad-label">Local</span>
                        <select className="ad-input" value={branchId} onChange={(e) => setBranchId(e.target.value)}>
                            {branches.map((b) => <option key={b.id} value={b.id}>{b.name}</option>)}
                        </select></label>
                )}
            </header>
            <p className="ad-text">Caja también las carga desde su pantalla. Una reserva no bloquea la mesa: el camarero ve hasta qué hora la puede usar. Con menú especial, la mesa se marca como evento para todos y cocina lo ve 3 horas antes.</p>
            {planError && <p className="ad-notice ad-notice--error" role="alert">{planError}</p>}
            {!branchId ? <p className="ad-meta">Primero creá un local.</p>
                : !tables.length && !planError ? <p className="ad-meta">Cargando el plano… (si el local no tiene mesas, dibujalas en Plano)</p>
                    : <Reservations key={branchId} api={api} tables={tables} menu={menu} errorText={errorText} onFatal={onFatal} title="Agenda"
                        timezone={branches.find((b) => b.id === branchId)?.timezone} />}
        </section>
    );
}