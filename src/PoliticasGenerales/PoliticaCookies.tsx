import { useState } from "react";
import LegalPage, { lineText, legalLang, type LegalDoc, type LegalLang } from "./LegalPage";
import { UseLanguage } from "../contexts/LanguageContext";

// Misma clave y evento que usa el aviso (Cookies.tsx): borra la elección y lo vuelve a mostrar
export const COOKIE_CONSENT_KEY = "dd_cookie_consent";
export const COOKIE_RESET_EVENT = "dd:cookie-reset";
const resetCookieConsent = () => {
    try { localStorage.removeItem(COOKIE_CONSENT_KEY); } catch { /* sin storage */ }
    window.dispatchEvent(new Event(COOKIE_RESET_EVENT));
};

/* ═══════════════════════════════════════════════════════════════════════════
   POLÍTICA DE COOKIES — /policy-cookies (web y app del restaurante)
   ─────────────────────────────────────────────────────────────────────────
   El país lo define PAIS en legalInfo.ts (bloques ES / CH).
   ⚠️ Si cambiás cualquier texto de este archivo:
      1. Subí COOKIES_VERSION (y COOKIES_UPDATED).
      2. Poné la MISMA versión en LEGAL_DOCUMENTS.cookies del back.
   Al cambiar la versión, el aviso de cookies vuelve a aparecer solo.
   Si sumás una cookie o una clave de almacenamiento, agregala a la tabla.
   ═══════════════════════════════════════════════════════════════════════════ */
export const COOKIES_VERSION = "3.0";
export const COOKIES_UPDATED = "2026-12-02";

