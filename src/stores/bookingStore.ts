import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import { useTenantStore }  from '@/stores/tenantStore';
import { useTimezone }     from '@/composables/useTimezone';
import type {
  Appointment, AppointmentStatus, BlockoutPeriod, CollisionEntry, TimeSlot, ValidationResult,
} from '@/types/booking';

// -- Demo seed data -----------------------------------------------------------
// Anchors to current Monday (or next Monday if weekend) so the calendar is
// populated when the app first loads.

const _today = new Date();
const _dow   = _today.getUTCDay();
const _toMon = _dow === 0 ? 1 : _dow === 6 ? 2 : 0;
const anchor = new Date(_today);
anchor.setUTCDate(_today.getUTCDate() + _toMon);

function atUTC(d: number, h: number, m: number): string {
  const day = new Date(anchor);
  day.setUTCDate(anchor.getUTCDate() + d);
  const ds = day.toISOString().slice(0, 10);
  return `${ds}T${String(h).padStart(2,'0')}:${String(m).padStart(2,'0')}:00.000Z`;
}

const SEED_APTS: Appointment[] = [
  // Monday
  { id:'apt-001', tenantId:'apex-athletics', clientName:'Marcus Reid',    serviceType:'Performance Coaching', startTimeUtc:atUTC(0,11, 0), endTimeUtc:atUTC(0,12, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-002', tenantId:'apex-athletics', clientName:'Sarah Okafor',   serviceType:'Strength Training',    startTimeUtc:atUTC(0,13,30), endTimeUtc:atUTC(0,14, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-003', tenantId:'apex-athletics', clientName:'Jake Novak',     serviceType:'HIIT',                 startTimeUtc:atUTC(0,16, 0), endTimeUtc:atUTC(0,16,30), createdAt:atUTC(0,9,0), status:'completed' },
  { id:'apt-004', tenantId:'apex-athletics', clientName:'Priya Sharma',   serviceType:'Mobility & Recovery',  startTimeUtc:atUTC(0,21, 0), endTimeUtc:atUTC(0,21,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  // Tuesday
  { id:'apt-005', tenantId:'apex-athletics', clientName:'Tom Chen',       serviceType:'Strength Training',    startTimeUtc:atUTC(1,11,30), endTimeUtc:atUTC(1,12, 0), createdAt:atUTC(0,9,0), status:'no-show' },
  { id:'apt-006', tenantId:'apex-athletics', clientName:'Leila Vasquez',  serviceType:'Performance Coaching', startTimeUtc:atUTC(1,14, 0), endTimeUtc:atUTC(1,15, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-007', tenantId:'apex-athletics', clientName:'Dan Wright',     serviceType:'Sports Massage',       startTimeUtc:atUTC(1,18, 0), endTimeUtc:atUTC(1,18,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  // Wednesday
  { id:'apt-008', tenantId:'apex-athletics', clientName:'Aisha Nkemelu',  serviceType:'HIIT',                 startTimeUtc:atUTC(2,11, 0), endTimeUtc:atUTC(2,11,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-009', tenantId:'apex-athletics', clientName:'Carlos Diaz',    serviceType:'Strength Training',    startTimeUtc:atUTC(2,16, 0), endTimeUtc:atUTC(2,16,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-010', tenantId:'apex-athletics', clientName:'Mia Torres',     serviceType:'Sports Massage',       startTimeUtc:atUTC(2,20, 0), endTimeUtc:atUTC(2,20,30), createdAt:atUTC(0,9,0), status:'completed' },
  // Thursday
  { id:'apt-011', tenantId:'apex-athletics', clientName:'Emma Fischer',   serviceType:'Performance Coaching', startTimeUtc:atUTC(3,11,30), endTimeUtc:atUTC(3,12,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-012', tenantId:'apex-athletics', clientName:'Jordan Blake',   serviceType:'Team Training',        startTimeUtc:atUTC(3,20, 0), endTimeUtc:atUTC(3,21, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
  // Friday
  { id:'apt-013', tenantId:'apex-athletics', clientName:'Ryan Park',      serviceType:'Strength Training',    startTimeUtc:atUTC(4,12, 0), endTimeUtc:atUTC(4,12,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-014', tenantId:'apex-athletics', clientName:'Nina Osei',      serviceType:'Mobility & Recovery',  startTimeUtc:atUTC(4,14, 0), endTimeUtc:atUTC(4,14,30), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-015', tenantId:'apex-athletics', clientName:'Leo Martinez',   serviceType:'Performance Coaching', startTimeUtc:atUTC(4,17, 0), endTimeUtc:atUTC(4,18, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
  // Westside Dental (America/Chicago = UTC-5 in summer)
  { id:'apt-016', tenantId:'dental-clinic',  clientName:'Carol White',    serviceType:'Check-up',             startTimeUtc:atUTC(0,14, 0), endTimeUtc:atUTC(0,14,15), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-017', tenantId:'dental-clinic',  clientName:'Frank Torres',   serviceType:'Cleaning',             startTimeUtc:atUTC(1,15, 0), endTimeUtc:atUTC(1,15,30), createdAt:atUTC(0,9,0), status:'completed' },
  { id:'apt-018', tenantId:'dental-clinic',  clientName:'Grace Park',     serviceType:'Whitening',            startTimeUtc:atUTC(2,17, 0), endTimeUtc:atUTC(2,18, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
  { id:'apt-019', tenantId:'dental-clinic',  clientName:'Ben Watkins',    serviceType:'Filling',              startTimeUtc:atUTC(3,14,30), endTimeUtc:atUTC(3,15, 0), createdAt:atUTC(0,9,0), status:'confirmed' },
];
const SEED_BLKS: BlockoutPeriod[] = [
  { id:'blk-001', tenantId:'apex-athletics', label:'Floor Prep',          startTimeUtc:atUTC(0, 9,30), endTimeUtc:atUTC(0,10, 0) },
  { id:'blk-002', tenantId:'apex-athletics', label:'Staff Briefing',      startTimeUtc:atUTC(0,17, 0), endTimeUtc:atUTC(0,17,30) },
  { id:'blk-003', tenantId:'apex-athletics', label:'Equipment Maint.',    startTimeUtc:atUTC(2,15, 0), endTimeUtc:atUTC(2,16, 0) },
  { id:'blk-004', tenantId:'dental-clinic',  label:'Lunch Break',         startTimeUtc:atUTC(0,17, 0), endTimeUtc:atUTC(0,18, 0) },
  { id:'blk-005', tenantId:'dental-clinic',  label:'Sterilization Cycle', startTimeUtc:atUTC(2,16, 0), endTimeUtc:atUTC(2,17, 0) },
];

// -- localStorage persistence -------------------------------------------------

const LS_APTS   = 'bookflow-demo-appointments';
const LS_BLKS   = 'bookflow-demo-blockouts';
const LS_CLOSED = 'bookflow-demo-closed-dates';

function save(apts: Appointment[], blks: BlockoutPeriod[], closed?: string[]) {
  try {
    localStorage.setItem(LS_APTS, JSON.stringify(apts));
    localStorage.setItem(LS_BLKS, JSON.stringify(blks));
    if (closed !== undefined) localStorage.setItem(LS_CLOSED, JSON.stringify(closed));
  } catch { /* storage full */ }
}

function load(): { apts: Appointment[]; blks: BlockoutPeriod[]; closed: string[] } {
  try {
    const apts   = JSON.parse(localStorage.getItem(LS_APTS)   ?? 'null') as Appointment[]    | null;
    const blks   = JSON.parse(localStorage.getItem(LS_BLKS)   ?? 'null') as BlockoutPeriod[] | null;
    const closed = JSON.parse(localStorage.getItem(LS_CLOSED) ?? 'null') as string[]         | null;
    return {
      apts:   apts   ?? [...SEED_APTS],
      blks:   blks   ?? [...SEED_BLKS],
      closed: closed ?? [],
    };
  } catch {
    return { apts: [...SEED_APTS], blks: [...SEED_BLKS], closed: [] };
  }
}

// -- Store --------------------------------------------------------------------

export const useBookingStore = defineStore('booking', () => {
  const tenantStore = useTenantStore();

  const { apts: initApts, blks: initBlks, closed: initClosed } = load();
  const appointments    = ref<Appointment[]>(initApts);
  const blockoutPeriods = ref<BlockoutPeriod[]>(initBlks);
  const closedDates     = ref<string[]>(initClosed);

  // Cross-tab sync: updates arrive from other tabs via storage event
  function onStorageEvent(e: StorageEvent) {
    if (e.key === LS_APTS && e.newValue) {
      try { appointments.value = JSON.parse(e.newValue) as Appointment[]; } catch { /* ignore */ }
    }
    if (e.key === LS_BLKS && e.newValue) {
      try { blockoutPeriods.value = JSON.parse(e.newValue) as BlockoutPeriod[]; } catch { /* ignore */ }
    }
    if (e.key === LS_CLOSED && e.newValue) {
      try { closedDates.value = JSON.parse(e.newValue) as string[]; } catch { /* ignore */ }
    }
  }
  if (typeof window !== 'undefined') window.addEventListener('storage', onStorageEvent);

  // -- Collision matrix -------------------------------------------------------

  const collisionMatrix = computed<Map<string, CollisionEntry[]>>(() => {
    const matrix   = new Map<string, CollisionEntry[]>();
    const tenantId = tenantStore.activeTenant.id;
    const bufferMs = (tenantStore.activeTenant.bufferMinutes ?? 0) * 60_000;

    for (const a of appointments.value) {
      if (a.tenantId !== tenantId) continue;
      if (a.status === 'cancelled') continue;
      const endWithBuffer = new Date(a.endTimeUtc).getTime() + bufferMs;
      const key = a.startTimeUtc.slice(0, 10);
      if (!matrix.has(key)) matrix.set(key, []);
      matrix.get(key)!.push({ startMs: new Date(a.startTimeUtc).getTime(), endMs: endWithBuffer, label: `Appointment: ${a.clientName}` });
    }
    for (const b of blockoutPeriods.value) {
      if (b.tenantId !== tenantId) continue;
      const key = b.startTimeUtc.slice(0, 10);
      if (!matrix.has(key)) matrix.set(key, []);
      matrix.get(key)!.push({ startMs: new Date(b.startTimeUtc).getTime(), endMs: new Date(b.endTimeUtc).getTime(), label: `Blocked: ${b.label}` });
    }

    for (const entries of matrix.values()) entries.sort((a, b) => a.startMs - b.startMs);
    return matrix;
  });

  // -- Slot validator ---------------------------------------------------------

  function validateSlot(startTimeUtc: string, endTimeUtc: string): ValidationResult {
    const errors: string[] = [];
    const tenant = tenantStore.activeTenant;
    const { getWorkingHourBoundsMs } = useTimezone();

    const sMs = new Date(startTimeUtc).getTime();
    const eMs = new Date(endTimeUtc).getTime();
    if (isNaN(sMs) || isNaN(eMs)) return { isValid: false, errors: ['Invalid date.'] };

    if (eMs <= sMs) errors.push('End time must be after start time.');

    const dur = eMs - sMs;
    const inc = tenant.bookingIncrement * 60_000;
    if (dur > 0 && dur % inc !== 0) errors.push(`Duration must be a multiple of ${tenant.bookingIncrement} min.`);

    const dateKey = startTimeUtc.slice(0, 10);
    const { startMs: ws, endMs: we } = getWorkingHourBoundsMs(dateKey);
    if (sMs < ws) errors.push(`Starts before operating hours (${tenant.workingHours.start}).`);
    if (eMs > we) errors.push(`Ends after operating hours (${tenant.workingHours.end}).`);

    for (const entry of collisionMatrix.value.get(dateKey) ?? []) {
      if (sMs < entry.endMs && entry.startMs < eMs) errors.push(`Conflicts with: ${entry.label}`);
    }

    return { isValid: errors.length === 0, errors };
  }

  // -- Slot generator ---------------------------------------------------------

  function generateTimeSlotsForDate(dateString: string): TimeSlot[] {
    const { formatTime, getWorkingHourBoundsMs } = useTimezone();
    const inc = tenantStore.activeTenant.bookingIncrement * 60_000;
    const { startMs: ws, endMs: we } = getWorkingHourBoundsMs(dateString);
    const count = Math.floor((we - ws) / inc);

    if (closedDates.value.includes(dateString)) {
      return Array.from({ length: count }, (_, i) => {
        const s = new Date(ws + i * inc).toISOString();
        const e = new Date(ws + (i + 1) * inc).toISOString();
        return { startTimeUtc: s, endTimeUtc: e, localStartLabel: formatTime(s), isAvailable: false, conflictReasons: ['Day closed'] } satisfies TimeSlot;
      });
    }

    return Array.from({ length: count }, (_, i) => {
      const s = new Date(ws + i * inc).toISOString();
      const e = new Date(ws + (i + 1) * inc).toISOString();
      const { isValid, errors } = validateSlot(s, e);
      return { startTimeUtc: s, endTimeUtc: e, localStartLabel: formatTime(s), isAvailable: isValid, conflictReasons: errors } satisfies TimeSlot;
    });
  }

  function addClosedDate(dateKey: string): void {
    if (!closedDates.value.includes(dateKey)) {
      closedDates.value = [...closedDates.value, dateKey];
      save(appointments.value, blockoutPeriods.value, closedDates.value);
    }
  }

  function removeClosedDate(dateKey: string): void {
    closedDates.value = closedDates.value.filter(d => d !== dateKey);
    save(appointments.value, blockoutPeriods.value, closedDates.value);
  }


  // Standalone slot generator for the public booking page.
  // Accepts an explicit tenant config so it never reads activeTenant — ensures
  // the correct working hours, timezone, and buffer are used regardless of
  // which admin account is currently logged in.
  function generatePublicTimeSlotsForDate(
    dateString: string,
    config: { id: string; timezone: string; workingHours: { start: string; end: string }; bookingIncrement: number; bufferMinutes?: number; clockFormat: string },
  ): TimeSlot[] {
    // Convert a wall-clock HH:MM in `tz` on `dateString` to UTC epoch ms.
    function toUtcMs(hhmm: string): number {
      const [hStr, mStr] = hhmm.split(':');
      const [yStr, moStr, dStr] = dateString.split('-');
      const h = parseInt(hStr ?? '0', 10), m = parseInt(mStr ?? '0', 10);
      const y = parseInt(yStr ?? '0', 10), mo = parseInt(moStr ?? '1', 10), d = parseInt(dStr ?? '1', 10);
      const naive = new Date(Date.UTC(y, mo - 1, d, h, m, 0));
      const parts = new Intl.DateTimeFormat('en-US', {
        timeZone: config.timezone, year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false,
      }).formatToParts(naive);
      const p: Record<string, number> = {};
      for (const { type, value } of parts) if (type !== 'literal') p[type] = parseInt(value, 10);
      const hr = p['hour'] ?? 0;
      const tzMs = Date.UTC(p['year'] ?? 0, (p['month'] ?? 1) - 1, p['day'] ?? 1, hr === 24 ? 0 : hr, p['minute'] ?? 0, p['second'] ?? 0);
      return 2 * naive.getTime() - tzMs;
    }

    const startMs  = toUtcMs(config.workingHours.start);
    const endMs    = toUtcMs(config.workingHours.end);
    const inc      = config.bookingIncrement * 60_000;
    const bufferMs = (config.bufferMinutes ?? 0) * 60_000;
    const count    = Math.floor((endMs - startMs) / inc);
    const isClosed = closedDates.value.includes(dateString);

    // Build busy intervals for this specific tenant only
    const busy = [
      ...appointments.value
        .filter(a => a.tenantId === config.id && a.status !== 'cancelled')
        .map(a => ({ s: new Date(a.startTimeUtc).getTime(), e: new Date(a.endTimeUtc).getTime() + bufferMs })),
      ...blockoutPeriods.value
        .filter(b => b.tenantId === config.id)
        .map(b => ({ s: new Date(b.startTimeUtc).getTime(), e: new Date(b.endTimeUtc).getTime() })),
    ];

    return Array.from({ length: count }, (_, i) => {
      const sMs = startMs + i * inc;
      const eMs = startMs + (i + 1) * inc;
      const label = new Date(sMs).toLocaleTimeString('en-US', {
        timeZone: config.timezone, hour: 'numeric', minute: '2-digit', hour12: config.clockFormat === '12h',
      });
      if (isClosed) return { startTimeUtc: new Date(sMs).toISOString(), endTimeUtc: new Date(eMs).toISOString(), localStartLabel: label, isAvailable: false, conflictReasons: ['Day closed'] } satisfies TimeSlot;
      const conflict = busy.some(b => sMs < b.e && b.s < eMs);
      return { startTimeUtc: new Date(sMs).toISOString(), endTimeUtc: new Date(eMs).toISOString(), localStartLabel: label, isAvailable: !conflict, conflictReasons: conflict ? ['Time not available'] : [] } satisfies TimeSlot;
    });
  }
  // -- Mutations --------------------------------------------------------------

  async function addAppointment(apt: Appointment): Promise<ValidationResult> {
    const result = validateSlot(apt.startTimeUtc, apt.endTimeUtc);
    if (result.isValid) {
      appointments.value.push(apt);
      save(appointments.value, blockoutPeriods.value);
    }
    return result;
  }

  async function updateAppointmentStatus(id: string, status: AppointmentStatus): Promise<void> {
    appointments.value = appointments.value.map(a => a.id === id ? { ...a, status } : a);
    save(appointments.value, blockoutPeriods.value);
  }

  async function removeAppointment(id: string): Promise<void> {
    appointments.value = appointments.value.filter(a => a.id !== id);
    save(appointments.value, blockoutPeriods.value);
  }

  async function addBlockoutPeriod(period: BlockoutPeriod): Promise<void> {
    blockoutPeriods.value.push(period);
    save(appointments.value, blockoutPeriods.value);
  }

  async function removeBlockoutPeriod(id: string): Promise<void> {
    blockoutPeriods.value = blockoutPeriods.value.filter(b => b.id !== id);
    save(appointments.value, blockoutPeriods.value);
  }

  return {
    appointments:    computed(() => appointments.value),
    blockoutPeriods: computed(() => blockoutPeriods.value),
    closedDates:     computed(() => closedDates.value),
    collisionMatrix,
    validateSlot,
    generateTimeSlotsForDate,
    generatePublicTimeSlotsForDate,
    addAppointment,
    removeAppointment,
    addBlockoutPeriod,
    removeBlockoutPeriod,
    addClosedDate,
    removeClosedDate,
    updateAppointmentStatus,
  };
});
