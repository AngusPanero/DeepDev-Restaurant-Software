import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import "./localDevice.css";
import { UseTheme } from "../contexts/ThemeContext";
import { WaiterView } from "./WaiterView";
import { EncargadoDashboard } from "../encargado/EncargadoDashboard";
import { DashboardCocina } from "../cocina/DashboardCocina";
import { Keypad } from "./PinModal";
import { InstallHint, PwaUpdater } from "../pwa/PwaPrompt";
import { cachePut, cachedSince, clearLocalData, flushOutbox, setOutboxStaff, useOutbox, OUTBOX_EVENT } from "./outbox";
import { ConflictsBadge } from "./Conflicts";
import { ClockPanel, MySchedule } from "./ClockSheet";
import { TaskSheet } from "./TaskSheet";
import { Tasks, taskMessage, type Board, type TasksApi } from "../encargado/Tasks";
import { CashDesk, cashMessage, type BalanceData, type CashApi, type CashState, type CloseResult } from "../encargado/Cash";
import { Sheet } from "./Sheet";
import { Schedule, dayLong, scheduleMessage, type Attendance, type Calendar, type ScheduleApi } from "../encargado/Schedule";
import { OnlineBadge, OnlineScreen, useOnlineOrders } from "../encargado/OnlineOrders";
// Densidad compacta: va al final para pisar solo los tamaños
import "./density.css";
import { NET_EVENT, hhmm, isNetOnline, setBranchTimezone,
    API, APP_BUILD, DeviceError, ROLE_LABELS, clearKeys, loadKeys, messageFor, parse, saveKeys, signedFetch, signedFetchBlob,
    type Current, type Me, type StaffItem,
} from "./deviceApi";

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

// Diagnóstico de por qué el equipo dejó de estar vinculado
const UNPAIRED_TEXT: Record<string, string> = {
    NO_KEY: "Este navegador borró la llave del equipo (se limpiaron los datos del sitio, o se abrió desde otro lugar: el ícono de la pantalla de inicio y Safari/Chrome guardan datos por separado).",
    NO_COOKIE: "El navegador dejó de enviar la cookie del equipo (se borraron las cookies del sitio, o se abrió desde otro lugar que guarda datos por separado).",
    SERVER: "El servidor no reconoce este equipo: fue revocado desde el panel o se borró de la base.",
};
const installedLabel = () =>
    window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone
        ? "abierto desde el ícono de la pantalla de inicio" : "abierto en el navegador";

// ── Piezas ────────────────────────────────────────────────────────────────────
// ¿Hay conexión con el servidor? (se actualiza con cada pedido real: deviceApi NET_EVENT)
function useNetOnline() {
    const [online, setOnline] = useState(isNetOnline());
    useEffect(() => {
        const on = (e: Event) => setOnline(!!(e as CustomEvent<{ online: boolean }>).detail?.online);
        window.addEventListener(NET_EVENT, on);
        return () => window.removeEventListener(NET_EVENT, on);
    }, []);
    return online;
}

// Cambiar de tema: círculo de contraste mitad lleno que gira. Queda guardado en este equipo
// (ThemeContext lo guarda en localStorage), así que vale para todos los que usan el equipo.
function ThemeToggle() {
    const { theme, handleTheme } = UseTheme();
    const light = theme === "light";
    return (
        <button type="button" className="lc-theme" onClick={() => handleTheme(light ? "dark" : "light")}
            aria-label={light ? "Pasar a tema oscuro" : "Pasar a tema claro"} title={light ? "Tema oscuro" : "Tema claro"}>
            <svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true" className={light ? "lc-theme-ico lc-theme-ico--light" : "lc-theme-ico"}>
                <circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" strokeWidth="1.6" />
                <path d="M12 3a9 9 0 0 1 0 18z" fill="currentColor" />
            </svg>
        </button>
    );
}

