<script setup lang="ts">
import { ref, reactive, computed, onMounted } from 'vue';
import { useRouter } from 'vue-router';
import { useTenantStore } from '@/stores/tenantStore';
import { useAuthStore } from '@/stores/authStore';
import { useToast } from '@/composables/useToast';

const tenantStore = useTenantStore();
const authStore   = useAuthStore();
const toast       = useToast();
const router      = useRouter();

const saving   = ref(false);
const isDirty  = ref(false);

// All timezones we'll offer
const TZ_OPTIONS = [
  'America/New_York','America/Chicago','America/Denver','America/Los_Angeles',
  'America/Anchorage','America/Honolulu','Europe/London','Europe/Paris',
  'Europe/Berlin','Europe/Amsterdam','Europe/Madrid','Europe/Rome',
  'Europe/Stockholm','Europe/Warsaw','Europe/Athens','Asia/Dubai',
  'Asia/Kolkata','Asia/Bangkok','Asia/Singapore','Asia/Tokyo',
  'Asia/Seoul','Asia/Shanghai','Australia/Sydney','Australia/Melbourne',
  'Pacific/Auckland',
];

const INCREMENT_OPTIONS = [5, 10, 15, 20, 30, 45, 60, 90, 120];

// Local copy of tenant config — edited freely, saved on submit
const t = tenantStore.activeTenant;
const form = reactive({
  name:              t.name,
  timezone:          t.timezone,
  workingHoursStart: t.workingHours.start,
  workingHoursEnd:   t.workingHours.end,
  bookingIncrement:  t.bookingIncrement,
  bufferMinutes:     t.bufferMinutes ?? 0,
  clockFormat:       t.clockFormat as '12h' | '24h',
  serviceTypes:      [...(t.serviceTypes ?? [])],
  stripeEnabled:     (t as any).stripeEnabled ?? false,
  stripePrice:       ((t as any).stripePrice ?? 0) / 100, // store in dollars for input
});

// New service type input
const newService = ref('');

function addService() {
  const val = newService.value.trim();
  if (val && !form.serviceTypes.includes(val)) {
    form.serviceTypes.push(val);
    isDirty.value = true;
  }
  newService.value = '';
}

function removeService(i: number) {
  form.serviceTypes.splice(i, 1);
  isDirty.value = true;
}

function markDirty() { isDirty.value = true; }

async function save() {
  if (form.serviceTypes.length === 0) {
    toast.error('Add at least one service type.');
    return;
  }
  saving.value = true;
  await new Promise<void>(r => setTimeout(r, 300));
  tenantStore.updateTenant(tenantStore.activeTenantId, {
    name:             form.name,
    timezone:         form.timezone,
    workingHours:     { start: form.workingHoursStart, end: form.workingHoursEnd },
    bookingIncrement: form.bookingIncrement,
    bufferMinutes:    form.bufferMinutes,
    clockFormat:      form.clockFormat,
    serviceTypes:     [...form.serviceTypes],
  });
  isDirty.value = false;
  saving.value  = false;
  toast.success('Settings saved.');
}
</script>

