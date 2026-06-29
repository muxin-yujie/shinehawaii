import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  server: {
    port: 5174,
    proxy: {
      '/api/council': 'http://localhost:3000',
      '/api/files': 'http://localhost:3000',
    },
  },
});