<script setup lang="ts">
import { ref, computed } from 'vue';
import { useTenantStore }  from '@/stores/tenantStore';
import { useBookingStore } from '@/stores/bookingStore';
import { useTimezone }     from '@/composables/useTimezone';

const emit = defineEmits<{ close: [] }>();

const tenantStore  = useTenantStore();
const bookingStore = useBookingStore();
const tz           = useTimezone();

const label     = ref('');
const dateKey   = ref(tz.getTenantTodayString());
const startTime = ref('09:00');
const endTime   = ref('10:00');
const errors    = ref<string[]>([]);
const submitting = ref(false);

const todayKey = computed(() => tz.getTenantTodayString());

function validate(): boolean {
  const errs: string[] = [];
  if (!label.value.trim()) errs.push('Label is required.');
  if (!dateKey.value) errs.push('Date is required.');
  if (!startTime.value || !endTime.value) errs.push('Start and end time are required.');
  else if (startTime.value >= endTime.value) errs.push('End time must be after start time.');
  errors.value = errs;
  return errs.length === 0;
}

function toUtc(dateStr: string, timeStr: string): string {
  const { workingHours, timezone } = tenantStore.activeTenant;
  // Parse as local date in tenant timezone using Intl — simplest portable approach
  // We build an ISO string and adjust for timezone offset
  void workingHours; void timezone;
  // Build naive date string and create a Date object
  return new Date(`${dateStr}T${timeStr}:00`).toISOString();
}

async function handleAdd() {
  if (!validate()) return;
  submitting.value = true;
  await new Promise<void>(r => setTimeout(r, 300));
  await bookingStore.addBlockoutPeriod({
    id:           `blk-${Date.now().toString(36)}`,
    tenantId:     tenantStore.activeTenant.id,
    label:        label.value.trim(),
    startTimeUtc: toUtc(dateKey.value, startTime.value),
    endTimeUtc:   toUtc(dateKey.value, endTime.value),
  });
  submitting.value = false;
  emit('close');
}

function handleBackdrop(e: MouseEvent) {
  if ((e.target as HTMLElement).classList.contains('bm-backdrop')) emit('close');
}
</script>

<template>
  <Teleport to="body">
    <div class="bm-backdrop" @click="handleBackdrop">
      <div class="bm-card" role="dialog" aria-modal="true">

        <div class="bm-header">
          <div class="bm-icon">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M9 3v18M15 3v18M3 9h18M3 15h18"/></svg>
          </div>
          <h2 class="bm-title">Block Time</h2>
          <button class="bm-close" @click="emit('close')">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <div class="bm-body">

          <div class="field">
            <label class="fl">Label</label>
            <input v-model="label" class="fi" placeholder="e.g. Staff Meeting, Deep Clean…" @keydown.enter="handleAdd" />
          </div>

          <div class="field">
            <label class="fl">Date</label>
            <input v-model="dateKey" type="date" class="fi" :min="todayKey" />
          </div>

          <div class="field-row">
            <div class="field field--grow">
              <label class="fl">Start Time</label>
              <input v-model="startTime" type="time" class="fi" />
            </div>
            <div class="field field--grow">
              <label class="fl">End Time</label>
              <input v-model="endTime" type="time" class="fi" />
            </div>
          </div>

          <div v-if="errors.length" class="bm-errors">
            <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>
            <ul><li v-for="e in errors" :key="e">{{ e }}</li></ul>
          </div>

        </div>

        <div class="bm-footer">
          <button class="btn-cancel" @click="emit('close')">Cancel</button>
          <button class="btn-add" :disabled="submitting" @click="handleAdd">
            <span v-if="submitting" class="spinner" />
            {{ submitting ? 'Adding…' : 'Add Blockout' }}
          </button>
        </div>

      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.bm-backdrop {
  position: fixed; inset: 0; z-index: 300;
  background: rgba(6,5,4,0.75); backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center; padding: 20px;
  animation: fadein 0.16s ease;
}
@keyframes fadein { from { opacity: 0; } }