<template>
  <div class="settings-shell">

    <!-- Header -->
    <div class="settings-header">
      <button class="back-btn" @click="router.push('/')">
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M19 12H5M12 5l-7 7 7 7"/></svg>
        Dashboard
      </button>
      <h1 class="settings-title">Workspace Settings</h1>
      <button class="save-btn" :disabled="saving || !isDirty" @click="save">
        <svg v-if="saving" class="spin-icon" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M21 12a9 9 0 1 1-6.219-8.56"/></svg>
        <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
        {{ saving ? 'Saving…' : 'Save changes' }}
      </button>
    </div>


    <div class="settings-body">

      <!-- Business Info -->
      <section class="card">
        <h2 class="card-title">Business Info</h2>
        <div class="field">
          <label class="label">Business Name</label>
          <input class="input" v-model="form.name" @input="markDirty" placeholder="e.g. Apex Athletics" />
        </div>
      </section>

      <!-- Schedule -->
      <section class="card">
        <h2 class="card-title">Schedule</h2>

        <div class="field">
          <label class="label">Timezone</label>
          <select class="input" v-model="form.timezone" @change="markDirty">
            <option v-for="tz in TZ_OPTIONS" :key="tz" :value="tz">{{ tz }}</option>
          </select>
        </div>

        <div class="field-row">
          <div class="field">
            <label class="label">Opening Time</label>
            <input class="input" type="time" v-model="form.workingHoursStart" @change="markDirty" />
          </div>
          <div class="field">
            <label class="label">Closing Time</label>
            <input class="input" type="time" v-model="form.workingHoursEnd" @change="markDirty" />
          </div>
        </div>

        <div class="field-row">
          <div class="field">
            <label class="label">Slot Duration</label>
            <select class="input" v-model.number="form.bookingIncrement" @change="markDirty">
              <option v-for="m in INCREMENT_OPTIONS" :key="m" :value="m">{{ m }} min</option>
            </select>
          </div>
          <div class="field">
            <label class="label">Buffer Between Bookings</label>
            <select class="input" v-model.number="form.bufferMinutes" @change="markDirty">
              <option v-for="m in [0,5,10,15,20,30]" :key="m" :value="m">{{ m === 0 ? 'None' : m + ' min' }}</option>
            </select>
          </div>
          <div class="field">
            <label class="label">Clock Format</label>
            <div class="seg-row">
              <button
                class="seg-opt"
                :class="{ active: form.clockFormat === '12h' }"
                @click="form.clockFormat = '12h'; markDirty()"
              >12-hour</button>
              <button
                class="seg-opt"
                :class="{ active: form.clockFormat === '24h' }"
                @click="form.clockFormat = '24h'; markDirty()"
              >24-hour</button>
            </div>
          </div>
        </div>
      </section>

      <!-- Services -->
      <section class="card">
        <h2 class="card-title">Service Types</h2>
        <p class="card-sub">These appear in the booking dropdown for both admins and clients.</p>

        <div class="service-chips">
          <span
            v-for="(svc, i) in form.serviceTypes"
            :key="svc"
            class="svc-chip"
          >
            {{ svc }}
            <button class="svc-del" @click="removeService(i)" aria-label="Remove">
              <svg width="9" height="9" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </span>
        </div>

        <div class="add-service-row">
          <input
            class="input input--inline"
            v-model="newService"
            placeholder="Add a service…"
            @keydown.enter.prevent="addService"
          />
          <button class="add-btn" @click="addService">Add</button>
        </div>
      </section>

      <!-- Payments -->
      <section class="card">
        <h2 class="card-title">Payments</h2>

        <label class="toggle-row">
          <div class="toggle-info">
            <span class="toggle-label">Require payment at booking</span>
            <span class="toggle-sub">Clients pay via Stripe before the booking is confirmed.</span>
          </div>
          <button
            class="toggle-btn"
            :class="{ 'toggle-btn--on': form.stripeEnabled }"
            role="switch"
            :aria-checked="form.stripeEnabled"
            @click="form.stripeEnabled = !form.stripeEnabled; markDirty()"
          >
            <span class="toggle-knob" />
          </button>
        </label>

        <Transition name="slide-down">
          <div v-if="form.stripeEnabled" class="field" style="margin-top:16px">
            <label class="label">Booking Fee (USD)</label>
            <div class="price-input-wrap">
              <span class="price-prefix">$</span>
              <input
                class="input input--price"
                type="number"
                min="0"
                step="0.01"
                v-model.number="form.stripePrice"
                @input="markDirty"
                placeholder="0.00"
              />
            </div>
            <p class="field-hint">Set to 0 for free. Make sure your Stripe keys are configured in <code>backend/.env</code>.</p>
          </div>
        </Transition>
      </section>

    </div>
  </div>
</template>

<style scoped>
.settings-shell {
  min-height: 100vh; min-height: 100dvh; background: #1a1814;
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
  display: flex; flex-direction: column;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}

