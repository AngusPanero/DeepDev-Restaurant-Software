import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./schedule.css";
import "./cash.css";
import { addDays, approxToday, dateShort } from "./Schedule";

// ─────────────────────────────────────────────────────────────────────────────
// Arqueo de caja. Lo usan el equipo del local (Caja / Encargado habilitado o el
// dueño, cada acción con SU clave) y el panel del dueño (balances y ajustes).
//
//   Caja       abrir (contando o con el monto fijo), cargar gastos / retiros /
//              ingresos / propinas pagadas, anular con motivo y cerrar A CIEGAS:
//              se cuenta sin ver cuánto debería haber; recién después del cierre
//              aparece la diferencia (y si pasa el margen, se pide explicación)
//   Balances   solo con la clave de balances (distinta de la de trabajo), 10 min
//
// Usa las clases de horarios (hs-) para verse igual. El back calcula y valida todo.
// ─────────────────────────────────────────────────────────────────────────────
export type MovementType = "expense" | "withdrawal" | "income" | "tip_payout" | "adjustment_in" | "adjustment_out";
export interface CashMovement {
    id: string; type: MovementType; amountCents: number; category: string | null; supplier: string; note: string;
    by: string; secondBy: string | null; at: string; voided: boolean; voidedBy: string | null; voidReason: string | null;
}
export interface Register {
    deviceId: string; name: string;
    session: { id: string; openedAt: string; openedBy: string; openingMode: "counted" | "fixed"; openingCents: number; openingDiffCents: number; receivesFloor: boolean; movements: CashMovement[] } | null;
    lastClosed: { closedAt: string; closedBy: string; countedCents: number; diffCents: number; leftCents: number } | null;
}
export interface CashState {
    currency: string; timezone: string; denoms: number[]; opening: { mode: "counted" | "fixed"; fixedCents: number | null };
    twoSigCents: number; categories: string[]; currentDeviceId: string; canBalance: boolean; registers: Register[];
}
export interface Totals {
    cashInCents: number | null; cashRefundCents: number | null; cardCents: number; qrCents: number; otherCents: number; tipCashCents: number | null; tipCardCents: number;
    expenseCents: number; withdrawalCents: number; incomeCents: number; tipPayoutCents: number; payments: number;
}
export interface CloseResult { countedCents: number; expectedCents: number; diffCents: number; takeOutCents: number; leftCents: number; needsNote: boolean; totals: Totals }
export interface BalanceSession {
    id: string; date: string; register: string; status: "open" | "closed"; receivesFloor: boolean; openedAt: string; openedBy: string; openingMode: string; openingCents: number; openingDiffCents: number;
    closedAt: string | null; closedBy: string; countedCents: number | null; expectedCents: number | null; diffCents: number | null; takeOutCents: number; leftCents: number | null;
    closeNote: string; noteBy: string; adjustmentCents: number; totals: Totals | null;
}
export interface BalanceData {
    currency: string; timezone: string; branchName: string; from: string; to: string; generatedAt: string;
    summary: { sessions: number; open: number; cashInCents: number; cashRefundCents: number; cardCents: number; qrCents: number; otherCents: number; tipCashCents: number; tipCardCents: number; expenseCents: number; withdrawalCents: number; incomeCents: number; tipPayoutCents: number; diffCents: number; adjustmentCents: number; takeOutCents: number };
    expensesByCategory: { category: string; cents: number }[];
    byDay: { date: string; sessions: number; cashInCents: number; cardCents: number; qrCents: number; otherCents: number; expenseCents: number; withdrawalCents: number; diffCents: number }[];
    sessions: BalanceSession[];
    movements: (CashMovement & { sessionId: string; register: string })[];
    expiresAt?: string;
}
export type Denoms = { valueCents: number; qty: number }[];
export interface MovementBody { type: "expense" | "withdrawal" | "income" | "tip_payout"; amountCents: number; category?: string; supplier?: string; note?: string; secondEmployeeId?: string; secondPin?: string }
export interface CashApi {
    state: () => Promise<CashState>;
    open: (deviceId: string, counted: { cents: number; denoms?: Denoms } | null, pin: string) => Promise<void>;
    move: (sessionId: string, body: MovementBody, pin: string) => Promise<void>;
    voidMove: (sessionId: string, movementId: string, reason: string, pin: string) => Promise<void>;
    close: (sessionId: string, body: { countedCents: number; denoms?: Denoms; takeOutCents?: number }, pin: string) => Promise<CloseResult>;
    note: (sessionId: string, note: string, pin: string) => Promise<void>;
    unlock: (pin: string) => Promise<{ token: string; expiresAt: string }>;
    balance: (token: string, from: string, to: string) => Promise<BalanceData>;
    pdf: (token: string, from: string, to: string) => Promise<Blob>;
    lock: (token: string) => Promise<void>;
}
export interface CashSigner { id: string; name: string; role: string }

