<script setup lang="ts">
import { ref, computed, onMounted } from 'vue';
import { useRoute } from 'vue-router';
import { useTenantStore }  from '@/stores/tenantStore';
import { useBookingStore } from '@/stores/bookingStore';

interface TenantPublic {
  id: string; name: string; slug: string; timezone: string;
  workingHours: { start: string; end: string };
  bookingIncrement: number; clockFormat: string;
  serviceTypes: string[]; stripeEnabled: boolean; stripePrice?: number;
}
interface Slot { startTimeUtc: string; endTimeUtc: string; isAvailable: boolean; }

const route        = useRoute();
const tenantStore  = useTenantStore();
const bookingStore = useBookingStore();
const slug         = computed(() => route.params.slug as string);

// ── State machine ───────────────────────────────────────────────────────────
type Step = 'pick-date' | 'pick-slot' | 'fill-form' | 'payment-card' | 'payment' | 'confirmed';
const step = ref<Step>('pick-date');

const tenant  = ref<TenantPublic | null>(null);
const tenantError = ref('');
const slots   = ref<Slot[]>([]);
const slotsLoading = ref(false);

const selectedDate  = ref('');
const selectedSlot  = ref<Slot | null>(null);

const form = ref({
  clientName:  '',
  clientEmail: '',
  clientPhone: '',
  serviceType: '',
  notes:       '',
});
const formErrors = ref<string[]>([]);
const submitting = ref(false);
const bookingId  = ref('');

// -- Card payment -───────────────────────────────────────
const card = ref({ number: '', expiry: '', cvv: '', name: '' });
const cardErrors   = ref<string[]>([]);
const cardProcessing = ref(false);

function onCardNumberInput(e: Event) {
  const raw = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 16);
  card.value.number = raw.replace(/(.{4})/g, '$1 ').trim();
}
function onExpiryInput(e: Event) {
  const raw = (e.target as HTMLInputElement).value.replace(/\D/g, '').slice(0, 4);
  card.value.expiry = raw.length > 2 ? `${raw.slice(0, 2)}/${raw.slice(2)}` : raw;
}

function validateCard(): boolean {
  const errs: string[] = [];
  const digits = card.value.number.replace(/\s/g, '');
  if (digits.length < 13) errs.push('Enter a valid card number.');
  if (!/^\d{2}\/\d{2}$/.test(card.value.expiry)) errs.push('Enter expiry as MM/YY.');
  if (card.value.cvv.length < 3) errs.push('Enter a valid CVV.');
  if (!card.value.name.trim()) errs.push('Enter the name on card.');
  cardErrors.value = errs;
  return errs.length === 0;
}

async function handlePublicPay() {
  if (!validateCard()) return;
  cardProcessing.value = true;
  await new Promise<void>(r => setTimeout(r, 1800));
  await submitBooking();
  cardProcessing.value = false;
}

