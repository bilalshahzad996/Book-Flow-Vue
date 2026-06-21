<script setup lang="ts">
import { ref, computed, watch } from 'vue';
import { useRouter } from 'vue-router';
import { useTenantStore }   from '@/stores/tenantStore';
import { useBookingStore }  from '@/stores/bookingStore';
import { useAuthStore }     from '@/stores/authStore';
import { useTimezone }      from '@/composables/useTimezone';
import { useToast }         from '@/composables/useToast';
import { useBreakpoint }    from '@/composables/useBreakpoint';
import BookingCalendar      from '@/components/BookingCalendar.vue';
import BookingModal         from '@/components/BookingModal.vue';
import AppointmentPanel     from '@/components/AppointmentPanel.vue';
import BlockoutModal        from '@/components/BlockoutModal.vue';
import type { ViewMode, Appointment } from '@/types/booking';

const tenantStore  = useTenantStore();
const bookingStore = useBookingStore();
const authStore    = useAuthStore();
const router       = useRouter();
const tz           = useTimezone();
const toast        = useToast();
const { isMobile } = useBreakpoint();

async function handleLogout() {
  if (authStore.isAuthenticated) await authStore.logout();
  router.push('/login');
}

const viewMode         = ref<ViewMode>('week');
const sidebarOpen      = ref(false);
const selectedApt      = ref<Appointment | null>(null);
const showBlockout     = ref(false);
const searchQuery      = ref('');
const searchOpen       = ref(false);
const copyLinkSuccess  = ref(false);

watch(isMobile, (mobile) => { if (!mobile) sidebarOpen.value = false; });

const effectiveViewMode = computed<ViewMode>(() => isMobile.value ? 'day' : viewMode.value);

const pendingSlot       = ref<{ startTimeUtc: string; dateKey: string } | null>(null);
const reschedulingApt   = ref<import('@/types/booking').Appointment | null>(null);

function openModal(payload: { startTimeUtc: string; endTimeUtc: string; dateKey: string }) {
  sidebarOpen.value = false;
  if (reschedulingApt.value) {
    // Reschedule: pre-fill modal with existing apt details on new slot
    pendingSlot.value = { startTimeUtc: payload.startTimeUtc, dateKey: payload.dateKey };
  } else {
    pendingSlot.value = { startTimeUtc: payload.startTimeUtc, dateKey: payload.dateKey };
  }
}
function closeModal() { pendingSlot.value = null; reschedulingApt.value = null; }

function handleReschedule(apt: import('@/types/booking').Appointment) {
  reschedulingApt.value = apt;
  toast.info(`Pick a new slot for ${apt.clientName}`);
}

interface ConfirmPayload {
  clientName: string; serviceType: string;
  startTimeUtc: string; endTimeUtc: string; notes: string;
}

