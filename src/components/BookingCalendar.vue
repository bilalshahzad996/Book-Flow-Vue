<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useTenantStore }    from '@/stores/tenantStore';
import { useBookingStore }   from '@/stores/bookingStore';
import { useTimezone }       from '@/composables/useTimezone';
import { useBreakpoint }     from '@/composables/useBreakpoint';
import type { Appointment, TimeSlot, ViewMode } from '@/types/booking';

// ── Props & Emits ─────────────────────────────────────────────────────────────

interface Props {
  viewMode?:    ViewMode;
  anchorDate?:  string;
  searchQuery?: string;
}

const props = withDefaults(defineProps<Props>(), {
  viewMode:    'week',
  anchorDate:  undefined,
  searchQuery: '',
});

const emit = defineEmits<{
  slotClick:         [payload: { startTimeUtc: string; endTimeUtc: string; dateKey: string }];
  cancelAppointment: [id: string];
  appointmentClick:  [apt: Appointment];
  closeDayClick:     [dateKey: string];
}>();

// ── Stores & utils ────────────────────────────────────────────────────────────

const tenantStore = useTenantStore();
const bookingStore = useBookingStore();
const tz          = useTimezone();
const { isMobile, isTablet } = useBreakpoint();

// ── Grid constants ────────────────────────────────────────────────────────────

const HEADER_HEIGHT_PX   = 72;
const SLOT_BASE_PX       = 44;
const BASE_INCREMENT_MIN = 15;

// ── Anchor date ───────────────────────────────────────────────────────────────

const internalAnchor = ref<string>(props.anchorDate ?? tz.getTenantTodayString());

watch(() => props.anchorDate, (v) => { if (v) internalAnchor.value = v; });
watch(() => tenantStore.activeTenant.id, () => {
  if (!props.anchorDate) internalAnchor.value = tz.getTenantTodayString();
});

// ── Effective view mode — collapse to day on mobile ──────────────────────────

const effectiveViewMode = computed<ViewMode>(() =>
  isMobile.value ? 'day' : props.viewMode,
);

// ── Date columns ──────────────────────────────────────────────────────────────

