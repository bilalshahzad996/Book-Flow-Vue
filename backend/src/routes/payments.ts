import { Router } from 'express';
import { z } from 'zod';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { createPaymentIntent } from '../services/stripe.js';

const router = Router();

// POST /api/payments/create-intent
router.post('/create-intent', requireAuth, validate(z.object({
  amountCents: z.number().int().positive(),
  currency:    z.string().default('usd'),
  metadata:    z.record(z.string()).optional(),
})), async (req, res) => {
  const { amountCents, currency, metadata } = req.body as {
    amountCents: number; currency: string; metadata?: Record<string, string>;
  };

  const pi = await createPaymentIntent({
    amountCents,
    currency,
    metadata: { ...metadata, tenantId: req.user!.tenantId },
  });

  if (!pi) {
    res.status(503).json({ message: 'Stripe not configured' }); return;
  }

  res.json({ clientSecret: pi.client_secret, id: pi.id });
});

export default router;
