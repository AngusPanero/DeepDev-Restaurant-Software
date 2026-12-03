import { useCallback, useEffect, useState, type ReactNode } from "react";
import { OrderComposer } from "./OrderComposer";
import { PaymentForm, PaymentsList, QrView } from "./PaymentForm";
import { MoveForm, type MovePreselect } from "./MoveForm";
import type { SavedDraft } from "./useDrafts";
import { ReceiptView } from "./ReceiptView";
import { PinModal } from "./PinModal";
import { Sheet } from "./Sheet";
import { ClubPanel, loadClubConfig } from "./ClubPanel";
import { PriceForm } from "../encargado/PriceForm";
import { SignerField, signerBody, signerReady, type SignerValue } from "../encargado/SignerField";
import { DeviceError, PAY_LABELS, TABLE_STATES, VOID_REASONS, activeQty, durationText, hhmm, messageFor, minutesUntil, money, nextReservation, opId, signedFetch, tableState, type DeviceMenu, type ClubConfig, type PrintStation, type ReprintTicket, STATION_LABELS, type DraftLine, type LedgerPayment, type Order, type OrderLine, type PlanReservation, type Receipt, type Signer, type TableSession, type TableSpecial } from "./deviceApi";
import type { PickedTable } from "./FloorView";
import "./tablePanel.css";

// ─────────────────────────────────────────────────────────────────────────────
// Una mesa: abrirla, sumar comandas (con vista previa), ver la cuenta, anular,
// cobrar y cerrar. Se refresca cada 8 s: cualquier camarero puede sumar a la
// misma mesa desde otro equipo.
//
// Reservas: no impiden abrir. Si hay una en la próxima hora, se avisa hasta
// cuándo hay que liberar la mesa. "Sentar reserva" abre la mesa con sus
// comensales y, si tiene menú especial, lo carga (el camarero solo suma).
// "No vino" lo marcan Caja o el dueño, con su clave.
// ─────────────────────────────────────────────────────────────────────────────
type Tab = "agregar" | "cuenta" | "cobrar";
const REFRESH_MS = 8000;

// En la caja (desk): quién puede firmar, quién está adentro y si puede cambiar precios
export interface DeskInfo { signers: Signer[]; currentId: string; canEditPrice: boolean }
type Sheet = { kind: "move"; preselect: MovePreselect } | { kind: "price"; orderId: string; line: OrderLine } | { kind: "reprint"; order: Order; n: number } | null;

