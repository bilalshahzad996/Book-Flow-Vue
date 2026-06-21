<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useTenantStore }  from '@/stores/tenantStore';
import { useBookingStore } from '@/stores/bookingStore';
import { useTimezone }     from '@/composables/useTimezone';

interface Props { startTimeUtc: string; dateKey: string; }

interface ConfirmPayload {
  clientName: string; serviceType: string;
  startTimeUtc: string; endTimeUtc: string; notes: string;
}

const props = defineProps<Props>();
const emit  = defineEmits<{ confirm: [payload: ConfirmPayload]; close: [] }>();

const tenantStore  = useTenantStore();
const bookingStore = useBookingStore();
const tz           = useTimezone();

const clientName  = ref('');
const serviceType = ref(tenantStore.activeTenant.serviceTypes[0] ?? '');
const numSlots    = ref(1);
const notes       = ref('');
const errors      = ref<readonly string[]>([]);
const submitting  = ref(false);

watch(() => tenantStore.activeTenant.id, () => {
  serviceType.value = tenantStore.activeTenant.serviceTypes[0] ?? '';
});

const SERVICE_PRICES: Record<string, number> = {
  'Performance Coaching': 85, 'Strength Training': 65, 'HIIT': 55,
  'Mobility & Recovery':  70, 'Sports Massage':    90, 'Team Training': 120,
  'Check-up':             95, 'Cleaning':           85, 'Filling':      150,
  'Root Canal':          800, 'Whitening':         350, 'Consultation':  60,
};

const incrementMs   = computed(() => tenantStore.activeTenant.bookingIncrement * 60_000);
const endTimeUtc    = computed(() => new Date(new Date(props.startTimeUtc).getTime() + numSlots.value * incrementMs.value).toISOString());
const startLabel    = computed(() => tz.formatTime(props.startTimeUtc));
const endLabel      = computed(() => tz.formatTime(endTimeUtc.value));
const dateLabel     = computed(() => tz.formatDateHeader(props.dateKey));
const durationLabel = computed(() => {
  const mins = numSlots.value * tenantStore.activeTenant.bookingIncrement;
  if (mins < 60) return `${mins} min`;
  const h = Math.floor(mins / 60), m = mins % 60;
  return m ? `${h}h ${m}m` : `${h}h`;
});
const unitPrice    = computed(() => SERVICE_PRICES[serviceType.value] ?? 60);
const totalDisplay = computed(() => `$${(unitPrice.value * numSlots.value).toFixed(2)}`);

async function confirm() {
  const fe: string[] = [];
  if (!clientName.value.trim()) fe.push('Client name is required.');
  if (!serviceType.value)       fe.push('Please select a service.');
  if (fe.length) { errors.value = fe; return; }

  const result = bookingStore.validateSlot(props.startTimeUtc, endTimeUtc.value);
  if (!result.isValid) { errors.value = result.errors; return; }

  submitting.value = true;
  await new Promise<void>(r => setTimeout(r, 300));
  submitting.value = false;

  emit('confirm', {
    clientName:   clientName.value.trim(),
    serviceType:  serviceType.value,
    startTimeUtc: props.startTimeUtc,
    endTimeUtc:   endTimeUtc.value,
    notes:        notes.value.trim(),
  });
}

function handleBackdrop(e: MouseEvent) {
  if ((e.target as HTMLElement).classList.contains('modal-backdrop')) emit('close');
}
</script>

