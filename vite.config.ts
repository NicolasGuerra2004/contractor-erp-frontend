import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, loadEnv } from 'vite';

const isolated = process.env.ERP_ISOLATED_BUILD === '1' || process.env.ERP_LOCAL_ONLY === '1';
if (process.env.ERP_LOCAL_ONLY === '1' && process.env.VITE_API_URL !== 'http://127.0.0.1:3000/api/v1')
  throw new Error('La API de desarrollo debe ser local');
if (isolated && Object.keys(process.env).some((key) => /^VITE_/i.test(key) && !['VITE_API_URL','VITE_WEB_URL'].includes(key)))
  throw new Error('Variables VITE adicionales en un entorno aislado');

export default defineConfig({
  envDir: isolated ? false : undefined,
  build: { outDir: process.env.ERP_BUILD_DIR || 'dist' },
  plugins: [
    react(),
    tailwindcss(),
    {
      name: 'contractor-csp',
      apply: 'build',
      generateBundle() {
        const api = new URL(
          (isolated ? process.env : loadEnv('production', process.cwd(), 'VITE_')).VITE_API_URL ||
            'http://localhost:3000/api/v1',
        );
        this.emitFile({
          type: 'asset',
          fileName: '_headers',
          source: `/*
  Content-Security-Policy: default-src 'self'; connect-src 'self' ${api.origin}; img-src 'self' blob: data:; style-src 'self' 'unsafe-inline'; font-src 'self' data: blob:; worker-src 'self' blob:; object-src 'none'; frame-src 'none'; frame-ancestors 'none'; base-uri 'none'; form-action 'none'
  X-Content-Type-Options: nosniff
  Referrer-Policy: no-referrer
/updates/latest.json
  Cache-Control: no-store
`,
        });
      },
    },
  ],
  server: {
    port: 5173,
    strictPort: true,
  },
});
