import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { initializeDatabase } from './server/db/repository.ts';
import { authenticateToken, UPLOADS_DIR } from './server/middleware/auth.ts';
import adminRoutes from './server/routes/adminRoutes.ts';
import analysisRoutes from './server/routes/analysisRoutes.ts';
import authRoutes from './server/routes/authRoutes.ts';
import datasheetRoutes from './server/routes/datasheetRoutes.ts';
import logisticsComplianceRoutes from './server/routes/logisticsComplianceRoutes.ts';
import operationsRoutes from './server/routes/operationsRoutes.ts';
import reportsRoutes from './server/routes/reportsRoutes.ts';
import simulationRoutes from './server/routes/simulationRoutes.ts';

async function startServer() {
  const dbInfo = await initializeDatabase();
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.set('trust proxy', 1);
  app.use(express.json({ limit: '5mb' }));
  app.use(express.urlencoded({ extended: true }));

  app.get('/api/health', (_req, res) => {
    res.json({ success: true, status: 'ok', databaseMode: dbInfo.mode });
  });

  app.use('/api/auth', authRoutes);
  app.use('/api', adminRoutes);
  app.use('/api', analysisRoutes);
  app.use('/api', operationsRoutes);
  app.use('/api', logisticsComplianceRoutes);
  app.use('/api', reportsRoutes);
  app.use('/api/datasheet', datasheetRoutes);
  app.use('/api/simulation', simulationRoutes);

  // Authenticated & path-confined uploaded document download endpoint
  app.get('/api/uploads/:filename', authenticateToken, (req, res) => {
    const rawName = path.basename(String(req.params.filename || ''));
    const resolvedPath = path.resolve(UPLOADS_DIR, rawName);
    if (!resolvedPath.startsWith(UPLOADS_DIR + path.sep) || !fs.existsSync(resolvedPath)) {
      res.status(404).json({ success: false, message: 'Uploaded document not found' });
      return;
    }
    res.sendFile(resolvedPath);
  });

  // Global API error handler
  app.use('/api', (err: Error, _req: Request, res: Response, _next: NextFunction) => {
    console.error('API Error:', err.message);
    res.status(400).json({ success: false, message: err.message || 'Request failed' });
  });

  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`SludgeWise server running on http://localhost:${PORT} (DB: ${dbInfo.mode})`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start SludgeWise server:', err);
  process.exit(1);
});
