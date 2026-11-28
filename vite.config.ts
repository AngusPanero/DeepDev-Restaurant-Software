import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react-swc'

export default defineConfig({
  plugins: [react()],
  base: '/',
  server: {
    host: true,
    port: 5173,
    // Solo tu dominio de ngrok. 'all' dentro de la lista no habilita todo:
    // Vite lo toma como un host llamado "all". Y habilitar cualquier host
    // (allowedHosts: true) apaga la protección contra DNS rebinding.
    allowedHosts: ['deepdev-front.ngrok-free.app'],
    proxy: {
      // Todo lo que va a /_api lo atiende el back local
      '/_api': {
        target: 'http://localhost:2105', // TODO (Angus): el PORT del .env del back
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/_api/, ''),
        // La cookie del equipo vive en /device; con el prefijo pasa a /_api/device
        cookiePathRewrite: { '/device': '/_api/device' },
      },
    },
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
})