export function TablePanel({ keys, table, menu, draft, setDraft, onChanged, onClose, onError, desk, prefKey, split, savedDraft, onKeepSaved, onDiscardSaved, reservations, skewMs = 0 }: {
    keys: CryptoKeyPair; table: PickedTable; menu: DeviceMenu | null; draft: DraftLine[]; setDraft: (d: DraftLine[]) => void;
    onChanged: () => void; onClose: () => void; onError: (e: unknown) => void; desk?: DeskInfo;
    prefKey?: string; // id del empleado (preferencias visuales en este equipo)
    // Caja ancha: recibe el panel "Agregar" y el panel de la cuenta para ubicarlos en columnas
    split?: (add: ReactNode, detail: ReactNode) => ReactNode;
    // Vista previa que quedó guardada en el equipo sin enviar (hasta 5 min): conservar o borrar
    savedDraft?: SavedDraft | null; onKeepSaved?: () => void; onDiscardSaved?: () => void;
    reservations?: PlanReservation[]; skewMs?: number; // reservas del plano (y diferencia con el reloj del servidor)
}) {
    const [session, setSession] = useState<TableSession | null>(null);
    const [orders, setOrders] = useState<Order[]>([]);
    const [loaded, setLoaded] = useState(false);
    const [tab, setTab] = useState<Tab>("cuenta");
    const [guests, setGuests] = useState(table.seats || 2);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [closing, setClosing] = useState(false); // modal de clave para cerrar la mesa
    const [sheet, setSheet] = useState<Sheet>(null);
    const [receipt, setReceipt] = useState<{ data: Receipt; printed: boolean } | null>(null);
    const [sendSigner, setSendSigner] = useState<SignerValue>({ employeeId: desk?.currentId ?? "", pin: "" });
    const [tableSpecial, setTableSpecial] = useState<TableSpecial | null>(null);
    const [noShow, setNoShow] = useState<PlanReservation | null>(null); // modal de clave para "No vino"
    const currency = menu?.currency ?? "EUR";
    const tk = encodeURIComponent(table.key);

    const load = useCallback(async () => {
        try {
            const d = await signedFetch<{ session: TableSession | null; orders: Order[]; reservation?: TableSpecial | null }>(keys, "GET", `/device/tables/${tk}`);
            setSession(d.session);
            setOrders(d.orders || []);
            setTableSpecial(d.reservation ?? null);
            setLoaded(true);
        } catch (e) {
            onError(e);
            if (!loaded) setError(messageFor(e));
        }
    }, [keys, tk, onError, loaded]);

    useEffect(() => {
        setLoaded(false); setSession(null); setOrders([]); setError(null); setOk(null); setTableSpecial(null);
        setGuests(table.seats || 2);
    }, [table.key, table.seats]);
    useEffect(() => { load(); }, [table.key]); // eslint-disable-line react-hooks/exhaustive-deps
    useEffect(() => {
        const id = window.setInterval(() => { if (document.visibilityState === "visible") load(); }, REFRESH_MS);
        return () => window.clearInterval(id);
    }, [load]);
    // Pestaña inicial: si hay algo en la vista previa o la mesa está vacía, a agregar
    useEffect(() => { if (loaded) setTab(draft.length || !orders.length ? "agregar" : "cuenta"); }, [loaded]); // eslint-disable-line react-hooks/exhaustive-deps

    const act = async (fn: () => Promise<void>, done?: string) => {
        setBusy(true); setError(null); setOk(null);
        try {
            await fn();
            if (done) setOk(done);
            onChanged();
            await load();
        } catch (e) {
            setError(messageFor(e));
            onError(e);
            await load();
        } finally {
            setBusy(false);
        }
    };

    const open = () => act(async () => {
        const d = await signedFetch<{ upcoming?: { startAt: string; name: string; guests: number; special: string | null } | null }>(keys, "POST", `/device/tables/${tk}/open`, { guests });
        setTab("agregar");
        // Reserva en la próxima hora: se abre igual, pero queda dicho hasta cuándo
        if (d.upcoming) setOk(`Mesa abierta. Hay una reserva a las ${hhmm(d.upcoming.startAt)} (${d.upcoming.name}, ${d.upcoming.guests} pers.${d.upcoming.special ? ` · Evento` : ""}): liberala antes de esa hora.`);
    });
    // Reservas de esta mesa
    const now = Date.now() + skewMs;
    const upcoming = nextReservation(reservations, table.key);
    const upMins = upcoming ? minutesUntil(upcoming.startAt, now) : null;
    const upLate = !!upcoming && now >= new Date(upcoming.noShowAlertAt).getTime();
    const canSeat = !!upcoming && now >= new Date(upcoming.startAt).getTime() - 3 * 3600_000 && now <= new Date(upcoming.endAt).getTime();
    const seatedRes = session?.reservationId ? reservations?.find((r) => r.id === session.reservationId) : undefined;
    const seat = (r: PlanReservation) => act(async () => {
        await signedFetch(keys, "POST", `/device/reservations/${encodeURIComponent(r.id)}/seat`, { tableKey: table.key });
        setTab(r.special ? "cuenta" : "agregar");
    }, r.special ? `Reserva de ${r.name} sentada: el menú especial ya está en la cuenta (bebidas en marcha, el resto en espera).` : `Reserva de ${r.name} sentada.`);
    const markNoShow = async (pin: string) => {
        if (!noShow) return;
        await signedFetch(keys, "POST", `/device/reservations/${encodeURIComponent(noShow.id)}/no-show`, { pin });
        setOk(`Reserva de ${noShow.name} marcada como “no vino”. La mesa queda libre de esa reserva.`);
        setNoShow(null);
        onChanged();
    };
    // Un id por envío: si se corta la wifi y se reintenta, la comanda no se duplica
    const [sendOp, setSendOp] = useState(opId);
    // Recibo impreso y nada pagado: antes de sumar se pregunta (el back también lo exige)
    const [askPending, setAskPending] = useState(false);
    const receiptPending = !!session?.billRequest && session.paidCents === 0;
    const send = (confirmed = false) => {
        if (desk && !signerReady(sendSigner, desk.currentId)) return setError("Falta la clave de quien envía la comanda.");
        if (receiptPending && !confirmed) { setAskPending(true); return; }
        const signer = desk ? signerBody(sendSigner, desk.currentId) : {};
        if (desk) setSendSigner((v) => ({ ...v, pin: "" }));
        setAskPending(false);
        return sendNow(signer, confirmed);
    };
    const sendNow = async (signer: Record<string, unknown>, confirmed: boolean) => {
        setBusy(true); setError(null); setOk(null);
        try {
            await signedFetch(keys, "POST", `/device/tables/${tk}/orders`, {
                ...signer,
                clientOpId: sendOp,
                ...(confirmed ? { confirmPending: true } : {}),
                lines: draft.map((d) => ({
                    itemId: d.itemId, qty: d.qty, options: d.options,
                    ...(d.note ? { note: d.note } : {}), ...(d.hold ? { hold: true } : {}), ...(d.set ? { set: d.set } : {}),
                    ...(d.res ? { res: { itemKey: d.res.itemKey } } : {}),
                })),
            });
            setDraft([]);
            setSendOp(opId());
            setTab("cuenta");
            setOk(confirmed ? "Comanda enviada. La mesa salió de “Esperando cobro”." : "Comanda enviada.");
            onChanged();
        } catch (e) {
            // Otro equipo imprimió el recibo mientras tanto: se pregunta acá
            if (e instanceof DeviceError && e.code === "BILL_PENDING") setAskPending(true);
            else { setError(messageFor(e)); onError(e); }
        } finally {
            setBusy(false);
            load();
        }
    };
    // Cerrar con la clave del modal (si falla, el error queda en el modal)
    const close = async (pin: string) => {
        const d = await signedFetch<{ club?: { stamp: boolean; points: number } | null }>(keys, "POST", `/device/tables/${tk}/close`, { pin });
        setClosing(false);
        setClubOpen(false);
        // Lo que sumó el club lo decide el servidor con lo cobrado (acá solo se informa)
        const club = d.club ? [d.club.stamp ? "+1 visita" : "", d.club.points ? `+${d.club.points} puntos` : ""].filter(Boolean).join(", ") : "";
        setOk(`Mesa ${table.label} cerrada y guardada.${d.club ? ` Club: ${club || "sin visita nueva (ya vino hoy o no llegó al mínimo)"}.` : ""}`);
        onChanged();
        await load();
    };
    // Recibo: imprimir (deja la mesa "esperando cobro") o solo verlo. Sin impresora todavía:
    // el back registra el pedido y el equipo lo muestra en pantalla.
    const printReceipt = () => act(async () => {
        const d = await signedFetch<{ receipt: Receipt; session: TableSession }>(keys, "POST", `/device/tables/${tk}/receipt`, {});
        setReceipt({ data: d.receipt, printed: true });
    }, `Mesa ${table.label}: recibo pedido. Queda en “Esperando cobro”.`);
    const viewReceipt = async () => {
        setError(null);
        try {
            const d = await signedFetch<{ receipt: Receipt }>(keys, "GET", `/device/tables/${tk}/receipt`);
            setReceipt({ data: d.receipt, printed: false });
        } catch (e) {
            setError(messageFor(e));
            onError(e);
        }
    };
    const sheetDone = (msg: string) => { setSheet(null); setOk(msg); setError(null); onChanged(); load(); };
    const fire = (ids: string[], label: string) => act(async () => {
        await signedFetch(keys, "POST", `/device/tables/${tk}/lines/fire`, { lineIds: ids });
    }, `${label}: marchado.`);
    const markServed = async (ids: string[], served: boolean) => {
        // Optimista: se marca al instante y se confirma con el servidor
        setOrders((os) => os.map((o) => ({ ...o, lines: o.lines.map((l) => (ids.includes(l.id) ? { ...l, served: served ? { at: new Date().toISOString(), by: "" } : null } : l)) })));
        try {
            await signedFetch(keys, "POST", `/device/tables/${tk}/lines/served`, { lineIds: ids, served });
        } catch (e) {
            setError(messageFor(e));
            onError(e);
        }
        load();
    };
    // Mesa abierta sin nada cargado: se libera a mano o sola a los 3 min
    // Un cupón que cubre todo deja el total en 0, pero la mesa tiene consumo (se cierra, no se libera)
    const empty = !!session && session.totalCents === 0 && session.paidCents === 0 && !session.discount;
    const neverOrdered = empty && orders.length === 0;
    // Mientras se arma la primera comanda, el equipo avisa que sigue trabajando (no se libera sola en el medio)
    useEffect(() => {
        if (!neverOrdered || !draft.length) return;
        const touch = () => signedFetch(keys, "POST", `/device/tables/${tk}/touch`, {}).catch(() => undefined);
        touch();
        const id = window.setInterval(touch, 60_000);
        return () => window.clearInterval(id);
    }, [neverOrdered, draft.length > 0, keys, tk]); // eslint-disable-line react-hooks/exhaustive-deps
    const releaseAt = neverOrdered && session
        ? new Date(Math.max(new Date(session.openedAt).getTime(), session.touchedAt ? new Date(session.touchedAt).getTime() : 0) + (session.idleReleaseMs ?? 180_000))
        : null;
    const release = () => act(async () => { await signedFetch(keys, "POST", `/device/tables/${tk}/cancel`, {}); }, `Mesa ${table.label} liberada.`);

    const due = session ? Math.max(0, session.totalCents - session.paidCents) : 0;
    // Club de fidelización (solo si el restaurante compró el módulo y lo configuró)
    const [clubConfig, setClubConfig] = useState<ClubConfig | null>(null);
    const [clubOpen, setClubOpen] = useState(false);
    useEffect(() => { loadClubConfig(keys).then(setClubConfig).catch(() => setClubConfig({ enabled: false })); }, [keys]);
    const clubOn = !!clubConfig?.enabled;
    const clubButton = clubOn && session && (
        <button type="button" className="lc-line lc-club-btn" onClick={() => setClubOpen(true)}>
            {session.club ? `${clubConfig?.name ?? "Club"} · ${session.club.name}` : clubConfig?.name ?? "Club"}
        </button>
    );
    const pendingQr = session?.pendingCents ?? 0;
    // Cobros de la mesa (registro permanente: forma de pago, estado, devoluciones)
    const [ledger, setLedger] = useState<LedgerPayment[]>([]);
    const [stripeOn, setStripeOn] = useState(true);
    // QR recién generado: lo muestra el panel (el formulario de cobro puede desaparecer al reservarse el importe)
    const [qrOpen, setQrOpen] = useState<LedgerPayment | null>(null);
    const sessionKey = session ? `${session.id}:${session.paidCents}:${pendingQr}:${session.payments?.length ?? 0}` : "";
    const loadLedger = useCallback(async () => {
        if (!session) { setLedger([]); return; }
        try {
            const d = await signedFetch<{ payments: LedgerPayment[]; stripe: boolean }>(keys, "GET", `/device/tables/${encodeURIComponent(table.key)}/payments`);
            setLedger(d.payments || []);
            setStripeOn(d.stripe !== false);
        } catch (e) { onError(e); }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [keys, table.key, sessionKey]);
    useEffect(() => { if (tab === "cobrar") loadLedger(); }, [tab, loadLedger]);
    // Seguimiento de la mesa: qué falta servir y qué está en espera (agrupado por paso del menú)
    const live = orders.flatMap((o) => o.lines).filter((l) => activeQty(l) > 0 && l.kind !== "set");
    const toServe = live.filter((l) => !l.held && !l.served);
    const heldGroups = new Map<string, string[]>();
    for (const l of live.filter((x) => x.held)) {
        const label = l.set?.stepName ? `${l.set.stepName}` : "En espera";
        heldGroups.set(label, [...(heldGroups.get(label) ?? []), l.id]);
    }

    // ── Piezas de la pantalla (en la caja ancha se reparten en dos paneles) ──
    const head = (
        <header className="lc-tp-head">
            <button type="button" className="lc-line lc-tp-back" onClick={onClose}>← Mesas</button>
            <div className="lc-tp-titlebar">
                <h2 className="lc-tp-title">Mesa {table.label}</h2>
                {empty && <button type="button" className="lc-line lc-line--danger" disabled={busy} onClick={release}>Liberar mesa</button>}
            </div>
            <p className="lc-meta">
                {!loaded ? "Cargando…" : session
                    ? `${session.guests} ${session.guests === 1 ? "persona" : "personas"} · desde las ${hhmm(session.openedAt)} · abrió ${session.openedBy}`
                    : `Libre · ${table.seats} lugares`}
            </p>
            {releaseAt && !draft.length && <p className="lc-meta lc-tp-idle">Sin nada cargado: se libera sola a las {hhmm(releaseAt.toISOString())}.</p>}
            {(seatedRes?.special || tableSpecial?.special) && (
                <p className="lc-tp-event">Evento · {seatedRes?.special?.title ?? tableSpecial?.special?.title} · reserva de {seatedRes?.name ?? tableSpecial?.name}</p>
            )}
        </header>
    );
    // Aviso de reserva (mesa libre o abierta con otra gente)
    const resNotice = upcoming && upcoming.id !== session?.reservationId && (
        <div className={`lc-tp-res ${upLate ? "lc-tp-res--late" : ""} ${upcoming.special ? "lc-tp-res--event" : ""}`} role="status">
            <p className="lc-tp-res-text">
                {upcoming.special ? "Evento · " : ""}Reserva de {upcoming.name} a las {upcoming.time} · {upcoming.guests} pers.
                {upcoming.tableLabels.length > 1 ? ` · mesas ${upcoming.tableLabels.join(", ")}` : ""}
            </p>
            <p className="lc-tp-res-sub">
                {upLate
                    ? `No llegó: pasaron ${durationText(-(upMins ?? 0))} de la hora.`
                    : session
                        ? (upMins ?? 0) <= 60 ? `Tenés que liberar la mesa antes de las ${upcoming.time}: faltan ${durationText(upMins ?? 0)}.` : `Falta ${durationText(upMins ?? 0)}.`
                        : (upMins ?? 0) <= 60 ? `Si la abrís para otra gente, tiene que quedar libre antes de las ${upcoming.time} (faltan ${durationText(upMins ?? 0)}).` : `Falta ${durationText(upMins ?? 0)}: se puede usar hasta entonces.`}
            </p>
            {(canSeat && !session) || (desk && upLate) ? (
                <div className="lc-tp-res-actions">
                    {canSeat && !session && <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={() => seat(upcoming)}>Sentar reserva</button>}
                    {desk && upLate && <button type="button" className="lc-line lc-line--danger" onClick={() => setNoShow(upcoming)}>No vino</button>}
                </div>
            ) : null}
        </div>
    );
    const savedUnits = savedDraft ? savedDraft.lines.reduce((n, l) => n + l.qty, 0) : 0;
    const savedAgo = savedDraft ? Math.max(0, Math.round((Date.now() - savedDraft.savedAt) / 60000)) : 0;
    const notices = (
        <>
            {savedDraft && !draft.length && (
                <div className="lc-tp-pending" role="alertdialog" aria-label="Comanda guardada sin enviar">
                    <p className="lc-tp-pending-text">
                        Había una comanda sin enviar en esta mesa: {savedUnits} {savedUnits === 1 ? "ítem" : "ítems"}, guardada
                        {savedDraft.by ? ` por ${savedDraft.by}` : ""} {savedAgo < 1 ? "hace menos de un minuto" : `hace ${savedAgo} min`}.
                    </p>
                    <div className="lc-tp-pending-actions">
                        <button type="button" className="lc-line lc-line--main" onClick={() => { onKeepSaved?.(); setTab("agregar"); }}>Conservarla</button>
                        <button type="button" className="lc-line lc-line--danger" onClick={onDiscardSaved}>Borrarla</button>
                    </div>
                </div>
            )}
            {resNotice}
            {error && <p className="lc-notice" role="alert">{error}</p>}
            {ok && <p className="lc-tp-ok" role="status">{ok}</p>}
        </>
    );
    const openForm = loaded && !session && (
        <div className="lc-tp-open">
            <p className="lc-tp-label">Comensales</p>
            <div className="lc-oc-qty lc-tp-guests" role="group" aria-label="Comensales">
                <button type="button" onClick={() => setGuests(Math.max(1, guests - 1))} aria-label="Uno menos">−</button>
                <span>{guests}</span>
                <button type="button" onClick={() => setGuests(Math.min(50, guests + 1))} aria-label="Uno más">+</button>
            </div>
            <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={open}>Abrir mesa</button>
        </div>
    );
    const summary = session && (
        <>
            {session.discount && (
                <p className="lc-tp-discount">
                    <span>Subtotal {money(session.grossCents ?? session.totalCents + session.discount.amountCents, currency)}</span>
                    <span>{session.discount.label} −{money(session.discount.amountCents, currency)}</span>
                </p>
            )}
            <dl className="lc-tp-totals">
                <div><dt>Total</dt><dd>{money(session.totalCents, currency)}</dd></div>
                <div><dt>Abonado</dt><dd>{money(session.paidCents, currency)}</dd></div>
                <div className={due ? "lc-tp-due" : "lc-tp-paid"}><dt>Resta</dt><dd>{money(due, currency)}</dd></div>
            </dl>
            {/* Estado de la mesa + recibo (imprimirlo la deja "esperando cobro") */}
            <div className={`lc-tp-bill lc-st--${tableState(session)}`}>
                <p className="lc-tp-bill-state"><span className="lc-legend-dot" aria-hidden="true" />{TABLE_STATES[tableState(session)]}
                    {session.billRequest && (
                        <span className="lc-meta">
                            {(session.billRequest.printCount ?? 0) > 1 ? ` · recibo impreso ×${session.billRequest.printCount}` : " · recibo impreso"}
                            {" · "}{hhmm(session.billRequest.at)} · {session.billRequest.by}</span>
                    )}
                </p>
                {session.totalCents > 0 && session.paidCents < session.totalCents && (
                    <div className="lc-tp-bill-actions">
                        <button type="button" className="lc-line" disabled={busy} onClick={printReceipt}>
                            {(session.billRequest?.printCount ?? 0) > 0 ? "Imprimir de nuevo" : "Imprimir recibo"}
                        </button>
                        {(session.billRequest?.printCount ?? 0) > 0 && <button type="button" className="lc-tp-act" onClick={viewReceipt}>Ver recibo</button>}
                    </div>
                )}
            </div>
        </>
    );
    const composer = session && (menu
        ? <OrderComposer key={tableSpecial?.id ?? "carta"} menu={menu} draft={draft} setDraft={setDraft} sending={busy} onSend={() => send()} prefKey={prefKey} quick={!!desk}
            special={tableSpecial?.special ?? null} reservationId={tableSpecial?.id}
            footExtra={(askPending || desk) ? <>
                {askPending && (
                    <div className="lc-tp-pending" role="alertdialog" aria-label="Recibo pendiente de pago">
                        <p className="lc-tp-pending-text">Ya se imprimió el recibo y la mesa no pagó nada. Si sumás esto, la mesa sale de “Esperando cobro” y el recibo queda viejo.</p>
                        <div className="lc-tp-pending-actions">
                            <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={() => send(true)}>Sumar igual</button>
                            <button type="button" className="lc-line" onClick={() => setAskPending(false)}>No, dejar como está</button>
                        </div>
                    </div>
                )}
                {desk && <SignerField signers={desk.signers} currentId={desk.currentId} value={sendSigner} onChange={setSendSigner} label="Envía" />}
            </> : undefined} />
        : <p className="lc-meta">Cargando la carta…</p>);
    const movable = orders.some((o) => o.lines.some((l) => activeQty(l) > 0));
    const moveForm = sheet?.kind === "move" && (
        <MoveForm keys={keys} fromKey={table.key} fromLabel={table.label} orders={orders} preselect={sheet.preselect} inline={!!desk}
            currency={currency} desk={desk ? { signers: desk.signers, currentId: desk.currentId } : undefined}
            onDone={sheetDone} onClose={() => setSheet(null)} onError={onError} />
    );
    const cuenta = session && (
        <div className="lc-tp-orders">
            {!orders.length && <p className="lc-meta">Todavía no se envió ninguna comanda.</p>}
            {movable && (
                <div className="lc-tp-movebar">
                    <button type="button" className="lc-line" onClick={() => setSheet({ kind: "move", preselect: { kind: "all" } })}>Mover a otra mesa…</button>
                    <span className="lc-meta">Toda la cuenta o ítems puntuales, si se cargó en la mesa equivocada.</span>
                </div>
            )}
            {/* Seguimiento de servicio (qué salió, qué marchar): es del camarero, no se muestra en la caja */}
            {!desk && live.length > 0 && (
                <div className="lc-tp-track">
                    <p className="lc-tp-label">
                        {toServe.length ? `Falta servir ${toServe.reduce((n, l) => n + activeQty(l), 0)}` : "Todo lo que está en marcha ya salió"}
                        {heldGroups.size ? ` · en espera ${[...heldGroups.values()].reduce((n, ids) => n + ids.length, 0)}` : ""}
                    </p>
                    <div className="lc-tp-track-actions">
                        {[...heldGroups.entries()].map(([label, ids]) => (
                            <button key={label} type="button" className="lc-line lc-line--main" disabled={busy} onClick={() => fire(ids, label)}>Marchar {label.toLowerCase()} ({ids.length})</button>
                        ))}
                        {toServe.length > 1 && <button type="button" className="lc-line" onClick={() => markServed(toServe.map((l) => l.id), true)}>Marcar todo como servido</button>}
                    </div>
                </div>
            )}
            {orders.map((o, i) => (
                <article key={o.id} className="lc-tp-order">
                    <div className="lc-tp-order-bar">
                        <p className="lc-tp-order-head">Comanda {i + 1} · {hhmm(o.sentAt)} · {o.sentBy}{o.movedFrom ? ` · vino de mesa ${o.movedFrom.tableLabel}` : ""}</p>
                        <div className="lc-tp-order-acts">
                            {o.lines.some((l) => l.kind !== "set" && activeQty(l) > 0) && (
                                <button type="button" className="lc-tp-act" onClick={() => setSheet({ kind: "reprint", order: o, n: i + 1 })}>Reimprimir</button>
                            )}
                            {o.lines.some((l) => activeQty(l) > 0) && !o.lines.some((l) => l.special) && (
                                <button type="button" className="lc-tp-act" onClick={() => setSheet({ kind: "move", preselect: { kind: "order", orderId: o.id } })}>Mover comanda</button>
                            )}
                        </div>
                    </div>
                    {(o.reprints?.length ?? 0) > 0 && (
                        <p className="lc-meta lc-tp-reprinted">
                            Reimpresa {o.reprints!.length === 1 ? "1 vez" : `${o.reprints!.length} veces`} · última {hhmm(o.reprints![o.reprints!.length - 1].at)} · {o.reprints![o.reprints!.length - 1].by}
                            {" · "}{o.reprints![o.reprints!.length - 1].stations.map((st) => (st === "barra" ? "salón" : "cocina")).join(" y ")}
                        </p>
                    )}
                    <ul className="lc-tp-lines">
                        {o.lines.map((l) => <SentLine key={l.id} keys={keys} tk={tk} orderId={o.id} line={l} currency={currency} service={!desk}
                            onServed={(v) => markServed([l.id], v)} onFire={() => fire([l.id], l.name)}
                            onMove={() => setSheet({ kind: "move", preselect: { kind: "line", orderId: o.id, lineId: l.id } })}
                            onPrice={desk?.canEditPrice ? () => setSheet({ kind: "price", orderId: o.id, line: l }) : undefined}
                            canRemoveSpecial={!!desk}
                            onDone={() => { onChanged(); load(); }} onError={onError} />)}
                    </ul>
                </article>
            ))}
        </div>
    );
    const cobrar = session && (
        <div className="lc-tp-pay">
            {ledger.length > 0
                ? <PaymentsList keys={keys} payments={ledger} currency={currency} canRefund={!!desk} onError={onError}
                    onChanged={() => { load(); loadLedger(); onChanged(); }} />
                : (session.payments?.length ?? 0) > 0 && (
                    <ul className="lc-tp-payments">
                        {session.payments!.map((p) => (
                            <li key={p.id}><span>{PAY_LABELS[p.method]} · {hhmm(p.at)} · {p.by}</span><span>{money(p.amountCents, currency)}{p.tipCents ? ` + ${money(p.tipCents, currency)} propina` : ""}</span></li>
                        ))}
                    </ul>
                )}
            {/* Club: antes de cobrar se vincula al cliente y se aplica su cupón o sus puntos */}
            {clubOn && due > 0 && (
                <div className="lc-club-bar">
                    {clubButton}
                    <span className="lc-meta">{session.discount ? "Descuento aplicado (uno por cuenta)." : session.club ? "Cliente vinculado: aplicá su cupón o sus puntos antes de cobrar." : "Si el cliente es del club, escaneá su QR antes de cobrar."}</span>
                </div>
            )}
            {qrOpen && <QrView keys={keys} payment={qrOpen} currency={currency} onError={onError}
                onClose={() => { setQrOpen(null); load(); loadLedger(); }} onFinal={() => { onChanged(); load(); loadLedger(); }} />}
            {due > 0 && due <= pendingQr && <p className="lc-pay-pending">Lo que resta ({money(due, currency)}) está en un QR esperando pago. Cuando el cliente pague, se suma solo.</p>}
            {due > pendingQr
                ? <PaymentForm keys={keys} tableKey={table.key} session={session} currency={currency} onError={onError} stripeOn={stripeOn} onQr={setQrOpen}
                    onPaid={(s, released) => {
                        if (released) {
                            setOk(`Mesa ${table.label} cobrada y liberada.`);
                            setSession(null); setOrders([]);
                        } else if (!s) {
                            // QR: el estado lo confirma el servidor; se recarga la mesa y sus cobros
                            onChanged(); load(); loadLedger();
                            return;
                        } else {
                            setSession(s);
                            setOk(s.paidCents >= s.totalCents ? "Cobro registrado. La mesa sigue abierta hasta que la cierres." : "Cobro registrado.");
                        }
                        onChanged();
                        load();
                    }} />
                : due === 0 && (session.totalCents > 0 || !!session.discount) && (
                    <div className="lc-tp-close">
                        <p className="lc-tp-label">Todo cobrado. Cerrá la mesa para liberarla y guardar la venta.{session.club ? ` La visita y los puntos de ${session.club.name} se suman al cerrar.` : ""}</p>
                        <div className="lc-tp-close-actions">
                            <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={() => setClosing(true)}>Cerrar mesa</button>
                            {clubButton}
                        </div>
                    </div>
                )}
            {session.totalCents === 0 && !session.discount && <p className="lc-meta">La mesa no tiene consumo todavía.</p>}
        </div>
    );
    const overlays = (
        <>
            {!desk && moveForm}
            {closing && session && (
                <PinModal title={`Cerrar mesa ${table.label}`} detail={`Total cobrado ${money(session.paidCents, currency)}`} confirmLabel="Cerrar mesa"
                    onConfirm={close} onClose={() => setClosing(false)} />
            )}
            {noShow && (
                <PinModal title={`No vino · ${noShow.name}`} detail={`Reserva de las ${noShow.time} · mesa ${noShow.tableLabels.join(", ")}`} confirmLabel="Marcar no vino"
                    onConfirm={markNoShow} onClose={() => setNoShow(null)} />
            )}
            {receipt && <ReceiptView receipt={receipt.data} printed={receipt.printed} onClose={() => setReceipt(null)} />}
            {clubOpen && session && clubConfig && (
                <ClubPanel keys={keys} tableKey={table.key} tableLabel={table.label} currency={currency} config={clubConfig}
                    paidCents={session.paidCents} pendingCents={pendingQr} desk={!!desk}
                    onChanged={() => { onChanged(); load(); }} onClose={() => { setClubOpen(false); load(); }} />
            )}
            {sheet?.kind === "reprint" && (
                <ReprintSheet keys={keys} tk={tk} tableLabel={table.label} order={sheet.order} n={sheet.n}
                    onDone={() => { load(); }} onClose={() => setSheet(null)} onError={onError} />
            )}
            {sheet?.kind === "price" && (
                <PriceForm keys={keys} tk={tk} orderId={sheet.orderId} line={sheet.line} currency={currency}
                    onDone={sheetDone} onClose={() => setSheet(null)} onError={onError} />
            )}
        </>
    );
    // En la caja, mover se arma dentro del panel de la cuenta (sin hoja)
    const cuentaOrMove = desk && sheet?.kind === "move" ? moveForm : cuenta;

    // Caja ancha: "Agregar" en su propio panel y la cuenta (detalle, precios, cobrar) en otro
    if (split) {
        const detailTab: Tab = tab === "agregar" ? "cuenta" : tab;
        const add = (
            <section className="lc-tp lc-tp--add" aria-label={`Agregar a mesa ${table.label}`}>
                <p className="lc-tp-paneltitle">Agregar · Mesa {table.label}</p>
                {session ? composer : <p className="lc-meta">{loaded ? "Abrí la mesa en el panel de la cuenta para empezar a cargar." : "Cargando…"}</p>}
            </section>
        );
        const detail = (
            <section className="lc-tp" aria-label={`Mesa ${table.label}`}>
                {head}{notices}{openForm}{summary}
                {session && (
                    <>
                        <nav className="lc-tp-tabs" aria-label="Cuenta de la mesa">
                            {(["cuenta", "cobrar"] as Tab[]).map((t) => (
                                <button key={t} type="button" aria-pressed={detailTab === t} className={`lc-tab ${detailTab === t ? "lc-tab--on" : ""}`} onClick={() => setTab(t)}>
                                    {t === "cuenta" ? `Cuenta (${orders.length})` : "Cobrar"}
                                </button>
                            ))}
                        </nav>
                        {detailTab === "cuenta" ? cuentaOrMove : cobrar}
                    </>
                )}
                {overlays}
            </section>
        );
        return <>{split(add, detail)}</>;
    }

    return (
        <section className="lc-tp" aria-label={`Mesa ${table.label}`}>
            {head}{notices}{openForm}
            {session && (
                <>
                    {summary}
                    <nav className="lc-tp-tabs" aria-label="Acciones de la mesa">
                        {(["agregar", "cuenta", "cobrar"] as Tab[]).map((t) => (
                            <button key={t} type="button" aria-pressed={tab === t} className={`lc-tab ${tab === t ? "lc-tab--on" : ""}`} onClick={() => setTab(t)}>
                                {t === "agregar" ? `Agregar${draft.length ? ` (${draft.reduce((n, d) => n + d.qty, 0)})` : ""}` : t === "cuenta" ? `Cuenta (${orders.length})` : "Cobrar"}
                            </button>
                        ))}
                    </nav>
                    {tab === "agregar" && composer}
                    {tab === "cuenta" && cuentaOrMove}
                    {tab === "cobrar" && cobrar}
                </>
            )}
            {overlays}
        </section>
    );
}

// Línea ya enviada: casilla de "salió", marchar y anulación (toda o por unidades,
// con motivo de una lista; "Solicitud del cliente" por defecto)
function SentLine({ keys, tk, orderId, line, currency, onServed, onFire, onDone, onError, onMove, onPrice, service = true, canRemoveSpecial = false }: {
    keys: CryptoKeyPair; tk: string; orderId: string; line: Order["lines"][number]; currency: string;
    onServed: (served: boolean) => void; onFire: () => void; onDone: () => void; onError: (e: unknown) => void;
    onMove: () => void; onPrice?: () => void;
    service?: boolean; // false en la caja: solo la cuenta (sin servido ni marchar)
    canRemoveSpecial?: boolean; // menú especial de una reserva: solo Caja o el dueño lo quitan
}) {
    const remaining = activeQty(line);
    const [voiding, setVoiding] = useState(false);
    const [reasonCode, setReasonCode] = useState("cliente");
    const [note, setNote] = useState("");
    const [qty, setQty] = useState(remaining);
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const special = !!line.special;
    // El cubierto del menú especial se quita por persona (no entero como un menú de la carta)
    const isSet = line.kind === "set" && !special;
    const inSet = !!line.set && line.kind !== "set";
    const coverLine = line.kind === "set" && special;

    // Cocina avisó que no hay: el motivo ya viene en "Producto agotado"
    const noStock = line.kitchen?.status === "sin_stock" && !line.voided && remaining > 0;
    const openForm = () => { setVoiding(!voiding); setQty(remaining); setReasonCode(noStock ? "agotado" : "cliente"); setNote(""); setError(null); };
    const submit = async () => {
        setError(null);
        if (reasonCode === "otro" && note.trim().length < 3) return setError("Escribí el detalle del motivo.");
        if (!/^\d{4,6}$/.test(pin)) return setError("Escribí tu clave.");
        setBusy(true);
        const sent = pin;
        setPin("");
        try {
            await signedFetch(keys, "POST", `/device/tables/${tk}/orders/${orderId}/lines/${line.id}/void`, {
                reasonCode, ...(note.trim() ? { note: note.trim() } : {}), ...(!isSet ? { qty } : {}), pin: sent,
            });
            setVoiding(false);
            onDone();
        } catch (e) {
            setError(messageFor(e));
            onError(e);
        } finally {
            setBusy(false);
        }
    };
    const shownQty = line.voided ? line.qty : remaining;
    // Todas sus unidades se pasaron a otra mesa: queda solo el registro
    const gone = !line.voided && remaining <= 0;
    if (gone && !(line.voidedQty > 0)) return (
        <li className="lc-tp-line lc-tp-line--moved">
            <p className="lc-tp-line-sub">{line.name} · {line.moves?.map((m) => `${m.qty} a mesa ${m.toTableLabel} (${m.by})`).join(", ") || "movido a otra mesa"}</p>
        </li>
    );
    const priceCents = inSet ? line.unitCents : line.unitCents * shownQty;

    return (
        <li className={`lc-tp-line ${noStock ? "lc-tp-line--nostock" : ""} ${line.voided ? "lc-tp-line--void" : ""} ${isSet ? "lc-tp-line--set" : ""} ${inSet ? "lc-tp-line--insub" : ""} ${line.served ? "lc-tp-line--served" : ""}`}>
            <div className="lc-tp-line-row">
                {isSet || coverLine || line.voided || !service
                    ? <span className="lc-tp-line-qty">{isSet ? "Menú" : `${line.voided ? line.qty : shownQty}×`}</span>
                    : line.held
                        ? <button type="button" className="lc-tp-fire" onClick={onFire} aria-label={`Marchar ${line.name}`}>Marchar</button>
                        : <button type="button" role="checkbox" aria-checked={!!line.served} className={`lc-tp-served ${line.served ? "lc-tp-served--on" : ""}`}
                            onClick={() => onServed(!line.served)} aria-label={`${line.name}: ${line.served ? "servido" : "sin servir"}`}>
                            <span aria-hidden="true">{line.served ? "✓" : ""}</span>{shownQty > 1 ? `${shownQty}×` : ""}
                        </button>}
                <div className="lc-tp-line-main">
                    <p className="lc-tp-line-name">
                        {line.set?.stepName && !isSet && <span className="lc-tp-step">{line.set.stepName} · </span>}
                        {line.name}
                        {noStock && <span className="lc-tp-nostock"> · no hay en cocina</span>}
                        {service && line.held && !line.voided && <span className="lc-tp-held"> · en espera</span>}
                        {service && !line.held && !line.voided && !line.served && line.kitchen?.status === "listo" && <span className="lc-tp-ready"> · listo en cocina</span>}
                        {service && !line.held && !line.voided && !line.served && line.kitchen?.status === "preparando" && <span className="lc-tp-held"> · preparando</span>}
                    </p>
                    {(line.options.length > 0 || line.note) && <p className="lc-tp-line-sub">{[...line.options.map((o) => o.name), line.note && `“${line.note}”`].filter(Boolean).join(" · ")}</p>}
                    {service && line.served && !line.voided && <p className="lc-tp-line-sub">Salió a las {hhmm(line.served.at)}{line.served.by ? ` · ${line.served.by}` : ""}</p>}
                    {line.voids?.map((v, i) => (
                        <p key={i} className="lc-tp-line-sub lc-tp-voidnote">{isSet ? "Anulado" : `${v.qty} anulada${v.qty > 1 ? "s" : ""}`} · {v.reason} · {v.by}</p>
                    ))}
                    {line.voided && !line.voids?.length && <p className="lc-tp-line-sub lc-tp-voidnote">Anulada · {line.voided.reason} · {line.voided.by}</p>}
                    {line.priceChanges?.map((c, i) => (
                        <p key={`p${i}`} className="lc-tp-line-sub lc-tp-pricenote">Precio {money(c.fromCents, currency)} → {money(c.toCents, currency)} · {c.reason} · {c.by}</p>
                    ))}
                    {line.moves?.map((m, i) => (
                        <p key={`m${i}`} className="lc-tp-line-sub">{m.qty} a mesa {m.toTableLabel} · {m.by}</p>
                    ))}
                    {line.movedFrom && <p className="lc-tp-line-sub">Vino de mesa {line.movedFrom.tableLabel}</p>}
                    {!line.voided && remaining > 0 && (!inSet || onPrice) && (
                        <p className="lc-tp-line-acts">
                            {(!inSet || isSet) && !special && <button type="button" className="lc-tp-act" onClick={onMove}>{isSet ? "Mover menú" : "Mover"}</button>}
                            {onPrice && <button type="button" className="lc-tp-act" onClick={onPrice}>Precio</button>}
                        </p>
                    )}
                </div>
                <span className="lc-tp-line-price">{inSet ? (priceCents ? `+${money(priceCents, currency)}` : "") : money(priceCents, currency)}</span>
                {special && !canRemoveSpecial
                    ? <span className="lc-tp-line-lock" title="El menú especial solo lo quita Caja o el dueño">Solo caja</span>
                    : !line.voided
                    ? <button type="button" className="lc-tp-void" onClick={openForm}>{voiding ? "Cerrar" : isSet ? "Anular menú" : inSet ? "Quitar" : coverLine ? "Quitar cubierto" : "Anular"}</button>
                    : <span />}
            </div>
            {voiding && (
                <div className="lc-tp-voidform">
                    {!isSet && remaining > 1 && (
                        <div className="lc-tp-voidqty">
                            <span className="lc-tp-label">Unidades a anular</span>
                            <div className="lc-oc-qty" role="group" aria-label="Unidades a anular">
                                <button type="button" onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Una menos">−</button>
                                <span>{qty}</span>
                                <button type="button" onClick={() => setQty(Math.min(remaining, qty + 1))} aria-label="Una más">+</button>
                            </div>
                            <button type="button" className={`lc-oc-opt ${qty === remaining ? "lc-oc-opt--on" : ""}`} onClick={() => setQty(remaining)}>Todas ({remaining})</button>
                        </div>
                    )}
                    <label className="lc-pay-field lc-tp-reason"><span>Motivo</span>
                        <select value={reasonCode} onChange={(e) => setReasonCode(e.target.value)}>
                            {VOID_REASONS.map((r) => <option key={r.code} value={r.code}>{r.label}</option>)}
                        </select></label>
                    {reasonCode === "otro" && (
                        <label className="lc-pay-field lc-tp-reason"><span>Detalle</span>
                            <input maxLength={120} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Qué pasó" /></label>
                    )}
                    <label className="lc-pay-field"><span>Tu clave</span><input type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 6))} /></label>
                    <button type="button" className="lc-line lc-line--danger" disabled={busy} onClick={submit}>
                        {isSet ? "Anular menú" : `Anular ${qty === remaining && remaining > 1 ? "todas" : qty > 1 ? `${qty} unidades` : "1 unidad"} · ${money(line.unitCents * (isSet ? 1 : qty), currency)}`}
                    </button>
                    {error && <p className="lc-notice" role="alert">{error}</p>}
                </div>
            )}
        </li>
    );
}

