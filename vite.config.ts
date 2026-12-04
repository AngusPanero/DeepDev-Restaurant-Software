import { defineConfig, loadEnv, type ProxyOptions } from 'vite'
import react from '@vitejs/plugin-react-swc'
// App instalable de los equipos del local (/local) + idioma y título desde el .env
import { appBuildDefine, htmlEnvPlugin, pwaPlugin } from './pwa.config'

// Todo lo que va a /_api lo atiende el back local (el mismo en `dev` y en `preview`)
const apiProxy: Record<string, ProxyOptions> = {
  '/_api': {
    target: 'http://localhost:2105', // TODO (Angus): el PORT del .env del back
    changeOrigin: true,
    rewrite: (path) => path.replace(/^\/_api/, ''),
    // La cookie del equipo vive en /device; con el prefijo pasa a /_api/device
    cookiePathRewrite: { '/device': '/_api/device' },
  },
}

// Solo tu dominio de ngrok. 'all' dentro de la lista no habilita todo:
// Vite lo toma como un host llamado "all". Y habilitar cualquier host
// (allowedHosts: true) apaga la protección contra DNS rebinding.
const allowedHosts = ['deepdev-front.ngrok-free.app']

export default defineConfig(({ mode }) => {
  // Lee el .env (y .env.production, etc.) para armar el manifiesto y el index.html
  const env = loadEnv(mode, process.cwd(), '')

  return {
    plugins: [react(), htmlEnvPlugin(env), pwaPlugin(env)],
    // Número de esta build (AAAAMMDDHHmm): viaja en X-App-Build (ver MIN_APP_BUILD en el back)
    define: appBuildDefine,
    base: '/',
    // npm run dev: para programar (sin service worker, a propósito)
    server: {
      host: true,
      port: 5173,
      allowedHosts,
      proxy: apiProxy,
    },
    // npm run build && npx vite preview: para probar la app instalable con el back local
    preview: {
      host: true,
      port: 4173,
      allowedHosts,
      proxy: apiProxy,
    },
    build: {
      minify: 'terser',
      sourcemap: false,
      terserOptions: {
        compress: {
          drop_console: true,
          drop_debugger: true,
          pure_funcs: ['console.log', 'console.error', 'console.warn', 'console.info', 'console.debug'],
        }
      } as any,
    },
  }
})