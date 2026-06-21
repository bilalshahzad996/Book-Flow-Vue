import type { Tenant } from '@prisma/client';
import { prisma } from './prisma.js';

interface ValidationResult {
  isValid: boolean;
  errors:  string[];
}

/** Convert "HH:MM" wall-clock in tenantTz on dateStr to UTC epoch ms. */
function wallToUtcMs(dateStr: string, timeStr: string, timeZone: string): number {
  const [y, mo, d]   = dateStr.split('-').map(Number);
  const [hr, mn]     = timeStr.split(':').map(Number);
  const naive        = Date.UTC(y!, mo! - 1, d!, hr!, mn!, 0);
  const formatter    = new Intl.DateTimeFormat('en-US', {
    timeZone, year: 'numeric', month: 'numeric', day: 'numeric',
    hour: 'numeric', minute: 'numeric', second: 'numeric', hour12: false,
  });
  const parts        = formatter.formatToParts(naive);
  const p: Record<string, number> = {};
  for (const { type, value } of parts) p[type] = Number(value);
  const tzAsUtcMs    = Date.UTC(p['year']!, p['month']! - 1, p['day']!, p['hour']! % 24, p['minute']!, p['second']!);
  return 2 * naive - tzAsUtcMs;
}

export async function validateSlotServer(
  startIso:  string,
  endIso:    string,
  tenantId:  string,
  tenant:    Tenant,
  excludeId?: string,
): Promise<ValidationResult> {
  const errors: string[] = [];
  const startMs = new Date(startIso).getTime();
  const endMs   = new Date(endIso).getTime();

  if (isNaN(startMs) || isNaN(endMs)) return { isValid: false, errors: ['Invalid date'] };
  if (endMs <= startMs) errors.push('End time must be after start time.');

  const incMs = tenant.bookingIncrement * 60_000;
  const dur   = endMs - startMs;
  if (dur > 0 && dur % incMs !== 0)
    errors.push(`Duration must be a multiple of ${tenant.bookingIncrement} min.`);

  const dateStr  = startIso.slice(0, 10);
  const hoursStart = wallToUtcMs(dateStr, tenant.workingHoursStart, tenant.timezone);
  const hoursEnd   = wallToUtcMs(dateStr, tenant.workingHoursEnd,   tenant.timezone);

  if (startMs < hoursStart) errors.push(`Start is before operating hours (${tenant.workingHoursStart}).`);
  if (endMs   > hoursEnd)   errors.push(`End is after operating hours (${tenant.workingHoursEnd}).`);

  if (errors.length) return { isValid: false, errors };

  // Overlap check
  const conflicts = await prisma.appointment.findMany({
    where: {
      tenantId,
      status:      { not: 'cancelled' },
      id:          excludeId ? { not: excludeId } : undefined,
      startTimeUtc: { lt: new Date(endIso) },
      endTimeUtc:   { gt: new Date(startIso) },
    },
  });

  const blockConflicts = await prisma.blockoutPeriod.findMany({
    where: {
      tenantId,
      startTimeUtc: { lt: new Date(endIso) },
      endTimeUtc:   { gt: new Date(startIso) },
    },
  });

  for (const a of conflicts) errors.push(`Conflicts with: ${a.clientName} (${a.serviceType})`);
  for (const b of blockConflicts) errors.push(`Conflicts with blocked period: ${b.label}`);

  return { isValid: errors.length === 0, errors };
}

export interface SlotResult {
  startTimeUtc: string;
  endTimeUtc:   string;
  isAvailable:  boolean;
}

export async function generateSlotsForDate(
  dateStr: string,
  tenant:  Tenant,
): Promise<SlotResult[]> {
  const incMs     = tenant.bookingIncrement * 60_000;
  const startMs   = wallToUtcMs(dateStr, tenant.workingHoursStart, tenant.timezone);
  const endMs     = wallToUtcMs(dateStr, tenant.workingHoursEnd,   tenant.timezone);
  const slotCount = Math.floor((endMs - startMs) / incMs);

  const slots: SlotResult[] = [];

  for (let i = 0; i < slotCount; i++) {
    const slotStart = new Date(startMs + i * incMs).toISOString();
    const slotEnd   = new Date(startMs + (i + 1) * incMs).toISOString();

    const apts = await prisma.appointment.count({
      where: {
        tenantId:     tenant.id,
        status:       { not: 'cancelled' },
        startTimeUtc: { lt: new Date(slotEnd) },
        endTimeUtc:   { gt: new Date(slotStart) },
      },
    });

    const blks = await prisma.blockoutPeriod.count({
      where: {
        tenantId:     tenant.id,
        startTimeUtc: { lt: new Date(slotEnd) },
        endTimeUtc:   { gt: new Date(slotStart) },
      },
    });

    slots.push({ startTimeUtc: slotStart, endTimeUtc: slotEnd, isAvailable: apts === 0 && blks === 0 });
  }

  return slots;
}
