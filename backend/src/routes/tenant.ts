import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { formatTenant } from '../lib/formatTenant.js';

const router = Router();

// GET /api/tenant
router.get('/', requireAuth, async (req, res) => {
  const tenant = await prisma.tenant.findUnique({ where: { id: req.user!.tenantId } });
  if (!tenant) { res.status(404).json({ message: 'Tenant not found' }); return; }
  res.json(formatTenant(tenant));
});

const UpdateTenantSchema = z.object({
  name:              z.string().min(1).max(100).optional(),
  timezone:          z.string().min(1).optional(),
  workingHoursStart: z.string().regex(/^\d{2}:\d{2}$/).optional(),
  workingHoursEnd:   z.string().regex(/^\d{2}:\d{2}$/).optional(),
  bookingIncrement:  z.number().int().min(5).max(240).optional(),
  clockFormat:       z.enum(['12h', '24h']).optional(),
  serviceTypes:      z.array(z.string().min(1)).min(1).optional(),
  stripeEnabled:     z.boolean().optional(),
  stripePrice:       z.number().int().min(0).nullable().optional(),
});

// PUT /api/tenant — update workspace settings (admin only)
router.put('/', requireAuth, validate(UpdateTenantSchema), async (req, res) => {
  if (req.user!.role !== 'admin') {
    res.status(403).json({ message: 'Admin only' }); return;
  }

  const body = req.body as z.infer<typeof UpdateTenantSchema>;
  const data: Record<string, unknown> = { ...body };

  // Serialize serviceTypes array → JSON string for SQLite
  if (Array.isArray(body.serviceTypes)) {
    data.serviceTypes = JSON.stringify(body.serviceTypes);
  }

  const tenant = await prisma.tenant.update({
    where: { id: req.user!.tenantId },
    data,
  });

  res.json(formatTenant(tenant));
});

export default router;