// ── .ics download ─────────────────────────────────────────────────────────────
function downloadIcs() {
  if (!selectedSlot.value || !tenant.value) return;
  const fmt = (iso: string) => iso.replace(/[-:]/g, '').replace(/\.\d{3}/, '');
  const ics = [
    'BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//BookFlow//EN',
    'BEGIN:VEVENT',
    `UID:${bookingId.value}@bookflow`,
    `DTSTAMP:${fmt(new Date().toISOString())}`,
    `DTSTART:${fmt(selectedSlot.value.startTimeUtc)}`,
    `DTEND:${fmt(selectedSlot.value.endTimeUtc)}`,
    `SUMMARY:${form.value.serviceType} at ${tenant.value.name}`,
    `DESCRIPTION:Booked via BookFlow`,
    `LOCATION:${tenant.value.name}`,
    'END:VEVENT', 'END:VCALENDAR',
  ].join('\r\n');
  const blob = new Blob([ics], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `booking-${bookingId.value}.ics`;
  a.click();
  URL.revokeObjectURL(a.href);
}

// ── Stripe ────────────────────────────────────────────────────────────────────
const stripeClientSecret = ref('');
declare const Stripe: ((key: string) => { elements: (opts: Record<string, unknown>) => { create: (type: string, opts: Record<string, unknown>) => { mount: (el: string | HTMLElement) => void; } }; confirmPayment: (opts: Record<string, unknown>) => Promise<{ error?: { message?: string } }> }) | undefined;
const stripePayError = ref('');
const paymentLoading = ref(false);

// ── Dates ─────────────────────────────────────────────────────────────────────

const today = new Date();
const todayStr = computed(() => today.toISOString().slice(0, 10));

function generateCalendarDays(): { dateStr: string; dayNum: number; dayName: string; isPast: boolean }[] {
  const days = [];
  for (let i = 0; i < 14; i++) {
    const d = new Date(today);
    d.setUTCDate(today.getUTCDate() + i);
    const dateStr = d.toISOString().slice(0, 10);
    days.push({
      dateStr,
      dayNum:  d.getUTCDate(),
      dayName: d.toLocaleDateString('en-US', { weekday: 'short' }),
      isPast:  false,
    });
  }
  return days;
}

const calendarDays = computed(() => generateCalendarDays());

async function selectDate(dateStr: string) {
  selectedDate.value = dateStr;
  selectedSlot.value = null;
  slotsLoading.value = true;
  step.value = 'pick-slot';
  try {
    if (!tenant.value) { slots.value = []; return; }
    slots.value = bookingStore.generatePublicTimeSlotsForDate(dateStr, tenant.value)
      .filter(s => s.isAvailable)
      .map(s => ({ startTimeUtc: s.startTimeUtc, endTimeUtc: s.endTimeUtc, isAvailable: true }));
  } catch { slots.value = []; }
  finally { slotsLoading.value = false; }
}

function formatTime(iso: string): string {
  if (!tenant.value) return iso;
  return new Date(iso).toLocaleTimeString('en-US', {
    timeZone: tenant.value.timezone,
    hour:     '2-digit', minute: '2-digit',
    hour12:   tenant.value.clockFormat === '12h',
  });
}

function formatDate(dateStr: string): string {
  return new Date(`${dateStr}T12:00:00Z`).toLocaleDateString('en-US', {
    weekday: 'long', month: 'long', day: 'numeric',
  });
}

function selectSlot(slot: Slot) {
  selectedSlot.value = slot;
  form.value.serviceType = tenant.value?.serviceTypes[0] ?? '';
  step.value = 'fill-form';
}

function validateForm(): boolean {
  const errors: string[] = [];
  if (!form.value.clientName.trim()) errors.push('Name is required.');
  if (!form.value.clientEmail.trim()) errors.push('Email is required.');
  else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.value.clientEmail)) errors.push('Enter a valid email.');
  if (!form.value.serviceType) errors.push('Select a service.');
  formErrors.value = errors;
  return errors.length === 0;
}

function goToPayment() {
  if (!validateForm()) return;
  step.value = 'payment-card';
}

async function submitBooking() {
  if (!selectedSlot.value) return;
  submitting.value = true;
  formErrors.value = [];
  try {
    const result = await bookingStore.addAppointment({
      id:           `pub-${Date.now().toString(36)}`,
      tenantId:     slug.value,
      clientName:   form.value.clientName,
      serviceType:  form.value.serviceType,
      startTimeUtc: selectedSlot.value.startTimeUtc,
      endTimeUtc:   selectedSlot.value.endTimeUtc,
      notes:        form.value.notes || undefined,
      createdAt:    new Date().toISOString(),
    });
    if (result.isValid) {
      bookingId.value = `book-${Date.now().toString(36)}`;
      step.value = 'confirmed';
    } else {
      formErrors.value = [...result.errors];
    }
  } catch (err: unknown) {
    formErrors.value = [err instanceof Error ? err.message : 'Network error'];
  } finally {
    submitting.value = false;
  }
}

async function handleStripePayment() {
  if (typeof Stripe === 'undefined') { stripePayError.value = 'Stripe not loaded.'; return; }
  paymentLoading.value = true;
  stripePayError.value = '';
  const stripeKey = import.meta.env.VITE_STRIPE_PUBLISHABLE_KEY as string | undefined;
  if (!stripeKey) { stripePayError.value = 'Stripe publishable key not set (VITE_STRIPE_PUBLISHABLE_KEY).'; paymentLoading.value = false; return; }

  const stripe   = Stripe(stripeKey);
  const elements = stripe.elements({ clientSecret: stripeClientSecret.value });
  const payment  = elements.create('payment', {});
  payment.mount('#stripe-payment-element');

  const { error } = await stripe.confirmPayment({ elements, confirmParams: { return_url: window.location.href } });
  if (error) { stripePayError.value = error.message ?? 'Payment failed.'; }
  else { step.value = 'confirmed'; }
  paymentLoading.value = false;
}

// ── Init ──────────────────────────────────────────────────────────────────────

onMounted(() => {
  const config = tenantStore.findTenantConfig(slug.value);
  if (config) {
    tenant.value = {
      id:               config.id,
      name:             config.name,
      slug:             config.id,
      timezone:         config.timezone,
      workingHours:     config.workingHours,
      bookingIncrement: config.bookingIncrement,
      clockFormat:      config.clockFormat,
      serviceTypes:     [...config.serviceTypes],
      stripeEnabled:    false,
    };
    document.title = `Book with ${config.name} · BookFlow`;
  } else {
    tenantError.value = `No booking page found for "${slug.value}". Check the link and try again.`;
  }
});
</script>