function Shell({ top, children }: { top?: ReactNode; children: ReactNode }) {
    const { theme } = UseTheme();
    // El fondo de la página (debajo y detrás del contenido, y el rebote de iOS) toma el color del tema:
    // si no, en claro quedaba una franja oscura abajo
    useEffect(() => {
        const bg = theme === "light" ? "#E7F3F7" : "#0A1421";
        const html = document.documentElement, body = document.body;
        const prev = [html.style.backgroundColor, body.style.backgroundColor];
        html.style.backgroundColor = bg; body.style.backgroundColor = bg;
        return () => { html.style.backgroundColor = prev[0]; body.style.backgroundColor = prev[1]; };
    }, [theme]);
    const online = useNetOnline();
    const box = useOutbox();
    const since = cachedSince();
    return (
        <main className={`lc-root ${theme === "light" ? "theme-light" : "theme-dark"}`}>
            {/* App instalable: guarda la app en el equipo y avisa cuando hay versión nueva */}
            <PwaUpdater />
            {top && <header className="lc-top">{top}</header>}
            {!online && (
                <p className="lc-net-off" role="status">
                    <strong>Sin conexión con el servidor.</strong> Lo que cargues se guarda en este equipo y se sube solo cuando vuelva. Cobrar no se puede. Avisá en cocina y barra de palabra.
                    {box.pending > 0 && <> <strong>{box.pending} {box.pending === 1 ? "cambio espera" : "cambios esperan"} para subir.</strong></>}
                    {since > 0 && <> Datos de las {hhmm(new Date(since).toISOString())}.</>}
                </p>
            )}
            {online && (box.pending > 0 || box.failed > 0) && (
                <p className="lc-net-sync" role="status">
                    {box.pending - box.waitingOther > 0 && <>Subiendo {box.pending - box.waitingOther} {box.pending - box.waitingOther === 1 ? "cambio guardado" : "cambios guardados"} sin internet… </>}
                    {box.waitingOther > 0 && <>{box.waitingOther} {box.waitingOther === 1 ? "cambio espera" : "cambios esperan"} a que vuelva a entrar {box.others.join(", ")} en este equipo. </>}
                    {box.failed > 0 && <strong>{box.failed} no se {box.failed === 1 ? "pudo" : "pudieron"} subir: mirá la mesa y avisá al encargado.</strong>}
                </p>
            )}
            <div className="lc-body">{children}</div>
        </main>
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
    const [blockedCode, setBlockedCode] = useState<string>("");
    const [confirmForget, setConfirmForget] = useState(false);
    // Horarios: pantalla de fichar (sin entrar al equipo) y hojas de "Mi horario" / "Horarios"
    const [clockMode, setClockMode] = useState(false);
    const [sheet, setSheet] = useState<null | "mine" | "manage" | "tasks" | "cash" | "online">(null);
    const closeSheet = useCallback(() => setSheet(null), []);
    const [soundSlot, setSoundSlot] = useState<HTMLElement | null>(null);
    // Tareas del empleado: la hoja se abre sola cuando le toca algo
    const [tasksOpen, setTasksOpen] = useState(false);
    const [taskCount, setTaskCount] = useState(0);
    const lastTouch = useRef(Date.now());
    // Por qué se pide código (diagnóstico visible en la pantalla de vinculación)
    const [unpairedReason, setUnpairedReason] = useState<string>("");

    // Equipo sin vincular o revocado → se borra la llave y se pide código
    const toPairing = useCallback(async () => {
        await clearKeys();
        await clearLocalData(); // nada del local queda guardado en un equipo desvinculado
        setKeys(null); setMe(null); setWho(null); setPin(""); setCode("");
        setStage("pair");
    }, []);

    const handleError = useCallback((err: unknown) => {
        if (err instanceof DeviceError) {
            // Solo "no vinculado" (revocado, cookie vencida o borrada) vuelve a pedir código.
            // Una firma que no coincide NO borra la llave: suele ser configuración
            // (proxy, ruta) y se muestra el aviso con la opción de vincular de nuevo.
            if (err.code === "DEVICE_NOT_PAIRED") {
                const r = String(err.data.reason || "");
                setUnpairedReason(r === "NO_COOKIE" ? "NO_COOKIE" : r === "REVOKED" || r === "UNKNOWN_CREDENTIAL" ? "SERVER" : "SERVER");
                toPairing();
                return;
            }
            if (["DEVICE_SIGNATURE", "DEVICE_REPLAY", "RESTAURANT_DISABLED", "BRANCH_INACTIVE", "DEVICE_CLOCK"].includes(err.code)) {
                setBlockedCode(err.code); setBlocked(messageFor(err)); setStage("blocked"); return;
            }
            // Se terminó su turno mientras estaba adentro: pasa a ver solo su horario
            if (err.code === "OFF_SHIFT") {
                setMe((m) => (m?.current ? { ...m, current: { ...m.current, offShift: true, nextShift: (err.data.next as Current["nextShift"]) ?? null } } : m));
                setError(null);
                return;
            }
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
            setBranchTimezone(data.branch?.timezone); // horas en la zona del local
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
                if (!k?.privateKey) {
                    // Primera vez, o el navegador borró la llave guardada
                    setUnpairedReason((r) => r || (localStorage.getItem("dd_local_paired") ? "NO_KEY" : ""));
                    setStage("pair");
                    return;
                }
                navigator.storage?.persist?.().catch(() => false);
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

    // Sin conexión: cada 5 s se prueba si volvió (con internet, los pedidos de siempre ya lo miden)
    const online = useNetOnline();
    // Quién está en el equipo (lo guardado sin internet sube con la sesión de quien lo hizo)
    const current = me?.current ?? null;
    useEffect(() => { setOutboxStaff(current ? { id: current.id, name: current.name } : null); }, [current?.id, current?.name]);
    // La foto de "quién está" se guarda al entrar y al salir: si se recarga sin internet, sigue la misma persona
    useEffect(() => { if (me && online) void cachePut("/device/me", me); }, [me, online]);
    // Subir lo guardado: al volver la conexión, al guardar algo nuevo y cada 15 s mientras haya algo
    useEffect(() => {
        if (!online || !keys || !current) return;
        let t = 0;
        const go = () => { window.clearTimeout(t); t = window.setTimeout(() => { flushOutbox(keys).catch(() => { /* se reintenta */ }); }, 400); };
        go();
        window.addEventListener(OUTBOX_EVENT, go);
        const id = window.setInterval(go, 15_000);
        return () => { window.clearTimeout(t); window.clearInterval(id); window.removeEventListener(OUTBOX_EVENT, go); };
    }, [online, keys, current?.id]);
    useEffect(() => {
        if (online || !keys) return;
        const id = window.setInterval(() => { signedFetch(keys, "GET", "/device/me").catch(() => { /* sigue sin conexión */ }); }, 5_000);
        return () => window.clearInterval(id);
    }, [online, keys]);
    // Salir sin internet: después no se puede volver a entrar (el PIN lo verifica el servidor), así que se pregunta
    const [askLogout, setAskLogout] = useState(false);
    const askOrLogout = () => { if (isNetOnline()) logout(); else setAskLogout(true); };

    // Inactividad: el servidor corta a los N min; acá se cierra la pantalla un poco antes
    const logout = useCallback(async (msg?: string) => {
        if (!keys) return;
        try { await signedFetch(keys, "POST", "/device/staff/logout"); } catch { /* el servidor igual la vence */ }
        setMe((m) => (m ? { ...m, current: null } : m));
        setWho(null); setPin(""); setConfirmForget(false);
        setTaskCount(0); setTasksOpen(false); setSheet(null);
        if (msg) setError(msg);
        refresh(keys);
    }, [keys, refresh]);

    useEffect(() => {
        // La pantalla de cocina / barra no se toca seguido: no se cierra por inactividad acá
        // (igual vence a las 12 h y el servidor la corta si el equipo deja de consultar)
        if (!me?.current || me.current.role === "cocina" || me.current.role === "barra") return;
        const touch = () => { lastTouch.current = Date.now(); };
        touch();
        window.addEventListener("pointerdown", touch);
        window.addEventListener("keydown", touch);
        const limit = Math.max(1, me.current.idleMinutes - 0.5) * 60_000;
        // Sin conexión no se cierra sola: después nadie podría volver a entrar. Se cierra cuando vuelve.
        const id = window.setInterval(() => { if (isNetOnline() && Date.now() - lastTouch.current > limit) logout("Se cerró tu sesión por inactividad."); }, 10_000);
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
            try { localStorage.setItem("dd_local_paired", new Date().toISOString()); } catch { /* sin storage */ }
            setUnpairedReason("");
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

    // Horarios desde el equipo (Caja / Encargado habilitado o el dueño), cada cambio con SU clave
    const scheduleApi: ScheduleApi | null = useMemo(() => {
        if (!keys) return null;
        const post = (path: string, body: unknown) => signedFetch<unknown>(keys, "POST", path, body).then(() => undefined);
        return {
            calendar: (from, to) => signedFetch<Calendar>(keys, "GET", `/device/schedule/calendar?from=${from}&to=${to}`),
            saveRule: (id, body, pin) => post(id ? `/device/schedule/rules/${encodeURIComponent(id)}` : "/device/schedule/rules", { ...body, pin }),
            removeRule: (id, pin) => post(`/device/schedule/rules/${encodeURIComponent(id)}/remove`, { pin }),
            setDays: (body, pin) => post("/device/schedule/days", { ...body, pin }),
            removeDays: (body, pin) => post("/device/schedule/days/remove", { ...body, pin }),
            addAbsence: (body, pin) => post("/device/schedule/absences", { ...body, pin }),
            removeAbsence: (id, pin) => post(`/device/schedule/absences/${encodeURIComponent(id)}/remove`, { pin }),
            copyWeek: (body, pin) => post("/device/schedule/copy-week", { ...body, pin }),
            publish: (pin) => post("/device/schedule/publish", { pin }),
            discard: (pin) => post("/device/schedule/discard", { pin }),
            attendance: (date) => signedFetch<Attendance>(keys, "GET", `/device/schedule/attendance?date=${date}`),
            authorize: (entryId, kind, pin) => post(`/device/schedule/entries/${encodeURIComponent(entryId)}/authorize`, { kind, pin }),
        };
    }, [keys]);
    // Tareas desde el equipo (Caja / Encargado habilitado o el dueño), cada cambio con SU clave
    const tasksApi: TasksApi | null = useMemo(() => {
        if (!keys) return null;
        return {
            board: (date) => signedFetch<Board>(keys, "GET", `/device/tasks/board?date=${date}`),
            save: (id, body, pin) => signedFetch<unknown>(keys, "POST", id ? `/device/tasks/manage/${encodeURIComponent(id)}` : "/device/tasks/manage", { ...body, pin }).then(() => undefined),
            archive: (id, pin) => signedFetch<unknown>(keys, "POST", `/device/tasks/manage/${encodeURIComponent(id)}/archive`, { pin }).then(() => undefined),
        };
    }, [keys]);
    // Caja (arqueo) desde el equipo, cada acción con SU clave. El token de balances viaja en el cuerpo.
    const cashApi: CashApi | null = useMemo(() => {
        if (!keys) return null;
        const post = <T,>(path: string, body: unknown) => signedFetch<T>(keys, "POST", path, body);
        const sid = (id: string) => encodeURIComponent(id);
        return {
            state: () => signedFetch<CashState>(keys, "GET", "/device/cash/state"),
            open: (deviceId, counted, pin) => post("/device/cash/open", { deviceId, ...(counted ? { countedCents: counted.cents, denoms: counted.denoms } : {}), pin }).then(() => undefined),
            move: (sessionId, body, pin) => post(`/device/cash/${sid(sessionId)}/movements`, { ...body, pin }).then(() => undefined),
            voidMove: (sessionId, movementId, reason, pin) => post(`/device/cash/${sid(sessionId)}/movements/${sid(movementId)}/void`, { reason, pin }).then(() => undefined),
            close: (sessionId, body, pin) => post<CloseResult>(`/device/cash/${sid(sessionId)}/close`, { ...body, pin }),
            note: (sessionId, note, pin) => post(`/device/cash/${sid(sessionId)}/note`, { note, pin }).then(() => undefined),
            unlock: (pin) => post<{ token: string; expiresAt: string }>("/device/cash/balance/unlock", { pin }),
            balance: (token, from, to) => post<BalanceData>("/device/cash/balance", { token, from, to }),
            pdf: (token, from, to) => signedFetchBlob(keys, "/device/cash/balance.pdf", { token, from, to }),
            lock: (token) => post("/device/cash/balance/lock", { token }).then(() => undefined),
        };
    }, [keys]);
    const cashError = useCallback((e: unknown) => (e instanceof DeviceError ? cashMessage(e.code, e.data) ?? messageFor(e) : messageFor(e)), []);
    const tasksError = useCallback((e: unknown) => (e instanceof DeviceError ? taskMessage(e.code, e.data) ?? messageFor(e) : messageFor(e)), []);
    const scheduleError = useCallback((e: unknown) => (e instanceof DeviceError ? scheduleMessage(e.code, e.data) ?? messageFor(e) : messageFor(e)), []);
    const scheduleFatal = useCallback((e: unknown) => {
        if (e instanceof DeviceError && ["DEVICE_NOT_PAIRED", "STAFF_SESSION_EXPIRED", "STAFF_LOGIN_REQUIRED", "BRANCH_CLOSED"].includes(e.code)) { setSheet(null); handleError(e); }
    }, [handleError]);

    // Pedidos online: Caja, Encargado y el dueño (en turno). Cuenta y alarma aunque la bandeja esté cerrada.
    // Si el restaurante no tiene el módulo, el back responde 404 y no aparece nada.
    const onlineRole = !!me?.current && !me.current.offShift && ["caja", "encargado", "admin"].includes(me.current.role);
    const onlineDesk = useOnlineOrders(keys, onlineRole);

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
            <div className="lc-foot">
                <button type="button" className="lc-line lc-line--main" onClick={() => keys && refresh(keys)}>Reintentar</button>
                {blockedCode === "DEVICE_SIGNATURE" && <button type="button" className="lc-line" onClick={toPairing}>Vincular de nuevo</button>}
            </div>
        </Shell>
    );

    if (stage === "pair") return (
        <Shell top={<p className="lc-kicker"><span>—</span> Equipo sin vincular</p>}>
            <div className="lc-split">
                <div>
                    <h1 className="lc-title">Vinculá este equipo</h1>
                    <p className="lc-text">El dueño genera un código de 6 dígitos en su panel, en <b>Equipos</b>. Sirve una sola vez y vence a los 10 minutos.</p>
                    {unpairedReason && <p className="lc-meta lc-why">{UNPAIRED_TEXT[unpairedReason]} <span>({installedLabel()})</span></p>}
                    {error && <p className="lc-notice" role="alert">{error}</p>}
                    {/* Primero se instala y después se vincula: en iPhone/iPad la app instalada guarda sus datos aparte */}
                    <InstallHint strong />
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

    // Equipo tipo caja: pantalla principal (plano + cuenta); solo entran Caja y el dueño
    const isCaja = me.device.kind === "caja";
    // Gestionar horarios desde acá: el dueño siempre; Caja y Encargado si el dueño lo habilitó para este local (el back lo vuelve a validar)
    const canTasks = !!me.current && !me.current.offShift && (me.current.role === "admin" || (!!me.tasks?.managersHere && (me.current.role === "caja" || me.current.role === "encargado")));
    // Caja: el dueño siempre; Caja y Encargado si el dueño lo habilitó para este local (el back lo vuelve a validar)
    const canCash = !!me.current && !me.current.offShift && (me.current.role === "admin" || (!!me.cash?.managersHere && (me.current.role === "caja" || me.current.role === "encargado")));
    const getsTasks = !!me.current && !me.current.offShift && me.current.role !== "admin";
    const canSchedule = !!me.current && !!me.scheduling?.enabled && (me.current.role === "admin" || (!!me.scheduling.managersHere && (me.current.role === "caja" || me.current.role === "encargado")));
    const top = (
        <>
            <p className="lc-kicker"><span>{me.restaurant.name}</span> / {me.branch.name} · {me.device.name}</p>
            {me.current && (
                <div className="lc-who">
                    {onlineRole && onlineDesk.available && <OnlineBadge pending={onlineDesk.count.pending} active={onlineDesk.count.active} attention={onlineDesk.count.attention} onClick={() => setSheet("online")} />}
                    {["caja", "encargado", "admin"].includes(me.current.role) && keys && <ConflictsBadge keys={keys} />}
                    {me.scheduling?.enabled && me.current.role !== "admin" && !me.current.offShift && <button type="button" className="lc-line" onClick={() => setSheet("mine")}>Mi horario</button>}
                    {getsTasks && taskCount > 0 && <button type="button" className="lc-line lc-line--main" onClick={() => setTasksOpen(true)}>Tareas ({taskCount})</button>}
                    
                    {canCash && <button type="button" className="lc-line" onClick={() => setSheet("cash")}>Caja</button>}
                    {canTasks && <button type="button" className="lc-line" onClick={() => setSheet("tasks")}>Gestionar tareas</button>}
                    {canSchedule && !me.current.offShift && <button type="button" className="lc-line" onClick={() => setSheet("manage")}>Horarios</button>}
                    <span>{me.current.name} <span className="lc-dim">· {ROLE_LABELS[me.current.role]}</span></span>
                    <ThemeToggle />
                    {/* Acá el camarero ve el botón de sonido (lo pone WaiterView) */}
                    <span ref={setSoundSlot} className="lc-slot" />
                    <button type="button" className="lc-line" onClick={askOrLogout}>{isCaja ? "Cambiar de turno" : "Salir"}</button>
                </div>
            )}
            {me.current && askLogout && (
                <div className="lc-net-ask" role="alertdialog" aria-labelledby="lc-net-ask-t">
                    <p id="lc-net-ask-t" className="lc-net-ask-title">Estás sin internet</p>
                    <p className="lc-text">Si salís, no vas a poder volver a entrar con tu clave hasta que vuelva la conexión. Lo que tengas cargado sin enviar se pierde.</p>
                    <div className="lc-net-ask-acts">
                        <button type="button" className="lc-line lc-line--main" onClick={() => setAskLogout(false)}>Quedarme</button>
                        <button type="button" className="lc-line" onClick={() => { setAskLogout(false); logout(); }}>Salir igual</button>
                    </div>
                </div>
            )}
        </>
    );

    // Con alguien adentro: su vista
    if (me.current) {
        const c = me.current;
        const canManage = c.role === "encargado" || c.role === "admin";
        // Fuera de su turno: solo su horario y fichar (el back responde 403 a todo lo demás)
        if (c.offShift && keys) return (
            <Shell top={top}>
                <div className="lc-offshift">
                    <p className="lc-kicker"><span>—</span> Fuera de tu horario</p>
                    <h1 className="lc-title">Hola, {c.name}</h1>
                    <p className="lc-text">
                        {c.nextShift
                            ? <>Tu próximo turno es el {dayLong(c.nextShift.date)}, de {c.nextShift.start} a {c.nextShift.end}. Podés entrar al equipo desde las {hhmm(c.nextShift.opensAt)}.</>
                            : <>No tenés un turno publicado ahora.</>}
                        {" "}Si te pidieron que trabajes, fichá la entrada y volvé a entrar.
                    </p>
                    <div className="lc-foot">
                        {me.scheduling?.clock && !(me.scheduling.fixedOnly && me.device.personal) && <button type="button" className="lc-line lc-line--main" onClick={async () => { await logout(); setClockMode(true); }}>Fichar entrada o salida</button>}
                        <button type="button" className="lc-line" onClick={() => logout()}>Salir</button>
                    </div>
                    <MySchedule keys={keys} onError={handleError} />
                </div>
            </Shell>
        );
        return (
            <Shell top={top}>
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {me.branch.physicallyClosed && <p className="lc-meta">El local está cerrado al público.</p>}
                {isCaja
                    ? <EncargadoDashboard keys={keys!} current={c} signers={me.signers ?? []} onError={handleError} />
                    : c.role === "cocina" || c.role === "barra"
                        ? <DashboardCocina keys={keys!} onError={handleError} />
                        : <WaiterView keys={keys!} employeeId={c.id} employeeName={c.name} onError={handleError} soundSlot={soundSlot} />}
                {getsTasks && keys && <TaskSheet key={c.id} keys={keys} open={tasksOpen} onOpenChange={setTasksOpen} onCount={setTaskCount} onError={handleError} />}
                {sheet === "tasks" && canTasks && tasksApi && (
                    <Sheet title={`Tareas · ${me.branch.name}`} onClose={() => setSheet(null)}>
                        <Tasks api={tasksApi} errorText={tasksError} onFatal={scheduleFatal} title="Tareas del local" timezone={me.branch.timezone} isOwner={c.role === "admin"} maxHistoryDays={c.role === "admin" ? 400 : 30} />
                    </Sheet>
                )}
                {sheet === "cash" && canCash && cashApi && (
                    <Sheet title={`Caja · ${me.branch.name}`} onClose={() => setSheet(null)}>
                        <CashDesk api={cashApi} errorText={cashError} onFatal={scheduleFatal} currentId={c.id} isOwner={c.role === "admin"}
                            signers={(me.signers?.length ? me.signers : me.staff).map((x) => ({ id: x.id, name: x.name, role: x.role }))} />
                    </Sheet>
                )}
                {/* Pedidos online a pantalla completa (con reparto, buscador y vista lista/cuadros) */}
                {sheet === "online" && onlineRole && onlineDesk.available && keys && (
                    <OnlineScreen title={`Pedidos online · ${me.branch.name}`} onClose={closeSheet} keys={keys} canAssign={c.role === "encargado" || c.role === "admin"}
                        onChanged={onlineDesk.refresh} soundReady={onlineDesk.soundReady} onEnableSound={onlineDesk.enableSound} onFatal={scheduleFatal} />
                )}
                {sheet === "mine" && keys && (
                    <Sheet title={`Mi horario · ${c.name}`} onClose={() => setSheet(null)}>
                        <MySchedule keys={keys} onError={(e) => { setSheet(null); handleError(e); }} />
                    </Sheet>
                )}
                {sheet === "manage" && canSchedule && scheduleApi && (
                    <Sheet title={`Horarios · ${me.branch.name}`} onClose={() => setSheet(null)}>
                        <Schedule api={scheduleApi} errorText={scheduleError} onFatal={scheduleFatal} title="Horarios del local" timezone={me.branch.timezone} isOwner={c.role === "admin"} />
                    </Sheet>
                )}
                {canManage && (
                    <div className="lc-foot">
                        <button type="button" className="lc-line lc-line--danger" onClick={forget}>{confirmForget ? "Tocá de nuevo para desvincular" : "Desvincular este equipo"}</button>
                        {confirmForget && <button type="button" className="lc-line" onClick={() => setConfirmForget(false)}>Cancelar</button>}
                    </div>
                )}
            </Shell>
        );
    }

    // Fichar entrada o salida (sin entrar al equipo)
    if (clockMode && me.scheduling?.clock && keys) return (
        <Shell top={top}>
            <ClockPanel keys={keys} staff={me.clockStaff ?? []} onClose={() => setClockMode(false)} onError={(e) => { setClockMode(false); handleError(e); }} />
        </Shell>
    );

    // Nadie adentro: elegir nombre y escribir la clave
    return (
        <Shell top={top}>
            <div className="lc-split">
                <div>
                    <h1 className="lc-title">{who ? `Hola, ${who.name}` : isCaja ? "¿Quién abre la caja?" : "¿Quién entra?"}</h1>
                    {isCaja && !who && <p className="lc-text">Esta es la pantalla de caja. Al cambiar de turno, la persona que sale toca “Cambiar de turno” y entra la siguiente con su clave.</p>}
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
                    {!who && me.scheduling?.clock && (me.scheduling.fixedOnly && me.device.personal
                        ? <p className="lc-meta">En este celular no se ficha: se ficha en las tablets o la caja del local.</p>
                        : <button type="button" className="lc-line lc-line--main lc-clock-btn" onClick={() => { setClockMode(true); setError(null); }}>Fichar entrada o salida</button>)}
                    {!who && <InstallHint />}
                    {!who && <p className="lc-meta lc-version">Versión {APP_BUILD.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/, "$3/$2/$1 $4:$5 UTC")} · {APP_BUILD}</p>}
                </div>
                {who && <Keypad length={6} min={4} value={pin} onChange={setPin} onSubmit={login} busy={busy} submitLabel="Entrar" />}
            </div>
        </Shell>
    );
}