// ── Reimprimir una comanda enviada (se perdió el papel) ──────────────────────
// Elige qué estación: cocina, salón/barra (bebidas) o las dos. El servidor arma
// el ticket con lo vigente y lo marca como REIMPRESIÓN. Por ahora no hay
// comandera activa: queda registrada y se muestra lo que va a salir.
function ReprintSheet({ keys, tk, tableLabel, order, n, onDone, onClose, onError }: {
    keys: CryptoKeyPair; tk: string; tableLabel: string; order: Order; n: number;
    onDone: () => void; onClose: () => void; onError: (e: unknown) => void;
}) {
    const count = (st: PrintStation) => order.lines.filter((l) => l.kind !== "set" && (l.station ?? "cocina") === st && activeQty(l) > 0).length;
    const has = { cocina: count("cocina"), barra: count("barra") };
    const options: { id: "cocina" | "barra" | "ambas"; label: string; n: number }[] = [
        { id: "cocina", label: "Cocina", n: has.cocina },
        { id: "barra", label: "Salón · barra (bebidas)", n: has.barra },
        { id: "ambas", label: "Las dos", n: has.cocina + has.barra },
    ];
    const [target, setTarget] = useState<"cocina" | "barra" | "ambas">(has.cocina && has.barra ? "ambas" : has.cocina ? "cocina" : "barra");
    const [op, setOp] = useState(opId);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [result, setResult] = useState<ReprintTicket | null>(null);

    const send = async () => {
        setBusy(true); setError(null);
        try {
            const r = await signedFetch<{ ticket?: ReprintTicket; duplicate?: boolean }>(keys, "POST", `/device/tables/${tk}/orders/${encodeURIComponent(order.id)}/reprint`, { target, clientOpId: op });
            setResult(r.ticket ?? null);
            setOp(opId()); // la próxima es otra reimpresión
            onDone();
        } catch (e) {
            onError(e);
            setError(e instanceof DeviceError && e.code === "NOTHING_TO_PRINT" ? "No queda nada vigente de esa estación en la comanda (está anulado o se movió)." : messageFor(e));
        } finally { setBusy(false); }
    };

    return (
        <Sheet title={`Reimprimir comanda ${n} · Mesa ${tableLabel}`} aside={`${hhmm(order.sentAt)} · ${order.sentBy}`} onClose={onClose}>
            <div className="lc-reprint">
                {!result ? (
                    <>
                        <p className="lc-meta">Para cuando se pierde o se mancha el papel. Sale marcada como <strong>REIMPRESIÓN</strong>, solo con lo que sigue vigente, para que no se prepare dos veces.</p>
                        <div className="lc-reprint-opts" role="radiogroup" aria-label="Qué reimprimir">
                            {options.map((o) => (
                                <button key={o.id} type="button" role="radio" aria-checked={target === o.id} disabled={!o.n || (o.id === "ambas" && (!has.cocina || !has.barra))}
                                    className={`lc-pay-method ${target === o.id ? "lc-pay-method--on" : ""}`} onClick={() => setTarget(o.id)}>
                                    {o.label} <span className="lc-meta">· {o.n ? `${o.n} ${o.n === 1 ? "ítem" : "ítems"}` : "nada"}</span>
                                </button>
                            ))}
                        </div>
                        {error && <p className="lc-notice" role="alert">{error}</p>}
                        <div className="lc-qr-actions">
                            <button type="button" className="lc-line lc-line--main" disabled={busy} onClick={send}>{busy ? "Enviando…" : "Reimprimir"}</button>
                            <button type="button" className="lc-line" onClick={onClose}>Cancelar</button>
                        </div>
                    </>
                ) : (
                    <>
                        <p className="lc-reprint-done" role="status">Quedó registrada. Todavía no hay comandera conectada: cuando esté activa, esto va a salir impreso{result.tickets.length > 1 ? " en cocina y en la barra" : result.tickets[0]?.station === "barra" ? " en la barra" : " en cocina"}.</p>
                        {result.tickets.map((t) => (
                            <section key={t.station} className="lc-reprint-ticket" aria-label={`Ticket de ${STATION_LABELS[t.station]}`}>
                                <p className="lc-tp-label">{STATION_LABELS[t.station]} · REIMPRESIÓN · Mesa {result.tableLabel}</p>
                                <ul>
                                    {t.lines.map((l, i) => (
                                        <li key={i}>
                                            <strong>{l.qty}×</strong> {l.name}{l.setStep ? <span className="lc-meta"> · {l.setStep}</span> : null}{l.held ? <span className="lc-meta"> · en espera</span> : null}
                                            {l.options.length > 0 && <span className="lc-meta"> · {l.options.join(", ")}</span>}
                                            {l.note && <span className="lc-reprint-note">{l.note}</span>}
                                        </li>
                                    ))}
                                </ul>
                            </section>
                        ))}
                        <div className="lc-qr-actions">
                            <button type="button" className="lc-line lc-line--main" onClick={onClose}>Listo</button>
                            <button type="button" className="lc-line" onClick={() => setResult(null)}>Reimprimir otra estación</button>
                        </div>
                    </>
                )}
            </div>
        </Sheet>
    );
}