<template>
  <Teleport to="body">
    <div class="modal-backdrop" @click="handleBackdrop">
      <div class="modal-card" role="dialog" aria-modal="true" aria-labelledby="modal-title">

        <div class="modal-drag-handle" />

        <!-- Header -->
        <div class="modal-header">
          <div class="modal-header-icon">
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>
          </div>
          <h2 id="modal-title" class="modal-title">New Booking</h2>
          <button class="modal-close" aria-label="Close" @click="emit('close')">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>

        <!-- Time strip -->
        <div class="modal-time-strip">
          <div class="time-block">
            <span class="time-label">Date</span>
            <span class="time-value">{{ dateLabel }}</span>
          </div>
          <div class="time-divider" />
          <div class="time-block">
            <span class="time-label">Start</span>
            <span class="time-value">{{ startLabel }}</span>
          </div>
          <div class="time-divider" />
          <div class="time-block">
            <span class="time-label">End</span>
            <span class="time-value time-value--accent">{{ endLabel }}</span>
          </div>
          <div class="time-divider" />
          <div class="time-block">
            <span class="time-label">Duration</span>
            <span class="time-value time-value--pill">{{ durationLabel }}</span>
          </div>
        </div>

        <!-- Form -->
        <div class="modal-body">
          <div class="field-row">
            <div class="field field--grow">
              <label class="field-label" for="bm-client">Client Name <span class="req">*</span></label>
              <input id="bm-client" v-model="clientName" type="text" class="field-input" placeholder="e.g. Jane Smith" autocomplete="off" @keydown.enter="confirm" />
            </div>
            <div class="field field--grow">
              <label class="field-label" for="bm-service">Service <span class="req">*</span></label>
              <select id="bm-service" v-model="serviceType" class="field-input field-select">
                <option v-for="s in tenantStore.activeTenant.serviceTypes" :key="s" :value="s">{{ s }}</option>
              </select>
            </div>
          </div>

          <div class="field">
            <label class="field-label">Duration</label>
            <div class="duration-group">
              <button v-for="n in [1, 2, 3, 4]" :key="n" type="button" class="dur-btn" :class="{ 'dur-btn--active': numSlots === n }" @click="numSlots = n">
                {{ (n * tenantStore.activeTenant.bookingIncrement) >= 60 ? `${n * tenantStore.activeTenant.bookingIncrement / 60}h` : `${n * tenantStore.activeTenant.bookingIncrement}m` }}
              </button>
            </div>
          </div>

          <div class="field">
            <label class="field-label" for="bm-notes">Notes <span class="opt">(optional)</span></label>
            <textarea id="bm-notes" v-model="notes" class="field-input field-textarea" rows="2" placeholder="Allergies, preferences, special requests…" />
          </div>

          <!-- Price indicator — informational only -->
          <div class="price-row">
            <span class="price-label">Service fee</span>
            <span class="price-amount">{{ totalDisplay }}</span>
            <span class="price-note">collected directly from client</span>
          </div>

          <div v-if="errors.length" class="modal-errors" role="alert">
            <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>
            <ul class="errors-list"><li v-for="(e, i) in errors" :key="i">{{ e }}</li></ul>
          </div>
        </div>

        <div class="modal-footer">
          <button class="btn-cancel" @click="emit('close')">Cancel</button>
          <button class="btn-confirm" :disabled="submitting" @click="confirm">
            <span v-if="submitting" class="btn-spinner" />
            <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            {{ submitting ? 'Saving…' : 'Confirm Booking' }}
          </button>
        </div>

      </div>
    </div>
  </Teleport>
</template>

<style scoped>
.modal-backdrop {
  position: fixed; inset: 0; z-index: 1000;
  background: rgba(6,5,4,0.8); backdrop-filter: blur(8px);
  display: flex; align-items: center; justify-content: center;
  padding: 20px; animation: bFadeIn 0.18s ease;
}
@keyframes bFadeIn { from { opacity: 0; } }
@media (max-width: 639px) { .modal-backdrop { align-items: flex-end; padding: 0; } }

