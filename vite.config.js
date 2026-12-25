import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

const securityHeaders = {
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains',
  'Referrer-Policy': 'no-referrer',
  'Permissions-Policy': 'camera=(), microphone=(), geolocation=(), usb=()',
  'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
  'Content-Security-Policy': "default-src 'self'; script-src 'self' https://checkout.razorpay.com; style-src 'self' 'unsafe-inline'; img-src 'self' https: data: blob:; font-src 'self'; connect-src 'self' https://api.razorpay.com https://lumberjack.razorpay.com; frame-src https://api.razorpay.com https://checkout.razorpay.com; frame-ancestors 'none'; object-src 'none'; base-uri 'self'; form-action 'self'; upgrade-insecure-requests",
};

const vendorChunks = {
  'vendor-react': ['react', 'react-dom', 'react-router-dom'],
  'vendor-ui': ['lucide-react', 'downshift', 'rc-tree', 'qrcode.react'],
  'vendor-dnd': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
  'vendor-date': ['date-fns'],
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), 'VITE_');
  const crmApiBaseUrl = env.VITE_AVIAT_CRM_API_BASE_URL || '';
  const apiBaseUrl = env.VITE_API_BASE_URL || '/api';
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
  if (apiBaseUrl !== '/api') {
    let url;
    try {
      url = new URL(apiBaseUrl);
    } catch {
      throw new Error('VITE_API_BASE_URL must be /api or a public HTTP(S) URL.');
    }
    if (!['http:', 'https:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
      throw new Error('VITE_API_BASE_URL must not contain credentials, query parameters or fragments.');
    }
  }
  const proxy = {
    '/api': {
      target: env.VITE_API_PROXY_TARGET || 'http://localhost:4000',
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };
  return {
    envPrefix: [],
    define: {
      'import.meta.env.VITE_AVIAT_CRM_API_BASE_URL': JSON.stringify(crmApiBaseUrl),
      'import.meta.env.VITE_API_BASE_URL': JSON.stringify(apiBaseUrl),
    },
    plugins: [react()],
    server: { port: Number(env.VITE_DEV_PORT || 5180), strictPort: true, proxy },
    preview: { port: 4173, headers: securityHeaders, proxy },
    build: {
      sourcemap: mode !== 'production' ? true : 'hidden',
      rollupOptions: {
        output: {
          manualChunks: vendorChunks,
        },
      },
    },
  };
});
