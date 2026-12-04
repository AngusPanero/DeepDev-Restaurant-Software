/// <reference types="vite-plugin-pwa/react" />
import { useCallback, useEffect, useRef, useState } from "react";
import { useRegisterSW } from "virtual:pwa-register/react";
import { APP_OUTDATED_EVENT } from "../local/deviceApi";
import "./pwaPrompt.css";

// ═════════════════════════════════════════════════════════════════════════════
//  App web instalable (PWA)
// ═════════════════════════════════════════════════════════════════════════════
// La app instalable es la del PERSONAL (/local: sala, caja, cocina). El service
// worker se registra con alcance /local: la web pública, el panel del dueño y el
// área de clientes no lo usan ni guardan nada.
// PwaUpdater (montado una vez en la pantalla del local, LocalDevice):
//   · registra el service worker que guarda la app en el equipo (abre sin internet);
//   · busca versión nueva al abrir, al volver a la app y cada 30 min;
//   · si la hay, la baja en segundo plano y AVISA ("Hay una versión nueva"):
//     nunca recarga sola, para no cortar a nadie en medio de una comanda;
//   · si el back responde 426 (versión vieja, MIN_APP_BUILD), bloquea la
//     pantalla con un solo botón: actualizar.
// InstallHint (en la pantalla del local, /local): invita a instalar la app en
//   el equipo. Android, Windows y Mac: botón "Instalar". iPhone/iPad: Apple no
//   deja mostrar ese botón, así que se explican los pasos de Safari.
// El service worker solo guarda archivos de la app (JS, CSS, fuentes, íconos):
// nunca respuestas de la API ni datos de clientes.
// ─────────────────────────────────────────────────────────────────────────────
const CHECK_EVERY_MS = 30 * 60 * 1000;
const SNOOZE_KEY = "dd_pwa_install_snooze";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000;
const OFFLINE_NOTICE_KEY = "dd_pwa_offline_ready";

export const isStandalone = () =>
    window.matchMedia?.("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone === true;
// iPhone, iPod y iPad (el iPad moderno se presenta como Mac con pantalla táctil)
const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const write = (k: string, v: string) => { try { localStorage.setItem(k, v); } catch { /* sin storage */ } };

// Instalada: pedirle al navegador que no borre sus datos (llave del equipo, copias para trabajar sin conexión)
async function askPersistentStorage() {
    try { if (navigator.storage?.persist && !(await navigator.storage.persisted?.())) await navigator.storage.persist(); } catch { /* no soportado */ }
}

// ── Actualizaciones ───────────────────────────────────────────────────────────
export function PwaUpdater() {
    const registration = useRef<ServiceWorkerRegistration | null>(null);
    const [outdated, setOutdated] = useState(false);
    const [later, setLater] = useState(false);
    const [busy, setBusy] = useState(false);

    const { needRefresh: [needRefresh], offlineReady: [offlineReady, setOfflineReady], updateServiceWorker } = useRegisterSW({
        onRegisteredSW(_url, r) {
            if (!r) return;
            registration.current = r;
            // Revisa cada 30 min (si hay conexión: sin internet no hay nada que bajar)
            window.setInterval(() => { if (navigator.onLine) r.update().catch(() => {}); }, CHECK_EVERY_MS);
        },
        onRegisterError(err) { console.error("Service worker:", err instanceof Error ? err.message : err); },
    });

    // Al volver a la app (estaba en segundo plano) también revisa
    useEffect(() => {
        const onVisible = () => { if (document.visibilityState === "visible" && navigator.onLine) registration.current?.update().catch(() => {}); };
        document.addEventListener("visibilitychange", onVisible);
        return () => document.removeEventListener("visibilitychange", onVisible);
    }, []);

    // "Más tarde": se vuelve a mostrar a los 30 min
    useEffect(() => {
        if (!later) return;
        const id = window.setTimeout(() => setLater(false), CHECK_EVERY_MS);
        return () => window.clearTimeout(id);
    }, [later]);

    // El servidor dice que esta versión ya no sirve (426)
    useEffect(() => {
        const on = () => setOutdated(true);
        window.addEventListener(APP_OUTDATED_EVENT, on);
        return () => window.removeEventListener(APP_OUTDATED_EVENT, on);
    }, []);

    useEffect(() => { if (isStandalone()) askPersistentStorage(); }, []);

    // Aviso "ya funciona sin conexión": una sola vez por equipo
    useEffect(() => {
        if (!offlineReady) return;
        if (read(OFFLINE_NOTICE_KEY)) { setOfflineReady(false); return; }
        write(OFFLINE_NOTICE_KEY, new Date().toISOString());
        const id = window.setTimeout(() => setOfflineReady(false), 6000);
        return () => window.clearTimeout(id);
    }, [offlineReady, setOfflineReady]);

    const update = useCallback(async () => {
        setBusy(true);
        try {
            if (needRefresh) { await updateServiceWorker(true); return; } // activa la nueva y recarga
            // Bloqueo por versión vieja pero el equipo todavía no bajó la nueva: la busca y recarga
            await registration.current?.update().catch(() => {});
            window.setTimeout(() => window.location.reload(), 800);
        } catch {
            window.location.reload();
        }
    }, [needRefresh, updateServiceWorker]);

    if (outdated) {
        return (
            <div className="pw-block" role="alertdialog" aria-modal="true" aria-labelledby="pw-block-title">
                <div className="pw-block-box">
                    <p id="pw-block-title" className="pw-block-title">Tenés que actualizar la app</p>
                    <p className="pw-text">Hay una versión nueva y esta ya no es compatible con el servidor. Lo que ya enviaste está guardado en el servidor: al actualizar, la app se recarga en unos segundos.</p>
                    <button type="button" className="pw-btn pw-btn--main" disabled={busy} onClick={update}>{busy ? "Actualizando…" : "Actualizar ahora"}</button>
                    {!navigator.onLine && <p className="pw-text pw-dim">Sin conexión: se va a poder actualizar cuando vuelva internet.</p>}
                </div>
            </div>
        );
    }
    if (needRefresh && !later) {
        return (
            <div className="pw-bar" role="status">
                <p className="pw-text"><strong>Hay una versión nueva.</strong> Actualizá cuando termines lo que estás haciendo.</p>
                <div className="pw-acts">
                    <button type="button" className="pw-btn pw-btn--main" disabled={busy} onClick={update}>{busy ? "Actualizando…" : "Actualizar"}</button>
                    <button type="button" className="pw-btn" onClick={() => setLater(true)}>Más tarde</button>
                </div>
            </div>
        );
    }
    if (offlineReady) {
        return (
            <div className="pw-bar pw-bar--quiet" role="status">
                <p className="pw-text">La app quedó guardada en este equipo: abre aunque no haya internet.</p>
                <div className="pw-acts"><button type="button" className="pw-btn" onClick={() => setOfflineReady(false)}>Entendido</button></div>
            </div>
        );
    }
    return null;
}

// ── Invitación a instalar (pantalla del local) ───────────────────────────────
interface InstallPromptEvent extends Event { prompt: () => Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> }

// Chrome avisa "se puede instalar" UNA sola vez, apenas carga la página (cuando la
// pantalla del local todavía dice "Preparando el equipo…"). Por eso se escucha acá,
// al cargar este archivo, y se guarda para cuando aparezca el botón.
let pendingPrompt: InstallPromptEvent | null = null;
let installedNow = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((fn) => fn());
if (typeof window !== "undefined") {
    window.addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); pendingPrompt = e as InstallPromptEvent; notify(); });
    window.addEventListener("appinstalled", () => { pendingPrompt = null; installedNow = true; askPersistentStorage(); notify(); });
}

