import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// En développement, Vite sert l'école (port 5176) et passe /ws et /api au serveur (port 4850).
export default defineConfig({
  plugins: [react()],
  server: { port: 5176, strictPort: true, proxy: { '/ws': { target: 'ws://127.0.0.1:4850', ws: true }, '/api': 'http://127.0.0.1:4850' } },
  build: { outDir: 'dist', chunkSizeWarningLimit: 2000 },
});
