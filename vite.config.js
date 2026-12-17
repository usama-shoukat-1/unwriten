import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { localImages } from './scripts/local-images-plugin.mjs';

// Relative base so the same build works on localhost, GitHub Pages project
// sites, Netlify, Vercel and any static host without path configuration.
export default defineConfig({
  base: './',
  // `localImages` writes uploaded photographs to public/images/ while the dev
  // server (or `vite preview`) is running — a browser cannot create files on
  // its own. See scripts/local-images-plugin.mjs and README "Where photographs live".
  plugins: [react(), localImages()],
  server: {
    host: true,
    port: 5173,
    strictPort: false,
    allowedHosts: true,
    // Uploads land in public/images/ while the page is running; watching that
    // folder would trigger a reload in the middle of an upload. Files are served
    // from disk per request, so nothing needs to be watched here.
    watch: { ignored: ['**/public/images/**', '**/dist/**'] },
  },
  preview: {
    host: true,
    port: 4173,
    allowedHosts: true,
  },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (id.includes('@supabase')) return 'supabase';
          if (id.includes('lucide-react')) return 'icons';
          if (id.includes('node_modules')) return 'vendor';
        },
      },
    },
  },
});