const DOCS: Record<LegalLang, LegalDoc> = {
    es: {
        eyebrow: "Información legal",
        title: "Política de cookies",
        intro: "Qué cookies y qué almacenamiento del navegador usa {web}, para qué sirve cada uno y cómo gestionarlos. Hoy solo usamos elementos técnicos, necesarios para que el sitio funcione: no hay cookies de analítica ni de publicidad.",
        sections: [
            {
                id: "que-son",
                title: "Qué son",
                all: [{ p: "Las cookies son pequeños archivos que un sitio guarda en el navegador. El almacenamiento local (localStorage) cumple una función parecida: guarda preferencias en el dispositivo. Esta política cubre ambos." }],
            },
            {
                id: "cuales",
                title: "Cuáles usamos",
                all: [
                    { table: { head: ["Nombre", "Tipo", "Para qué", "Duración"], rows: [
                        ["idToken", "Cookie propia, técnica (httpOnly, segura)", "Mantener la sesión iniciada de forma segura. El código del navegador no puede leerla.", "Hasta cerrar sesión o que la sesión venza"],
                        ["dd_cookie_consent", "Almacenamiento local", "Recordar que se vio este aviso y con qué versión de la política", "Hasta borrarlo o hasta que cambie la versión"],
                        ["userLanguage · dd_lang_chosen", "Almacenamiento local", "Recordar el idioma elegido", "Hasta borrarlo"],
                        ["theme", "Almacenamiento local", "Recordar el tema claro u oscuro", "Hasta borrarlo"],
                        ["dd_dashboard_tab", "Almacenamiento de sesión", "Recordar la sección abierta de tu cuenta", "Hasta cerrar la pestaña"],
                        ["dd_admin_tab", "Almacenamiento local", "Recordar la sección abierta del panel del restaurante (solo el titular)", "Hasta borrarlo"],
                        ["dd_device · dd-local", "Cookie técnica (httpOnly) e IndexedDB", "Solo en los equipos del personal del local: identificar el equipo vinculado y guardar su llave de firma, que no se puede exportar", "Hasta que el restaurante desvincula el equipo"],
                        ["__cf_bm (y similares)", "Cookie técnica de Cloudflare", "Proteger el sitio de tráfico automatizado", "Unos 30 minutos"],
                        ["Cloudflare Turnstile", "Verificación técnica de Cloudflare", "Comprobar que el registro no lo hace un robot (se carga desde challenges.cloudflare.com)", "Lo que dura la verificación"],
                    ] } },
                    { p: "Al pagar con el QR de la mesa se abre una página de **Stripe** (checkout.stripe.com), que usa sus propias cookies para procesar el pago y prevenir el fraude, según su política. Las tipografías pueden cargarse desde Google Fonts, que recibe la dirección IP al servirlas. Más detalles en la [política de privacidad]({privacidad})." },
                ],
            },
            {
                id: "consentimiento",
                title: "Aviso y consentimiento",
                all: [
                    { p: "Como todo lo que usamos es técnico, no hace falta consentimiento para instalarlo. Igual mostramos un aviso la primera vez y guardamos en el navegador la elección junto con la versión de esta política. Cuando la política cambia, el aviso vuelve a aparecer." },
                    { p: "Si en el futuro sumamos herramientas de analítica o publicidad, no se activarán sin consentimiento previo, que podrá aceptarse, rechazarse o configurarse." },
                ],
                ES: [{ p: "Las cookies técnicas necesarias para prestar el servicio solicitado están exentas de consentimiento según el artículo 22.2 de la Ley 34/2002 (LSSI-CE) y la Guía sobre el uso de las cookies de la Agencia Española de Protección de Datos." }],
                CH: [{ p: "Conforme al artículo 45c de la Ley de Telecomunicaciones (FMG) y a la nDSG, informamos qué datos se guardan en el dispositivo, para qué, y cómo rechazarlos." }],
            },
            {
                id: "gestionar",
                title: "Cómo gestionarlas",
                all: [
                    { p: "Se pueden ver y borrar desde la configuración del navegador. Si se bloquea la cookie de sesión, no será posible iniciar sesión; si se borra el almacenamiento local, el sitio volverá a preguntar el idioma y mostrará otra vez el aviso." },
                    { p: "Con el botón de abajo se puede volver a ver el aviso de cookies en cualquier momento." },
                ],
            },
            {
                id: "versiones",
                title: "Cambios y versiones",
                all: [{ p: "Si cambia esta política o la lista de cookies, actualizamos la versión y la fecha del principio, y el aviso vuelve a mostrarse." }],
            },
        ],
    },

    en: {
        eyebrow: "Legal information",
        title: "Cookie policy",
        intro: "Which cookies and browser storage {web} uses, what each one is for and how to manage them. Right now we only use technical items needed for the site to work: there are no analytics or advertising cookies.",
        sections: [
            {
                id: "what",
                title: "What they are",
                all: [{ p: "Cookies are small files a site stores in your browser. Local storage (localStorage) does something similar: it keeps preferences on your device. This policy covers both." }],
            },
            {
                id: "which",
                title: "Which ones we use",
                all: [
                    { table: { head: ["Name", "Type", "Purpose", "Duration"], rows: [
                        ["idToken", "First-party technical cookie (httpOnly, secure)", "Keep you signed in securely. Browser scripts cannot read it.", "Until you sign out or the session expires"],
                        ["dd_cookie_consent", "Local storage", "Remember that you saw this notice and which policy version", "Until deleted or the version changes"],
                        ["userLanguage · dd_lang_chosen", "Local storage", "Remember your language", "Until deleted"],
                        ["theme", "Local storage", "Remember light or dark mode", "Until deleted"],
                        ["dd_dashboard_tab", "Session storage", "Remember the open section of your account", "Until you close the tab"],
                        ["dd_admin_tab", "Local storage", "Remember the open section of the restaurant panel (owner only)", "Until deleted"],
                        ["dd_device · dd-local", "Technical cookie (httpOnly) and IndexedDB", "Only on the venue staff's devices: identify the paired device and store its signing key, which cannot be exported", "Until the restaurant unpairs the device"],
                        ["__cf_bm (and similar)", "Cloudflare technical cookie", "Protect the site from automated traffic", "About 30 minutes"],
                        ["Cloudflare Turnstile", "Cloudflare technical check", "Check that sign-up is not done by a bot (loaded from challenges.cloudflare.com)", "For the duration of the check"],
                    ] } },
                    { p: "Paying with the table QR code opens a **Stripe** page (checkout.stripe.com), which uses its own cookies to process the payment and prevent fraud, under its own policy. Fonts may load from Google Fonts, which receives the IP address when serving them. More in the [privacy policy]({privacidad})." },
                ],
            },
            {
                id: "consent",
                title: "Notice and consent",
                all: [
                    { p: "Since everything we use is technical, no consent is needed to set it. We still show a notice the first time and store your choice in the browser together with the version of this policy. When the policy changes, the notice appears again." },
                    { p: "If we add analytics or advertising tools in the future, they will not run without prior consent, which you will be able to accept, reject or configure." },
                ],
                ES: [{ p: "Technical cookies needed to provide the requested service are exempt from consent under article 22.2 of Spanish Law 34/2002 (LSSI-CE) and the Spanish Data Protection Agency's cookie guidance." }],
                CH: [{ p: "In line with article 45c of the Swiss Telecommunications Act (FMG) and the FADP, we explain what is stored on your device, why, and how to refuse it." }],
            },
            {
                id: "manage",
                title: "How to manage them",
                all: [
                    { p: "You can view and delete them in your browser settings. If you block the session cookie you won't be able to sign in; if you clear local storage, the site will ask for your language again and show the notice again." },
                    { p: "Use the button below to see the cookie notice again at any time." },
                ],
            },
            {
                id: "versions",
                title: "Changes and versions",
                all: [{ p: "If this policy or the list of cookies changes, we update the version and date at the top and the notice is shown again." }],
            },
        ],
    },

    de: {
        eyebrow: "Rechtliches",
        title: "Cookie-Richtlinie",
        intro: "Welche Cookies und welchen Browser-Speicher {web} verwendet, wozu sie dienen und wie Sie sie verwalten. Derzeit nutzen wir nur technisch notwendige Elemente: Es gibt keine Analyse- oder Werbe-Cookies.",
        sections: [
            {
                id: "was",
                title: "Was Cookies sind",
                all: [{ p: "Cookies sind kleine Dateien, die eine Website im Browser speichert. Der lokale Speicher (localStorage) erfüllt eine ähnliche Funktion und hält Einstellungen auf Ihrem Gerät fest. Diese Richtlinie gilt für beides." }],
            },
            {
                id: "welche",
                title: "Welche wir verwenden",
                all: [
                    { table: { head: ["Name", "Art", "Zweck", "Dauer"], rows: [
                        ["idToken", "Eigenes technisches Cookie (httpOnly, sicher)", "Sichere Anmeldung aufrechterhalten. Skripte im Browser können es nicht lesen.", "Bis zur Abmeldung oder zum Ablauf der Sitzung"],
                        ["dd_cookie_consent", "Lokaler Speicher", "Speichern, dass dieser Hinweis gesehen wurde und mit welcher Version", "Bis zur Löschung oder bis sich die Version ändert"],
                        ["userLanguage · dd_lang_chosen", "Lokaler Speicher", "Gewählte Sprache speichern", "Bis zur Löschung"],
                        ["theme", "Lokaler Speicher", "Hellen oder dunklen Modus speichern", "Bis zur Löschung"],
                        ["dd_dashboard_tab", "Sitzungsspeicher", "Den geöffneten Bereich Ihres Kontos speichern", "Bis zum Schliessen des Tabs"],
                        ["dd_admin_tab", "Lokaler Speicher", "Den geöffneten Bereich des Restaurant-Panels speichern (nur Inhaber)", "Bis zur Löschung"],
                        ["dd_device · dd-local", "Technisches Cookie (httpOnly) und IndexedDB", "Nur auf den Geräten des Personals: das verknüpfte Gerät erkennen und seinen nicht exportierbaren Signaturschlüssel speichern", "Bis das Restaurant das Gerät trennt"],
                        ["__cf_bm (und ähnliche)", "Technisches Cookie von Cloudflare", "Die Website vor automatisiertem Verkehr schützen", "Rund 30 Minuten"],
                        ["Cloudflare Turnstile", "Technische Prüfung von Cloudflare", "Prüfen, dass die Registrierung nicht von einem Bot stammt (geladen von challenges.cloudflare.com)", "Für die Dauer der Prüfung"],
                    ] } },
                    { p: "Bei der Zahlung per QR-Code öffnet sich eine Seite von **Stripe** (checkout.stripe.com), die eigene Cookies für Zahlung und Betrugsprävention gemäss ihrer Richtlinie verwendet. Schriften können von Google Fonts geladen werden, das dabei die IP-Adresse erhält. Mehr dazu in der [Datenschutzerklärung]({privacidad})." },
                ],
            },
            {
                id: "einwilligung",
                title: "Hinweis und Einwilligung",
                all: [
                    { p: "Da wir nur technisch notwendige Elemente verwenden, ist keine Einwilligung nötig. Wir zeigen trotzdem beim ersten Besuch einen Hinweis und speichern Ihre Wahl zusammen mit der Version dieser Richtlinie im Browser. Ändert sich die Richtlinie, erscheint der Hinweis erneut." },
                    { p: "Sollten wir künftig Analyse- oder Werbewerkzeuge einsetzen, werden sie erst nach vorheriger Einwilligung aktiviert, die Sie annehmen, ablehnen oder anpassen können." },
                ],
                ES: [{ p: "Technisch notwendige Cookies für den angeforderten Dienst sind nach Art. 22 Abs. 2 des spanischen Gesetzes 34/2002 (LSSI-CE) und dem Cookie-Leitfaden der spanischen Datenschutzbehörde von der Einwilligung ausgenommen." }],
                CH: [{ p: "Gemäss Art. 45c des Fernmeldegesetzes (FMG) und dem DSG informieren wir darüber, was auf Ihrem Gerät gespeichert wird, wozu, und wie Sie dies ablehnen können." }],
            },
            {
                id: "verwalten",
                title: "So verwalten Sie sie",
                all: [
                    { p: "Sie können sie in den Browser-Einstellungen ansehen und löschen. Wird das Sitzungs-Cookie blockiert, ist keine Anmeldung möglich; wird der lokale Speicher gelöscht, fragt die Website erneut nach der Sprache und zeigt den Hinweis wieder." },
                    { p: "Mit der Schaltfläche unten können Sie den Cookie-Hinweis jederzeit erneut anzeigen." },
                ],
            },
            {
                id: "versionen",
                title: "Änderungen und Versionen",
                all: [{ p: "Ändern sich diese Richtlinie oder die Liste der Cookies, passen wir Version und Datum oben an, und der Hinweis wird erneut angezeigt." }],
            },
        ],
    },
};

