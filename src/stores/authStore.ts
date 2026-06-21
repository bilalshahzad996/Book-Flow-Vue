import { defineStore } from 'pinia';
import { ref, computed } from 'vue';

interface User {
  id:       string;
  email:    string;
  name:     string;
  tenantId: string;
}

const LS_KEY = 'bookflow-auth-user';

export const useAuthStore = defineStore('auth', () => {
  const currentUser = ref<User | null>((() => {
    try { return JSON.parse(localStorage.getItem(LS_KEY) ?? 'null') as User | null; } catch { return null; }
  })());

  const isAuthenticated = computed(() => !!currentUser.value);
  const user            = computed(() => currentUser.value);

  async function login(email: string, password: string): Promise<{ success: boolean; error?: string }> {
    try {
      const res = await fetch('/api/auth/login', {
        method:      'POST',
        credentials: 'include',
        headers:     { 'Content-Type': 'application/json' },
        body:        JSON.stringify({ email, password }),
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({})) as { message?: string };
        return { success: false, error: data.message ?? 'Invalid email or password.' };
      }
      const data = await res.json() as { user: User };
      currentUser.value = data.user;
      localStorage.setItem(LS_KEY, JSON.stringify(data.user));
      return { success: true };
    } catch {
      return { success: false, error: 'Cannot reach the server. Check your connection.' };
    }
  }

  async function logout(): Promise<void> {
    try { await fetch('/api/auth/logout', { method: 'POST', credentials: 'include' }); } catch { /* ignore */ }
    currentUser.value = null;
    localStorage.removeItem(LS_KEY);
  }

  return { isAuthenticated, user, login, logout };
});
