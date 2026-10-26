import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Referrer-Policy': 'no-referrer',
  'Content-Security-Policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self'; connect-src 'self'; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
};

export default defineConfig(({ mode }) => {
  const { VITE_AVIAT_CRM_API_BASE_URL: crmApiBaseUrl = '' } = loadEnv(mode, process.cwd(), 'VITE_AVIAT_CRM_API_BASE_URL');
  if (crmApiBaseUrl) {
    let url;
    try {
      url = new URL(crmApiBaseUrl);
    } catch {
      throw new Error('VITE_AVIAT_CRM_API_BASE_URL must be a public HTTP(S) URL.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('VITE_AVIAT_CRM_API_BASE_URL must not contain credentials, query parameters or fragments.');
    }
  }
  return {
    envPrefix: [],
    define: {
      'import.meta.env.VITE_AVIAT_CRM_API_BASE_URL': JSON.stringify(crmApiBaseUrl),
    },
    plugins: [react()],
    preview: { headers: securityHeaders },
    build: {
      rollupOptions: {
        output: {
          manualChunks(id) {
            if (id.includes('/node_modules/date-fns/')) return 'date-fns';
          },
        },
      },
    },
    server: {
      proxy: {
        '/api': {
          target: 'http://localhost:4000',
          changeOrigin: true,
          rewrite: (path) => path.replace(/^\/api/, ''),
        },
      },
    },
  };
});