export function cashMessage(code: unknown, data: Record<string, unknown> = {}): string | null {
    switch (code) {
        case "NEEDS_INTERNET": return "Sin internet no se puede tocar la caja. Esperá a que vuelva la conexión.";
        case "CASH_ALREADY_OPEN": return "Esa caja ya está abierta. Se actualizó la pantalla.";
        case "CASH_NOT_OPEN": return "Esa caja ya no está abierta (alguien la cerró). Se actualizó la pantalla.";
        case "COUNT_REQUIRED": return "Escribí cuánto dinero hay en la caja.";
        case "DENOMS_MISMATCH": return "Los billetes y monedas no suman el total.";
        case "INVALID_DENOMS": return "Hay un billete o moneda que no corresponde a la moneda del local.";
        case "SECOND_SIGNATURE_REQUIRED": return `Los retiros desde ${fmt(Number(data.fromCents) || 0, "EUR")} necesitan la confirmación de otra persona.`;
        case "SECOND_SIGNER_SAME": return "La segunda firma tiene que ser de otra persona.";
        case "OPEN_TABLES": return `Hay ${data.count ?? "algunas"} mesas abiertas: cobralas o liberalas antes de cerrar la última caja.`;
        case "OPEN_CONFLICTS": return `Hay ${data.count ?? ""} avisos sin revisar (cosas cargadas sin internet que chocaron). Revisalos antes de cerrar.`;
        case "TAKEOUT_TOO_HIGH": return "No se puede sacar más de lo que hay contado.";
        case "NOTE_NOT_ALLOWED": return "La explicación ya estaba cargada o pasaron más de 24 h.";
        case "BALANCE_PIN_INVALID": return `Clave de balances incorrecta.${Number.isFinite(Number(data.attemptsLeft)) ? ` Te quedan ${data.attemptsLeft} intentos.` : ""}`;
        case "BALANCE_PIN_LOCKED": return "Demasiados intentos con la clave de balances: probá en 15 minutos.";
        case "BALANCE_LOCKED": return "La vista de balances se cerró (pasaron 10 minutos). Volvé a poner tu clave de balances.";
        case "PIN_INVALID": if (data.second) return "La clave de la segunda persona es incorrecta."; return null;
    }
    return null;
}

const fmt = (cents: number | null | undefined, currency: string) =>
    cents === null || cents === undefined ? "—" : new Intl.NumberFormat("es-ES", { style: "currency", currency }).format(cents / 100);