export function InstallHint({ strong = false }: { strong?: boolean }) {
    const [deferred, setDeferred] = useState<InstallPromptEvent | null>(pendingPrompt);
    const [installed, setInstalled] = useState(() => isStandalone() || installedNow);
    const [snoozed, setSnoozed] = useState(() => !strong && Number(read(SNOOZE_KEY) || 0) > Date.now());
    const ios = isIOS();

    useEffect(() => {
        const sync = () => { setDeferred(pendingPrompt); if (installedNow) setInstalled(true); };
        listeners.add(sync);
        sync(); // por si llegó entre el primer render y este efecto
        return () => { listeners.delete(sync); };
    }, []);

    if (installed || snoozed) return null;
    if (!deferred && !ios) return null; // el navegador no ofrece instalar (o ya está instalada)

    const install = async () => {
        if (!deferred) return;
        await deferred.prompt();
        const { outcome } = await deferred.userChoice.catch(() => ({ outcome: "dismissed" as const }));
        pendingPrompt = null; // Chrome no deja usar el mismo aviso dos veces
        setDeferred(null);
        if (outcome === "accepted") { setInstalled(true); askPersistentStorage(); }
    };
    const snooze = () => { write(SNOOZE_KEY, String(Date.now() + SNOOZE_MS)); setSnoozed(true); };

    return (
        <section className={`pw-install ${strong ? "pw-install--strong" : ""}`} aria-label="Instalar la app en este equipo">
            <p className="pw-install-title">{strong ? "Antes de vincular: instalá la app" : "Instalá la app en este equipo"}</p>
            {ios ? (
                <>
                    <p className="pw-text">En iPhone y iPad se instala desde Safari:</p>
                    <ol className="pw-steps">
                        <li>Tocá <span className="pw-share" aria-label="el botón Compartir">Compartir</span> (el cuadrado con la flecha hacia arriba).</li>
                        <li>Bajá en el menú y elegí <strong>“Agregar a pantalla de inicio”</strong>.</li>
                        <li>Tocá <strong>Agregar</strong> y abrí la app desde su ícono.</li>
                    </ol>
                    {strong && <p className="pw-text pw-dim">Vinculá el equipo <strong>desde la app instalada</strong>: en iPhone y iPad guarda sus datos aparte de Safari.</p>}
                </>
            ) : (
                <>
                    <p className="pw-text">Abre a pantalla completa, con su ícono, y sigue abriendo aunque se corte internet.</p>
                    <div className="pw-acts"><button type="button" className="pw-btn pw-btn--main" onClick={install}>Instalar app</button></div>
                </>
            )}
            {!strong && <button type="button" className="pw-btn pw-btn--ghost" onClick={snooze}>Ahora no</button>}
        </section>
    );
}