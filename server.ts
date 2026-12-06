import 'dotenv/config';
import express from 'express';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { adminRouter } from './src/server/routes/admin.ts';
import { gamesRouter } from './src/server/routes/games.ts';
import { playerRouter } from './src/server/routes/player.ts';
import { publicRouter } from './src/server/routes/public.ts';
import { tournamentsRouter } from './src/server/routes/tournaments.ts';
import { walletRouter } from './src/server/routes/wallet.ts';
import { attachSocketServer } from './src/server/socket.ts';

async function startServer() {
  const app = express();
  const server = http.createServer(app);

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '4mb' }));

  // Versioned REST API v1
  app.use('/api/v1', publicRouter);
  app.use('/api/v1', playerRouter);
  app.use('/api/v1', walletRouter);
  app.use('/api/v1', gamesRouter);
  app.use('/api/v1', tournamentsRouter);
  app.use('/api/v1', adminRouter);

  // Global API error handler
  app.use('/api', (err: any, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    if (err?.type === 'entity.too.large') {
      return res.status(413).json({ error: 'Uploaded file or payload is too large (max 4MB).' });
    }
    console.error('Unhandled API error:', err);
    res.status(err?.statusCode || err?.status || 500).json({ error: err?.message || 'Internal server error' });
  });

  attachSocketServer(server);

  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexHtml = path.join(distDir, 'index.html');
      if (fs.existsSync(indexHtml)) {
        res.sendFile(indexHtml);
      } else {
        res.status(404).send('Build output missing');
      }
    });
  }

  const port = Number(process.env.PORT || 3000);
  server.listen(port, '0.0.0.0', () => {
    console.log(`Checkers Arena server listening on http://0.0.0.0:${port}`);
  });
}

process.on('unhandledRejection', (reason) => {
  console.error('Unhandled promise rejection:', reason);
});

startServer().catch((err) => {
  console.error('Failed to start Checkers Arena server:', err);
  process.exit(1);
});