const timeIn = (iso: string | null, tz: string) =>
    iso ? new Intl.DateTimeFormat("es-ES", { timeZone: tz, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "";
const dateTimeIn = (iso: string | null, tz: string) =>
    iso ? new Intl.DateTimeFormat("es-ES", { timeZone: tz, day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(new Date(iso)) : "—";
// "12,50" / "12.5" / "12" → céntimos (null si no es un importe válido)
export function toCents(v: string): number | null {
    const s = v.trim().replace(/\s/g, "");
    if (!/^\d{1,7}([.,]\d{1,2})?$/.test(s)) return null;
    const [a, b = ""] = s.split(/[.,]/);
    return Number(a) * 100 + Number((b + "00").slice(0, 2));
}
export const centsText = (c: number) => (c / 100).toFixed(2).replace(".", ",");
const PIN_RE = /^\d{4,6}$/;
export const TYPE_TEXT: Record<MovementType, string> = { expense: "Gasto", withdrawal: "Retiro", income: "Ingreso", tip_payout: "Propinas pagadas", adjustment_in: "Ajuste (+)", adjustment_out: "Ajuste (−)" };
export const CAT_TEXT: Record<string, string> = { proveedores: "Proveedores", insumos: "Insumos", limpieza: "Limpieza", mantenimiento: "Mantenimiento", personal: "Personal", servicios: "Servicios", otros: "Otros" };
const SIGNED: Record<MovementType, 1 | -1> = { expense: -1, withdrawal: -1, income: 1, tip_payout: -1, adjustment_in: 1, adjustment_out: -1 };
const denomText = (c: number, currency: string) => fmt(c, currency).replace(/,00(?=\s|$)/, "");

function PinField({ id, value, onChange, label }: { id: string; value: string; onChange: (v: string) => void; label: string }) {
    return (
        <label className="hs-field hs-field--pin" htmlFor={id}><span>{label}</span>
            <input id={id} type="password" inputMode="numeric" autoComplete="off" maxLength={6} value={value} onChange={(e) => onChange(e.target.value.replace(/\D/g, "").slice(0, 6))} />
        </label>
    );
}
function MoneyField({ id, label, value, onChange, wide }: { id: string; label: string; value: string; onChange: (v: string) => void; wide?: boolean }) {
    return (
        <label className={`hs-field ${wide ? "hs-field--wide" : ""}`} htmlFor={id}><span>{label}</span>
            <input id={id} inputMode="decimal" autoComplete="off" maxLength={11} value={value} placeholder="0,00" onChange={(e) => onChange(e.target.value.replace(/[^\d.,]/g, ""))} />
        </label>
    );
}

// Contar: un total, o billete por billete (suma sola)
function Counter({ id, denoms, currency, onChange }: { id: string; denoms: number[]; currency: string; onChange: (v: { cents: number | null; denoms?: Denoms }) => void }) {
    const [byDenoms, setByDenoms] = useState(false);
    const [total, setTotal] = useState("");
    const [qty, setQty] = useState<Record<number, string>>({});
    useEffect(() => {
        if (!byDenoms) { onChange({ cents: toCents(total) }); return; }
        const list = denoms.map((v) => ({ valueCents: v, qty: Number(qty[v] || 0) })).filter((d) => d.qty > 0);
        onChange({ cents: list.reduce((n, d) => n + d.valueCents * d.qty, 0), denoms: list });
        // onChange es estable en los usos (setState); no se agrega para no repetir
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [byDenoms, total, qty, denoms]);
    const sum = denoms.reduce((n, v) => n + v * Number(qty[v] || 0), 0);
    return (
        <div className="ca-counter">
            <div className="hs-checks">
                <label className="hs-check"><input type="radio" name={`${id}-mode`} checked={!byDenoms} onChange={() => setByDenoms(false)} /><span>Total</span></label>
                {denoms.length > 0 && <label className="hs-check"><input type="radio" name={`${id}-mode`} checked={byDenoms} onChange={() => setByDenoms(true)} /><span>Billete por billete</span></label>}
            </div>
            {!byDenoms ? <div className="hs-grid"><MoneyField id={`${id}-total`} label={`Total contado (${currency})`} value={total} onChange={setTotal} /></div> : (
                <>
                    <div className="ca-denoms">
                        {denoms.map((v) => (
                            <label key={v} className="ca-denom" htmlFor={`${id}-d${v}`}>
                                <span>{denomText(v, currency)}</span>
                                <input id={`${id}-d${v}`} inputMode="numeric" autoComplete="off" maxLength={5} value={qty[v] ?? ""} placeholder="0"
                                    onChange={(e) => setQty({ ...qty, [v]: e.target.value.replace(/\D/g, "").slice(0, 5) })} />
                            </label>
                        ))}
                    </div>
                    <p className="ca-sum">Total: <b>{fmt(sum, currency)}</b></p>
                </>
            )}
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Equipo del local
// ═════════════════════════════════════════════════════════════════════════════
type Tab = "caja" | "balances";
export function CashDesk({ api, errorText, onFatal, currentId, signers, isOwner }: {
    api: CashApi; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; currentId: string; signers: CashSigner[]; isOwner: boolean;
}) {
    const [tab, setTab] = useState<Tab>("caja");
    const [state, setState] = useState<CashState | null>(null);
    const [deviceId, setDeviceId] = useState("");
    const [error, setError] = useState<string | null>(null);
    const [ok, setOk] = useState<string | null>(null);
    const [result, setResult] = useState<{ sessionId: string; register: string; r: CloseResult } | null>(null);

    const load = useCallback(async () => {
        try {
            const s = await api.state();
            setState(s); // el error se limpia al hacer algo bien, no al recargar (si no, desaparece enseguida)
            setDeviceId((d) => (d && s.registers.some((r) => r.deviceId === d) ? d : (s.registers.find((r) => r.deviceId === s.currentDeviceId) ?? s.registers[0])?.deviceId ?? ""));
        } catch (e) { onFatal?.(e); setError(errorText(e)); }
    }, [api, errorText, onFatal]);
    useEffect(() => { load(); }, [load]);

    const reg = state?.registers.find((r) => r.deviceId === deviceId) ?? null;
    const done = async (msg: string) => { setOk(msg); setError(null); await load(); };
    const fail = (e: unknown) => { onFatal?.(e); setError(errorText(e)); setOk(null); load(); };

    return (
        <section className="hs ca" aria-label="Caja">
            <header className="hs-head">
                <h2 className="hs-title">Caja</h2>
                {state?.canBalance && (
                    <nav className="hs-tabs" aria-label="Vistas de caja">
                        {([["caja", "Arqueo"], ["balances", "Balances"]] as [Tab, string][]).map(([v, l]) => (
                            <button key={v} type="button" className={`hs-tab ${tab === v ? "hs-tab--on" : ""}`} aria-pressed={tab === v} onClick={() => setTab(v)}>{l}</button>
                        ))}
                    </nav>
                )}
            </header>
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {ok && <p className="hs-ok" role="status">{ok}</p>}
            {!state ? <p className="hs-meta">Cargando…</p> : tab === "balances" && state.canBalance ? (
                <DeviceBalance api={api} errorText={errorText} onFatal={onFatal} timezone={state.timezone} />
            ) : !state.registers.length ? (
                <p className="hs-meta">Este local no tiene equipos de caja. El dueño los crea en Equipos, eligiendo el tipo Caja.</p>
            ) : (
                <>
                    {state.registers.length > 1 && (
                        <div className="ca-regs" role="tablist" aria-label="Cajas del local">
                            {state.registers.map((r) => (
                                <button key={r.deviceId} type="button" role="tab" aria-selected={r.deviceId === deviceId} className={`ca-reg ${r.deviceId === deviceId ? "ca-reg--on" : ""}`}
                                    onClick={() => { setDeviceId(r.deviceId); setResult(null); setOk(null); }}>
                                    <span className="ca-reg-name">{r.name}{r.deviceId === state.currentDeviceId ? " · este equipo" : ""}</span>
                                    <span className="ca-reg-st">{r.session ? `Abierta desde las ${timeIn(r.session.openedAt, state.timezone)}` : "Cerrada"}</span>
                                </button>
                            ))}
                        </div>
                    )}
                    {result && result.register === deviceId ? (
                        <CloseSummary key={result.sessionId} api={api} state={state} result={result} errorText={errorText} onFatal={onFatal} onDone={() => { setResult(null); load(); }} isOwner={isOwner} />
                    ) : reg && !reg.session ? (
                        <OpenForm key={reg.deviceId} api={api} state={state} reg={reg} isOwner={isOwner} onDone={() => done(`${reg.name} abierta.`)} onError={fail} />
                    ) : reg?.session ? (
                        <OpenSession key={reg.session.id} api={api} state={state} reg={reg} currentId={currentId} signers={signers} isOwner={isOwner}
                            onChanged={done} onError={fail} onClosed={(r) => { setOk(null); setResult({ sessionId: reg.session!.id, register: reg.deviceId, r }); load(); }} />
                    ) : null}
                </>
            )}
        </section>
    );
}

function OpenForm({ api, state, reg, isOwner, onDone, onError }: { api: CashApi; state: CashState; reg: Register; isOwner: boolean; onDone: () => void; onError: (e: unknown) => void }) {
    const [count, setCount] = useState<{ cents: number | null; denoms?: Denoms }>({ cents: null });
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fixed = state.opening.mode === "fixed";
    const submit = async () => {
        if (!fixed && count.cents === null) return setError("Escribí cuánto dinero hay.");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave.");
        setBusy(true); setError(null);
        const sent = pin; setPin("");
        try { await api.open(reg.deviceId, fixed ? null : { cents: count.cents!, denoms: count.denoms?.length ? count.denoms : undefined }, sent); onDone(); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="hs-editor">
            <h3 className="hs-sub">Abrir {reg.name}</h3>
            {reg.lastClosed && <p className="hs-meta">Último cierre: {dateTimeIn(reg.lastClosed.closedAt, state.timezone)} por {reg.lastClosed.closedBy}.</p>}
            {fixed
                ? <p className="hs-text">Esta caja abre siempre con <b>{fmt(state.opening.fixedCents, state.currency)}</b>. Revisá que estén en el cajón y firmá.</p>
                : <>
                    <p className="hs-text">Contá el dinero que hay en el cajón antes de empezar.</p>
                    <Counter id={`open-${reg.deviceId}`} denoms={state.denoms} currency={state.currency} onChange={setCount} />
                </>}
            {error && <p className="hs-notice" role="alert">{error}</p>}
            <div className="hs-row">
                <PinField id="ca-open-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={submit}>Abrir caja</button>
            </div>
        </div>
    );
}

type Panel = null | "move" | "close";
function OpenSession({ api, state, reg, currentId, signers, isOwner, onChanged, onError, onClosed }: {
    api: CashApi; state: CashState; reg: Register; currentId: string; signers: CashSigner[]; isOwner: boolean;
    onChanged: (msg: string) => void; onError: (e: unknown) => void; onClosed: (r: CloseResult) => void;
}) {
    const s = reg.session!;
    const [panel, setPanel] = useState<Panel>(null);
    const [voiding, setVoiding] = useState<string | null>(null);
    const tz = state.timezone, cur = state.currency;
    const live = s.movements.filter((m) => !m.voided);
    const sumOf = (t: MovementType) => live.filter((m) => m.type === t).reduce((n, m) => n + m.amountCents, 0);
    return (
        <div className="ca-session">
            <div className="ca-session-head">
                <div>
                    <h3 className="hs-sub">{reg.name} · abierta</h3>
                    <p className="hs-meta">
                        Abrió {s.openedBy} a las {timeIn(s.openedAt, tz)} con {fmt(s.openingCents, cur)}{s.openingMode === "fixed" ? " (monto fijo)" : ""}.
                        {s.openingDiffCents !== 0 && ` Al abrir ${s.openingDiffCents < 0 ? "faltaban" : "sobraban"} ${fmt(Math.abs(s.openingDiffCents), cur)} respecto de lo que quedó en el turno anterior.`}
                        {s.receivesFloor && " Recibe el efectivo que cobran en sala."}
                    </p>
                </div>
                <div className="hs-row">
                    <button type="button" className={`hs-line ${panel === "move" ? "hs-line--main" : ""}`} onClick={() => setPanel(panel === "move" ? null : "move")}>Cargar movimiento</button>
                    <button type="button" className={`hs-line ${panel === "close" ? "hs-line--main" : ""}`} onClick={() => setPanel(panel === "close" ? null : "close")}>Cerrar caja</button>
                </div>
            </div>
            {panel === "move" && <MoveForm api={api} state={state} sessionId={s.id} currentId={currentId} signers={signers} isOwner={isOwner}
                onDone={(m) => { setPanel(null); onChanged(m); }} onError={onError} />}
            {panel === "close" && <CloseForm api={api} state={state} sessionId={s.id} isOwner={isOwner} onClosed={onClosed} onError={onError} />}

            <dl className="ca-kv">
                <div><dt>Gastos</dt><dd>{fmt(sumOf("expense"), cur)}</dd></div>
                <div><dt>Retiros</dt><dd>{fmt(sumOf("withdrawal"), cur)}</dd></div>
                <div><dt>Ingresos</dt><dd>{fmt(sumOf("income"), cur)}</dd></div>
                <div><dt>Propinas pagadas</dt><dd>{fmt(sumOf("tip_payout"), cur)}</dd></div>
            </dl>
            <h4 className="hs-label">Movimientos de este turno</h4>
            {!s.movements.length ? <p className="hs-meta">Todavía no hay movimientos. Los cobros se suman solos.</p> : (
                <ul className="hs-list">
                    {s.movements.map((m) => (
                        <li key={m.id} className={`hs-item ca-move ${m.voided ? "ca-move--void" : ""}`}>
                            <div className="hs-item-main">
                                <p className="hs-item-name">{TYPE_TEXT[m.type]}{m.category ? ` · ${CAT_TEXT[m.category] ?? m.category}` : ""}{m.supplier ? ` · ${m.supplier}` : ""}</p>
                                <p className="hs-item-sub">
                                    {timeIn(m.at, tz)} · {m.by}{m.secondBy ? ` + ${m.secondBy}` : ""}{m.note ? ` · ${m.note}` : ""}
                                    {m.voided && ` · Anulado por ${m.voidedBy}: ${m.voidReason}`}
                                </p>
                            </div>
                            <span className="ca-amount">{SIGNED[m.type] < 0 ? "−" : "+"}{fmt(m.amountCents, cur)}</span>
                            {!m.voided && (voiding === m.id
                                ? <VoidForm api={api} sessionId={s.id} movementId={m.id} isOwner={isOwner} onCancel={() => setVoiding(null)} onDone={() => { setVoiding(null); onChanged("Movimiento anulado."); }} onError={onError} />
                                : <button type="button" className="hs-act hs-act--danger" onClick={() => setVoiding(m.id)}>Anular</button>)}
                        </li>
                    ))}
                </ul>
            )}
        </div>
    );
}

function MoveForm({ api, state, sessionId, currentId, signers, isOwner, onDone, onError }: {
    api: CashApi; state: CashState; sessionId: string; currentId: string; signers: CashSigner[]; isOwner: boolean; onDone: (msg: string) => void; onError: (e: unknown) => void;
}) {
    const [type, setType] = useState<MovementBody["type"]>("expense");
    const [amount, setAmount] = useState("");
    const [category, setCategory] = useState("");
    const [supplier, setSupplier] = useState("");
    const [note, setNote] = useState("");
    const [second, setSecond] = useState("");
    const [secondPin, setSecondPin] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const cents = toCents(amount);
    const needsSecond = type === "withdrawal" && state.twoSigCents > 0 && cents !== null && cents >= state.twoSigCents;
    const others = signers.filter((x) => x.id !== currentId && ["caja", "encargado", "admin"].includes(x.role));
    const submit = async () => {
        if (!cents) return setError("Escribí el importe.");
        if (type === "expense" && !category) return setError("Elegí la categoría del gasto.");
        if (needsSecond && (!second || !PIN_RE.test(secondPin))) return setError("Falta la confirmación de la otra persona (y su clave).");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave.");
        setBusy(true); setError(null);
        const body: MovementBody = { type, amountCents: cents, note: note.trim() || undefined };
        if (type === "expense") { body.category = category; body.supplier = supplier.trim() || undefined; }
        if (needsSecond) { body.secondEmployeeId = second; body.secondPin = secondPin; }
        const sent = pin; setPin(""); setSecondPin("");
        try { await api.move(sessionId, body, sent); onDone(`${TYPE_TEXT[type]} de ${fmt(cents, state.currency)} cargado.`); }
        catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="hs-editor">
            <div className="hs-checks">
                {(["expense", "withdrawal", "income", "tip_payout"] as const).map((t) => (
                    <label key={t} className="hs-check"><input type="radio" name="ca-type" checked={type === t} onChange={() => setType(t)} /><span>{TYPE_TEXT[t]}</span></label>
                ))}
            </div>
            <p className="hs-meta">
                {type === "expense" ? "Lo que se paga con el efectivo de la caja (proveedor, insumos…)." : type === "withdrawal" ? "Dinero que se saca de la caja (a la caja fuerte, al banco)." : type === "income" ? "Dinero que entra a la caja y no es un cobro (cambio, fondo)." : "Propinas en efectivo que se reparten al personal."}
            </p>
            <div className="hs-grid">
                <MoneyField id="ca-mv-amount" label={`Importe (${state.currency})`} value={amount} onChange={setAmount} />
                {type === "expense" && (
                    <label className="hs-field" htmlFor="ca-mv-cat"><span>Categoría</span>
                        <select id="ca-mv-cat" value={category} onChange={(e) => setCategory(e.target.value)}>
                            <option value="">Elegir…</option>
                            {state.categories.map((c) => <option key={c} value={c}>{CAT_TEXT[c] ?? c}</option>)}
                        </select></label>
                )}
                {type === "expense" && <label className="hs-field" htmlFor="ca-mv-sup"><span>Proveedor (opcional)</span><input id="ca-mv-sup" maxLength={80} value={supplier} onChange={(e) => setSupplier(e.target.value)} /></label>}
                <label className="hs-field hs-field--wide" htmlFor="ca-mv-note"><span>Nota (opcional)</span><input id="ca-mv-note" maxLength={200} value={note} onChange={(e) => setNote(e.target.value)} /></label>
            </div>
            {needsSecond && (
                <div className="ca-second">
                    <p className="hs-text">Los retiros desde {fmt(state.twoSigCents, state.currency)} los confirma otra persona con su clave.</p>
                    {!others.length ? <p className="hs-notice">No hay otra persona de Caja, Encargado o el dueño para confirmar en este local.</p> : (
                        <div className="hs-row">
                            <label className="hs-field" htmlFor="ca-mv-second"><span>Confirma</span>
                                <select id="ca-mv-second" value={second} onChange={(e) => setSecond(e.target.value)}>
                                    <option value="">Elegir…</option>
                                    {others.map((o) => <option key={o.id} value={o.id}>{o.name}</option>)}
                                </select></label>
                            <PinField id="ca-mv-second-pin" value={secondPin} onChange={setSecondPin} label="Su clave" />
                        </div>
                    )}
                </div>
            )}
            {error && <p className="hs-notice" role="alert">{error}</p>}
            <div className="hs-row">
                <PinField id="ca-mv-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={submit}>Firmar y cargar</button>
            </div>
        </div>
    );
}

function VoidForm({ api, sessionId, movementId, isOwner, onCancel, onDone, onError }: { api: CashApi; sessionId: string; movementId: string; isOwner: boolean; onCancel: () => void; onDone: () => void; onError: (e: unknown) => void }) {
    const [reason, setReason] = useState("");
    const [pin, setPin] = useState("");
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const submit = async () => {
        if (reason.trim().length < 3) return setError("Escribí el motivo.");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave.");
        setBusy(true); setError(null);
        const sent = pin; setPin("");
        try { await api.voidMove(sessionId, movementId, reason.trim(), sent); onDone(); } catch (e) { onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="ca-void">
            <div className="hs-row">
                <label className="hs-field" htmlFor={`ca-void-${movementId}`}><span>Motivo</span><input id={`ca-void-${movementId}`} maxLength={200} value={reason} onChange={(e) => setReason(e.target.value)} /></label>
                <PinField id={`ca-void-pin-${movementId}`} value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--danger" disabled={busy} onClick={submit}>Anular</button>
                <button type="button" className="hs-act" onClick={onCancel}>Volver</button>
            </div>
            {error && <p className="hs-notice" role="alert">{error}</p>}
        </div>
    );
}

// Cierre ciego: acá NO se muestra cuánto debería haber
function CloseForm({ api, state, sessionId, isOwner, onClosed, onError }: { api: CashApi; state: CashState; sessionId: string; isOwner: boolean; onClosed: (r: CloseResult) => void; onError: (e: unknown) => void }) {
    const [count, setCount] = useState<{ cents: number | null; denoms?: Denoms }>({ cents: null });
    const [takeOut, setTakeOut] = useState("");
    const [pin, setPin] = useState("");
    const [confirm, setConfirm] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const fixed = state.opening.mode === "fixed";
    const submit = async () => {
        if (count.cents === null) return setError("Escribí cuánto dinero contaste.");
        const out = takeOut.trim() ? toCents(takeOut) : 0;
        if (out === null) return setError("Revisá cuánto sacás.");
        if (out > count.cents) return setError("No podés sacar más de lo que contaste.");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave.");
        if (!confirm) { setError(null); return setConfirm(true); }
        setBusy(true); setError(null);
        const sent = pin; setPin("");
        try { onClosed(await api.close(sessionId, { countedCents: count.cents, denoms: count.denoms?.length ? count.denoms : undefined, takeOutCents: fixed ? undefined : out }, sent)); }
        catch (e) { setConfirm(false); onError(e); } finally { setBusy(false); }
    };
    return (
        <div className="hs-editor">
            <h3 className="hs-sub">Cerrar caja</h3>
            <p className="hs-text">Contá todo el efectivo del cajón. No vas a ver cuánto debería haber hasta que firmes: así el conteo es real.</p>
            <Counter id={`close-${sessionId}`} denoms={state.denoms} currency={state.currency} onChange={(v) => { setCount(v); setConfirm(false); }} />
            {fixed
                ? <p className="hs-meta">En el cajón quedan {fmt(state.opening.fixedCents, state.currency)} para el próximo turno; el resto se saca.</p>
                : <div className="hs-grid"><MoneyField id="ca-close-out" label="Cuánto sacás (a la caja fuerte o al banco)" value={takeOut} onChange={(v) => { setTakeOut(v); setConfirm(false); }} /></div>}
            {error && <p className="hs-notice" role="alert">{error}</p>}
            {confirm && <p className="hs-ok" role="status">Contaste {fmt(count.cents, state.currency)}. Una vez firmado no se cambia. Tocá de nuevo para cerrar.</p>}
            <div className="hs-row">
                <PinField id="ca-close-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={submit}>{confirm ? "Confirmar cierre" : "Firmar cierre"}</button>
            </div>
        </div>
    );
}

function CloseSummary({ api, state, result, errorText, onFatal, onDone, isOwner }: {
    api: CashApi; state: CashState; result: { sessionId: string; r: CloseResult }; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; onDone: () => void; isOwner: boolean;
}) {
    const { r } = result;
    const cur = state.currency;
    const [note, setNote] = useState("");
    const [pin, setPin] = useState("");
    const [noted, setNoted] = useState(false);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const sendNote = async () => {
        if (note.trim().length < 3) return setError("Escribí qué pasó.");
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave.");
        setBusy(true); setError(null);
        const sent = pin; setPin("");
        try { await api.note(result.sessionId, note.trim(), sent); setNoted(true); } catch (e) { onFatal?.(e); setError(errorText(e)); } finally { setBusy(false); }
    };
    const diffText = r.diffCents === 0 ? "Cuadra justo" : r.diffCents < 0 ? `Faltan ${fmt(-r.diffCents, cur)}` : `Sobran ${fmt(r.diffCents, cur)}`;
    return (
        <div className="hs-editor">
            <h3 className="hs-sub">Caja cerrada</h3>
            <p className={`ca-diff ${r.diffCents < 0 ? "ca-diff--neg" : r.diffCents > 0 ? "ca-diff--pos" : ""}`}>{diffText}</p>
            <dl className="ca-kv">
                <div><dt>Contado</dt><dd>{fmt(r.countedCents, cur)}</dd></div>
                <div><dt>Tendría que haber</dt><dd>{fmt(r.expectedCents, cur)}</dd></div>
                <div><dt>Se saca</dt><dd>{fmt(r.takeOutCents, cur)}</dd></div>
                <div><dt>Queda en el cajón</dt><dd>{fmt(r.leftCents, cur)}</dd></div>
                <div><dt>Cobros en efectivo</dt><dd>{fmt(r.totals.cashInCents, cur)}</dd></div>
                <div><dt>Tarjeta · QR · otros</dt><dd>{fmt(r.totals.cardCents, cur)} · {fmt(r.totals.qrCents, cur)} · {fmt(r.totals.otherCents, cur)}</dd></div>
            </dl>
            {r.needsNote && !noted && (
                <>
                    <p className="hs-text">La diferencia pasa el margen que puso el dueño: explicá qué pasó (le llega un aviso).</p>
                    <div className="hs-grid">
                        <label className="hs-field hs-field--wide" htmlFor="ca-note"><span>Explicación</span><input id="ca-note" maxLength={400} value={note} onChange={(e) => setNote(e.target.value)} /></label>
                    </div>
                    {error && <p className="hs-notice" role="alert">{error}</p>}
                    <div className="hs-row">
                        <PinField id="ca-note-pin" value={pin} onChange={setPin} label={isOwner ? "Tu clave de firma" : "Tu clave"} />
                        <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={sendNote}>Firmar explicación</button>
                    </div>
                </>
            )}
            {noted && <p className="hs-ok" role="status">Explicación guardada.</p>}
            <div className="hs-row"><button type="button" className="hs-act" onClick={onDone}>Listo</button></div>
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Balances en el equipo (clave de balances, 10 minutos)
// ═════════════════════════════════════════════════════════════════════════════
export function useRange(timezone: string) {
    const today = approxToday(timezone);
    const [from, setFrom] = useState(today);
    const [to, setTo] = useState(today);
    const presets: [string, () => void][] = [
        ["Hoy", () => { setFrom(today); setTo(today); }],
        ["Ayer", () => { const y = addDays(today, -1); setFrom(y); setTo(y); }],
        ["7 días", () => { setFrom(addDays(today, -6)); setTo(today); }],
        ["Este mes", () => { setFrom(`${today.slice(0, 8)}01`); setTo(today); }],
    ];
    const valid = !!from && !!to && from <= to;
    return { from, to, setFrom, setTo, presets, valid, today };
}
export function RangePicker({ range, idPrefix }: { range: ReturnType<typeof useRange>; idPrefix: string }) {
    return (
        <div className="ca-range">
            <div className="hs-row">
                {range.presets.map(([l, f]) => <button key={l} type="button" className="hs-act" onClick={f}>{l}</button>)}
            </div>
            <div className="hs-grid">
                <label className="hs-field" htmlFor={`${idPrefix}-from`}><span>Desde</span><input id={`${idPrefix}-from`} type="date" value={range.from} max={range.to || undefined} onChange={(e) => range.setFrom(e.target.value)} /></label>
                <label className="hs-field" htmlFor={`${idPrefix}-to`}><span>Hasta</span><input id={`${idPrefix}-to`} type="date" value={range.to} min={range.from || undefined} onChange={(e) => range.setTo(e.target.value)} /></label>
            </div>
        </div>
    );
}
export function saveBlob(blob: Blob, name: string) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url; a.download = name;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 2000);
}

function DeviceBalance({ api, errorText, onFatal, timezone }: { api: CashApi; errorText: (e: unknown) => string; onFatal?: (e: unknown) => void; timezone: string }) {
    const [token, setToken] = useState<{ token: string; expiresAt: string } | null>(null);
    const [pin, setPin] = useState("");
    const [data, setData] = useState<BalanceData | null>(null);
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [left, setLeft] = useState(0);
    const range = useRange(timezone);
    const tokenRef = useRef<string | null>(null);
    tokenRef.current = token?.token ?? null;

    // Al salir de la vista, se cierra en el servidor
    useEffect(() => () => { if (tokenRef.current) void api.lock(tokenRef.current).catch(() => undefined); }, [api]);
    useEffect(() => {
        if (!token) return;
        const tick = () => {
            const ms = new Date(token.expiresAt).getTime() - Date.now();
            if (ms <= 0) { setToken(null); setData(null); setError("La vista de balances se cerró (pasaron 10 minutos)."); }
            setLeft(Math.max(0, Math.ceil(ms / 60000)));
        };
        tick();
        const id = window.setInterval(tick, 15000);
        return () => window.clearInterval(id);
    }, [token]);

    const lost = (e: unknown) => {
        const code = (e as { code?: string })?.code;
        if (code === "BALANCE_LOCKED") { setToken(null); setData(null); }
        onFatal?.(e); setError(errorText(e));
    };
    const unlock = async () => {
        if (!PIN_RE.test(pin)) return setError("Escribí tu clave de balances.");
        setBusy(true); setError(null);
        const sent = pin; setPin("");
        try { setToken(await api.unlock(sent)); } catch (e) { lost(e); } finally { setBusy(false); }
    };
    const load = async () => {
        if (!token || !range.valid) return;
        setBusy(true); setError(null);
        try { setData(await api.balance(token.token, range.from, range.to)); } catch (e) { lost(e); } finally { setBusy(false); }
    };
    const pdf = async () => {
        if (!token || !range.valid) return;
        setBusy(true); setError(null);
        try { saveBlob(await api.pdf(token.token, range.from, range.to), `balance-caja-${range.from}-a-${range.to}.pdf`); } catch (e) { lost(e); } finally { setBusy(false); }
    };
    const close = async () => { const t = token?.token; setToken(null); setData(null); if (t) await api.lock(t).catch(() => undefined); };

    if (!token) return (
        <div className="hs-editor">
            <p className="hs-text">Los balances se abren con tu clave de balances (no es la de trabajo). Quedan abiertos 10 minutos en este equipo.</p>
            {error && <p className="hs-notice" role="alert">{error}</p>}
            <div className="hs-row">
                <PinField id="ca-bal-pin" value={pin} onChange={setPin} label="Clave de balances" />
                <button type="button" className="hs-line hs-line--main" disabled={busy} onClick={unlock}>Ver balances</button>
            </div>
        </div>
    );
    return (
        <div className="ca-balance-wrap">
            <div className="hs-row hs-row--between">
                <p className="hs-meta">Balances abiertos · se cierran en {left} min.</p>
                <button type="button" className="hs-act" onClick={close}>Cerrar balances</button>
            </div>
            <RangePicker range={range} idPrefix="ca-dev" />
            {error && <p className="hs-notice" role="alert">{error}</p>}
            <div className="hs-row">
                <button type="button" className="hs-line hs-line--main" disabled={busy || !range.valid} onClick={load}>Ver balance</button>
                <button type="button" className="hs-line" disabled={busy || !range.valid} onClick={pdf}>Descargar PDF</button>
            </div>
            {data && <BalanceView data={data} />}
        </div>
    );
}

// ═════════════════════════════════════════════════════════════════════════════
//  Vista del balance (equipo y panel del dueño)
// ═════════════════════════════════════════════════════════════════════════════
export function BalanceView({ data, sessionExtra }: { data: BalanceData; sessionExtra?: (s: BalanceSession) => ReactNode }) {
    const cur = data.currency, tz = data.timezone, s = data.summary;
    const [showMoves, setShowMoves] = useState(false);
    const rows: [string, number][] = [
        ["Cobros en efectivo (con propinas)", s.cashInCents], ["Devoluciones en efectivo", s.cashRefundCents], ["Tarjeta", s.cardCents], ["QR", s.qrCents], ["Otros cobros", s.otherCents],
        ["Propinas en efectivo", s.tipCashCents], ["Propinas con tarjeta / QR", s.tipCardCents], ["Gastos", s.expenseCents], ["Retiros", s.withdrawalCents],
        ["Ingresos", s.incomeCents], ["Propinas pagadas", s.tipPayoutCents], ["Sacado al cerrar", s.takeOutCents], ["Diferencias de cierre", s.diffCents], ["Ajustes del dueño", s.adjustmentCents],
    ];
    return (
        <div className="ca-balance">
            <p className="hs-meta">{data.branchName} · del {dateShort(data.from)} al {dateShort(data.to)} · {s.sessions} {s.sessions === 1 ? "turno" : "turnos"}{s.open ? ` (${s.open} ${s.open === 1 ? "abierto" : "abiertos"})` : ""}</p>
            <dl className="ca-kv ca-kv--sum">
                {rows.map(([l, v]) => <div key={l}><dt>{l}</dt><dd className={l.startsWith("Diferencias") && v < 0 ? "ca-neg" : ""}>{fmt(v, cur)}</dd></div>)}
            </dl>
            {data.expensesByCategory.length > 0 && (
                <>
                    <h4 className="hs-label">Gastos por categoría</h4>
                    <dl className="ca-kv">{data.expensesByCategory.map((c) => <div key={c.category}><dt>{CAT_TEXT[c.category] ?? c.category}</dt><dd>{fmt(c.cents, cur)}</dd></div>)}</dl>
                </>
            )}
            <h4 className="hs-label">Turnos de caja</h4>
            {!data.sessions.length ? <p className="hs-meta">No hubo turnos de caja en esas fechas.</p> : (
                <div className="ca-table-wrap">
                    <table className="ca-table">
                        <thead><tr><th>Caja</th><th>Abrió</th><th className="ca-num">Apertura</th><th>Cerró</th><th className="ca-num">Contado</th><th className="ca-num">Debía haber</th><th className="ca-num">Diferencia</th><th className="ca-num">Queda</th></tr></thead>
                        <tbody>
                            {data.sessions.map((r) => (
                                <tr key={r.id}>
                                    <td>{r.register}</td>
                                    <td>{dateTimeIn(r.openedAt, tz)}<span className="ca-who">{r.openedBy}</span></td>
                                    <td className="ca-num">{fmt(r.openingCents, cur)}</td>
                                    <td>{r.closedAt ? <>{dateTimeIn(r.closedAt, tz)}<span className="ca-who">{r.closedBy}</span></> : "Abierta"}</td>
                                    <td className="ca-num">{fmt(r.countedCents, cur)}</td>
                                    <td className="ca-num">{fmt(r.expectedCents, cur)}</td>
                                    <td className={`ca-num ${r.diffCents && r.diffCents < 0 ? "ca-neg" : ""}`}>
                                        {fmt(r.diffCents, cur)}
                                        {r.adjustmentCents !== 0 && <span className="ca-who">ajuste {fmt(r.adjustmentCents, cur)}</span>}
                                        {r.closeNote && <span className="ca-who">“{r.closeNote}” · {r.noteBy}</span>}
                                        {sessionExtra && <span className="ca-extra">{sessionExtra(r)}</span>}
                                    </td>
                                    <td className="ca-num">{fmt(r.leftCents, cur)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            )}
            {data.movements.length > 0 && (
                <>
                    <button type="button" className="hs-act" onClick={() => setShowMoves(!showMoves)}>{showMoves ? "Ocultar movimientos" : `Ver movimientos (${data.movements.length})`}</button>
                    {showMoves && (
                        <ul className="hs-list">
                            {data.movements.map((m) => (
                                <li key={m.id} className={`hs-item ca-move ${m.voided ? "ca-move--void" : ""}`}>
                                    <div className="hs-item-main">
                                        <p className="hs-item-name">{TYPE_TEXT[m.type]}{m.category ? ` · ${CAT_TEXT[m.category] ?? m.category}` : ""}{m.supplier ? ` · ${m.supplier}` : ""}</p>
                                        <p className="hs-item-sub">{dateTimeIn(m.at, tz)} · {m.register} · {m.by}{m.secondBy ? ` + ${m.secondBy}` : ""}{m.note ? ` · ${m.note}` : ""}{m.voided ? ` · Anulado: ${m.voidReason}` : ""}</p>
                                    </div>
                                    <span className="ca-amount">{SIGNED[m.type] < 0 ? "−" : "+"}{fmt(m.amountCents, cur)}</span>
                                </li>
                            ))}
                        </ul>
                    )}
                </>
            )}
        </div>
    );
}