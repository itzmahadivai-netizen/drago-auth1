import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import { getRequestListener } from '@hono/node-server';
import { app as honoApp } from './server/app.js';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  const expressApp = express();
  const honoListener = getRequestListener(honoApp.fetch);

  // Route all /api/* traffic directly to Hono without Express stripping `/api` or parsing bodies
  expressApp.use((req, res, next) => {
    if (req.url === '/api' || req.url.startsWith('/api/')) {
      honoListener(req, res);
      return;
    }
    next();
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    expressApp.use(vite.middlewares);
  } else {
    const distDir = path.resolve(import.meta.dirname, 'dist');
    expressApp.use(express.static(distDir));
    expressApp.get('*', (_req, res) => {
      const indexPath = path.join(distDir, 'index.html');
      if (fs.existsSync(indexPath)) {
        res.sendFile(indexPath);
      } else {
        res.status(404).send('Build output missing. Run npm run build.');
      }
    });
  }

  expressApp.listen(PORT, '0.0.0.0', () => {
    console.log(`DRAGO AUTH server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start DRAGO AUTH server:', err);
  process.exit(1);
});
