import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: parseInt(process.env.PORT || '5173', 10),
    open: false,
  },
  build: {
    outDir: 'dist',
    sourcemap: false,
  },
});
