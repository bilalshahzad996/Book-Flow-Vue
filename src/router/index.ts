import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore }   from '@/stores/authStore';
import { useTenantStore } from '@/stores/tenantStore';

const router = createRouter({
  history: createWebHistory(import.meta.env.BASE_URL),
  routes: [
    {
      path:      '/login',
      name:      'login',
      component: () => import('@/views/LoginView.vue'),
      meta:      { public: true },
    },
    {
      path:      '/book/:slug',
      name:      'public-booking',
      component: () => import('@/views/PublicBookingView.vue'),
      meta:      { public: true },
    },
    {
      path:      '/',
      name:      'dashboard',
      component: () => import('@/views/DashboardView.vue'),
    },
    {
      path:      '/settings',
      name:      'settings',
      component: () => import('@/views/SettingsView.vue'),
    },
    { path: '/:pathMatch(.*)*', redirect: '/' },
  ],
});

router.beforeEach((to) => {
  if (to.meta.public) return true;

  const auth = useAuthStore();
  if (!auth.isAuthenticated) {
    return { name: 'login', query: { redirect: to.fullPath } };
  }

  // Keep tenantStore in sync with the logged-in user's tenant
  if (auth.user) {
    const tenantStore = useTenantStore();
    tenantStore.setActiveTenant(auth.user.tenantId);
  }

  return true;
});

export default router;
