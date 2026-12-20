import http from 'http';
import path from 'path';
import fs from 'fs';
import express from 'express';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import { env } from './config/env.js';
import { runMigrations } from './db/migrate.js';
import { testDbConnection } from './db/pool.js';
import { attachSession } from './middleware/auth.js';
import { fivemBridge } from './services/fivemBridge.js';
import authRoutes from './routes/auth.js';
import publicRoutes from './routes/public.js';
import reportRoutes from './routes/reports.js';
import staffRoutes from './routes/staff.js';
import cmsRoutes from './routes/cms.js';
import donationRoutes from './routes/donation.js';
import patchNotesRoutes from './routes/patchNotes.js';
import devWorkspaceRoutes from './routes/devWorkspace.js';
import ideasRoutes from './routes/ideas.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  cors({
    origin: env.appUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '4mb' }));
app.use(cookieParser());

// Uploaded media & payment proofs (no DB session lookup required)
const uploadsRoot = path.resolve(process.cwd(), 'uploads');
fs.mkdirSync(uploadsRoot, { recursive: true });
app.use('/uploads', express.static(uploadsRoot));

// Health check (before session middleware so health probes stay isolated)
app.get('/api/health', async (_req, res) => {
  try {
    const dbOk = await testDbConnection();
    res.json({
      ok: true,
      db: dbOk,
      bridgeConnected: fivemBridge.connected,
      playerCount: fivemBridge.playerCount,
    });
  } catch (err) {
    res.status(503).json({ ok: false, db: false, error: (err as Error).message });
  }
});

// Attach Discord web session only for API routes
app.use('/api', attachSession);

// API Routes
app.use('/api/auth', authRoutes);
app.use('/api/public', publicRoutes);
app.use('/api/reports', reportRoutes);
app.use('/api/staff', staffRoutes);
app.use('/api/cms', cmsRoutes);
app.use('/api/admin', donationRoutes);
app.use('/api/admin/patch-notes', patchNotesRoutes);
app.use('/api/dev-workspace', devWorkspaceRoutes);
app.use('/api/ideas', ideasRoutes);

// Serve built frontend in production
const distDir = path.resolve(process.cwd(), 'dist');
if (env.isProd && fs.existsSync(distDir)) {
  app.use(
    '/assets',
    express.static(path.join(distDir, 'assets'), {
      immutable: true,
      maxAge: '1y',
      fallthrough: false,
    })
  );
  app.use(
    express.static(distDir, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('index.html')) {
          res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
        }
      },
    })
  );
  app.get('/{*splat}', (req, res, next) => {
    if (req.path.startsWith('/api/') || req.path.startsWith('/assets/')) {
      next();
      return;
    }
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.sendFile(path.join(distDir, 'index.html'));
  });
}

// Global error handler
app.use(
  (
    err: Error & { status?: number; statusCode?: number },
    _req: express.Request,
    res: express.Response,
    _next: express.NextFunction
  ) => {
    const status = err.status || err.statusCode || 500;
    if (status >= 500) {
      console.error('[api:error]', err.message);
    }
    res.status(status).json({ ok: false, error: err.message || 'Internal server error.' });
  }
);

const server = http.createServer(app);
server.on('upgrade', (req, socket, head) => {
  void fivemBridge.handleUpgrade(req, socket, head);
});

async function bootstrap() {
  await testDbConnection();
  await runMigrations();
  console.log('[lumora-api] MySQL terhubung & migrasi skema selesai.');

  server.listen(env.port, '0.0.0.0', () => {
    console.log(`[lumora-api] Listening on http://0.0.0.0:${env.port}`);
    console.log(`[lumora-api] FiveM WebSocket Bridge ready at /ws/fivem`);
  });

  const gracefulExit = () => {
    fivemBridge.shutdown();
    server.close(() => process.exit(0));
    setTimeout(() => process.exit(0), 2500).unref();
  };
  process.on('SIGTERM', gracefulExit);
  process.on('SIGINT', gracefulExit);
}

bootstrap().catch((err) => {
  console.error('[lumora-api] Gagal memulai server:', err);
  process.exit(1);
});
