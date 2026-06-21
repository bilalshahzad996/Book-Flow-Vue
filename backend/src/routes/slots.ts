import { Router } from 'express';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { generateSlotsForDate } from '../lib/slots.js';

const router = Router();

// GET /api/slots/:date  — admin view of slots for a given date (YYYY-MM-DD)
router.get('/:date', requireAuth, async (req, res) => {
  const { date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ message: 'Date must be YYYY-MM-DD' }); return;
  }

  const tenant = await prisma.tenant.findUnique({ where: { id: req.user!.tenantId } });
  if (!tenant) { res.status(404).json({ message: 'Tenant not found' }); return; }

  const slots = await generateSlotsForDate(date, tenant);
  res.json(slots);
});

export default router;