const visibleDates = computed<string[]>(() => {
  if (effectiveViewMode.value === 'day') return [internalAnchor.value];

  // Tablet: show 3 days (today + next 2)
  if (isTablet.value) {
    const anchor = new Date(`${internalAnchor.value}T12:00:00Z`);
    return Array.from({ length: 3 }, (_, i) => {
      const d = new Date(anchor);
      d.setUTCDate(anchor.getUTCDate() + i);
      return d.toISOString().slice(0, 10);
    });
  }

  // Desktop: full ISO week Mon–Sun
  const anchor = new Date(`${internalAnchor.value}T12:00:00Z`);
  const dow    = anchor.getUTCDay();
  const monday = new Date(anchor);
  monday.setUTCDate(anchor.getUTCDate() - ((dow + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(monday);
    d.setUTCDate(monday.getUTCDate() + i);
    return d.toISOString().slice(0, 10);
  });
});

// ── Slot matrix ───────────────────────────────────────────────────────────────

const slotMatrix = computed<TimeSlot[][]>(() => {
  if (!visibleDates.value.length) return [];
  const cols = visibleDates.value.map((d) => bookingStore.generateTimeSlotsForDate(d));
  const rowCount = cols[0]?.length ?? 0;
  return Array.from({ length: rowCount }, (_, r) =>
    // eslint-disable-next-line @typescript-eslint/no-non-null-assertion
    cols.map((col) => col[r]!),
  );
});

// ── Cell height — slightly larger on mobile for touch targets ─────────────────

const cellHeightPx = computed<number>(() => {
  const base = isMobile.value ? 48 : SLOT_BASE_PX;
  return (tenantStore.activeTenant.bookingIncrement / BASE_INCREMENT_MIN) * base;
});

// ── Grid dimensions ───────────────────────────────────────────────────────────

/** Time-label column width adapts to smaller screens. */
const labelColPx = computed(() => (isMobile.value ? 52 : 64));

/**
 * Minimum column width per day.
 * On mobile/tablet we set a px floor so the grid overflows and scrolls
 * horizontally — much better UX than squashing 7 columns into 320px.
 */
const dayColTemplate = computed(() => {
  if (isMobile.value)  return 'minmax(0, 1fr)'; // single column, fill width
  if (isTablet.value)  return 'minmax(100px, 1fr)'; // 3 cols with scroll safety
  return 'minmax(80px, 1fr)'; // desktop 7 cols
});

const sharedGridTemplate = computed(() => ({
  gridTemplateColumns: `${labelColPx.value}px repeat(${visibleDates.value.length}, ${dayColTemplate.value})`,
  gridTemplateRows:    `${HEADER_HEIGHT_PX}px repeat(${slotMatrix.value.length}, ${cellHeightPx.value}px)`,
}));

const slotGridStyle = computed(() => ({ display: 'grid', ...sharedGridTemplate.value }));
const overlayStyle  = computed(() => ({
  position:      'absolute' as const,
  inset:         '0',
  display:       'grid',
  pointerEvents: 'none' as const,
  zIndex:        '5',
  ...sharedGridTemplate.value,
}));

// ── Appointment overlay blocks ────────────────────────────────────────────────

interface OverlayBlock {
  id: string; colIdx: number; rowStart: number; spanRows: number;
  label: string; sub: string; kind: 'appointment' | 'blockout';
  raw: Appointment | null;
  status?: string;
}

const overlayBlocks = computed<OverlayBlock[]>(() => {
  const incMs  = tenantStore.activeTenant.bookingIncrement * 60_000;
  const tz_id  = tenantStore.activeTenant.timezone;
  const blocks: OverlayBlock[] = [];

  for (let colIdx = 0; colIdx < visibleDates.value.length; colIdx++) {
    const dateKey = visibleDates.value[colIdx]!;
    const { startMs: workStartMs } = tz.getWorkingHourBoundsMs(dateKey);
    const localDate = (utc: string) =>
      new Intl.DateTimeFormat('en-CA', { timeZone: tz_id }).format(new Date(utc));

    for (const apt of bookingStore.appointments) {
      if (apt.tenantId !== tenantStore.activeTenant.id) continue;
      if (localDate(apt.startTimeUtc) !== dateKey) continue;
      const startMs  = new Date(apt.startTimeUtc).getTime();
      const rowStart = Math.round((startMs - workStartMs) / incMs);
      const spanRows = Math.max(1, Math.round((new Date(apt.endTimeUtc).getTime() - startMs) / incMs));
      if (rowStart >= 0 && rowStart < slotMatrix.value.length)
        blocks.push({ id: apt.id, colIdx, rowStart, spanRows, label: apt.clientName, sub: apt.serviceType, kind: 'appointment', raw: apt, status: apt.status ?? 'confirmed' });
    }

    for (const blk of bookingStore.blockoutPeriods) {
      if (blk.tenantId !== tenantStore.activeTenant.id) continue;
      if (localDate(blk.startTimeUtc) !== dateKey) continue;
      const startMs  = new Date(blk.startTimeUtc).getTime();
      const rowStart = Math.round((startMs - workStartMs) / incMs);
      const spanRows = Math.max(1, Math.round((new Date(blk.endTimeUtc).getTime() - startMs) / incMs));
      if (rowStart >= 0 && rowStart < slotMatrix.value.length)
        blocks.push({ id: blk.id, colIdx, rowStart, spanRows, label: blk.label, sub: 'Blocked', kind: 'blockout', raw: null });
    }
  }
  return blocks;
});

// ── Today ─────────────────────────────────────────────────────────────────────

const todayDateKey = computed(() => tz.getTenantTodayString());

// ── Navigation ────────────────────────────────────────────────────────────────

function navigate(direction: -1 | 1): void {
  const anchor = new Date(`${internalAnchor.value}T12:00:00Z`);
  const delta = effectiveViewMode.value === 'day' ? 1
    : isTablet.value ? 3
    : 7;
  anchor.setUTCDate(anchor.getUTCDate() + direction * delta);
  internalAnchor.value = anchor.toISOString().slice(0, 10);
}

function goToToday() { internalAnchor.value = tz.getTenantTodayString(); }

// ── Interaction ───────────────────────────────────────────────────────────────

function handleSlotClick(slot: TimeSlot, dateKey: string) {
  if (!slot.isAvailable) return;
  emit('slotClick', { startTimeUtc: slot.startTimeUtc, endTimeUtc: slot.endTimeUtc, dateKey });
}

function handleCancelClick(block: OverlayBlock, e: MouseEvent) {
  e.stopPropagation();
  if (block.kind === 'appointment') emit('cancelAppointment', block.id);
}

function handleAptBodyClick(block: OverlayBlock, e: MouseEvent) {
  e.stopPropagation();
  if (block.kind === 'appointment' && block.raw) emit('appointmentClick', block.raw);
}

function isBlockDimmed(block: OverlayBlock): boolean {
  const q = props.searchQuery?.trim().toLowerCase();
  if (!q) return false;
  if (block.kind !== 'appointment') return false;
  return !block.label.toLowerCase().includes(q) && !block.sub.toLowerCase().includes(q);
}

function isDateClosed(dateKey: string): boolean {
  return bookingStore.closedDates.includes(dateKey);
}

// ── Header helpers ────────────────────────────────────────────────────────────

function getDayName(dateKey: string): string {
  return new Date(`${dateKey}T12:00:00Z`).toLocaleDateString('en-US', { weekday: isMobile.value ? 'narrow' : 'short' });
}
function getDayNum(dateKey: string): string {
  return new Date(`${dateKey}T12:00:00Z`).getUTCDate().toString();
}
function getMonthLabel(): string {
  const dates = visibleDates.value;
  if (!dates.length) return '';
  const first = new Date(`${dates[0]}T12:00:00Z`);
  const last  = new Date(`${dates[dates.length - 1]}T12:00:00Z`);
  if (isMobile.value) {
    return first.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
  }
  const fmt = (d: Date) => d.toLocaleDateString('en-US', { month: 'long', year: 'numeric' });
  return first.getUTCMonth() === last.getUTCMonth() ? fmt(first) : `${fmt(first)} – ${fmt(last)}`;
}

const todayBookingCount = computed(() => {
  const tz_id = tenantStore.activeTenant.timezone;
  return bookingStore.appointments.filter((a) => {
    if (a.tenantId !== tenantStore.activeTenant.id) return false;
    return new Intl.DateTimeFormat('en-CA', { timeZone: tz_id })
      .format(new Date(a.startTimeUtc)) === todayDateKey.value;
  }).length;
});
</script>

<template>
  <div class="cal-root">

    <!-- ── Nav bar ─────────────────────────────────────────────────────────── -->
    <div class="cal-nav">
      <div class="cal-nav-left">
        <button class="nav-arrow" @click="navigate(-1)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="15 18 9 12 15 6"/></svg>
        </button>
        <button class="nav-today" @click="goToToday">Today</button>
        <button class="nav-arrow" @click="navigate(1)">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="9 18 15 12 9 6"/></svg>
        </button>
        <span class="cal-month-label">{{ getMonthLabel() }}</span>
      </div>

      <div class="cal-nav-right">
        <span v-if="todayBookingCount > 0" class="meta-pill meta-pill--count">
          {{ todayBookingCount }} today
        </span>
        <span class="meta-pill meta-pill--inc">
          {{ tenantStore.activeTenant.bookingIncrement }}m
        </span>
      </div>
    </div>

    <!-- ── Scroll container ────────────────────────────────────────────────── -->
    <div class="cal-scroll">
      <div class="cal-grid-wrapper">

        <!-- Slot grid -->
        <div :style="slotGridStyle" class="cal-grid">

          <!-- Corner -->
          <div class="cal-corner sticky top-0 z-30" :style="{ height: `${HEADER_HEIGHT_PX}px` }" />

          <!-- Day headers -->
          <div
            v-for="dateKey in visibleDates"
            :key="`hdr-${dateKey}`"
            class="cal-day-header sticky top-0 z-20"
            :class="{ 'cal-day-header--today': dateKey === todayDateKey, 'cal-day-header--closed': isDateClosed(dateKey) }"
            :style="{ height: `${HEADER_HEIGHT_PX}px` }"
          >
            <span class="cal-day-name">{{ getDayName(dateKey) }}</span>
            <span class="cal-day-num" :class="{ 'cal-day-num--today': dateKey === todayDateKey }">
              {{ getDayNum(dateKey) }}
            </span>
            <button class="cal-close-day" :class="{ 'cal-close-day--active': isDateClosed(dateKey) }" :title="isDateClosed(dateKey) ? 'Reopen day' : 'Close day'" @click.stop="emit('closeDayClick', dateKey)">
              <svg v-if="isDateClosed(dateKey)" width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
              <svg v-else width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            </button>
          </div>

          <!-- Slot rows -->
          <template v-for="(rowSlots, rowIndex) in slotMatrix" :key="`row-${rowIndex}`">
            <div class="cal-time-label" :style="{ height: `${cellHeightPx}px` }">
              <span
                v-if="rowIndex % 2 === 0 || tenantStore.activeTenant.bookingIncrement >= 30"
                class="cal-time-text"
              >{{ rowSlots[0]?.localStartLabel ?? '' }}</span>
            </div>

            <div
              v-for="(slot, colIndex) in rowSlots"
              :key="`cell-${rowIndex}-${colIndex}`"
              class="cal-cell"
              :class="{
                'cal-cell--available': slot.isAvailable,
                'cal-cell--blocked':   !slot.isAvailable,
                'cal-cell--today-col': visibleDates[colIndex] === todayDateKey,
              }"
              :style="{ height: `${cellHeightPx}px` }"
              :aria-label="slot.isAvailable ? `Book at ${slot.localStartLabel}` : 'Unavailable'"
              :aria-disabled="!slot.isAvailable"
              role="button"
              :tabindex="slot.isAvailable ? 0 : -1"
              @click="visibleDates[colIndex] && handleSlotClick(slot, visibleDates[colIndex]!)"
              @keydown.enter.space.prevent="visibleDates[colIndex] && handleSlotClick(slot, visibleDates[colIndex]!)"
            >
              <span v-if="slot.isAvailable" class="cell-hint">
                <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M12 5v14M5 12h14"/></svg>
                Book
              </span>
            </div>
          </template>
        </div>

        <!-- Appointment overlay -->
        <div :style="overlayStyle">
          <div
            v-for="block in overlayBlocks"
            :key="`blk-${block.id}`"
            class="apt-block"
            :class="[`apt-block--${block.kind}`, `apt-block--status-${block.status ?? 'confirmed'}`, { 'apt-block--dimmed': isBlockDimmed(block) }]"
            @click="handleAptBodyClick(block, $event)"
            :style="{
              gridColumn: block.colIdx + 2,
              gridRow:    `${block.rowStart + 2} / span ${block.spanRows}`,
              pointerEvents: 'auto',
            }"
            :title="`${block.label} · ${block.sub}`"
          >
            <div class="apt-inner">
              <span class="apt-name">{{ block.label }}</span>
              <span class="apt-sub">{{ block.sub }}</span>
            </div>
            <button
              v-if="block.kind === 'appointment'"
              class="apt-cancel"
              title="Cancel booking"
              @click="handleCancelClick(block, $event)"
            >
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </div>

      </div>
    </div>

  </div>
