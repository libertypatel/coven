import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: parseInt(process.env.PORT || '5174', 10),
    open: false,
    proxy: { '/game': 'http://localhost:3002' },
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
