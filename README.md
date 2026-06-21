# BookFlow — Scheduling OS

A multi-tenant scheduling platform for gym owners, clinic admins, and service businesses. Manage bookings from an admin dashboard while customers self-book through a public-facing page.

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
- **Settings** — configure business name, timezone, working hours, slot duration, buffer time between bookings, clock format, and service types

### Customer Booking Page (`/book/:slug`)
- Date picker (next 14 days), available time slots, booking details form
- **Card payment step** — card number, expiry, CVV, name on card with processing animation
- **Add to Calendar** — downloads a `.ics` file on the confirmation screen
- Customer bookings appear on the admin calendar in real time

### Multi-tenant
- Each tenant has its own timezone, working hours, slot increment, buffer, and service list
- Adding a new company automatically generates its booking page at `/book/[company-id]`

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

---

## All Routes

| Route | Description |
|-------|-------------|
| `/login` | Sign in with email and password |
| `/` | Admin dashboard (calendar + sidebar) |
| `/settings` | Business configuration |
| `/book/apex-athletics` | Customer booking — Apex Athletics |
| `/book/dental-clinic` | Customer booking — Westside Dental |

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
│   ├── authStore.ts           # Authentication — POST /api/auth/login
│   ├── bookingStore.ts        # Appointments, blockouts, slot generation, status
│   └── tenantStore.ts         # Tenant config and localStorage persistence
├── types/
│   └── booking.ts             # All domain types (Appointment, TenantConfig, etc.)
└── views/
    ├── DashboardView.vue      # Admin calendar page
    ├── LoginView.vue          # Email + password login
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

Set a buffer (0 – 30 min) in Settings → **Buffer Between Bookings**. The collision matrix extends each appointment's end time by the buffer, preventing back-to-back bookings without a gap.

---

## Connecting a Backend

The login page posts to `POST /api/auth/login` and expects `{ user: { id, email, name, tenantId } }` in the response. See `backend/` for a reference Prisma + Express implementation.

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
