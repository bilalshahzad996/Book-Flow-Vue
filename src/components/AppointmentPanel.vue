<script setup lang="ts">
import { computed } from 'vue';
import { useTimezone } from '@/composables/useTimezone';
import { useBookingStore } from '@/stores/bookingStore';
import type { Appointment, AppointmentStatus } from '@/types/booking';

const props = defineProps<{ appointment: Appointment }>();
const emit  = defineEmits<{
  close:       [];
  cancel:      [id: string];
  reschedule:  [apt: Appointment];
}>();

const tz           = useTimezone();
const bookingStore = useBookingStore();

const dateLabel  = computed(() => tz.formatDateHeader(props.appointment.startTimeUtc.slice(0, 10)));
const startLabel = computed(() => tz.formatTime(props.appointment.startTimeUtc));
const endLabel   = computed(() => tz.formatTime(props.appointment.endTimeUtc));
const duration   = computed(() => {
  const mins = (new Date(props.appointment.endTimeUtc).getTime() - new Date(props.appointment.startTimeUtc).getTime()) / 60000;
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
});
const createdLabel = computed(() =>
  new Date(props.appointment.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
);

const SERVICE_PRICES: Record<string, number> = {
  'Performance Coaching': 85, 'Strength Training': 65, 'HIIT': 55,
  'Mobility & Recovery': 70, 'Sports Massage': 90, 'Team Training': 120,
  'Check-up': 95, 'Cleaning': 85, 'Filling': 150, 'Root Canal': 800, 'Whitening': 350, 'Consultation': 60,
};
const price = computed(() => SERVICE_PRICES[props.appointment.serviceType]);

const status = computed(() => props.appointment.status ?? 'confirmed');

const STATUS_META: Record<AppointmentStatus, { label: string; color: string; bg: string }> = {
  confirmed:  { label: 'Confirmed',  color: '#4ade80', bg: 'rgba(74,222,128,0.1)'  },
  completed:  { label: 'Completed',  color: '#c4a96e', bg: 'rgba(196,169,110,0.1)' },
  'no-show':  { label: 'No-show',    color: '#f87171', bg: 'rgba(248,113,113,0.1)' },
  cancelled:  { label: 'Cancelled',  color: 'rgba(232,221,208,0.3)', bg: 'rgba(232,221,208,0.05)' },
};

const statusMeta = computed(() => STATUS_META[status.value]);

async function setStatus(s: AppointmentStatus) {
  await bookingStore.updateAppointmentStatus(props.appointment.id, s);
}
</script>

<template>
  <Teleport to="body">
    <div class="panel-backdrop" @click.self="emit('close')" />
    <div class="panel" role="dialog" aria-modal="true">

      <div class="panel-header">
        <div class="panel-icon">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>
        </div>
        <div class="panel-header-text">
          <span class="panel-title">Appointment</span>
          <span class="panel-id">{{ appointment.id }}</span>
        </div>
        <button class="panel-close" @click="emit('close')">
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="panel-body">

        <div class="client-hero">
          <div class="client-avatar">{{ appointment.clientName.charAt(0).toUpperCase() }}</div>
          <div class="client-info">
            <div class="client-name">{{ appointment.clientName }}</div>
            <div class="client-svc">{{ appointment.serviceType }}</div>
          </div>
          <div v-if="price" class="client-price">${{ price }}</div>
        </div>

        <!-- Status badge + quick actions -->
        <div class="status-row">
          <div class="status-badge" :style="{ color: statusMeta.color, background: statusMeta.bg }">
            <span class="status-dot" :style="{ background: statusMeta.color }" />
            {{ statusMeta.label }}
          </div>
          <div class="status-actions">
            <button
              v-for="s in (['confirmed','completed','no-show'] as AppointmentStatus[])"
              :key="s"
              class="status-chip"
              :class="{ 'status-chip--active': status === s }"
              @click="setStatus(s)"
            >{{ s === 'no-show' ? 'No-show' : s.charAt(0).toUpperCase() + s.slice(1) }}</button>
          </div>
        </div>

        <div class="detail-grid">
          <div class="detail-row">
            <span class="detail-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg></span>
            <span class="detail-label">Date</span>
            <span class="detail-val">{{ dateLabel }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><polyline points="12 6 12 12 16 14"/></svg></span>
            <span class="detail-label">Time</span>
            <span class="detail-val mono">{{ startLabel }} – {{ endLabel }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M12 2v4M12 18v4M4.93 4.93l2.83 2.83M16.24 16.24l2.83 2.83M2 12h4M18 12h4"/></svg></span>
            <span class="detail-label">Duration</span>
            <span class="detail-val">{{ duration }}</span>
          </div>
          <div class="detail-row">
            <span class="detail-icon"><svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg></span>
            <span class="detail-label">Booked</span>
            <span class="detail-val">{{ createdLabel }}</span>
          </div>
        </div>

        <div v-if="appointment.notes" class="notes-block">
          <span class="notes-label">Notes</span>
          <p class="notes-text">{{ appointment.notes }}</p>
        </div>

      </div>

      <div class="panel-footer">
        <button class="btn-reschedule" @click="emit('reschedule', appointment); emit('close')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
          Reschedule
        </button>
        <button class="btn-cancel-apt" @click="emit('cancel', appointment.id); emit('close')">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M15 9l-6 6M9 9l6 6"/></svg>
          Cancel
        </button>
      </div>

    </div>
  </Teleport>
</template>

<style scoped>
.panel-backdrop {
  position: fixed; inset: 0; z-index: 200;
  background: rgba(6,5,4,0.5); backdrop-filter: blur(4px);
  animation: fadein 0.18s ease;
}
@keyframes fadein { from { opacity: 0; } }

.panel {
  position: fixed; top: 0; right: 0; bottom: 0; z-index: 201;
  width: min(360px, 100vw); background: #1a1814;
  border-left: 1px solid rgba(196,169,110,0.12);
  display: flex; flex-direction: column;
  box-shadow: -20px 0 60px rgba(0,0,0,0.5);
  animation: slideIn 0.26s cubic-bezier(0.32,0.72,0,1);
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}
@keyframes slideIn { from { transform: translateX(100%); } }

.panel-header {
  display: flex; align-items: center; gap: 10px;
  padding: 18px 20px 14px; border-bottom: 1px solid rgba(196,169,110,0.08); flex-shrink: 0;
}
.panel-icon {
  width: 32px; height: 32px; border-radius: 9px; flex-shrink: 0;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  display: flex; align-items: center; justify-content: center;
}
.panel-header-text { flex: 1; min-width: 0; }
.panel-title { display: block; font-size: 0.88rem; font-weight: 700; color: #e8ddd0; letter-spacing: -0.02em; }
.panel-id    { display: block; font-size: 0.6rem; color: rgba(196,169,110,0.3); font-family: 'SF Mono','Consolas',monospace; margin-top: 1px; }
.panel-close {
  width: 28px; height: 28px; border-radius: 7px; border: none;
  background: transparent; color: rgba(232,221,208,0.3); cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: all 0.15s;
}
.panel-close:hover { background: rgba(232,221,208,0.08); color: #e8ddd0; }

.panel-body { flex: 1; overflow-y: auto; padding: 20px; display: flex; flex-direction: column; gap: 14px; }

.client-hero {
  display: flex; align-items: center; gap: 14px;
  background: rgba(223,107,79,0.06); border: 1px solid rgba(223,107,79,0.12);
  border-radius: 12px; padding: 14px 16px;
}
.client-avatar {
  width: 42px; height: 42px; border-radius: 50%; flex-shrink: 0;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  display: flex; align-items: center; justify-content: center;
  font-size: 1.1rem; font-weight: 700; color: #faf5ef;
}
.client-info { flex: 1; min-width: 0; }
.client-name { font-size: 0.96rem; font-weight: 700; color: #e8ddd0; letter-spacing: -0.02em; }
.client-svc  { font-size: 0.74rem; color: rgba(232,221,208,0.45); margin-top: 2px; }
.client-price { margin-left: auto; font-size: 1rem; font-weight: 700; color: #c4a96e; letter-spacing: -0.02em; flex-shrink: 0; }

/* Status */
.status-row { display: flex; flex-direction: column; gap: 8px; }
.status-badge {
  display: inline-flex; align-items: center; gap: 6px;
  padding: 5px 10px; border-radius: 20px; font-size: 0.74rem; font-weight: 700;
  align-self: flex-start;
}
.status-dot { width: 6px; height: 6px; border-radius: 50%; flex-shrink: 0; }
.status-actions { display: flex; gap: 6px; flex-wrap: wrap; }
.status-chip {
  padding: 4px 10px; border-radius: 6px; font-size: 0.72rem; font-weight: 600;
  border: 1px solid rgba(196,169,110,0.15); background: transparent;
  color: rgba(232,221,208,0.35); cursor: pointer; font-family: inherit;
  transition: all 0.15s;
}
.status-chip:hover { background: rgba(196,169,110,0.08); color: #c4a96e; border-color: rgba(196,169,110,0.25); }
.status-chip--active { background: rgba(196,169,110,0.1); color: #c4a96e; border-color: rgba(196,169,110,0.3); }

.detail-grid {
  background: #231f1b; border: 1px solid rgba(196,169,110,0.08);
  border-radius: 10px; overflow: hidden; display: flex; flex-direction: column;
}
.detail-row {
  display: flex; align-items: center; gap: 10px;
  padding: 11px 14px; border-bottom: 1px solid rgba(196,169,110,0.06);
}
.detail-row:last-child { border-bottom: none; }
.detail-icon  { color: rgba(196,169,110,0.4); flex-shrink: 0; display: flex; }
.detail-label { font-size: 0.74rem; color: rgba(232,221,208,0.35); width: 60px; flex-shrink: 0; }
.detail-val   { font-size: 0.82rem; font-weight: 600; color: #e8ddd0; }
.detail-val.mono { font-family: 'SF Mono','Consolas',monospace; }

.notes-block {
  background: #231f1b; border: 1px solid rgba(196,169,110,0.08);
  border-radius: 10px; padding: 12px 14px;
}
.notes-label { font-size: 0.66rem; font-weight: 700; letter-spacing: 0.1em; text-transform: uppercase; color: rgba(196,169,110,0.4); }
.notes-text  { font-size: 0.82rem; color: rgba(232,221,208,0.6); margin: 6px 0 0; line-height: 1.5; }

.panel-footer {
  padding: 14px 20px 20px; border-top: 1px solid rgba(196,169,110,0.08);
  flex-shrink: 0; display: flex; gap: 8px;
}
.btn-reschedule {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 7px;
  padding: 10px; border-radius: 9px;
  border: 1px solid rgba(196,169,110,0.2); background: rgba(196,169,110,0.06);
  color: #c4a96e; font-size: 0.82rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.btn-reschedule:hover { background: rgba(196,169,110,0.12); }
.btn-cancel-apt {
  flex: 1; display: flex; align-items: center; justify-content: center; gap: 7px;
  padding: 10px; border-radius: 9px;
  border: 1px solid rgba(239,68,68,0.2); background: rgba(239,68,68,0.06);
  color: rgba(252,165,165,0.8); font-size: 0.82rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.btn-cancel-apt:hover { background: rgba(239,68,68,0.12); color: #fca5a5; }
</style>