<template>
  <div class="pub-shell">
    <!-- BG -->
    <div class="pub-bg" />

    <!-- Error state -->
    <div v-if="tenantError" class="pub-error">
      <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" style="opacity:0.4;margin-bottom:12px"><circle cx="12" cy="12" r="10"/><path d="M12 8v4M12 16h.01"/></svg>
      <p>{{ tenantError }}</p>
    </div>

    <!-- Loading -->
    <div v-else-if="!tenant" class="pub-loading">
      <div class="loading-ring" />
      <span>Loading…</span>
    </div>

    <!-- Main content -->
    <template v-else>
      <!-- Header -->
      <header class="pub-header">
        <div class="pub-header-inner">
          <div class="pub-logo">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none">
              <rect x="3" y="4" width="18" height="17" rx="3" stroke="white" stroke-width="1.8"/>
              <path d="M3 9h18" stroke="white" stroke-width="1.8"/>
              <path d="M8 2v4M16 2v4" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
              <rect x="7" y="13" width="3" height="3" rx="0.5" fill="white" opacity="0.8"/>
              <rect x="11" y="13" width="3" height="3" rx="0.5" fill="white"/>
            </svg>
          </div>
          <div>
            <div class="pub-biz-name">{{ tenant.name }}</div>
            <div class="pub-biz-sub">Online booking · {{ tenant.timezone }}</div>
          </div>
        </div>
      </header>

      <!-- Progress steps -->
      <div class="steps-bar">
        <div v-for="(s, i) in ['Date','Time','Details','Payment','Confirm']" :key="s" class="step-item">
          <div class="step-dot" :class="{
            'step-dot--done':   i < ['pick-date','pick-slot','fill-form','payment-card','confirmed'].indexOf(step as string),
            'step-dot--active': i === ['pick-date','pick-slot','fill-form','payment-card','confirmed'].indexOf(step as string),
          }">
            <svg v-if="i < ['pick-date','pick-slot','fill-form','payment-card','confirmed'].indexOf(step as string)" width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round"><polyline points="20 6 9 17 4 12"/></svg>
            <span v-else>{{ i + 1 }}</span>
          </div>
          <span class="step-label">{{ s }}</span>
          <div v-if="i < 4" class="step-line" />
        </div>
      </div>

      <!-- Card -->
      <div class="pub-card">

        <!-- ── Step 1: Pick date ─────────────────────────────────────────── -->
        <template v-if="step === 'pick-date'">
          <h2 class="card-title">Choose a date</h2>
          <p class="card-sub">Select an available date for your appointment</p>
          <div class="date-grid">
            <button
              v-for="day in calendarDays"
              :key="day.dateStr"
              class="date-tile"
              :class="{ 'date-tile--selected': selectedDate === day.dateStr, 'date-tile--today': day.dateStr === todayStr }"
              @click="selectDate(day.dateStr)"
            >
              <span class="dt-name">{{ day.dayName }}</span>
              <span class="dt-num">{{ day.dayNum }}</span>
              <span v-if="day.dateStr === todayStr" class="dt-tag">Today</span>
            </button>
          </div>
        </template>

        <!-- ── Step 2: Pick slot ─────────────────────────────────────────── -->
        <template v-else-if="step === 'pick-slot'">
          <div class="step-back-row">
            <button class="back-btn" @click="step = 'pick-date'">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
              Back
            </button>
          </div>
          <h2 class="card-title">Choose a time</h2>
          <p class="card-sub">{{ formatDate(selectedDate) }}</p>

          <div v-if="slotsLoading" class="slots-loading">
            <div class="loading-ring loading-ring--sm" /> Finding available slots…
          </div>
          <div v-else-if="!slots.length" class="slots-empty">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linecap="round" style="opacity:0.25"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="M8 13h.01M12 13h.01M16 13h.01M8 17h.01M12 17h.01M16 17h.01"/></svg>
            <p>No available slots on this date.</p>
            <p style="font-size:0.75rem;opacity:0.6;margin-top:4px">The day may be fully booked or closed.</p>
            <button class="back-btn" style="margin-top:14px" @click="step = 'pick-date'">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
              Pick another date
            </button>
          </div>
          <div v-else class="slots-grid">
            <button
              v-for="slot in slots"
              :key="slot.startTimeUtc"
              class="slot-btn"
              @click="selectSlot(slot)"
            >
              {{ formatTime(slot.startTimeUtc) }}
            </button>
          </div>
        </template>

        <!-- ── Step 3: Fill form ─────────────────────────────────────────── -->
        <template v-else-if="step === 'fill-form'">
          <div class="step-back-row">
            <button class="back-btn" @click="step = 'pick-slot'">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
              Back
            </button>
          </div>
          <h2 class="card-title">Your details</h2>

          <!-- Summary pill -->
          <div class="booking-summary">
            <span class="bs-date">{{ formatDate(selectedDate) }}</span>
            <span class="bs-sep">·</span>
            <span class="bs-time">{{ formatTime(selectedSlot!.startTimeUtc) }} – {{ formatTime(selectedSlot!.endTimeUtc) }}</span>
          </div>

          <form class="pub-form" @submit.prevent="submitBooking">
            <div class="field-row">
              <div class="field field--grow">
                <label class="fl">Full name *</label>
                <input v-model="form.clientName" type="text" class="fi" placeholder="Jane Smith" required />
              </div>
              <div class="field field--grow">
                <label class="fl">Email *</label>
                <input v-model="form.clientEmail" type="email" class="fi" placeholder="jane@example.com" required />
              </div>
            </div>
            <div class="field-row">
              <div class="field field--grow">
                <label class="fl">Phone <span class="opt">(for SMS reminders)</span></label>
                <input v-model="form.clientPhone" type="tel" class="fi" placeholder="+1 555 000 0000" />
              </div>
              <div class="field field--grow">
                <label class="fl">Service *</label>
                <select v-model="form.serviceType" class="fi fi--select" required>
                  <option v-for="s in tenant.serviceTypes" :key="s" :value="s">{{ s }}</option>
                </select>
              </div>
            </div>
            <div class="field">
              <label class="fl">Notes <span class="opt">(optional)</span></label>
              <textarea v-model="form.notes" class="fi fi--textarea" rows="2" placeholder="Allergies, preferences, special requests…" />
            </div>

            <div v-if="formErrors.length" class="form-errors">
              <ul>
                <li v-for="e in formErrors" :key="e">{{ e }}</li>
              </ul>
            </div>

            <button type="button" class="btn-submit" :disabled="submitting" @click="goToPayment()">
              <span v-if="submitting" class="spinner" />
              {{ submitting ? 'Processing...' : 'Next: Payment' }}
            </button>
          </form>
        </template>

        <!-- ── Step 4: Card payment (demo) ──────────────────────────────────── -->
        <template v-else-if="step === 'payment-card'">
          <div class="step-back-row">
            <button class="back-btn" @click="step = 'fill-form'">
              <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><polyline points="15 18 9 12 15 6"/></svg>
              Back
            </button>
          </div>

          <!-- Processing overlay -->
          <div v-if="cardProcessing" class="pay-processing">
            <div class="processing-ring" />
            <span>Processing payment…</span>
          </div>

          <template v-else>
            <h2 class="card-title">Payment</h2>

            <!-- Order summary -->
            <div class="pay-summary">
              <div class="ps-row">
                <span>Service</span><strong>{{ form.serviceType }}</strong>
              </div>
              <div class="ps-row">
                <span>Date / Time</span>
                <strong>{{ formatTime(selectedSlot!.startTimeUtc) }}</strong>
              </div>
              <div class="ps-row ps-total">
                <span>Total due</span>
                <strong class="ps-price">${{ { 'Performance Coaching': '85.00', 'Strength Training': '65.00', 'HIIT': '55.00', 'Mobility & Recovery': '70.00', 'Sports Massage': '90.00', 'Team Training': '120.00', 'Check-up': '95.00', 'Cleaning': '85.00', 'Filling': '150.00', 'Root Canal': '800.00', 'Whitening': '350.00', 'Consultation': '60.00' }[form.serviceType] ?? '0.00' }}</strong>
              </div>
            </div>

            <div class="pay-form">
              <div class="field">
                <label class="fl">Card number</label>
                <input :value="card.number" class="fi fi--mono" placeholder="1234 5678 9012 3456" maxlength="19" inputmode="numeric" @input="onCardNumberInput" />
              </div>
              <div class="field-row">
                <div class="field field--grow">
                  <label class="fl">Expiry</label>
                  <input :value="card.expiry" class="fi fi--mono" placeholder="MM/YY" maxlength="5" inputmode="numeric" @input="onExpiryInput" />
                </div>
                <div class="field field--grow">
                  <label class="fl">CVV</label>
                  <input v-model="card.cvv" class="fi fi--mono" placeholder="123" maxlength="4" inputmode="numeric" />
                </div>
              </div>
              <div class="field">
                <label class="fl">Name on card</label>
                <input v-model="card.name" class="fi" placeholder="Jane Smith" />
              </div>

              <div v-if="cardErrors.length" class="form-errors">
                <ul><li v-for="e in cardErrors" :key="e">{{ e }}</li></ul>
              </div>

              <button class="btn-pay" @click="handlePublicPay">
                Pay ${{ { 'Performance Coaching': '85.00', 'Strength Training': '65.00', 'HIIT': '55.00', 'Mobility & Recovery': '70.00', 'Sports Massage': '90.00', 'Team Training': '120.00', 'Check-up': '95.00', 'Cleaning': '85.00', 'Filling': '150.00', 'Root Canal': '800.00', 'Whitening': '350.00', 'Consultation': '60.00' }[form.serviceType] ?? '0.00' }}
              </button>

              <p class="secure-note">
                <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
                Your card details are not stored
              </p>
            </div>
          </template>
        </template>

        <!-- ── Step 4: Payment ───────────────────────────────────────────── -->
        <template v-else-if="step === 'payment'">
          <h2 class="card-title">Complete payment</h2>
          <p class="card-sub">
            {{ tenant.name }} · ${{ ((tenant.stripePrice ?? 0) / 100).toFixed(2) }}
          </p>
          <div id="stripe-payment-element" class="stripe-element" />
          <div v-if="stripePayError" class="form-errors"><ul><li>{{ stripePayError }}</li></ul></div>
          <button class="btn-submit" :disabled="paymentLoading" @click="handleStripePayment">
            <span v-if="paymentLoading" class="spinner" />
            {{ paymentLoading ? 'Processing…' : 'Pay now' }}
          </button>
          <p class="stripe-note">
            <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
            Secured by Stripe — we never store your card details
          </p>
        </template>

        <!-- ── Step 5: Confirmed ─────────────────────────────────────────── -->
        <template v-else-if="step === 'confirmed'">
          <div class="confirmed-icon">
            <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="white" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
          </div>
          <h2 class="card-title" style="text-align:center">You're booked!</h2>
          <p class="card-sub" style="text-align:center">
            Your booking is confirmed for <strong>{{ form.clientName }}</strong>.
          </p>

          <div class="confirmed-details">
            <div class="cd-row"><span>Service</span><strong>{{ form.serviceType }}</strong></div>
            <div class="cd-row"><span>Date</span><strong>{{ formatDate(selectedDate) }}</strong></div>
            <div class="cd-row"><span>Time</span><strong>{{ formatTime(selectedSlot!.startTimeUtc) }} – {{ formatTime(selectedSlot!.endTimeUtc) }}</strong></div>
            <div class="cd-row"><span>Name</span><strong>{{ form.clientName }}</strong></div>
          </div>

          <div class="confirmed-actions">
            <button class="btn-ics" @click="downloadIcs">
              <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/><path d="M12 13v5M9.5 15.5l2.5 2.5 2.5-2.5"/></svg>
              Add to Calendar
            </button>
            <button class="btn-new" @click="step = 'pick-date'; selectedDate = ''; selectedSlot = null">
              Book another
            </button>
          </div>
        </template>

      </div>

      <!-- Footer -->
      <p class="pub-footer">
        Powered by <strong>BookFlow</strong> · Scheduling OS
      </p>
    </template>
  </div>
