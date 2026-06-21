import { Router } from 'express';
import type { Request } from 'express';
import { prisma } from '../lib/prisma.js';
import { constructWebhookEvent } from '../services/stripe.js';
import { sendBookingConfirmation } from '../services/email.js';
import { sendBookingSms } from '../services/sms.js';

const router = Router();

// POST /api/webhooks/stripe — raw body required (no JSON middleware)
router.post('/stripe', async (req: Request & { rawBody?: Buffer }, res) => {
  const sig = req.headers['stripe-signature'] as string;
  const event = constructWebhookEvent(req.rawBody ?? Buffer.alloc(0), sig);

  if (!event) {
    res.status(400).json({ message: 'Invalid signature' }); return;
  }

  if (event.type === 'payment_intent.succeeded') {
    const pi  = event.data.object;
    const apt = await prisma.appointment.findFirst({
      where:   { stripePaymentIntentId: pi.id },
      include: { tenant: true },
    });

    if (apt && apt.status === 'pending_payment') {
      await prisma.appointment.update({
        where: { id: apt.id },
        data:  { status: 'confirmed' },
      });

      const tz = apt.tenant.timezone;
      const fmtDate  = apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' });
      const fmtStart = apt.startTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' });
      const fmtEnd   = apt.endTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' });

      if (apt.clientEmail) {
        sendBookingConfirmation({
          to:          apt.clientEmail,
          clientName:  apt.clientName,
          tenantName:  apt.tenant.name,
          serviceType: apt.serviceType,
          date:        fmtDate,
          startTime:   fmtStart,
          endTime:     fmtEnd,
          notes:       apt.notes ?? undefined,
        }).catch(console.error);
      }
      if (apt.clientPhone) {
        sendBookingSms({
          to:          apt.clientPhone,
          clientName:  apt.clientName,
          tenantName:  apt.tenant.name,
          serviceType: apt.serviceType,
          date:        fmtDate,
          startTime:   fmtStart,
        }).catch(console.error);
      }
    }
  }

  res.json({ received: true });
});

export default router;
