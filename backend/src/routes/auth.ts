import { Router } from 'express';
import bcrypt from 'bcryptjs';
import jwt from 'jsonwebtoken';
import crypto from 'node:crypto';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { formatTenant } from '../lib/formatTenant.js';

const router = Router();

const REFRESH_COOKIE = 'bookflow_refresh';

function signAccess(sub: string, tenantId: string, role: string): string {
  return jwt.sign({ sub, tenantId, role }, process.env.JWT_SECRET!, {
    expiresIn: (process.env.JWT_ACCESS_EXPIRES ?? '15m') as jwt.SignOptions['expiresIn'],
  });
}

function signRefresh(sub: string): string {
  return jwt.sign({ sub }, process.env.JWT_REFRESH_SECRET!, {
    expiresIn: (process.env.JWT_REFRESH_EXPIRES ?? '7d') as jwt.SignOptions['expiresIn'],
  });
}

// POST /api/auth/login
router.post('/login', validate(z.object({
  email:    z.string().email(),
  password: z.string().min(1),
})), async (req, res) => {
  const { email, password } = req.body as { email: string; password: string };

  const user = await prisma.user.findUnique({
    where: { email },
    include: { tenant: true },
  });

  if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
    res.status(401).json({ message: 'Invalid email or password' });
    return;
  }

  const accessToken   = signAccess(user.id, user.tenantId, user.role);
  const refreshToken  = signRefresh(user.id);
  const refreshExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  // Persist refresh token
  await prisma.refreshToken.create({
    data: {
      token:     crypto.createHash('sha256').update(refreshToken).digest('hex'),
      userId:    user.id,
      expiresAt: refreshExpiry,
    },
  });

  res.cookie(REFRESH_COOKIE, refreshToken, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    expires:  refreshExpiry,
    path:     '/api/auth',
  });

  res.json({
    accessToken,
    user:   { id: user.id, email: user.email, name: user.name, role: user.role },
    tenant: formatTenant(user.tenant),
  });
});

// POST /api/auth/refresh
router.post('/refresh', async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (!token) { res.status(401).json({ message: 'No refresh token' }); return; }

  let payload: { sub: string } | null = null;
  try {
    payload = jwt.verify(token, process.env.JWT_REFRESH_SECRET!) as { sub: string };
  } catch {
    res.status(401).json({ message: 'Invalid refresh token' }); return;
  }

  const hashed = crypto.createHash('sha256').update(token).digest('hex');
  const stored = await prisma.refreshToken.findUnique({ where: { token: hashed } });

  if (!stored || stored.expiresAt < new Date()) {
    res.status(401).json({ message: 'Refresh token expired' }); return;
  }

  const user = await prisma.user.findUnique({
    where: { id: payload.sub },
    include: { tenant: true },
  });
  if (!user) { res.status(401).json({ message: 'User not found' }); return; }

  const newAccess  = signAccess(user.id, user.tenantId, user.role);
  const newRefresh = signRefresh(user.id);
  const expiry     = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

  // Rotate: delete old, create new
  await prisma.refreshToken.delete({ where: { token: hashed } });
  await prisma.refreshToken.create({
    data: {
      token:     crypto.createHash('sha256').update(newRefresh).digest('hex'),
      userId:    user.id,
      expiresAt: expiry,
    },
  });

  res.cookie(REFRESH_COOKIE, newRefresh, {
    httpOnly: true,
    secure:   process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    expires:  expiry,
    path:     '/api/auth',
  });

  res.json({ accessToken: newAccess });
});

// POST /api/auth/logout
router.post('/logout', async (req, res) => {
  const token = req.cookies?.[REFRESH_COOKIE] as string | undefined;
  if (token) {
    const hashed = crypto.createHash('sha256').update(token).digest('hex');
    await prisma.refreshToken.deleteMany({ where: { token: hashed } }).catch(() => {});
  }
  res.clearCookie(REFRESH_COOKIE, { path: '/api/auth' });
  res.status(204).send();
});

// GET /api/auth/me
router.get('/me', requireAuth, async (req, res) => {
  const user = await prisma.user.findUnique({
    where:   { id: req.user!.sub },
    include: { tenant: true },
  });
  if (!user) { res.status(404).json({ message: 'User not found' }); return; }

  res.json({
    user:   { id: user.id, email: user.email, name: user.name, role: user.role },
    tenant: formatTenant(user.tenant),
  });
});

export default router;
