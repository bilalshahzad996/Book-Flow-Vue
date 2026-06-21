import { Router } from 'express';
import { z } from 'zod';
import { prisma } from '../lib/prisma.js';
import { requireAuth } from '../middleware/auth.js';
import { validate } from '../middleware/validate.js';
import { sendBookingConfirmation, sendCancellationNotice } from '../services/email.js';
import { sendBookingSms, sendCancellationSms } from '../services/sms.js';
import { validateSlotServer } from '../lib/slots.js';

const router = Router();

// GET /api/appointments?start=YYYY-MM-DD&end=YYYY-MM-DD
router.get('/', requireAuth, async (req, res) => {
  const { start, end } = req.query as { start?: string; end?: string };

  const where: Record<string, unknown> = {
    tenantId: req.user!.tenantId,
    status:   { not: 'cancelled' },
  };

  if (start || end) {
    where.startTimeUtc = {
      ...(start ? { gte: new Date(start) } : {}),
      ...(end   ? { lte: new Date(end) }   : {}),
    };
  }

  const appointments = await prisma.appointment.findMany({
    where,
    orderBy: { startTimeUtc: 'asc' },
  });

  // Map to frontend-compatible shape
  res.json(appointments.map((a) => ({
    id:           a.id,
    tenantId:     a.tenantId,
    clientName:   a.clientName,
    clientEmail:  a.clientEmail,
    clientPhone:  a.clientPhone,
    serviceType:  a.serviceType,
    startTimeUtc: a.startTimeUtc.toISOString(),
    endTimeUtc:   a.endTimeUtc.toISOString(),
    notes:        a.notes,
    status:       a.status,
    createdAt:    a.createdAt.toISOString(),
  })));
});

const CreateSchema = z.object({
  clientName:   z.string().min(1, 'Client name required'),
  clientEmail:  z.string().email().optional().or(z.literal('')),
  clientPhone:  z.string().optional(),
  serviceType:  z.string().min(1, 'Service required'),
  startTimeUtc: z.string().datetime(),
  endTimeUtc:   z.string().datetime(),
  notes:        z.string().optional(),
});

// POST /api/appointments
router.post('/', requireAuth, validate(CreateSchema), async (req, res) => {
  const body = req.body as z.infer<typeof CreateSchema>;
  const tenantId = req.user!.tenantId;

  const tenant = await prisma.tenant.findUnique({ where: { id: tenantId } });
  if (!tenant) { res.status(404).json({ message: 'Tenant not found' }); return; }

  const validation = await validateSlotServer(
    body.startTimeUtc, body.endTimeUtc, tenantId, tenant,
  );
  if (!validation.isValid) {
    res.status(409).json({ message: validation.errors[0], errors: validation.errors });
    return;
  }

  const apt = await prisma.appointment.create({
    data: {
      tenantId,
      clientName:   body.clientName,
      clientEmail:  body.clientEmail || null,
      clientPhone:  body.clientPhone || null,
      serviceType:  body.serviceType,
      startTimeUtc: new Date(body.startTimeUtc),
      endTimeUtc:   new Date(body.endTimeUtc),
      notes:        body.notes || null,
      status:       'confirmed',
    },
  });

  // Fire-and-forget notifications
  if (apt.clientEmail) {
    const tz  = tenant.timezone;
    const fmt = (iso: Date) => iso.toLocaleString('en-US', { timeZone: tz, dateStyle: 'medium', timeStyle: 'short' });
    sendBookingConfirmation({
      to:          apt.clientEmail,
      clientName:  apt.clientName,
      tenantName:  tenant.name,
      serviceType: apt.serviceType,
      date:        apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' }),
      startTime:   fmt(apt.startTimeUtc),
      endTime:     fmt(apt.endTimeUtc),
      notes:       apt.notes ?? undefined,
    }).catch(console.error);
  }
  if (apt.clientPhone) {
    const tz = tenant.timezone;
    sendBookingSms({
      to:          apt.clientPhone,
      clientName:  apt.clientName,
      tenantName:  tenant.name,
      serviceType: apt.serviceType,
      date:        apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' }),
      startTime:   apt.startTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' }),
    }).catch(console.error);
  }

  res.status(201).json({
    id:           apt.id,
    tenantId:     apt.tenantId,
    clientName:   apt.clientName,
    clientEmail:  apt.clientEmail,
    clientPhone:  apt.clientPhone,
    serviceType:  apt.serviceType,
    startTimeUtc: apt.startTimeUtc.toISOString(),
    endTimeUtc:   apt.endTimeUtc.toISOString(),
    notes:        apt.notes,
    status:       apt.status,
    createdAt:    apt.createdAt.toISOString(),
  });
});

// DELETE /api/appointments/:id
router.delete('/:id', requireAuth, async (req, res) => {
  const apt = await prisma.appointment.findUnique({ where: { id: req.params.id } });
  if (!apt || apt.tenantId !== req.user!.tenantId) {
    res.status(404).json({ message: 'Appointment not found' }); return;
  }

  await prisma.appointment.update({
    where: { id: apt.id },
    data:  { status: 'cancelled' },
  });

  // Notify client
  const tenant = await prisma.tenant.findUnique({ where: { id: apt.tenantId } });
  if (apt.clientEmail && tenant) {
    const tz = tenant.timezone;
    sendCancellationNotice({
      to:          apt.clientEmail,
      clientName:  apt.clientName,
      tenantName:  tenant.name,
      serviceType: apt.serviceType,
      date:        apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' }),
      startTime:   apt.startTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' }),
    }).catch(console.error);
  }
  if (apt.clientPhone && tenant) {
    const tz = tenant.timezone;
    sendCancellationSms({
      to:          apt.clientPhone,
      tenantName:  tenant.name,
      serviceType: apt.serviceType,
      date:        apt.startTimeUtc.toLocaleDateString('en-US', { timeZone: tz, dateStyle: 'medium' }),
      startTime:   apt.startTimeUtc.toLocaleTimeString('en-US', { timeZone: tz, timeStyle: 'short' }),
    }).catch(console.error);
  }

  res.status(204).send();
});

export default router;
