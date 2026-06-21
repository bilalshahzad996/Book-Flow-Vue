import { useTenantStore } from '@/stores/tenantStore';
import type { ClockFormat } from '@/types/booking';

// ─────────────────────────────────────────────────────────────────────────────
// useTimezone — Timezone Abstraction Engine
//
// Design contract:
//   • The Pinia store and all API payloads hold time exclusively as UTC ISO 8601.
//   • This composable is the single gate for converting in both directions.
//   • "Local" always means the ACTIVE TENANT'S timezone, not the browser's.
//     (Browser TZ is irrelevant for a multi-tenant platform.)
//
// Native APIs used:
//   • Intl.DateTimeFormat.formatToParts  — read timezone-aware field values
//   • Date.getTime / toISOString         — epoch arithmetic in UTC
// ─────────────────────────────────────────────────────────────────────────────

export function useTimezone() {
  const tenantStore = useTenantStore();

  // ── Helpers ──────────────────────────────────────────────────────────────

  /**
   * Decompose a Date into named parts expressed in `timezone`.
   * Returns a plain record: { year, month (1-12), day, hour (0-23), minute, second }.
   */
  function decomposeInTz(
    date: Date,
    timezone: string,
  ): { year: number; month: number; day: number; hour: number; minute: number; second: number } {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: false,
    }).formatToParts(date);

    const p: Record<string, number> = {};
    for (const { type, value } of parts) {
      if (type !== 'literal') p[type] = parseInt(value, 10);
    }

    // Intl sometimes returns hour=24 for midnight — normalise to 0.
    // The `?? 0` fallbacks satisfy strict null-checks; in practice Intl always
    // populates every requested field for a valid timezone string.
    const hour = p['hour'] ?? 0;
    return {
      year:   p['year']   ?? 0,
      month:  p['month']  ?? 1, // 1-indexed
      day:    p['day']    ?? 1,
      hour:   hour === 24 ? 0 : hour,
      minute: p['minute'] ?? 0,
      second: p['second'] ?? 0,
    };
  }

  /**
   * Convert a wall-clock time in `timezone` to a UTC Date.
   *
   * Algorithm (DST-safe offset probe):
   *   1. Treat the input components as if they were UTC → naiveUtc.
   *   2. Ask Intl what naiveUtc looks like in the target timezone → tzRepr.
   *   3. The difference (naiveUtc − tzRepr) is the UTC offset for that instant.
   *   4. Subtract the offset from naiveUtc to land on true UTC.
   *
   * This two-step probe correctly handles DST transition ambiguity because
   * it queries the offset using the epoch milliseconds of the naive guess,
   * which is within a few hours of the true UTC value — accurate enough for
   * all IANA timezone offsets (max ±14 h).
   */
  function wallClockToUtc(
    year: number,
    month: number,  // 1-indexed
    day: number,
    hour: number,
    minute: number,
    timezone: string,
  ): Date {
    // Step 1: naive UTC — the wall-clock values read as UTC milliseconds.
    const naiveUtc = new Date(Date.UTC(year, month - 1, day, hour, minute, 0));

    // Step 2: decompose naiveUtc through the target timezone.
    const tz = decomposeInTz(naiveUtc, timezone);

    // Step 3: build a UTC epoch that represents tz's wall clock.
    const tzAsUtcMs = Date.UTC(tz.year, tz.month - 1, tz.day, tz.hour, tz.minute, tz.second);

    // Step 4: offset = naiveUtc − tzRepr  →  trueUtc = naiveUtc + offset
    //   Rearranged: trueUtc = naiveUtc + (naiveUtc − tzAsUtcMs)
    //                       = 2 * naiveUtcMs − tzAsUtcMs
    const trueUtcMs = 2 * naiveUtc.getTime() - tzAsUtcMs;
    return new Date(trueUtcMs);
  }

  // ── Public API ────────────────────────────────────────────────────────────

  /** Parse a UTC ISO 8601 string into a Date object. */
  function parseUtc(utcString: string): Date {
    return new Date(utcString);
  }

  /**
   * Format a UTC ISO string as a time label in the tenant's timezone.
   * Uses the tenant's clockFormat unless overridden.
   */
  function formatTime(utcString: string, clockFormat?: ClockFormat): string {
    const { timezone, clockFormat: tenantFormat } = tenantStore.activeTenant;
    const fmt = clockFormat ?? tenantFormat;

    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      hour: 'numeric',
      minute: '2-digit',
      hour12: fmt === '12h',
    }).format(new Date(utcString));
  }

  /**
   * Format a UTC ISO string as a full date + time for tooltip / detail views.
   */
  function formatDateTime(utcString: string): string {
    const { timezone, clockFormat } = tenantStore.activeTenant;
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
      hour12: clockFormat === '12h',
    }).format(new Date(utcString));
  }

  /**
   * Convert a `datetime-local` input value ("YYYY-MM-DDTHH:MM") — which the
   * user entered in the tenant's timezone — into a UTC ISO 8601 string.
   */
  function localInputToUtc(localDateTimeString: string): string {
    // datetime-local format: "YYYY-MM-DDTHH:MM"
    const tIndex = localDateTimeString.indexOf('T');
    if (tIndex === -1) throw new Error(`Invalid datetime-local string: "${localDateTimeString}"`);

    const datePart = localDateTimeString.slice(0, tIndex);
    const timePart = localDateTimeString.slice(tIndex + 1);

    const dateParts = datePart.split('-');
    const timeParts = timePart.split(':');

    const year   = parseInt(dateParts[0] ?? '0', 10);
    const month  = parseInt(dateParts[1] ?? '1', 10);
    const day    = parseInt(dateParts[2] ?? '1', 10);
    const hour   = parseInt(timeParts[0] ?? '0', 10);
    const minute = parseInt(timeParts[1] ?? '0', 10);

    return wallClockToUtc(year, month, day, hour, minute, tenantStore.activeTenant.timezone).toISOString();
  }

  /**
   * Return today's date as "YYYY-MM-DD" expressed in the tenant's timezone.
   * (The calendar date can differ from UTC date at UTC±offset crossings.)
   */
  function getTenantTodayString(): string {
    // en-CA locale produces YYYY-MM-DD, matching ISO 8601 date-only format.
    return new Intl.DateTimeFormat('en-CA', {
      timeZone: tenantStore.activeTenant.timezone,
    }).format(new Date());
  }

  /**
   * Given a calendar date string ("YYYY-MM-DD"), compute the exact UTC epoch
   * milliseconds at which the tenant's working hours begin and end that day.
   *
   * These boundary values feed directly into the collision validator so all
   * comparisons stay in epoch-ms — no string parsing in the hot path.
   */
  function getWorkingHourBoundsMs(dateString: string): { startMs: number; endMs: number } {
    const { workingHours, timezone } = tenantStore.activeTenant;

    const dateParts  = dateString.split('-');
    const startParts = workingHours.start.split(':');
    const endParts   = workingHours.end.split(':');

    const year   = parseInt(dateParts[0]  ?? '0', 10);
    const month  = parseInt(dateParts[1]  ?? '1', 10);
    const day    = parseInt(dateParts[2]  ?? '1', 10);
    const startH = parseInt(startParts[0] ?? '0', 10);
    const startM = parseInt(startParts[1] ?? '0', 10);
    const endH   = parseInt(endParts[0]   ?? '0', 10);
    const endM   = parseInt(endParts[1]   ?? '0', 10);

    const startMs = wallClockToUtc(year, month, day, startH, startM, timezone).getTime();
    const endMs   = wallClockToUtc(year, month, day, endH,   endM,   timezone).getTime();

    return { startMs, endMs };
  }

  /**
   * Format a date string ("YYYY-MM-DD") as a short column header.
   * e.g. "Mon, Jun 19"
   */
  function formatDateHeader(dateString: string): string {
    const { timezone } = tenantStore.activeTenant;
    // Append T12:00:00Z to avoid date-boundary shift when UTC ≠ tenant TZ date.
    const date = new Date(`${dateString}T12:00:00Z`);
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      weekday: 'short',
      month: 'short',
      day: 'numeric',
    }).format(date);
  }

  return {
    parseUtc,
    formatTime,
    formatDateTime,
    localInputToUtc,
    getTenantTodayString,
    getWorkingHourBoundsMs,
    formatDateHeader,
    /** Exposed for tests and advanced consumers. */
    _wallClockToUtc: wallClockToUtc,
  };
}
