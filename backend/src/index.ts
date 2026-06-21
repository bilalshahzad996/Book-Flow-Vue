import 'dotenv/config';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import rateLimit from 'express-rate-limit';
import type { Request, Response, NextFunction } from 'express';

import authRoutes        from './routes/auth.js';
import tenantRoutes      from './routes/tenant.js';
import appointmentRoutes from './routes/appointments.js';
import slotRoutes        from './routes/slots.js';
import blockoutRoutes    from './routes/blockouts.js';
import publicRoutes      from './routes/public.js';
import paymentRoutes     from './routes/payments.js';
import webhookRoutes     from './routes/webhooks.js';

const app  = express();
const PORT = process.env.PORT ?? 3001;

// ── Security ──────────────────────────────────────────────────────────────────
app.use(helmet());
app.use(cors({
  origin:      process.env.FRONTEND_URL ?? 'http://localhost:5173',
  credentials: true,
}));

// ── Raw body capture for Stripe webhooks ──────────────────────────────────────
// Must be before express.json()
app.use('/api/webhooks/stripe', express.raw({ type: 'application/json' }), (
  req: Request & { rawBody?: Buffer }, _res: Response, next: NextFunction,
) => {
  req.rawBody = req.body as Buffer;
  next();
});

// ── Body parsing ──────────────────────────────────────────────────────────────
app.use(express.json());
app.use(cookieParser());

// ── Rate limiting ─────────────────────────────────────────────────────────────
const limiter = rateLimit({ windowMs: 15 * 60_000, max: 200, standardHeaders: true });
const authLimiter = rateLimit({ windowMs: 15 * 60_000, max: 20, standardHeaders: true });
app.use('/api', limiter);
app.use('/api/auth/login', authLimiter);

// ── Routes ────────────────────────────────────────────────────────────────────
app.use('/api/auth',         authRoutes);
app.use('/api/tenant',       tenantRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/slots',        slotRoutes);
app.use('/api/blockouts',    blockoutRoutes);
app.use('/api/public',       publicRoutes);
app.use('/api/payments',     paymentRoutes);
app.use('/api/webhooks',     webhookRoutes);

// ── Health ────────────────────────────────────────────────────────────────────
app.get('/api/health', (_req, res) => res.json({ ok: true, ts: new Date().toISOString() }));

// ── 404 ───────────────────────────────────────────────────────────────────────
app.use((_req, res) => res.status(404).json({ message: 'Not found' }));

// ── Error handler ─────────────────────────────────────────────────────────────
app.use((err: Error, _req: Request, res: Response, _next: NextFunction) => {
  console.error(err);
  res.status(500).json({ message: 'Internal server error' });
});

app.listen(PORT, () => {
  console.log(`\n🚀 BookFlow API  →  http://localhost:${PORT}`);
  console.log(`   Env: ${process.env.NODE_ENV ?? 'development'}\n`);
});

export default app;
