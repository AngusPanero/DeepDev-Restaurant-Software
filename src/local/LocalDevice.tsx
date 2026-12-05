import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import "./localDevice.css";
import { UseTheme } from "../contexts/ThemeContext";
import { WaiterView } from "./WaiterView";
import { EncargadoDashboard } from "../encargado/EncargadoDashboard";
import { DashboardCocina } from "../cocina/DashboardCocina";
import { Keypad } from "./PinModal";
import { InstallHint, PwaUpdater } from "../pwa/PwaPrompt";
import { cachePut, cachedSince, clearLocalData, flushOutbox, setOutboxStaff, useOutbox, OUTBOX_EVENT } from "./outbox";
import { ConflictsBadge } from "./Conflicts";
// Densidad compacta: va al final para pisar solo los tamaños
import "./density.css";
import { NET_EVENT, hhmm, isNetOnline, setBranchTimezone,
    API, APP_BUILD, DeviceError, ROLE_LABELS, clearKeys, loadKeys, messageFor, parse, saveKeys, signedFetch,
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

function Shell({ top, children }: { top?: ReactNode; children: ReactNode }) {
    const { theme } = UseTheme();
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
    const top = (
        <>
            <p className="lc-kicker"><span>{me.restaurant.name}</span> / {me.branch.name} · {me.device.name}</p>
            {me.current && (
                <div className="lc-who">
                    {["caja", "encargado", "admin"].includes(me.current.role) && keys && <ConflictsBadge keys={keys} />}
                    <span>{me.current.name} <span className="lc-dim">· {ROLE_LABELS[me.current.role]}</span></span>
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
        return (
            <Shell top={top}>
                {error && <p className="lc-notice" role="alert">{error}</p>}
                {me.branch.physicallyClosed && <p className="lc-meta">El local está cerrado al público.</p>}
                {isCaja
                    ? <EncargadoDashboard keys={keys!} current={c} signers={me.signers ?? []} onError={handleError} />
                    : c.role === "cocina" || c.role === "barra"
                        ? <DashboardCocina keys={keys!} onError={handleError} />
                        : <WaiterView keys={keys!} employeeId={c.id} employeeName={c.name} onError={handleError} />}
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
                    {!who && <InstallHint />}
                    {!who && <p className="lc-meta lc-version">Versión {APP_BUILD.replace(/^(\d{4})(\d{2})(\d{2})(\d{2})(\d{2})$/, "$3/$2/$1 $4:$5 UTC")} · {APP_BUILD}</p>}
                </div>
                {who && <Keypad length={6} min={4} value={pin} onChange={setPin} onSubmit={login} busy={busy} submitLabel="Entrar" />}
            </div>
        </Shell>
    );
}