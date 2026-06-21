// ─────────────────────────────────────────────────────────────────────────────
// Core domain types for the Multi-Tenant Booking & Appointment Platform.
// All time values stored in state MUST be ISO 8601 UTC strings.
// Display formatting happens exclusively at the composable / component layer.
// ─────────────────────────────────────────────────────────────────────────────

/** Clock display preference per tenant. */
export type ClockFormat = '12h' | '24h';

/** Calendar view granularity. */
export type ViewMode = 'day' | 'week';

/** Supported slot increment values in minutes. */
export type BookingIncrement = 15 | 30 | 60;

// ── Tenant ────────────────────────────────────────────────────────────────────

/** Branding and behavioural configuration scoped to a single tenant. */
export interface TenantConfig {
  readonly id: string;
  readonly name: string;
  /** IANA timezone identifier, e.g. "America/New_York". */
  readonly timezone: string;
  /** Local-time window during which slots may be booked (HH:MM, 24-hour). */
  readonly workingHours: {
    readonly start: string; // "HH:MM"
    readonly end: string;   // "HH:MM"
  };
  /** Minimum bookable time unit in minutes. */
  readonly bookingIncrement: BookingIncrement;
  readonly clockFormat: ClockFormat;
  /** Minutes of buffer added after each appointment before next slot opens. */
  readonly bufferMinutes?: number;
  readonly theme?: {
    readonly primary: string;
    readonly accent: string;
  };
  /** Services offered by this tenant, shown in the booking form dropdown. */
  readonly serviceTypes: readonly string[];
}

// ── Appointment ───────────────────────────────────────────────────────────────

export type AppointmentStatus = 'confirmed' | 'completed' | 'no-show' | 'cancelled';

/** A confirmed booking record. All temporal fields are UTC ISO 8601 strings. */
export interface Appointment {
  readonly id: string;
  readonly tenantId: string;
  readonly clientName: string;
  readonly serviceType: string;
  /** UTC ISO 8601 — slot start. */
  readonly startTimeUtc: string;
  /** UTC ISO 8601 — slot end. */
  readonly endTimeUtc: string;
  readonly notes?: string;
  readonly createdAt: string; // UTC ISO 8601
  readonly status?: AppointmentStatus;
}

// ── Blockout Period ───────────────────────────────────────────────────────────

/** An administrative time-block that prevents bookings (lunch, holiday, etc.). */
export interface BlockoutPeriod {
  readonly id: string;
  readonly tenantId: string;
  /** Human-readable reason shown in the UI tooltip. */
  readonly label: string;
  readonly startTimeUtc: string; // UTC ISO 8601
  readonly endTimeUtc: string;   // UTC ISO 8601
}

// ── Time Slot ─────────────────────────────────────────────────────────────────

/**
 * A single schedulable cell in the calendar grid.
 * Generated at render time from the tenant config + collision matrix.
 */
export interface TimeSlot {
  /** UTC ISO 8601 — start of this slot. */
  readonly startTimeUtc: string;
  /** UTC ISO 8601 — end of this slot (startTimeUtc + bookingIncrement). */
  readonly endTimeUtc: string;
  /** Pre-formatted local time label ready for DOM rendering. */
  readonly localStartLabel: string;
  /** False when any collision or constraint is violated. */
  readonly isAvailable: boolean;
  /** Non-empty when isAvailable === false; each string is a human-readable reason. */
  readonly conflictReasons: readonly string[];
}

// ── Validation ────────────────────────────────────────────────────────────────

/** Result returned by the collision-detection validator. */
export interface ValidationResult {
  readonly isValid: boolean;
  /** Each entry is a distinct human-readable error string. */
  readonly errors: readonly string[];
}

// ── Calendar internals ────────────────────────────────────────────────────────

/** Describes a single cell within the rendered calendar grid matrix. */
export interface CalendarCell {
  readonly slot: TimeSlot;
  /** ISO date string YYYY-MM-DD for the column this cell belongs to. */
  readonly dateKey: string;
  /** Zero-based row index within the day's slot array. */
  readonly rowIndex: number;
  /** Zero-based day column index (0 for day view; 0–6 for week view). */
  readonly columnIndex: number;
}

/** Internal collision-matrix entry — epoch milliseconds for fast numeric comparisons. */
export interface CollisionEntry {
  readonly startMs: number;
  readonly endMs: number;
  readonly label: string;
}
