import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  return {
    plugins: [react(), tailwindcss()],
    // Recharts alone is ~500 kB minified; one bundle is fine for an internal tool.
    build: { chunkSizeWarningLimit: 900 },
    server: {
      port: Number(env.VITE_PORT || 5173),
      strictPort: true,
      // In dev, /api is proxied to FastAPI when VITE_API_BASE_URL is empty.
      proxy: {
        '/api': { target: env.VITE_DEV_API_PROXY || 'http://127.0.0.1:8000', changeOrigin: true },
        '/docs': { target: env.VITE_DEV_API_PROXY || 'http://127.0.0.1:8000', changeOrigin: true },
        '/openapi.json': { target: env.VITE_DEV_API_PROXY || 'http://127.0.0.1:8000', changeOrigin: true },
      },
    },
  };
});
