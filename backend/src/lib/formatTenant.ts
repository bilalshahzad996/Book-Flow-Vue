import type { Tenant } from '@prisma/client';

/** SQLite stores serviceTypes as a JSON string — parse it back to string[]. */
export function formatTenant(tenant: Tenant) {
  let serviceTypes: string[] = [];
  try { serviceTypes = JSON.parse(tenant.serviceTypes) as string[]; } catch { /* fallback to empty */ }

  return {
    id:               tenant.id,
    name:             tenant.name,
    slug:             tenant.slug,
    timezone:         tenant.timezone,
    workingHours:     { start: tenant.workingHoursStart, end: tenant.workingHoursEnd },
    bookingIncrement: tenant.bookingIncrement,
    clockFormat:      tenant.clockFormat,
    serviceTypes,
    stripeEnabled:    tenant.stripeEnabled,
    stripePrice:      tenant.stripePrice,
    theme:            { primary: 'sky', accent: 'cyan' },
  };
}