</template>

<style scoped>
/* ── Shell ───────────────────────────────────────────────────────────────── */
.pub-shell {
  min-height: 100vh; min-height: 100dvh; width: 100%;
  background: #1a1814;
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
  display: flex; flex-direction: column; align-items: center;
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
.pub-bg {
  position: fixed; inset: 0; pointer-events: none; z-index: 0;
  background: radial-gradient(ellipse at 20% 0%, rgba(223,107,79,0.07) 0%, transparent 60%),
              radial-gradient(ellipse at 80% 100%, rgba(196,169,110,0.05) 0%, transparent 60%);
}

/* ── Header ──────────────────────────────────────────────────────────────── */
.pub-header {
  position: relative; z-index: 1; width: 100%;
  background: rgba(26,24,20,0.95); backdrop-filter: blur(12px);
  border-bottom: 1px solid rgba(196,169,110,0.1);
  padding: max(14px, calc(env(safe-area-inset-top, 0px) + 14px)) max(20px, env(safe-area-inset-right, 20px)) 14px max(20px, env(safe-area-inset-left, 20px));
}
.pub-header-inner { max-width: 640px; margin: 0 auto; display: flex; align-items: center; gap: 12px; }
.pub-logo {
  width: 38px; height: 38px; border-radius: 10px; flex-shrink: 0;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 3px 14px rgba(223,107,79,0.35);
}
.pub-biz-name { font-size: 1rem; font-weight: 700; color: #e8ddd0; letter-spacing: -0.02em; }
.pub-biz-sub  { font-size: 0.66rem; color: rgba(196,169,110,0.45); margin-top: 1px; text-transform: uppercase; letter-spacing: 0.06em; }

/* ── Steps bar ───────────────────────────────────────────────────────────── */
.steps-bar {
  position: relative; z-index: 1;
  display: flex; align-items: center; justify-content: center; gap: 0;
  padding: 20px 16px 4px; max-width: 640px; width: 100%;
  overflow-x: auto; scrollbar-width: none;
}
.steps-bar::-webkit-scrollbar { display: none; }
.step-item { display: flex; align-items: center; gap: 6px; flex-shrink: 0; }
.step-dot {
  width: 26px; height: 26px; border-radius: 50%; border: 1.5px solid rgba(196,169,110,0.18);
  background: #231f1b; display: flex; align-items: center; justify-content: center;
  font-size: 0.7rem; font-weight: 700; color: rgba(232,221,208,0.3); flex-shrink: 0;
  transition: all 0.2s;
}
.step-dot--done   { background: #df6b4f; border-color: #df6b4f; color: #faf5ef; }
.step-dot--active { background: #231f1b; border-color: #df6b4f; color: #df6b4f; box-shadow: 0 0 0 3px rgba(223,107,79,0.12); }
.step-label { font-size: 0.66rem; font-weight: 600; color: rgba(232,221,208,0.28); white-space: nowrap; }
.step-dot--done + .step-label,
.step-dot--active + .step-label { color: #c4a96e; }
.step-line { width: 32px; height: 1px; background: rgba(196,169,110,0.12); margin: 0 4px; flex-shrink: 0; }
@media (max-width: 400px) { .step-label { display: none; } .step-line { width: 16px; } }
@media (max-width: 320px) { .step-dot { width: 22px; height: 22px; font-size: 0.62rem; } }

/* ── Card ────────────────────────────────────────────────────────────────── */
.pub-card {
  position: relative; z-index: 1;
  background: #231f1b; border-radius: 16px;
  border: 1px solid rgba(196,169,110,0.1);
  box-shadow: 0 8px 40px rgba(0,0,0,0.4);
  padding: 28px 28px 32px;
  margin: 16px max(16px, env(safe-area-inset-right, 16px)) 0 max(16px, env(safe-area-inset-left, 16px));
  width: calc(100% - max(32px, calc(env(safe-area-inset-left, 16px) + env(safe-area-inset-right, 16px))));
  max-width: 608px; box-sizing: border-box;
}
@media (max-width: 400px) {
  .pub-card { padding: 20px 16px 24px; border-radius: 12px; }
  .card-title { font-size: 1.1rem; }
}
@media (max-width: 360px) {
  .pub-card { padding: 16px 14px 20px; }
}

.card-title { font-size: 1.25rem; font-weight: 700; color: #e8ddd0; letter-spacing: -0.03em; margin: 0 0 6px; }
.card-sub   { font-size: 0.84rem; color: rgba(232,221,208,0.38); margin: 0 0 22px; }

/* ── Date grid ───────────────────────────────────────────────────────────── */
.date-grid {
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(72px, 1fr));
  gap: 8px;
}
.date-tile {
  display: flex; flex-direction: column; align-items: center; gap: 3px;
  padding: 12px 8px; border-radius: 10px;
  border: 1px solid rgba(196,169,110,0.1); background: #1a1814;
  cursor: pointer; transition: all 0.15s; font-family: inherit;
  min-height: 72px; justify-content: center;
}
.date-tile:hover { border-color: rgba(223,107,79,0.3); background: rgba(223,107,79,0.06); }
.date-tile--selected {
  background: linear-gradient(135deg, #df6b4f, #b85438);
  border-color: transparent;
  box-shadow: 0 4px 16px rgba(223,107,79,0.3);
}
.date-tile--today .dt-tag {
  font-size: 0.5rem; font-weight: 700; letter-spacing: 0.06em; text-transform: uppercase;
  color: #df6b4f; background: rgba(223,107,79,0.1); border-radius: 4px; padding: 1px 5px;
}
.date-tile--selected .dt-tag { color: rgba(250,245,239,0.8); background: rgba(250,245,239,0.15); }
.dt-name { font-size: 0.6rem; font-weight: 700; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(196,169,110,0.45); }
.dt-num  { font-size: 1.1rem; font-weight: 700; color: #e8ddd0; line-height: 1; }
.date-tile--selected .dt-name,
.date-tile--selected .dt-num { color: #faf5ef; }

/* ── Slots ───────────────────────────────────────────────────────────────── */
.slots-loading { display: flex; align-items: center; gap: 10px; color: rgba(232,221,208,0.4); font-size: 0.84rem; padding: 20px 0; }
.slots-empty   { color: rgba(232,221,208,0.4); font-size: 0.84rem; padding: 20px 0; text-align: center; display: flex; flex-direction: column; align-items: center; }
.slots-grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(100px, 1fr)); gap: 8px; }
.slot-btn {
  padding: 12px 8px; border-radius: 9px;
  border: 1px solid rgba(196,169,110,0.12); background: #1a1814;
  font-size: 0.83rem; font-weight: 700; color: rgba(196,169,110,0.7);
  cursor: pointer; transition: all 0.15s; font-family: inherit;
  min-height: 48px; font-family: 'SF Mono', 'Consolas', monospace;
}
.slot-btn:hover { background: #df6b4f; color: #faf5ef; border-color: transparent; box-shadow: 0 4px 14px rgba(223,107,79,0.3); }

/* ── Back button ─────────────────────────────────────────────────────────── */
.step-back-row { margin-bottom: 16px; }
.back-btn {
  display: flex; align-items: center; gap: 6px;
  padding: 6px 12px; border-radius: 7px;
  border: 1px solid rgba(196,169,110,0.15); background: transparent;
  color: rgba(196,169,110,0.6); font-size: 0.78rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.back-btn:hover { background: rgba(196,169,110,0.07); color: #c4a96e; }

/* ── Booking summary pill ────────────────────────────────────────────────── */
.booking-summary {
  display: flex; align-items: center; gap: 6px; flex-wrap: wrap;
  background: rgba(196,169,110,0.05); border: 1px solid rgba(196,169,110,0.1);
  border-radius: 9px; padding: 10px 14px; margin-bottom: 20px;
  font-size: 0.82rem;
}
.bs-date { font-weight: 700; color: #e8ddd0; }
.bs-sep  { color: rgba(232,221,208,0.2); }
.bs-time { color: #c4a96e; font-weight: 600; font-family: 'SF Mono', 'Consolas', monospace; }

/* ── Form ────────────────────────────────────────────────────────────────── */
.pub-form { display: flex; flex-direction: column; gap: 14px; }
.field-row { display: flex; gap: 12px; }
@media (max-width: 520px) { .field-row { flex-direction: column; } }
.field { display: flex; flex-direction: column; gap: 5px; }
.field--grow { flex: 1; }
.fl  { font-size: 0.74rem; font-weight: 600; color: rgba(232,221,208,0.4); letter-spacing: 0.02em; }
.opt { font-weight: 400; color: rgba(232,221,208,0.22); font-size: 0.68rem; }
.fi  {
  border: 1px solid rgba(196,169,110,0.14); border-radius: 9px; padding: 11px 12px;
  font-size: 0.85rem; color: #e8ddd0; background: #111009; outline: none;
  font-family: inherit; width: 100%; box-sizing: border-box; min-height: 46px;
  transition: all 0.15s;
}
.fi::placeholder { color: rgba(232,221,208,0.2); }
.fi:focus { border-color: rgba(223,107,79,0.4); box-shadow: 0 0 0 3px rgba(223,107,79,0.08); }
.fi--select {
  appearance: none; cursor: pointer;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='12' height='12' viewBox='0 0 24 24' fill='none' stroke='%23c4a96e' stroke-width='2.5'%3E%3Cpolyline points='6 9 12 15 18 9'/%3E%3C/svg%3E");
  background-repeat: no-repeat; background-position: right 12px center; padding-right: 36px; background-color: #111009;
}
.fi--textarea { resize: vertical; min-height: 72px; }

.form-errors {
  background: rgba(223,107,79,0.08); border: 1px solid rgba(223,107,79,0.2);
  border-radius: 9px; padding: 10px 14px;
  color: #e8906e; font-size: 0.8rem;
}
.form-errors ul { list-style: none; display: flex; flex-direction: column; gap: 3px; }

.btn-submit {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 14px; border-radius: 11px; border: none;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  color: #faf5ef; font-size: 0.9rem; font-weight: 700; letter-spacing: -0.01em;
  cursor: pointer; min-height: 52px; font-family: inherit;
  box-shadow: 0 4px 20px rgba(223,107,79,0.35);
  transition: opacity 0.15s, transform 0.15s; margin-top: 4px;
}
.btn-submit:hover:not(:disabled) { opacity: 0.9; transform: translateY(-1px); }
.btn-submit:disabled { opacity: 0.45; cursor: not-allowed; }

/* ── Stripe ──────────────────────────────────────────────────────────────── */
.stripe-element { background: #111009; border: 1px solid rgba(196,169,110,0.14); border-radius: 11px; padding: 16px; margin-bottom: 16px; min-height: 60px; }
.stripe-note { display: flex; align-items: center; gap: 5px; font-size: 0.72rem; color: rgba(232,221,208,0.28); margin-top: 8px; }

/* ── Confirmed ───────────────────────────────────────────────────────────── */
.confirmed-icon {
  width: 64px; height: 64px; border-radius: 50%; margin: 0 auto 20px;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 6px 28px rgba(223,107,79,0.4);
}
.confirmed-details {
  background: rgba(196,169,110,0.05); border: 1px solid rgba(196,169,110,0.1);
  border-radius: 10px; padding: 16px 18px; margin: 20px 0;
  display: flex; flex-direction: column; gap: 10px;
}
.cd-row { display: flex; justify-content: space-between; align-items: center; font-size: 0.84rem; }
.cd-row span  { color: rgba(232,221,208,0.38); }
.cd-row strong { color: #e8ddd0; font-weight: 700; }

.confirmed-actions { display: flex; flex-direction: column; gap: 10px; }

.btn-ics {
  width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 12px; border-radius: 9px;
  border: 1px solid rgba(196,169,110,0.2); background: rgba(196,169,110,0.06);
  color: #c4a96e; font-size: 0.84rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.btn-ics:hover { background: rgba(196,169,110,0.12); }

.btn-new {
  width: 100%; padding: 12px; border-radius: 9px;
  border: 1px solid rgba(196,169,110,0.12); background: transparent;
  color: rgba(196,169,110,0.4); font-size: 0.84rem; font-weight: 600;
  cursor: pointer; font-family: inherit; transition: all 0.15s;
}
.btn-new:hover { background: rgba(196,169,110,0.07); color: #c4a96e; }

/* ── Card payment ────────────────────────────────────────────────────────────── */
.pay-processing {
  display: flex; flex-direction: column; align-items: center; justify-content: center;
  gap: 16px; padding: 60px 0;
  color: rgba(232,221,208,0.45); font-size: 0.84rem;
}
.processing-ring {
  width: 44px; height: 44px;
  border: 3px solid rgba(196,169,110,0.12);
  border-top-color: #c4a96e; border-radius: 50%;
  animation: spin 0.8s linear infinite;
}

.pay-summary {
  background: rgba(196,169,110,0.05); border: 1px solid rgba(196,169,110,0.1);
  border-radius: 10px; padding: 14px 16px; margin-bottom: 20px;
  display: flex; flex-direction: column; gap: 8px;
}
.ps-row { display: flex; justify-content: space-between; align-items: center; font-size: 0.82rem; }
.ps-row span { color: rgba(232,221,208,0.35); }
.ps-row strong { color: #e8ddd0; font-weight: 600; }
.ps-total { border-top: 1px solid rgba(196,169,110,0.1); padding-top: 8px; margin-top: 2px; }
.ps-price { color: #c4a96e !important; font-size: 1rem; }

.pay-form { display: flex; flex-direction: column; gap: 14px; }
.fi--mono { font-family: 'SF Mono', 'Consolas', monospace; letter-spacing: 0.05em; }

.btn-pay {
  width: 100%; display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 14px; border-radius: 11px; border: none;
  background: linear-gradient(135deg, #c4a96e, #9e7f44);
  color: #0e0c09; font-size: 0.9rem; font-weight: 700; letter-spacing: -0.01em;
  cursor: pointer; min-height: 52px; font-family: inherit;
  box-shadow: 0 4px 20px rgba(196,169,110,0.3);
  transition: opacity 0.15s, transform 0.15s; margin-top: 4px;
}
.btn-pay:hover { opacity: 0.9; transform: translateY(-1px); }

.secure-note {
  display: flex; align-items: center; gap: 5px; justify-content: center;
  font-size: 0.72rem; color: rgba(232,221,208,0.25); margin-top: 4px;
}

/* ── Loading ─────────────────────────────────────────────────────────────── */
.pub-loading {
  display: flex; flex-direction: column; align-items: center;
  gap: 12px; margin: 120px auto; color: rgba(232,221,208,0.38); font-size: 0.84rem;
}
.pub-error {
  background: #231f1b; border: 1px solid rgba(223,107,79,0.2); border-radius: 14px;
  padding: 28px 32px; margin: 80px auto; max-width: 400px;
  text-align: center; color: #e8906e; font-size: 0.9rem;
}
.loading-ring {
  width: 36px; height: 36px;
  border: 2.5px solid rgba(196,169,110,0.1);
  border-top-color: #df6b4f; border-radius: 50%;
  animation: spin 0.8s linear infinite;
}
.loading-ring--sm { width: 18px; height: 18px; border-width: 2px; }
@keyframes spin { to { transform: rotate(360deg); } }

.spinner {
  width: 16px; height: 16px;
  border: 2px solid rgba(250,245,239,0.3);
  border-top-color: #faf5ef; border-radius: 50%;
  animation: spin 0.7s linear infinite;
}

.pub-footer {
  position: relative; z-index: 1; margin: 20px 0 24px; font-size: 0.71rem;
  color: rgba(232,221,208,0.18);
  padding-bottom: env(safe-area-inset-bottom, 0px);
}
</style>
