import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { validate } from '../middleware/validate.js';
import { generateSlotsForDate, validateSlotServer } from '../lib/slots.js';
import { sendBookingConfirmation } from '../services/email.js';
import { sendBookingSms } from '../services/sms.js';
import { createPaymentIntent } from '../services/stripe.js';
import { formatTenant } from '../lib/formatTenant.js';

const router = Router();

// GET /api/public/:slug — tenant info for the public booking page
router.get('/:slug', async (req, res) => {
  const tenant = await prisma.tenant.findUnique({ where: { slug: req.params.slug } });
  if (!tenant) { res.status(404).json({ message: 'Business not found' }); return; }

  res.json(formatTenant(tenant));
});

// GET /api/public/:slug/slots/:date — available slots for a date
router.get('/:slug/slots/:date', async (req, res) => {
  const { slug, date } = req.params;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ message: 'Date must be YYYY-MM-DD' }); return;
  }

  const tenant = await prisma.tenant.findUnique({ where: { slug } });
  if (!tenant) { res.status(404).json({ message: 'Business not found' }); return; }

  const slots = await generateSlotsForDate(date, tenant);
  res.json(slots.filter((s) => s.isAvailable));
});

const BookSchema = z.object({
  clientName:   z.string().min(1),
  clientEmail:  z.string().email().optional().or(z.literal('')),
  clientPhone:  z.string().optional(),
  serviceType:  z.string().min(1),
  startTimeUtc: z.string().datetime(),
  endTimeUtc:   z.string().datetime(),
  notes:        z.string().optional(),
});

// POST /api/public/:slug/book — create a booking (free or with payment)
router.post('/:slug/book', validate(BookSchema), async (req, res) => {
  const body   = req.body as z.infer<typeof BookSchema>;
  const tenant = await prisma.tenant.findUnique({ where: { slug: req.params.slug } });
  if (!tenant) { res.status(404).json({ message: 'Business not found' }); return; }

  const validation = await validateSlotServer(
    body.startTimeUtc, body.endTimeUtc, tenant.id, tenant,
  );
  if (!validation.isValid) {
    res.status(409).json({ message: validation.errors[0], errors: validation.errors });
    return;
  }

  // If Stripe is enabled, create payment intent first — booking is pending
  let stripeClientSecret: string | undefined;
  let paymentIntentId:    string | undefined;
  let status = 'confirmed';

  if (tenant.stripeEnabled && tenant.stripePrice) {
    const pi = await createPaymentIntent({
      amountCents: tenant.stripePrice,
      currency:    'usd',
      metadata:    { tenantId: tenant.id, clientName: body.clientName },
    });
    if (pi) {
      stripeClientSecret = pi.client_secret ?? undefined;
      paymentIntentId    = pi.id;
      status             = 'pending_payment';
    }
  }

  const apt = await prisma.appointment.create({
    data: {
      tenantId:             tenant.id,
      clientName:           body.clientName,
      clientEmail:          body.clientEmail || null,
      clientPhone:          body.clientPhone || null,
      serviceType:          body.serviceType,
      startTimeUtc:         new Date(body.startTimeUtc),
      endTimeUtc:           new Date(body.endTimeUtc),
      notes:                body.notes || null,
      status,
      stripePaymentIntentId: paymentIntentId,
    },
  });

  // Send confirmations for non-payment bookings
  if (status === 'confirmed') {
    const tz = tenant.timezone;
    if (apt.clientEmail) {
      sendBookingConfirmation({
        to:          apt.clientEmail,
        clientName:  apt.clientName,
        tenantName:  tenant.name,
        serviceType: apt.serviceType,
        date:        apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' }),
        startTime:   apt.startTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' }),
        endTime:     apt.endTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' }),
        notes:       apt.notes ?? undefined,
      }).catch(console.error);
    }
    if (apt.clientPhone) {
      sendBookingSms({
        to:          apt.clientPhone,
        clientName:  apt.clientName,
        tenantName:  tenant.name,
        serviceType: apt.serviceType,
        date:        apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' }),
        startTime:   apt.startTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' }),
      }).catch(console.error);
    }
  }

  res.status(201).json({
    id:                apt.id,
    status:            apt.status,
    stripeClientSecret,
  });
});

export default router;
