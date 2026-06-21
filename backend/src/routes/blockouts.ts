import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';

const router = Router();

// GET /api/blockouts
router.get('/', requireAuth, async (req, res) => {
  const blockouts = await prisma.blockoutPeriod.findMany({
    where:   { tenantId: req.user!.tenantId },
    orderBy: { startTimeUtc: 'asc' },
  });

  res.json(blockouts.map((b) => ({
    id:           b.id,
    tenantId:     b.tenantId,
    label:        b.label,
    startTimeUtc: b.startTimeUtc.toISOString(),
    endTimeUtc:   b.endTimeUtc.toISOString(),
  })));
});

const CreateSchema = z.object({
  label:        z.string().min(1),
  startTimeUtc: z.string().datetime(),
  endTimeUtc:   z.string().datetime(),
});

// POST /api/blockouts
router.post('/', requireAuth, validate(CreateSchema), async (req, res) => {
  const body = req.body as z.infer<typeof CreateSchema>;
  const b = await prisma.blockoutPeriod.create({
    data: {
      tenantId:     req.user!.tenantId,
      label:        body.label,
      startTimeUtc: new Date(body.startTimeUtc),
      endTimeUtc:   new Date(body.endTimeUtc),
    },
  });
  res.status(201).json({
    id:           b.id,
    tenantId:     b.tenantId,
    label:        b.label,
    startTimeUtc: b.startTimeUtc.toISOString(),
    endTimeUtc:   b.endTimeUtc.toISOString(),
  });
});

// DELETE /api/blockouts/:id
router.delete('/:id', requireAuth, async (req, res) => {
  const blk = await prisma.blockoutPeriod.findUnique({ where: { id: req.params.id } });
  if (!blk || blk.tenantId !== req.user!.tenantId) {
    res.status(404).json({ message: 'Blockout not found' }); return;
  }
  await prisma.blockoutPeriod.delete({ where: { id: blk.id } });
  res.status(204).send();
});

export default router;
