import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import * as fs from 'fs';

export default defineConfig({
  plugins: [
    react(),
    {
      name: 'serve-editor-assets',
      configureServer(server) {
        const editorAssets = path.resolve(__dirname, '../editor/public');
        if (!fs.existsSync(editorAssets)) return;
        // 把 editor/public 下的文件也挂到 /assets/ 和 /picture/ 路径
        server.middlewares.use('/assets/', (req, res, next) => {
          const cleanPath = decodeURIComponent(req.url!).replace(/^\/assets\//, '').replace(/\/$/, '');
          const filePath = path.join(editorAssets, 'assets', cleanPath);
          if (fs.existsSync(filePath)) {
            const ext = path.extname(filePath).toLowerCase();
            const mime: Record<string,string> = { '.png':'image/png','.jpg':'image/jpeg','.jpeg':'image/jpeg','.gif':'image/gif','.webp':'image/webp','.svg':'image/svg+xml','.mp3':'audio/mpeg','.wav':'audio/wav','.ogg':'audio/ogg' };
            res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
            fs.createReadStream(filePath).pipe(res);
          } else { next(); }
        });
        server.middlewares.use('/picture/', (req, res, next) => {
          const filePath = path.join(editorAssets, 'picture', req.url!.replace(/^\/picture\//, ''));
          if (fs.existsSync(filePath)) {
            fs.createReadStream(filePath).pipe(res);
          } else { next(); }
        });
        // 把 editor/public/data 挂到 /data/ — Editor 保存后 Player 刷新即更新
        server.middlewares.use('/data/', (req, res, next) => {
          const cleanPath = decodeURIComponent(req.url!).replace(/^\/data\//, '').replace(/\/$/, '');
          const filePath = path.join(editorAssets, 'data', cleanPath);
          if (fs.existsSync(filePath)) {
            const ext = path.extname(filePath).toLowerCase();
            const mime: Record<string,string> = { '.json':'application/json','.js':'application/javascript' };
            res.setHeader('Content-Type', mime[ext] || 'application/octet-stream');
            res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
            fs.createReadStream(filePath).pipe(res);
          } else { next(); }
        });
      },
    },
  ],
  base: './',
  resolve: {
    alias: {
      '@shared': path.resolve(__dirname, '../shared'),
    },
  },
  server: {
    port: 5175,
    fs: { allow: ['..'] },
    proxy: {
      '/api': 'http://localhost:3000',
    },
  },
  define: {
    __SERVER_URL__: JSON.stringify(process.env.SERVER_URL || 'http://localhost:3000'),
  },
});