async function handleBookingConfirm(payload: ConfirmPayload) {
  // If rescheduling, cancel the old appointment first
  if (reschedulingApt.value) {
    await bookingStore.removeAppointment(reschedulingApt.value.id);
    reschedulingApt.value = null;
  }
  const result = await bookingStore.addAppointment({
    id:           `apt-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
    tenantId:     tenantStore.activeTenant.id,
    clientName:   payload.clientName,
    serviceType:  payload.serviceType,
    startTimeUtc: payload.startTimeUtc,
    endTimeUtc:   payload.endTimeUtc,
    notes:        payload.notes || undefined,
    createdAt:    new Date().toISOString(),
    status:       'confirmed',
  });
  if (result.isValid) {
    closeModal();
    toast.success(`Booked — ${payload.clientName} · ${payload.serviceType}`);
  } else {
    toast.error(result.errors[0] ?? 'Booking failed — please try another slot.');
  }
}

async function handleCancelAppointment(id: string) {
  const apt = bookingStore.appointments.find((a) => a.id === id);
  if (!apt) return;
  await bookingStore.removeAppointment(id);
  toast.info(`Cancelled — ${apt.clientName} · ${apt.serviceType}`);
}

function handleAptClick(apt: Appointment) { selectedApt.value = apt; }

function handleCloseDayClick(dateKey: string) {
  const closed = bookingStore.closedDates;
  if (closed.includes(dateKey)) bookingStore.removeClosedDate(dateKey);
  else bookingStore.addClosedDate(dateKey);
}

async function copyBookingLink() {
  const url = `${window.location.origin}/book/${tenantStore.activeTenantId}`;
  try {
    await navigator.clipboard.writeText(url);
    copyLinkSuccess.value = true;
    setTimeout(() => { copyLinkSuccess.value = false; }, 2000);
  } catch { toast.info(`Link: /book/${tenantStore.activeTenantId}`); }
}

const tenantEmoji: Record<string, string> = {
  'apex-athletics': '🏋️', 'dental-clinic': '🦷',
};

const todayString = computed(() => tz.getTenantTodayString());

const todayAppointments = computed(() =>
  bookingStore.appointments
    .filter((a) => {
      if (a.tenantId !== tenantStore.activeTenant.id) return false;
      return new Intl.DateTimeFormat('en-CA', { timeZone: tenantStore.activeTenant.timezone })
        .format(new Date(a.startTimeUtc)) === todayString.value;
    })
    .sort((a, b) => new Date(a.startTimeUtc).getTime() - new Date(b.startTimeUtc).getTime()),
);

const totalAppointments = computed(() =>
  bookingStore.appointments.filter((a) => a.tenantId === tenantStore.activeTenant.id).length,
);

const SERVICE_PRICES: Record<string, number> = {
  'Performance Coaching': 85, 'Strength Training': 65, 'HIIT': 55,
  'Mobility & Recovery': 70, 'Sports Massage': 90, 'Team Training': 120,
  'Check-up': 95, 'Cleaning': 85, 'Filling': 150, 'Root Canal': 800, 'Whitening': 350, 'Consultation': 60,
};

const weekRevenue = computed(() => {
  const start = tz.getTenantTodayString();
  const startDate = new Date(`${start}T00:00:00Z`);
  const weekAgo   = new Date(startDate); weekAgo.setUTCDate(startDate.getUTCDate() - 7);
  return bookingStore.appointments
    .filter(a => a.tenantId === tenantStore.activeTenant.id && a.status !== 'cancelled' && a.status !== 'no-show')
    .filter(a => new Date(a.startTimeUtc) >= weekAgo)
    .reduce((sum, a) => sum + (SERVICE_PRICES[a.serviceType] ?? 0), 0);
});

const completionRate = computed(() => {
  const apts = bookingStore.appointments.filter(a => a.tenantId === tenantStore.activeTenant.id && a.status);
  if (!apts.length) return null;
  const done = apts.filter(a => a.status === 'completed').length;
  return Math.round((done / apts.length) * 100);
});

const topService = computed(() => {
  const counts: Record<string, number> = {};
  bookingStore.appointments
    .filter(a => a.tenantId === tenantStore.activeTenant.id && a.status !== 'cancelled')
    .forEach(a => { counts[a.serviceType] = (counts[a.serviceType] ?? 0) + 1; });
  const entries = Object.entries(counts);
  if (!entries.length) return null;
  return entries.sort((a, b) => b[1] - a[1])[0]![0];
});
</script>

<template>
  <div class="app-shell">

    <BookingModal
      v-if="pendingSlot"
      :start-time-utc="pendingSlot.startTimeUtc"
      :date-key="pendingSlot.dateKey"
      @confirm="handleBookingConfirm"
      @close="closeModal"
    />

    <AppointmentPanel
      v-if="selectedApt"
      :appointment="selectedApt"
      @close="selectedApt = null"
      @cancel="handleCancelAppointment"
      @reschedule="handleReschedule"
    />

    <BlockoutModal
      v-if="showBlockout"
      @close="showBlockout = false"
    />

    <Transition name="fade">
      <div v-if="sidebarOpen && isMobile" class="sidebar-backdrop" @click="sidebarOpen = false" />
    </Transition>

    <!-- ── Sidebar ────────────────────────────────────────────────────────── -->
    <aside class="sidebar" :class="{ 'sidebar--open': sidebarOpen }">

      <!-- Ambient glow blobs (pure CSS) -->
      <div class="sidebar-glow sidebar-glow--1" />
      <div class="sidebar-glow sidebar-glow--2" />

      <!-- Brand -->
      <div class="sidebar-brand">
        <div class="brand-icon">
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="18" height="17" rx="3" stroke="white" stroke-width="1.8"/>
            <path d="M3 9h18" stroke="white" stroke-width="1.8"/>
            <path d="M8 2v4M16 2v4" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
            <rect x="7" y="13" width="3" height="3" rx="0.5" fill="white" opacity="0.8"/>
            <rect x="11" y="13" width="3" height="3" rx="0.5" fill="white"/>
          </svg>
        </div>
        <div class="brand-text">
          <span class="brand-name">BookFlow</span>
          <span class="brand-sub">Scheduling OS</span>
        </div>
        <button class="sidebar-close" aria-label="Close" @click="sidebarOpen = false">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
        </button>
      </div>

      <div class="s-rule" />


      <!-- Nav -->
      <p class="s-section">Menu</p>
      <nav class="nav-list">
        <RouterLink to="/" class="nav-btn" active-class="nav-btn--active" exact>
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>
          Calendar
        </RouterLink>
        <RouterLink to="/settings" class="nav-btn" active-class="nav-btn--active">
          <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><circle cx="12" cy="12" r="3"/><path d="M19.07 4.93a10 10 0 0 1 0 14.14M4.93 4.93a10 10 0 0 0 0 14.14"/><path d="M12 2v2M12 20v2M2 12h2M20 12h2"/></svg>
          Settings
        </RouterLink>
      </nav>

      <div class="s-rule" />

      <!-- Config -->
      <p class="s-section">Config</p>
      <ul class="cfg-list">
        <li class="cfg-row"><span class="cfg-k">Timezone</span><span class="cfg-v cfg-mono">{{ tenantStore.activeTenant.timezone }}</span></li>
        <li class="cfg-row"><span class="cfg-k">Hours</span><span class="cfg-v">{{ tenantStore.activeTenant.workingHours.start }} → {{ tenantStore.activeTenant.workingHours.end }}</span></li>
        <li class="cfg-row"><span class="cfg-k">Slot</span><span class="cfg-chip">{{ tenantStore.activeTenant.bookingIncrement }} min</span></li>
        <li class="cfg-row"><span class="cfg-k">Clock</span><span class="cfg-chip">{{ tenantStore.activeTenant.clockFormat }}</span></li>
      </ul>

      <div class="s-rule" />

      <!-- Stats -->
      <div class="stats-grid">
        <div class="stat-tile">
          <span class="stat-val">{{ todayAppointments.length }}</span>
          <span class="stat-lbl">Today</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val">{{ totalAppointments }}</span>
          <span class="stat-lbl">Total</span>
        </div>
        <div class="stat-tile">
          <span class="stat-val">{{ tenantStore.activeTenant.bookingIncrement }}m</span>
          <span class="stat-lbl">Slot</span>
        </div>
      </div>

      <!-- Analytics -->
      <div class="s-rule" />
      <p class="s-section">This Week</p>
      <div class="analytics-grid">
        <div class="analytics-tile">
          <span class="at-val">${{ weekRevenue.toLocaleString() }}</span>
          <span class="at-lbl">Revenue</span>
        </div>
        <div class="analytics-tile">
          <span class="at-val">{{ completionRate !== null ? completionRate + '%' : '—' }}</span>
          <span class="at-lbl">Completed</span>
        </div>
      </div>
      <div v-if="topService" class="top-service-row">
        <span class="ts-label">Top service</span>
        <span class="ts-val">{{ topService }}</span>
      </div>

      <!-- Reschedule banner -->
      <div v-if="reschedulingApt" class="reschedule-banner">
        <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M23 4v6h-6"/><path d="M20.49 15a9 9 0 1 1-2.12-9.36L23 10"/></svg>
        <span>Rescheduling <strong>{{ reschedulingApt.clientName }}</strong> — pick a new slot</span>
        <button class="reschedule-cancel" @click="reschedulingApt = null">✕</button>
      </div>

      <!-- Today's agenda -->
      <template v-if="todayAppointments.length">
        <p class="s-section" style="margin-top:16px">Today</p>
        <div class="agenda">
          <div v-for="apt in todayAppointments" :key="apt.id" class="agenda-row">
            <span class="agenda-dot" />
            <div class="agenda-body">
              <span class="agenda-time">{{ tz.formatTime(apt.startTimeUtc) }}</span>
              <span class="agenda-name">{{ apt.clientName }}</span>
              <span class="agenda-svc">{{ apt.serviceType }}</span>
            </div>
            <button class="agenda-del" @click="handleCancelAppointment(apt.id)">
              <svg width="10" height="10" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
            </button>
          </div>
        </div>
      </template>
      <div v-else class="agenda-nil">
        <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.4" opacity="0.22"><rect x="3" y="4" width="18" height="17" rx="3"/><path d="M3 9h18M8 2v4M16 2v4"/></svg>
        <span>No bookings today</span>
      </div>

      <div class="sidebar-foot-row">
        <span class="sidebar-foot-txt">BookFlow · v1.0</span>
        <button class="logout-btn" @click="handleLogout">
          <svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4"/><polyline points="16 17 21 12 16 7"/><line x1="21" y1="12" x2="9" y2="12"/></svg>
          Sign out
        </button>
      </div>
    </aside>

    <!-- ── Main ───────────────────────────────────────────────────────────── -->
    <main class="main">

      <div class="topbar">
        <button class="menu-btn" @click="sidebarOpen = true">
          <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M3 6h18M3 12h18M3 18h18"/></svg>
        </button>

        <div class="topbar-center">
          <span class="workspace-pill">
            {{ tenantEmoji[tenantStore.activeTenant.id] ?? '🏢' }}
            <span class="workspace-name">{{ tenantStore.activeTenant.name }}</span>
          </span>
        </div>

        <Transition name="search-expand">
          <input
            v-if="searchOpen"
            v-model="searchQuery"
            class="search-input"
            placeholder="Search appointments…"
            autofocus
            @keydown.escape="searchOpen = false; searchQuery = ''"
          />
        </Transition>

        <button class="topbar-icon-btn" :class="{ 'topbar-icon-btn--on': searchOpen }" title="Search" @click="searchOpen = !searchOpen; if (!searchOpen) searchQuery = ''">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="11" cy="11" r="8"/><path d="M21 21l-4.35-4.35"/></svg>
        </button>

        <button class="topbar-icon-btn" title="Add blockout" @click="showBlockout = true">
          <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><rect x="3" y="11" width="18" height="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/></svg>
        </button>

        <button class="topbar-icon-btn" :class="{ 'topbar-icon-btn--success': copyLinkSuccess }" title="Copy booking link" @click="copyBookingLink">
          <svg v-if="!copyLinkSuccess" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
          <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M20 6 9 17l-5-5"/></svg>
        </button>

        <div v-if="!isMobile" class="view-seg">
          <button
            v-for="m in (['day','week'] as ViewMode[])"
            :key="m"
            class="seg-btn"
            :class="{ 'seg-btn--on': viewMode === m }"
            @click="viewMode = m"
          >{{ m === 'day' ? 'Day' : 'Week' }}</button>
        </div>
        <span v-else class="view-chip">Day</span>
      </div>

      <div class="cal-wrap">
        <BookingCalendar
          :view-mode="effectiveViewMode"
          :search-query="searchQuery"
          @slot-click="openModal"
          @cancel-appointment="handleCancelAppointment"
          @appointment-click="handleAptClick"
          @close-day-click="handleCloseDayClick"
        />
      </div>
    </main>
  </div>
</template>

<style scoped>
/* ── Shell ───────────────────────────────────────────────────────── */
.app-shell {
  display: flex; height: 100vh; height: 100dvh; width: 100vw; overflow: hidden;
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}

/* ── Backdrop ────────────────────────────────────────────────────── */
.sidebar-backdrop {
  position: fixed; inset: 0; z-index: 90;
  background: rgba(6,5,4,0.75); backdrop-filter: blur(4px);
}
.fade-enter-active, .fade-leave-active { transition: opacity 0.25s; }
.fade-enter-from, .fade-leave-to { opacity: 0; }

/* ── Sidebar ─────────────────────────────────────────────────────── */
.sidebar {
  width: 256px; flex-shrink: 0; position: relative; overflow: hidden;
  display: flex; flex-direction: column;
  background: #0e0c09;
  border-right: 1px solid rgba(196,169,110,0.08);
  overflow-y: auto; scrollbar-width: none;
  padding-bottom: max(24px, env(safe-area-inset-bottom));
  transition: transform 0.3s cubic-bezier(0.32,0.72,0,1);
  z-index: 100;
}
.sidebar::-webkit-scrollbar { display: none; }

@media (max-width: 767px) {
  .sidebar {
    position: fixed; left:0; top:0; bottom:0; width: min(280px, 85vw);
    transform: translateX(-100%);
    box-shadow: 12px 0 60px rgba(0,0,0,0.7);
    padding-left: env(safe-area-inset-left, 0px);
  }
  .sidebar--open { transform: translateX(0); }
}

/* Ambient glow blobs */
.sidebar-glow {
  position: absolute; border-radius: 50%; pointer-events: none; z-index: 0;
  filter: blur(70px); opacity: 0.12;
}
.sidebar-glow--1 {
  width: 220px; height: 220px; top: -60px; left: -60px;
  background: radial-gradient(circle, #df6b4f, transparent 70%);
}
.sidebar-glow--2 {
  width: 200px; height: 200px; bottom: 80px; right: -80px;
  background: radial-gradient(circle, #c4a96e, transparent 70%);
}

/* Everything in sidebar above the glow */
.sidebar > *:not(.sidebar-glow) { position: relative; z-index: 1; }

/* Brand */
.sidebar-brand {
  display: flex; align-items: center; gap: 10px; padding: 22px 18px 16px;
  border-bottom: 1px solid rgba(196,169,110,0.06);
}
.brand-icon {
  width: 38px; height: 38px; border-radius: 11px; flex-shrink: 0;
  background: linear-gradient(135deg, #df6b4f 0%, #b85438 100%);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 0 0 1px rgba(223,107,79,0.3), 0 4px 20px rgba(223,107,79,0.35);
}
.brand-text { flex: 1; min-width: 0; }
.brand-name { display: block; font-size: 0.95rem; font-weight: 700; color: #e8ddd0; letter-spacing: -0.03em; font-family: 'Space Grotesk', sans-serif; }
.brand-sub  { display: block; font-size: 0.65rem; color: rgba(196,169,110,0.4); margin-top: 1px; letter-spacing: 0.06em; text-transform: uppercase; }

.sidebar-close {
  display: none; width: 28px; height: 28px; border-radius: 7px; flex-shrink: 0;
  border: 1px solid rgba(232,221,208,0.1); background: rgba(232,221,208,0.05);
  color: rgba(232,221,208,0.35); cursor: pointer; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.sidebar-close:hover { background: rgba(232,221,208,0.1); color: #e8ddd0; }
@media (max-width: 767px) { .sidebar-close { display: flex; } }

.s-rule { height: 1px; background: linear-gradient(to right, rgba(196,169,110,0.1), transparent); margin: 6px 0; }
.s-section {
  font-size: 0.6rem; font-weight: 700; letter-spacing: 0.14em;
  text-transform: uppercase; color: rgba(196,169,110,0.38);
  padding: 10px 18px 5px; margin: 0;
  font-family: 'Space Grotesk', sans-serif;
}


/* Nav */
.nav-list { display: flex; flex-direction: column; gap: 2px; padding: 2px 10px; }
.nav-btn {
  display: flex; align-items: center; gap: 10px; min-height: 40px;
  padding: 8px 10px; border-radius: 8px;
  color: rgba(232,221,208,0.32); font-size: 0.82rem; font-weight: 500;
  text-decoration: none; transition: all 0.15s;
}
.nav-btn:hover { background: rgba(223,107,79,0.08); color: rgba(232,221,208,0.7); }
.nav-btn--active {
  background: rgba(223,107,79,0.12); color: #e8906e; font-weight: 600;
  border: 1px solid rgba(223,107,79,0.18);
}

/* Config */
.cfg-list { list-style: none; padding: 4px 16px; margin: 0; display: flex; flex-direction: column; gap: 8px; }
.cfg-row  { display: flex; align-items: center; justify-content: space-between; gap: 8px; }
.cfg-k    { font-size: 0.72rem; color: rgba(232,221,208,0.22); }
.cfg-v    { font-size: 0.72rem; color: rgba(232,221,208,0.5); }
.cfg-mono { font-family: 'SF Mono', 'Consolas', 'Courier New', monospace; font-size: 0.65rem; }
.cfg-chip {
  font-size: 0.66rem; font-weight: 700; color: #c4a96e;
  background: rgba(196,169,110,0.1); border: 1px solid rgba(196,169,110,0.2);
  border-radius: 5px; padding: 2px 8px;
}

/* Stats */
.stats-grid { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 6px; padding: 6px 12px; }
.stat-tile {
  background: rgba(196,169,110,0.05); border: 1px solid rgba(196,169,110,0.1);
  border-radius: 10px; padding: 10px 6px;
  display: flex; flex-direction: column; align-items: center; gap: 3px;
}
.stat-val { font-size: 1.25rem; font-weight: 700; color: #df6b4f; line-height: 1; font-family: 'Space Grotesk', sans-serif; }
.stat-lbl { font-size: 0.6rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(232,221,208,0.22); }

/* Agenda */
.agenda { display: flex; flex-direction: column; gap: 4px; padding: 4px 10px 6px; }
.agenda-row {
  display: flex; align-items: center; gap: 10px; min-height: 44px;
  padding: 8px 10px; border-radius: 8px;
  background: rgba(232,221,208,0.03); border: 1px solid rgba(196,169,110,0.08);
  transition: border-color 0.15s;
}
.agenda-row:hover { border-color: rgba(223,107,79,0.2); }
.agenda-dot { width: 5px; height: 5px; border-radius: 50%; background: #df6b4f; flex-shrink: 0; box-shadow: 0 0 6px rgba(223,107,79,0.6); }
.agenda-body { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 1px; }
.agenda-time { font-size: 0.63rem; font-weight: 700; color: #df6b4f; font-family: 'SF Mono', 'Consolas', monospace; }
.agenda-name { font-size: 0.77rem; font-weight: 600; color: rgba(232,221,208,0.8); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agenda-svc  { font-size: 0.63rem; color: rgba(232,221,208,0.28); overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
.agenda-del {
  width: 26px; height: 26px; border-radius: 50%; border: none;
  background: rgba(232,221,208,0.04); color: rgba(232,221,208,0.28);
  cursor: pointer; display: flex; align-items: center; justify-content: center;
  flex-shrink: 0; transition: all 0.15s;
}
.agenda-del:hover { background: rgba(223,107,79,0.15); color: #e8906e; }

.agenda-nil {
  display: flex; flex-direction: column; align-items: center; gap: 6px;
  padding: 16px 20px; color: rgba(232,221,208,0.16); font-size: 0.74rem;
}

.sidebar-foot-row {
  margin-top: auto; padding: 16px 14px 8px;
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  flex-shrink: 0;
}
.sidebar-foot-txt { font-size: 0.6rem; color: rgba(232,221,208,0.1); letter-spacing: 0.06em; }
.logout-btn {
  display: flex; align-items: center; gap: 6px;
  padding: 6px 10px; border-radius: 8px; border: 1px solid rgba(232,221,208,0.08);
  background: rgba(232,221,208,0.03); color: rgba(232,221,208,0.3);
  font-size: 0.72rem; font-weight: 600; cursor: pointer; font-family: inherit;
  transition: all 0.15s;
}
.logout-btn:hover { background: rgba(239,68,68,0.12); border-color: rgba(239,68,68,0.25); color: #fca5a5; }

/* ── Main ────────────────────────────────────────────────────────── */
.main {
  flex: 1; min-width: 0; display: flex; flex-direction: column; overflow: hidden;
  background: #1a1814;
  padding-right: env(safe-area-inset-right, 0px);
}

/* ── Topbar ──────────────────────────────────────────────────────── */
.topbar {
  display: flex; align-items: center; gap: 10px; padding: 12px 20px; flex-shrink: 0;
  background: rgba(26,24,20,0.95); backdrop-filter: blur(16px);
  border-bottom: 1px solid rgba(196,169,110,0.1);
  padding-top: max(12px, calc(env(safe-area-inset-top, 0px) + 12px));
}
@media (max-width: 767px) {
  .topbar { padding: 10px 14px; padding-top: max(10px, calc(env(safe-area-inset-top, 0px) + 10px)); }
}

.menu-btn {
  display: none; width: 36px; height: 36px; border-radius: 9px; flex-shrink: 0;
  border: 1px solid rgba(196,169,110,0.18); background: rgba(196,169,110,0.06);
  color: #c4a96e; align-items: center; justify-content: center; cursor: pointer; transition: all 0.15s;
}
.menu-btn:hover { background: rgba(196,169,110,0.12); }
@media (max-width: 767px) { .menu-btn { display: flex; } }

.topbar-center { flex: 1; display: flex; align-items: center; }
.workspace-pill {
  display: flex; align-items: center; gap: 7px;
  padding: 6px 14px 6px 10px; border-radius: 999px;
  background: rgba(223,107,79,0.08); border: 1px solid rgba(223,107,79,0.16);
  font-size: 0.82rem; font-weight: 700; color: #e8906e;
  font-family: 'Space Grotesk', sans-serif;
}
.workspace-name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 130px; }
@media (max-width: 400px) { .workspace-name { display: none; } }

/* Segmented control */
.view-seg {
  display: flex; gap: 2px; padding: 3px;
  background: rgba(196,169,110,0.06); border: 1px solid rgba(196,169,110,0.12);
  border-radius: 10px; flex-shrink: 0;
}
.seg-btn {
  padding: 5px 16px; border-radius: 7px; border: none;
  background: transparent; color: rgba(196,169,110,0.55);
  font-size: 0.78rem; font-weight: 600; cursor: pointer;
  transition: all 0.15s; font-family: inherit;
}
.seg-btn:hover { background: rgba(196,169,110,0.08); color: #c4a96e; }
.seg-btn--on {
  background: #df6b4f; color: #faf5ef;
  box-shadow: 0 2px 10px rgba(223,107,79,0.35);
}

.view-chip {
  font-size: 0.75rem; font-weight: 700; color: rgba(196,169,110,0.6);
  background: rgba(196,169,110,0.06); border: 1px solid rgba(196,169,110,0.12);
  border-radius: 8px; padding: 5px 12px;
}

.cal-wrap { flex: 1; overflow: hidden; }

.topbar-icon-btn {
  width: 34px; height: 34px; border-radius: 9px; flex-shrink: 0;
  border: 1px solid rgba(196,169,110,0.15); background: rgba(196,169,110,0.05);
  color: rgba(196,169,110,0.5); cursor: pointer;
  display: flex; align-items: center; justify-content: center;
  transition: all 0.15s;
}
.topbar-icon-btn:hover { background: rgba(196,169,110,0.1); color: #c4a96e; }
.topbar-icon-btn--on { background: rgba(223,107,79,0.12); border-color: rgba(223,107,79,0.25); color: #df6b4f; }
.topbar-icon-btn--success { background: rgba(74,222,128,0.1); border-color: rgba(74,222,128,0.25); color: #4ade80; }

.search-input {
  width: 200px; height: 34px; border-radius: 9px;
  border: 1px solid rgba(223,107,79,0.3); background: rgba(223,107,79,0.06);
  color: #e8ddd0; font-size: 0.82rem; font-family: inherit;
  padding: 0 12px; outline: none; transition: border-color 0.15s;
}
.search-input::placeholder { color: rgba(232,221,208,0.25); }
.search-input:focus { border-color: rgba(223,107,79,0.5); }
@media (max-width: 767px) { .search-input { width: 140px; } }

.search-expand-enter-active { transition: all 0.18s ease; }
.search-expand-leave-active { transition: all 0.15s ease; }
.search-expand-enter-from, .search-expand-leave-to { opacity: 0; width: 0; }

.analytics-grid { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; padding: 4px 12px; }
.analytics-tile {
  background: rgba(196,169,110,0.05); border: 1px solid rgba(196,169,110,0.1);
  border-radius: 10px; padding: 10px 8px;
  display: flex; flex-direction: column; align-items: center; gap: 3px;
}
.at-val { font-size: 1.1rem; font-weight: 700; color: #c4a96e; line-height: 1; font-family: 'Space Grotesk', sans-serif; letter-spacing: -0.02em; }
.at-lbl { font-size: 0.6rem; font-weight: 600; text-transform: uppercase; letter-spacing: 0.08em; color: rgba(232,221,208,0.22); }

.top-service-row {
  display: flex; align-items: center; justify-content: space-between; gap: 8px;
  padding: 4px 16px 8px;
}
.ts-label { font-size: 0.7rem; color: rgba(232,221,208,0.22); }
.ts-val   { font-size: 0.75rem; font-weight: 600; color: rgba(196,169,110,0.6); text-align: right; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-width: 130px; }

.reschedule-banner {
  margin: 4px 12px; padding: 10px 12px; border-radius: 9px;
  background: rgba(196,169,110,0.08); border: 1px solid rgba(196,169,110,0.2);
  color: #c4a96e; font-size: 0.74rem;
  display: flex; align-items: center; gap: 7px;
}
.reschedule-banner span { flex: 1; }
.reschedule-banner strong { color: #e8ddd0; }
.reschedule-cancel {
  background: none; border: none; color: rgba(196,169,110,0.5);
  cursor: pointer; font-size: 0.75rem; padding: 2px 4px; line-height: 1;
}
.reschedule-cancel:hover { color: #c4a96e; }
</style>