const RESET_LABEL: Record<LegalLang, { button: string; done: string }> = {
    es: { button: "Volver a ver el aviso de cookies", done: "Listo: el aviso se muestra de nuevo." },
    en: { button: "Show the cookie notice again", done: "Done: the notice is showing again." },
    de: { button: "Cookie-Hinweis erneut anzeigen", done: "Erledigt: Der Hinweis wird wieder angezeigt." },
};

function ResetConsent() {
    const { language } = UseLanguage();
    const t = RESET_LABEL[legalLang(language)];
    const [done, setDone] = useState(false);
    return (
        <div className="lp-section-body">
            <button type="button" className="lp-line" aria-label={t.button} onClick={() => { resetCookieConsent(); setDone(true); }}>
                {lineText(t.button)}
                <svg className="lp-line-arrow" viewBox="0 0 26 26" aria-hidden="true"><path d="M4 13h18M15 6l7 7-7 7" /></svg>
            </button>
            {done && <p className="lp-note" role="status"><span className="lp-dash" aria-hidden="true" /><span>{t.done}</span></p>}
        </div>
    );
}

const PoliticaCookies = () => (
    <LegalPage docKey="cookies" docs={DOCS} version={COOKIES_VERSION} updated={COOKIES_UPDATED} footer={<ResetConsent />} />
);

export default PoliticaCookies;