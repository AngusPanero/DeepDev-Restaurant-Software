// ─────────────────────────────────────────────────────────────────────────────
// App web instalable (PWA) de los equipos del local: sala, caja y cocina (/local).
// Se usa desde vite.config.ts:  plugins: [react(), htmlEnvPlugin(env), pwaPlugin(env)], define: appBuildDefine
//
// · El service worker guarda SOLO los archivos de la app (JS, CSS, HTML, fuentes,
//   íconos). Nunca respuestas de la API: la API vive en otro dominio y además no
//   hay reglas de caché para ella.
// · Alcance /local: la web pública, el panel del dueño y el área de clientes no
//   registran el service worker ni guardan nada.
// · registerType "prompt": la versión nueva se baja sola, pero se activa recién
//   cuando alguien toca "Actualizar" (src/pwa/PwaPrompt.tsx).
// · APP_BUILD (AAAAMMDDHHmm, UTC): número de esta build. Viaja en X-App-Build y
//   el back puede exigir uno mínimo con MIN_APP_BUILD (responde 426).
// Nombre de la app por cliente: VITE_PWA_NAME y VITE_PWA_SHORT_NAME en el .env.
// Idioma del sitio: VITE_HTML_LANG (es, es-ES, de-CH, en…). Va al <html lang> y
// al manifiesto. Título de la pestaña: VITE_HTML_TITLE. Los pone htmlEnvPlugin.
// Íconos: public/pwa/ (reemplazar por los del restaurante con los mismos nombres).
// ─────────────────────────────────────────────────────────────────────────────
import type { Plugin } from "vite";
import { VitePWA } from "vite-plugin-pwa";

// Idioma válido (BCP 47 simple: es, es-ES, de-CH, en…); si no, español
const LANG = /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,2}$/;
export const htmlLang = (env: Record<string, string>) => (LANG.test(env.VITE_HTML_LANG || "") ? env.VITE_HTML_LANG : "es");
const esc = (v: string) => v.replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]!);
const appName = (env: Record<string, string>) => (env.VITE_PWA_NAME || "Sala").slice(0, 45);
const appShortName = (env: Record<string, string>) => (env.VITE_PWA_SHORT_NAME || appName(env)).slice(0, 12);

// Reemplaza en index.html: %HTML_LANG%, %HTML_TITLE% y %PWA_SHORT_NAME% (escapados)
export function htmlEnvPlugin(env: Record<string, string>): Plugin {
    const values: Record<string, string> = {
        HTML_LANG: htmlLang(env),
        HTML_TITLE: esc((env.VITE_HTML_TITLE || appName(env)).slice(0, 70)),
        PWA_SHORT_NAME: esc(appShortName(env)),
    };
    return {
        name: "dd-html-env",
        transformIndexHtml: (html) => html.replace(/%(HTML_LANG|HTML_TITLE|PWA_SHORT_NAME)%/g, (_m, k: string) => values[k]),
    };
}

export const APP_BUILD = new Date().toISOString().replace(/\D/g, "").slice(0, 12);
export const appBuildDefine = { __APP_BUILD__: JSON.stringify(APP_BUILD) };

export function pwaPlugin(env: Record<string, string>) {
    const name = appName(env);
    const shortName = appShortName(env);
    return VitePWA({
        registerType: "prompt",
        injectRegister: false, // lo registra PwaUpdater (useRegisterSW), solo en /local
        scope: "/local",
        includeAssets: ["pwa/apple-touch-icon.png"],
        manifest: {
            id: "/local",
            name,
            short_name: shortName,
            description: "Sala, caja y cocina del restaurante",
            lang: htmlLang(env),
            start_url: "/local",
            scope: "/local",
            display: "standalone",
            orientation: "any",
            background_color: "#0A1421",
            theme_color: "#0A1421",
            icons: [
                { src: "/pwa/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
                { src: "/pwa/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
                { src: "/pwa/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
            ],
        },
        workbox: {
            globPatterns: ["**/*.{js,css,html,woff2,png,svg,ico}"],
            // Abrir /local sin internet: devuelve la app guardada (index.html)
            navigateFallback: "/index.html",
            navigateFallbackAllowlist: [/^\/local(\/|$)/],
            cleanupOutdatedCaches: true,
            maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
            // Sin runtimeCaching a propósito: la API nunca se guarda en el equipo
        },
        devOptions: { enabled: false }, // en `npm run dev` no hay service worker (evita confusiones)
    });
}