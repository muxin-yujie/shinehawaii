import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { assetMiddleware } from './vite-asset-middleware';

export default defineConfig({
  plugins: [react(), assetMiddleware()],
  base: './',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    port: 5173,
    fs: {
      allow: ['..'],  // 允许访问 editor/ 外的 core/ 和 shared/
    },
  },
});
