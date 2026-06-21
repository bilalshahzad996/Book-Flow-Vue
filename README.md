# BookFlow — Scheduling OS

A multi-tenant scheduling platform for gym owners, clinic admins, and service businesses. Manage bookings from an admin dashboard while customers self-book through a public-facing page — no backend required in demo mode.

---

## Features

### Admin Dashboard
- **Week / Day calendar** with appointment and blockout overlays
- **Click any appointment** to open a detail panel — view client info, price, duration, notes
- **Appointment status** — mark bookings as Confirmed, Completed, No-show, or Cancelled inline
- **Reschedule** — click Reschedule in the panel, then pick any open slot on the calendar
- **New booking modal** — fill client name, service, duration, notes and confirm in one step
- **Block time** — add named blockout periods (staff meetings, equipment maintenance, etc.)
- **Close a day** — lock icon on each calendar column marks the entire day unavailable
- **Search / filter** — search bar in the topbar dims non-matching appointments live
- **Copy booking link** — one-click copy of the customer self-booking URL
- **Analytics sidebar** — weekly revenue, completion rate %, and top service by volume
- **Settings** — configure business name, timezone, working hours, slot duration, buffer time between bookings, clock format, and service types; all changes persist in demo mode

### Customer Booking Page (`/book/:slug`)
- Date picker (next 14 days), available time slots, booking details form
- **Card payment step** — card number, expiry, CVV, name on card with 1.8s processing animation
- **Add to Calendar** — downloads a `.ics` file on the confirmation screen
- Works fully without a backend

### Multi-tenant
- Switch between **Apex Athletics** and **Westside Dental** from the sidebar
- Each tenant has its own timezone, working hours, slot increment, buffer, and service list
- Demo settings persist across page refreshes via `localStorage`

---

## Tech Stack

| Layer | Choice |
|-------|--------|
| Framework | Vue 3 + `<script setup>` |
| Language | TypeScript |
| Build | Vite |
| State | Pinia |
| Routing | Vue Router 4 |
| Styling | Scoped CSS (no framework) |
| Fonts | Space Grotesk (UI), SF Mono / Consolas (times) |

---

## Getting Started

```sh
npm install
npm run dev
```

The dev server starts at **http://localhost:5173** (or the next available port).

---

## All Routes

| Route | Description |
|-------|-------------|
| `/login` | Login page with demo entry buttons |
| `/` | Admin dashboard (calendar + sidebar) |
| `/settings` | Business configuration |
| `/book/apex-athletics` | Customer booking — Apex Athletics |
| `/book/dental-clinic` | Customer booking — Westside Dental |

---

## Demo Mode

No backend is needed. Click **Apex Athletics** or **Westside Dental** on the login page to enter the admin dashboard immediately.

The customer booking pages at `/book/:slug` also work in demo mode — slots are generated from the same in-memory store the admin calendar uses, so bookings made by customers appear on the admin calendar in real time.

Settings saved in demo mode are written to `localStorage` under the key `bookflow-demo-overrides` and survive page refreshes.

---

## Project Structure

```
src/
├── components/
│   ├── AppointmentPanel.vue   # Slide-in detail panel (status, reschedule, cancel)
│   ├── BlockoutModal.vue      # Add blockout period modal
│   ├── BookingCalendar.vue    # Week/day grid with overlay blocks
│   └── BookingModal.vue       # Admin new-booking modal
├── composables/
│   ├── useApi.ts              # Fetch wrapper for backend API calls
│   ├── useBreakpoint.ts       # Responsive breakpoint detection
│   ├── useTimezone.ts         # Tenant-aware time formatting
│   └── useToast.ts            # Toast notification system
├── stores/
│   ├── authStore.ts           # Authentication state
│   ├── bookingStore.ts        # Appointments, blockouts, slot generation, status
│   └── tenantStore.ts         # Tenant config, demo overrides, localStorage sync
├── types/
│   └── booking.ts             # All domain types (Appointment, TenantConfig, etc.)
└── views/
    ├── DashboardView.vue      # Admin calendar page
    ├── LoginView.vue          # Login + demo entry
    ├── PublicBookingView.vue  # Customer self-booking page
    └── SettingsView.vue       # Business settings page
```

---

## Appointment Statuses

| Status | Meaning | Calendar colour |
|--------|---------|----------------|
| `confirmed` | Upcoming, not yet attended | Coral / orange |
| `completed` | Attended and finished | Muted brass |
| `no-show` | Client did not attend | Dark red |
| `cancelled` | Cancelled by admin or client | Dashed, dimmed |

Cancelled appointments are removed from the collision matrix, freeing their slot for new bookings.

---

## Buffer Time

Set a buffer (0 – 30 min) in Settings → **Buffer Between Bookings**. The collision matrix extends each appointment's end time by the buffer, preventing back-to-back bookings without a gap. Westside Dental defaults to 10 min; Apex Athletics to none.

---

## Connecting a Backend

Set `VITE_API_BASE_URL` in a `.env` file. When a valid `/api/tenant` response is returned, the app switches from demo mode to API mode automatically — all reads and writes go to the backend.

```env
VITE_API_BASE_URL=https://your-api.example.com
```

See `backend/` for a reference Prisma + Express implementation.

---

## Type Check & Build

```sh
# Type check only
npx vue-tsc --noEmit

# Production build
npm run build
```

---

## Design System

| Token | Value |
|-------|-------|
| Ground | `#111009` |
| Surface | `#1a1814` |
| Raised | `#231f1b` |
| Text | `#e8ddd0` |
| Accent coral | `#df6b4f` |
| Accent brass | `#c4a96e` |
