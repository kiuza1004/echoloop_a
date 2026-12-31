import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  base: process.env.VITE_BASE_PATH || '/echoloop_a/',
  plugins: [react()],
  server: {
    host: true,
    port: 5173
  }
});
