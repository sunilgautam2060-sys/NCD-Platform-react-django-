import { defineConfig } from 'vite';

export default defineConfig({
  // Root-relative assets work when the built site is served from a domain root.
  base: '/',
  server: {
    host: '127.0.0.1',
    port: 5000,
    strictPort: true,
    proxy: {
      // The frontend calls the same-origin /api path; Vite forwards it to Django.
      // Set NCD_BACKEND_URL in the terminal when Django runs on another computer.
      '/api': {
        target: process.env.NCD_BACKEND_URL || 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
      '/admin': {
        target: process.env.NCD_BACKEND_URL || 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
      '/static': {
        target: process.env.NCD_BACKEND_URL || 'http://127.0.0.1:8000',
        changeOrigin: false,
      },
    },
  },
  build: {
    outDir: 'dist',
    emptyOutDir: true,
  },
});