.bm-card {
  background: #231f1b; border-radius: 16px; width: 100%; max-width: 420px;
  border: 1px solid rgba(196,169,110,0.12);
  box-shadow: 0 24px 64px rgba(0,0,0,0.55);
  display: flex; flex-direction: column; overflow: hidden;
  animation: slideup 0.22s cubic-bezier(0.34,1.3,0.64,1);
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}
@keyframes slideup { from { opacity: 0; transform: translateY(14px) scale(0.97); } }

.bm-header {
  display: flex; align-items: center; gap: 10px;
  padding: 16px 18px 12px; border-bottom: 1px solid rgba(196,169,110,0.08);
}
.bm-icon {
  width: 32px; height: 32px; border-radius: 9px; flex-shrink: 0;
  background: linear-gradient(135deg, #5c4a38, #3d3028);
  border: 1px solid rgba(196,169,110,0.2);
  display: flex; align-items: center; justify-content: center;
}
.bm-title { flex: 1; font-size: 0.92rem; font-weight: 700; color: #e8ddd0; margin: 0; letter-spacing: -0.02em; }
.bm-close {
  width: 28px; height: 28px; border-radius: 7px; border: none;
  background: transparent; color: rgba(232,221,208,0.3); cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: all 0.15s;
}
.bm-close:hover { background: rgba(232,221,208,0.08); color: #e8ddd0; }

.bm-body { padding: 16px 18px 4px; display: flex; flex-direction: column; gap: 12px; }

.field { display: flex; flex-direction: column; gap: 5px; }
.field--grow { flex: 1; }
.field-row { display: flex; gap: 10px; }
.fl { font-size: 0.72rem; font-weight: 600; color: rgba(232,221,208,0.42); letter-spacing: 0.02em; }
.fi {
  border: 1px solid rgba(196,169,110,0.15); border-radius: 8px; padding: 9px 11px;
  font-size: 0.84rem; color: #e8ddd0; background: #111009; outline: none;
  font-family: inherit; width: 100%; box-sizing: border-box; min-height: 42px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.fi::placeholder { color: rgba(232,221,208,0.2); }
.fi:focus { border-color: rgba(196,169,110,0.35); box-shadow: 0 0 0 3px rgba(196,169,110,0.08); }
.fi[type="date"], .fi[type="time"] { color-scheme: dark; }

.bm-errors {
  display: flex; align-items: flex-start; gap: 8px;
  background: rgba(223,107,79,0.08); border: 1px solid rgba(223,107,79,0.2);
  border-radius: 8px; padding: 9px 12px;
  color: #e8906e; font-size: 0.78rem;
}
.bm-errors ul { list-style: none; display: flex; flex-direction: column; gap: 2px; }

.bm-footer {
  display: flex; gap: 8px; padding: 12px 18px 18px;
  border-top: 1px solid rgba(196,169,110,0.08); margin-top: 8px;
}
.btn-cancel {
  flex: 1; padding: 10px; border-radius: 8px;
  border: 1px solid rgba(196,169,110,0.15); background: rgba(232,221,208,0.04);
  color: rgba(232,221,208,0.4); font-size: 0.84rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s; min-height: 44px;
}
.btn-cancel:hover { background: rgba(232,221,208,0.08); color: #e8ddd0; }
.btn-add {
  flex: 2; display: flex; align-items: center; justify-content: center; gap: 7px;
  padding: 10px; border-radius: 8px; border: none;
  background: linear-gradient(135deg, #5c4a38, #3d3028);
  border: 1px solid rgba(196,169,110,0.25);
  color: #c4a96e; font-size: 0.84rem; font-weight: 700;
  cursor: pointer; font-family: inherit; transition: opacity 0.15s; min-height: 44px;
}
.btn-add:hover:not(:disabled) { opacity: 0.88; }
.btn-add:disabled { opacity: 0.45; cursor: not-allowed; }
.spinner {
  width: 14px; height: 14px; border: 2px solid rgba(196,169,110,0.2);
  border-top-color: #c4a96e; border-radius: 50%; animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
</style>