/* Header */
.settings-header {
  display: flex; align-items: center; gap: 14px; flex-wrap: wrap;
  padding: 16px 28px; background: rgba(26,24,20,0.95);
  backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(196,169,110,0.1);
  position: sticky; top: 0; z-index: 10;
  padding-top: max(16px, calc(env(safe-area-inset-top, 0px) + 16px));
  padding-left: max(28px, calc(env(safe-area-inset-left, 0px) + 16px));
  padding-right: max(28px, calc(env(safe-area-inset-right, 0px) + 16px));
}
.back-btn {
  display: flex; align-items: center; gap: 6px;
  padding: 7px 12px; border-radius: 8px;
  border: 1px solid rgba(196,169,110,0.18); background: rgba(196,169,110,0.06);
  color: #c4a96e; font-size: 0.8rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s; flex-shrink: 0;
}
.back-btn:hover { background: rgba(196,169,110,0.12); }
.settings-title { flex: 1; font-size: 1.05rem; font-weight: 700; color: #e8ddd0; margin: 0; letter-spacing: -0.02em; }
.save-btn {
  display: flex; align-items: center; gap: 7px;
  padding: 8px 18px; border-radius: 8px; border: none;
  background: linear-gradient(135deg, #df6b4f, #b85438); color: #faf5ef;
  font-size: 0.82rem; font-weight: 700; cursor: pointer;
  font-family: inherit; transition: all 0.15s;
  box-shadow: 0 2px 14px rgba(223,107,79,0.3);
}
.save-btn:hover:not(:disabled) { opacity: 0.9; }
.save-btn:disabled { opacity: 0.35; cursor: not-allowed; box-shadow: none; }


/* Body */
.settings-body {
  padding: 24px 28px; display: flex; flex-direction: column; gap: 18px;
  max-width: 700px; width: 100%; margin: 0 auto;
  padding-left: max(28px, calc(env(safe-area-inset-left, 0px) + 16px));
  padding-right: max(28px, calc(env(safe-area-inset-right, 0px) + 16px));
}
@media (max-width: 600px) {
  .settings-header { padding: 12px 16px; padding-top: max(12px, calc(env(safe-area-inset-top, 0px) + 12px)); }
  .settings-body   { padding: 16px; gap: 14px; }
}
@media (max-width: 400px) {
  .settings-body { padding: 12px; gap: 12px; }
  .card { padding: 16px; }
  .card-title { font-size: 0.84rem; }
}

/* Card */
.card {
  background: #231f1b; border-radius: 12px;
  border: 1px solid rgba(196,169,110,0.1);
  padding: 20px 22px;
  box-shadow: 0 1px 4px rgba(0,0,0,0.2);
}
.card-title { font-size: 0.88rem; font-weight: 700; color: #e8ddd0; margin: 0 0 14px; letter-spacing: -0.01em; }
.card-sub   { font-size: 0.76rem; color: rgba(232,221,208,0.4); margin: -8px 0 14px; }

/* Fields */
.field { display: flex; flex-direction: column; gap: 6px; }
.field-row { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; margin-top: 14px; }
@media (max-width: 500px) { .field-row { grid-template-columns: 1fr; } }
.label { font-size: 0.73rem; font-weight: 600; color: rgba(232,221,208,0.4); letter-spacing: 0.03em; }
.field + .field { margin-top: 14px; }

.input {
  width: 100%; padding: 9px 12px; border-radius: 8px;
  border: 1px solid rgba(196,169,110,0.14); background: #111009;
  color: #e8ddd0; font-size: 0.84rem; font-family: inherit;
  outline: none; transition: border-color 0.15s; box-sizing: border-box;
}
.input::placeholder { color: rgba(232,221,208,0.2); }
.input:focus { border-color: rgba(223,107,79,0.4); box-shadow: 0 0 0 3px rgba(223,107,79,0.08); }

/* Segmented clock format */
.seg-row { display: flex; gap: 4px; }
.seg-opt {
  flex: 1; padding: 9px 8px; border-radius: 7px;
  border: 1px solid rgba(196,169,110,0.14); background: #111009;
  color: rgba(232,221,208,0.4); font-size: 0.82rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.seg-opt.active {
  background: linear-gradient(135deg, #df6b4f, #b85438); border-color: transparent; color: #faf5ef;
  box-shadow: 0 2px 10px rgba(223,107,79,0.3);
}

/* Service chips */
.service-chips {
  display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 12px;
  min-height: 32px;
}
.svc-chip {
  display: flex; align-items: center; gap: 6px;
  padding: 5px 10px; border-radius: 999px;
  background: rgba(196,169,110,0.08); border: 1px solid rgba(196,169,110,0.18);
  color: #c4a96e; font-size: 0.76rem; font-weight: 600;
}
.svc-del {
  display: flex; align-items: center; justify-content: center;
  width: 16px; height: 16px; border-radius: 50%;
  border: none; background: rgba(196,169,110,0.12); color: #c4a96e;
  cursor: pointer; padding: 0; transition: all 0.12s; flex-shrink: 0;
}
.svc-del:hover { background: rgba(223,107,79,0.2); color: #e8906e; }

.add-service-row { display: flex; gap: 8px; }
.input--inline { flex: 1; }
.add-btn {
  padding: 9px 16px; border-radius: 8px;
  background: rgba(196,169,110,0.08); color: #c4a96e;
  font-size: 0.82rem; font-weight: 700; cursor: pointer; font-family: inherit;
  border: 1px solid rgba(196,169,110,0.2); transition: all 0.15s; white-space: nowrap;
}
.add-btn:hover { background: rgba(196,169,110,0.14); }

/* Toggle */
.toggle-row {
  display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; cursor: pointer;
}
.toggle-info { flex: 1; }
.toggle-label { display: block; font-size: 0.84rem; font-weight: 600; color: #e8ddd0; }
.toggle-sub   { display: block; font-size: 0.74rem; color: rgba(232,221,208,0.38); margin-top: 3px; }
.toggle-btn {
  width: 44px; height: 24px; border-radius: 999px; border: none;
  background: rgba(232,221,208,0.1); cursor: pointer; position: relative;
  transition: background 0.2s; flex-shrink: 0; margin-top: 2px;
}
.toggle-btn--on { background: #df6b4f; }
.toggle-knob {
  position: absolute; top: 3px; left: 3px;
  width: 18px; height: 18px; border-radius: 50%; background: white;
  box-shadow: 0 1px 4px rgba(0,0,0,0.4);
  transition: transform 0.2s;
}
.toggle-btn--on .toggle-knob { transform: translateX(20px); }

/* Price input */
.price-input-wrap { display: flex; align-items: center; }
.price-prefix {
  padding: 9px 10px 9px 12px; background: rgba(196,169,110,0.06);
  border: 1px solid rgba(196,169,110,0.14); border-right: none;
  border-radius: 8px 0 0 8px; font-size: 0.84rem; color: rgba(232,221,208,0.35); font-weight: 600;
}
.input--price { border-radius: 0 8px 8px 0; }
.field-hint { font-size: 0.7rem; color: rgba(232,221,208,0.28); margin: 6px 0 0; }
.field-hint code { background: rgba(196,169,110,0.08); padding: 1px 5px; border-radius: 4px; color: #c4a96e; }

/* Spin icon */
.spin-icon { animation: spin 0.8s linear infinite; }
@keyframes spin { to { transform: rotate(360deg); } }

/* Slide-down transition */
.slide-down-enter-active, .slide-down-leave-active { transition: all 0.2s ease; overflow: hidden; }
.slide-down-enter-from, .slide-down-leave-to { opacity: 0; transform: translateY(-6px); max-height: 0; }
.slide-down-enter-to, .slide-down-leave-from { opacity: 1; transform: translateY(0); max-height: 200px; }
</style>