</template>

<style scoped>
/* ── Root ───────────────────────────────────────────────────────── */
.cal-root {
  display: flex; flex-direction: column; height: 100%;
  background: #1a1814;
  user-select: none;
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}

/* ── Nav ────────────────────────────────────────────────────────── */
.cal-nav {
  display: flex; align-items: center; justify-content: space-between;
  padding: 10px 16px; flex-shrink: 0; gap: 8px;
  background: #1a1814;
}
@media (max-width: 767px) { .cal-nav { padding: 8px 12px; } }
@media (max-width: 360px) { .cal-nav { padding: 6px 8px; gap: 4px; } }

.cal-nav-left  { display: flex; align-items: center; gap: 4px; flex: 1; min-width: 0; overflow: hidden; }
.cal-nav-right { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
@media (max-width: 360px) { .meta-pill--inc { display: none; } }

.nav-arrow {
  width: 36px; height: 36px; min-width: 36px;
  display: flex; align-items: center; justify-content: center;
  border-radius: 8px; border: none; background: transparent;
  color: rgba(196,169,110,0.5); cursor: pointer; transition: all 0.15s;
  touch-action: manipulation;
}
.nav-arrow:hover { background: rgba(196,169,110,0.08); color: #c4a96e; }

.nav-today {
  height: 32px; padding: 0 12px; border-radius: 7px;
  border: 1px solid rgba(196,169,110,0.2); background: rgba(196,169,110,0.06);
  color: #c4a96e; font-size: 0.76rem; font-weight: 700;
  cursor: pointer; transition: all 0.15s; margin: 0 2px;
  font-family: 'Space Grotesk', sans-serif; white-space: nowrap;
}
.nav-today:hover { background: rgba(196,169,110,0.12); border-color: rgba(196,169,110,0.35); }

.cal-month-label {
  font-size: 0.88rem; font-weight: 700; color: #e8ddd0;
  padding-left: 6px; letter-spacing: -0.02em;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
  font-family: 'Space Grotesk', sans-serif;
}
@media (max-width: 480px) { .cal-month-label { font-size: 0.8rem; } }

.meta-pill {
  display: flex; align-items: center; gap: 5px;
  font-size: 0.68rem; font-weight: 700;
  border-radius: 999px; padding: 4px 10px; white-space: nowrap;
  font-family: 'Space Grotesk', sans-serif;
}
.meta-pill--count { background: rgba(223,107,79,0.1); color: #e8906e; border: 1px solid rgba(223,107,79,0.2); }
.meta-pill--inc   { background: rgba(196,169,110,0.07); color: rgba(196,169,110,0.7); border: 1px solid rgba(196,169,110,0.14); }

/* ── Scroll ─────────────────────────────────────────────────────── */
.cal-scroll {
  flex: 1; overflow: auto;
  scrollbar-width: thin; scrollbar-color: rgba(196,169,110,0.15) transparent;
  -webkit-overflow-scrolling: touch;
}
.cal-scroll::-webkit-scrollbar { width: 4px; height: 4px; }
.cal-scroll::-webkit-scrollbar-thumb { background: rgba(196,169,110,0.15); border-radius: 10px; }

/* ── Grid wrapper ───────────────────────────────────────────────── */
.cal-grid-wrapper { position: relative; }
.cal-grid { position: relative; }

/* ── Corner ─────────────────────────────────────────────────────── */
.cal-corner {
  background: #1a1814;
  border-bottom: 1px solid rgba(196,169,110,0.08);
  border-right: 1px solid rgba(196,169,110,0.06);
}

/* ── Day headers ────────────────────────────────────────────────── */
.cal-day-header {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 4px; padding: 8px 4px;
  background: #1a1814;
  border-bottom: 1px solid rgba(196,169,110,0.08);
  border-right: 1px solid rgba(196,169,110,0.04);
}
.cal-day-header--today { background: rgba(223,107,79,0.05); }

.cal-day-name {
  font-size: 0.6rem; font-weight: 700; letter-spacing: 0.1em;
  text-transform: uppercase; color: rgba(196,169,110,0.5);
  font-family: 'Space Grotesk', sans-serif;
}
.cal-day-num {
  font-size: 1.05rem; font-weight: 700; color: rgba(232,221,208,0.65); line-height: 1;
  width: 32px; height: 32px;
  display: flex; align-items: center; justify-content: center; border-radius: 50%;
  font-family: 'Space Grotesk', sans-serif;
}
.cal-day-num--today {
  background: linear-gradient(135deg, #df6b4f, #b85438);
  color: #faf5ef; box-shadow: 0 3px 14px rgba(223,107,79,0.4);
}

/* ── Time labels ────────────────────────────────────────────────── */
.cal-time-label {
  display: flex; align-items: flex-start; justify-content: flex-end;
  padding: 5px 6px 0 0; overflow: hidden;
  border-right: 1px solid rgba(196,169,110,0.07);
  border-bottom: 1px solid rgba(196,169,110,0.04);
  background: #1a1814;
}
.cal-time-text {
  font-size: 0.58rem; font-weight: 600; color: rgba(196,169,110,0.35);
  white-space: nowrap;
  font-family: 'SF Mono', 'Consolas', 'Courier New', monospace;
}

/* ── Slot cells ─────────────────────────────────────────────────── */
.cal-cell {
  position: relative; overflow: hidden;
  border-bottom: 1px solid rgba(196,169,110,0.04);
  border-right: 1px solid rgba(196,169,110,0.05);
  display: flex; align-items: center; justify-content: center;
  transition: background 0.1s;
  min-height: 44px;
  touch-action: manipulation;
  user-select: none;
}
.cal-cell--available { background: #1f1c17; cursor: pointer; }
.cal-cell--available:hover { background: rgba(223,107,79,0.07); }
.cal-cell--available:hover::before {
  content: ''; position: absolute; left: 0; top: 0; bottom: 0; width: 2px;
  background: linear-gradient(to bottom, #df6b4f, #b85438);
}
.cal-cell--blocked {
  cursor: default;
  background-image: repeating-linear-gradient(-45deg, transparent, transparent 6px, rgba(196,169,110,0.03) 6px, rgba(196,169,110,0.03) 12px);
  background-color: #171512;
}
.cal-cell--today-col.cal-cell--available { background: rgba(223,107,79,0.04); }
.cal-cell--today-col.cal-cell--available:hover { background: rgba(223,107,79,0.09); }
.cal-cell--today-col.cal-cell--blocked { background-color: rgba(20,17,14,0.8); }

.cell-hint {
  display: none; align-items: center; gap: 4px;
  font-size: 0.61rem; font-weight: 700; color: rgba(223,107,79,0.7);
  pointer-events: none; letter-spacing: 0.04em;
  font-family: 'Space Grotesk', sans-serif;
}
.cal-cell--available:hover .cell-hint { display: flex; }
@media (hover: none) { .cell-hint { display: none !important; } }

/* ── Appointment blocks ─────────────────────────────────────────── */
.apt-block {
  margin: 2px 3px; border-radius: 6px; overflow: hidden;
  display: flex; align-items: flex-start; justify-content: space-between;
  padding: 5px 8px; cursor: default;
  transition: filter 0.15s, transform 0.15s;
}
.apt-block:hover { filter: brightness(1.08); transform: scale(1.01); }
.apt-block--appointment {
  background: linear-gradient(135deg, #df6b4f 0%, #b85438 100%);
  box-shadow: 0 2px 12px rgba(223,107,79,0.3);
  border: 1px solid rgba(232,144,110,0.3);
  cursor: pointer;
}
.apt-block--blockout {
  background: linear-gradient(135deg, #5c4a38 0%, #3d3028 100%);
  box-shadow: 0 2px 8px rgba(0,0,0,0.25);
  border: 1px solid rgba(196,169,110,0.15);
}

.apt-inner { display: flex; flex-direction: column; gap: 1px; overflow: hidden; flex: 1; }
.apt-name {
  font-size: 0.68rem; font-weight: 700; color: #faf5ef;
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis; line-height: 1.3;
  font-family: 'Space Grotesk', sans-serif;
}
.apt-sub {
  font-size: 0.58rem; font-weight: 500; color: rgba(250,245,239,0.65);
  white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
}

.apt-cancel {
  width: 20px; height: 20px; flex-shrink: 0;
  border-radius: 50%; border: none;
  background: rgba(250,245,239,0.15); color: #faf5ef;
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity 0.15s, background 0.15s;
  margin-left: 4px; margin-top: 1px;
  touch-action: manipulation;
}
.apt-block:hover .apt-cancel { opacity: 1; }
.apt-cancel:hover { background: rgba(250,245,239,0.3); }
@media (hover: none) {
  .apt-cancel { opacity: 0.8; width: 24px; height: 24px; }
}

.apt-block--dimmed { opacity: 0.2; pointer-events: none; }
.apt-block--status-completed {
  background: linear-gradient(135deg, #5c4a38 0%, #3d3028 100%) !important;
  box-shadow: 0 2px 8px rgba(0,0,0,0.2) !important;
  border-color: rgba(196,169,110,0.15) !important;
  opacity: 0.75;
}
.apt-block--status-no-show {
  background: linear-gradient(135deg, #4a2828 0%, #301818 100%) !important;
  box-shadow: none !important;
  border-color: rgba(248,113,113,0.15) !important;
  opacity: 0.65;
}
.apt-block--status-cancelled {
  background: #1f1c17 !important;
  box-shadow: none !important;
  border: 1px dashed rgba(232,221,208,0.12) !important;
  opacity: 0.45;
}

.cal-day-header--closed {
  background: repeating-linear-gradient(-45deg, transparent, transparent 5px, rgba(196,169,110,0.04) 5px, rgba(196,169,110,0.04) 10px) !important;
  opacity: 0.6;
}
.cal-day-header--closed .cal-day-name,
.cal-day-header--closed .cal-day-num { opacity: 0.5; }

.cal-close-day {
  width: 20px; height: 20px; border-radius: 5px; border: 1px solid rgba(196,169,110,0.12);
  background: transparent; color: rgba(196,169,110,0.3); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  opacity: 0; transition: opacity 0.15s, background 0.15s, color 0.15s;
  margin-left: auto; flex-shrink: 0;
}
.cal-day-header:hover .cal-close-day { opacity: 1; }
.cal-close-day:hover { background: rgba(196,169,110,0.1); color: #c4a96e; }
.cal-close-day--active {
  opacity: 1; background: rgba(223,107,79,0.12);
  border-color: rgba(223,107,79,0.25); color: #df6b4f;
}
.cal-close-day--active:hover { background: rgba(223,107,79,0.2); }
</style>




