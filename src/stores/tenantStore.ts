import { defineStore } from 'pinia';
import { ref, computed } from 'vue';
import type { TenantConfig } from '@/types/booking';

const TENANTS: Record<string, TenantConfig> = {
  'apex-athletics': {
    id: 'apex-athletics', name: 'Apex Athletics',
    timezone: 'America/New_York',
    workingHours: { start: '05:30', end: '22:00' },
    bookingIncrement: 30, clockFormat: '12h', bufferMinutes: 0,
    serviceTypes: ['Performance Coaching','Strength Training','HIIT','Mobility & Recovery','Sports Massage','Team Training'],
  },
  'dental-clinic': {
    id: 'dental-clinic', name: 'Westside Dental',
    timezone: 'America/Chicago',
    workingHours: { start: '09:00', end: '17:00' },
    bookingIncrement: 15, clockFormat: '24h', bufferMinutes: 10,
    serviceTypes: ['Check-up','Cleaning','Filling','Root Canal','Whitening','Consultation'],
  },
};

const LS_OVERRIDES = 'bookflow-tenant-overrides';

function loadOverrides(): Record<string, Partial<TenantConfig>> {
  try { return JSON.parse(localStorage.getItem(LS_OVERRIDES) ?? '{}'); } catch { return {}; }
}

function getInitialTenantId(): string {
  try {
    const u = JSON.parse(localStorage.getItem('bookflow-auth-user') ?? 'null') as { tenantId?: string } | null;
    return (u?.tenantId && u.tenantId in TENANTS) ? u.tenantId : 'apex-athletics';
  } catch { return 'apex-athletics'; }
}

export const useTenantStore = defineStore('tenant', () => {
  const currentTenantId = ref<string>(getInitialTenantId());
  const overrides       = ref<Record<string, Partial<TenantConfig>>>(loadOverrides());

  const activeTenant = computed<TenantConfig>(() => {
    const base = TENANTS[currentTenantId.value] ?? TENANTS['apex-athletics']!;
    const ov   = overrides.value[currentTenantId.value];
    return ov ? { ...base, ...ov } : base;
  });

  const activeTenantId = computed(() => activeTenant.value.id);

  function setActiveTenant(id: string): void {
    if (id in TENANTS) currentTenantId.value = id;
  }

  function updateTenant(id: string, changes: Partial<TenantConfig>): void {
    overrides.value = { ...overrides.value, [id]: { ...(overrides.value[id] ?? {}), ...changes } };
    localStorage.setItem(LS_OVERRIDES, JSON.stringify(overrides.value));
  }

  // Public booking pages use this to look up a tenant by slug without
  // changing the admin's active tenant.
  function findTenantConfig(id: string): TenantConfig | null {
    const base = TENANTS[id];
    if (!base) return null;
    const ov = overrides.value[id];
    return ov ? { ...base, ...ov } : base;
  }

  return { activeTenantId, activeTenant, setActiveTenant, updateTenant, findTenantConfig };
});