.modal-card {
  background: #231f1b; border-radius: 18px;
  width: 100%; max-width: 480px;
  box-shadow: 0 32px 80px rgba(0,0,0,0.6), 0 0 0 1px rgba(196,169,110,0.1);
  border: 1px solid rgba(196,169,110,0.1);
  display: flex; flex-direction: column; overflow: hidden;
  animation: cardSlideUp 0.24s cubic-bezier(0.34,1.3,0.64,1);
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}
@keyframes cardSlideUp { from { opacity: 0; transform: translateY(16px) scale(0.97); } }
@media (max-width: 639px) {
  .modal-card { border-radius: 20px 20px 0 0; max-width: 100%; max-height: 94dvh; overflow-y: auto; border-bottom: none; animation: sheetSlideUp 0.3s cubic-bezier(0.32,0.72,0,1); }
  @keyframes sheetSlideUp { from { transform: translateY(100%); } }
}

.modal-drag-handle {
  display: none; width: 36px; height: 4px;
  background: rgba(196,169,110,0.2); border-radius: 2px;
  margin: 10px auto 0; flex-shrink: 0;
}
@media (max-width: 639px) { .modal-drag-handle { display: block; } }

.modal-header {
  display: flex; align-items: center; gap: 10px;
  padding: 18px 20px 14px; border-bottom: 1px solid rgba(196,169,110,0.08); flex-shrink: 0;
}
.modal-header-icon {
  width: 34px; height: 34px; border-radius: 10px; flex-shrink: 0;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 0 0 1px rgba(223,107,79,0.3), 0 4px 14px rgba(223,107,79,0.3);
}
.modal-title { font-size: 0.96rem; font-weight: 700; color: #e8ddd0; flex: 1; letter-spacing: -0.02em; }
.modal-close {
  width: 30px; height: 30px; border-radius: 8px; border: none;
  background: transparent; color: rgba(232,221,208,0.3); cursor: pointer;
  display: flex; align-items: center; justify-content: center; transition: all 0.15s;
}
.modal-close:hover { background: rgba(232,221,208,0.08); color: #e8ddd0; }

.modal-time-strip {
  display: flex; align-items: center; background: #1a1814;
  border-bottom: 1px solid rgba(196,169,110,0.08);
  padding: 12px 16px; gap: 0; flex-shrink: 0;
  overflow-x: auto; scrollbar-width: none;
}
.modal-time-strip::-webkit-scrollbar { display: none; }
.time-block { flex: 1; min-width: 60px; display: flex; flex-direction: column; gap: 2px; align-items: center; }
.time-label { font-size: 0.58rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.1em; color: rgba(196,169,110,0.45); }
.time-value { font-size: 0.82rem; font-weight: 700; color: #e8ddd0; font-family: 'SF Mono', 'Consolas', monospace; }
.time-value--accent { color: #df6b4f; }
.time-value--pill {
  color: #c4a96e; background: rgba(196,169,110,0.1); border: 1px solid rgba(196,169,110,0.18);
  border-radius: 5px; padding: 2px 8px; font-size: 0.74rem; font-weight: 700;
  font-family: 'Space Grotesk', sans-serif;
}
.time-divider { width: 1px; height: 26px; background: rgba(196,169,110,0.12); flex-shrink: 0; }

.modal-body { padding: 18px 20px 4px; display: flex; flex-direction: column; gap: 14px; overflow-y: auto; }

.field-row { display: flex; gap: 12px; }
@media (max-width: 480px) { .field-row { flex-direction: column; gap: 14px; } }
.field { display: flex; flex-direction: column; gap: 5px; }
.field--grow { flex: 1; }
.field-label { font-size: 0.74rem; font-weight: 600; color: rgba(232,221,208,0.45); letter-spacing: 0.02em; }
.req { color: #df6b4f; }
.opt { font-weight: 400; color: rgba(232,221,208,0.25); font-size: 0.68rem; }

.field-input {
  border: 1px solid rgba(196,169,110,0.15); border-radius: 9px;
  padding: 10px 12px; font-size: 0.84rem; color: #e8ddd0;
  background: #111009; outline: none; font-family: inherit;
  width: 100%; box-sizing: border-box; min-height: 44px;
  transition: border-color 0.15s, box-shadow 0.15s;
}
.field-input::placeholder { color: rgba(232,221,208,0.2); }
.field-input:focus { border-color: rgba(223,107,79,0.5); box-shadow: 0 0 0 3px rgba(223,107,79,0.1); }
.field-select {
  appearance: none; cursor: pointer; background-color: #111009;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23c4a96e' stroke-width='2.5'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 12px center; padding-right: 36px;
}
.field-textarea { resize: vertical; min-height: 64px; }

.duration-group { display: flex; gap: 8px; }
.dur-btn {
  flex: 1; padding: 10px 6px; border-radius: 9px;
  border: 1px solid rgba(196,169,110,0.14); background: #111009;
  font-size: 0.78rem; font-weight: 700; color: rgba(232,221,208,0.4);
  cursor: pointer; transition: all 0.15s; font-family: inherit; min-height: 44px;
}
.dur-btn:hover { border-color: rgba(223,107,79,0.3); color: #e8906e; background: rgba(223,107,79,0.06); }
.dur-btn--active { border-color: rgba(223,107,79,0.4); background: linear-gradient(135deg, #df6b4f, #b85438); color: #faf5ef; box-shadow: 0 3px 12px rgba(223,107,79,0.3); }

.price-row {
  display: flex; align-items: center; gap: 8px;
  background: rgba(196,169,110,0.04); border: 1px solid rgba(196,169,110,0.09);
  border-radius: 9px; padding: 10px 14px;
}
.price-label  { font-size: 0.78rem; color: rgba(232,221,208,0.38); flex-shrink: 0; }
.price-amount { font-size: 0.96rem; font-weight: 700; color: #c4a96e; letter-spacing: -0.02em; flex-shrink: 0; }
.price-note   { font-size: 0.67rem; color: rgba(232,221,208,0.22); margin-left: auto; text-align: right; }

.modal-errors {
  display: flex; align-items: flex-start; gap: 8px;
  background: rgba(223,107,79,0.08); border: 1px solid rgba(223,107,79,0.2);
  border-radius: 9px; padding: 10px 12px; color: #e8906e; font-size: 0.78rem;
}
.errors-list { list-style: none; display: flex; flex-direction: column; gap: 2px; }

.modal-footer {
  display: flex; gap: 10px; padding: 14px 20px 20px;
  border-top: 1px solid rgba(196,169,110,0.08); margin-top: 8px; flex-shrink: 0;
}
@media (max-width: 639px) { .modal-footer { padding-bottom: max(20px, calc(env(safe-area-inset-bottom, 0px) + 12px)); } }

.btn-cancel {
  flex: 1; padding: 12px; border-radius: 9px;
  border: 1px solid rgba(196,169,110,0.15); background: rgba(232,221,208,0.04);
  color: rgba(232,221,208,0.45); font-size: 0.84rem; font-weight: 600;
  cursor: pointer; transition: all 0.15s; font-family: inherit; min-height: 48px;
}
.btn-cancel:hover { background: rgba(232,221,208,0.08); color: #e8ddd0; }

.btn-confirm {
  flex: 2; display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 12px; border-radius: 9px; border: none;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  color: #faf5ef; font-size: 0.84rem; font-weight: 700;
  cursor: pointer; transition: opacity 0.15s, box-shadow 0.15s;
  box-shadow: 0 4px 18px rgba(223,107,79,0.35); font-family: inherit;
  min-height: 48px; letter-spacing: -0.01em;
}
.btn-confirm:hover:not(:disabled) { opacity: 0.9; box-shadow: 0 6px 22px rgba(223,107,79,0.45); }
.btn-confirm:disabled { opacity: 0.5; cursor: not-allowed; }

.btn-spinner {
  width: 14px; height: 14px; border: 2px solid rgba(250,245,239,0.3);
  border-top-color: #faf5ef; border-radius: 50%; animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }
</style>
