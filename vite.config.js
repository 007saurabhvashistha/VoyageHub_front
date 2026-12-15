import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';

// Third-party code changes far less often than app code; separate chunks keep browser caches warm across releases.
const vendorChunks = {
  'vendor-react': ['react', 'react-dom', 'react-router-dom'],
  'vendor-ui': ['lucide-react', 'downshift', 'rc-tree', 'qrcode.react'],
  'vendor-dnd': ['@dnd-kit/core', '@dnd-kit/sortable', '@dnd-kit/utilities'],
  'vendor-date': ['date-fns'],
};

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  const apiTarget = env.VITE_API_PROXY_TARGET || 'http://localhost:4000';
  const proxy = {
    '/api': {
      target: apiTarget,
      changeOrigin: true,
      rewrite: (path) => path.replace(/^\/api/, ''),
    },
  };

  return {
    plugins: [react()],
    server: { port: Number(env.VITE_DEV_PORT || 5180), strictPort: true, proxy },
    preview: { port: 4173, proxy },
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
