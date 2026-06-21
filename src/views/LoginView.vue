<script setup lang="ts">
import { ref } from 'vue';
import { useRouter, useRoute } from 'vue-router';
import { useAuthStore }   from '@/stores/authStore';
import { useTenantStore } from '@/stores/tenantStore';

const auth        = useAuthStore();
const tenantStore = useTenantStore();
const router      = useRouter();
const route       = useRoute();

const email    = ref('');
const password = ref('');
const error    = ref('');
const loading  = ref(false);
const showPass = ref(false);

async function handleLogin() {
  error.value = '';
  if (!email.value.trim()) { error.value = 'Enter your email address.'; return; }
  if (!password.value)     { error.value = 'Enter your password.'; return; }
  loading.value = true;
  const result = await auth.login(email.value, password.value);
  if (result.success && auth.user) {
    tenantStore.setActiveTenant(auth.user.tenantId);
    const redirect = (route.query.redirect as string) || '/';
    router.push(redirect);
  } else {
    error.value   = result.error ?? 'Login failed.';
    loading.value = false;
  }
}
</script>

<template>
  <div class="login-shell">
    <!-- Background glow blobs -->
    <div class="bg-blob bg-blob--1" />
    <div class="bg-blob bg-blob--2" />
    <div class="bg-blob bg-blob--3" />

    <div class="login-card">

      <!-- Brand -->
      <div class="brand">
        <div class="brand-icon">
          <svg width="20" height="20" viewBox="0 0 24 24" fill="none">
            <rect x="3" y="4" width="18" height="17" rx="3" stroke="white" stroke-width="1.8"/>
            <path d="M3 9h18" stroke="white" stroke-width="1.8"/>
            <path d="M8 2v4M16 2v4" stroke="white" stroke-width="1.8" stroke-linecap="round"/>
            <rect x="7" y="13" width="3" height="3" rx="0.5" fill="white" opacity="0.8"/>
            <rect x="11" y="13" width="3" height="3" rx="0.5" fill="white"/>
          </svg>
        </div>
        <div>
          <div class="brand-name">BookFlow</div>
          <div class="brand-sub">Admin Dashboard</div>
        </div>
      </div>

      <h1 class="heading">Welcome back</h1>
      <p class="subheading">Sign in to manage your bookings</p>

      <!-- Error -->
      <div v-if="error" class="error-box" role="alert">
        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>
        {{ error }}
      </div>

      <!-- Form -->
      <form class="form" @submit.prevent="handleLogin">
        <div class="field">
          <label class="field-label" for="email">Email</label>
          <input
            id="email"
            v-model="email"
            type="email"
            class="field-input"
            placeholder="admin@apex-athletics.com"
            autocomplete="email"
            :disabled="loading"
          />
        </div>

        <div class="field">
          <label class="field-label" for="password">Password</label>
          <div class="pass-wrap">
            <input
              id="password"
              v-model="password"
              :type="showPass ? 'text' : 'password'"
              class="field-input field-input--pass"
              placeholder="Your password"
              autocomplete="current-password"
              :disabled="loading"
            />
            <button type="button" class="pass-toggle" tabindex="-1" @click="showPass = !showPass">
              <svg v-if="!showPass" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M1 12s4-8 11-8 11 8 11 8-4 8-11 8-11-8-11-8z"/><circle cx="12" cy="12" r="3"/></svg>
              <svg v-else width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"><path d="M17.94 17.94A10.07 10.07 0 0 1 12 20c-7 0-11-8-11-8a18.45 18.45 0 0 1 5.06-5.94M9.9 4.24A9.12 9.12 0 0 1 12 4c7 0 11 8 11 8a18.5 18.5 0 0 1-2.16 3.19m-6.72-1.07a3 3 0 1 1-4.24-4.24"/><line x1="1" y1="1" x2="23" y2="23"/></svg>
            </button>
          </div>
        </div>

        <button type="submit" class="btn-login" :disabled="loading">
          <span v-if="loading" class="spinner" />
          {{ loading ? 'Signing in...' : 'Sign in' }}
        </button>
      </form>


    </div>
  </div>
</template>

<style scoped>
.login-shell {
  min-height: 100vh; min-height: 100dvh; width: 100%;
  display: flex; align-items: center; justify-content: center;
  background: #0e0c09;
  padding: max(24px, env(safe-area-inset-top, 24px))
           max(24px, env(safe-area-inset-right, 24px))
           max(24px, env(safe-area-inset-bottom, 24px))
           max(24px, env(safe-area-inset-left, 24px));
  position: relative; overflow-x: hidden; overflow-y: auto;
  font-family: 'Space Grotesk', -apple-system, BlinkMacSystemFont, sans-serif;
}

.bg-blob {
  position: absolute; border-radius: 50%; pointer-events: none;
  filter: blur(90px);
}
.bg-blob--1 { width: 400px; height: 400px; top: -100px; left: -80px; background: radial-gradient(circle, rgba(223,107,79,0.18), transparent 70%); }
.bg-blob--2 { width: 300px; height: 300px; bottom: -80px; right: -60px; background: radial-gradient(circle, rgba(196,169,110,0.12), transparent 70%); }
.bg-blob--3 { width: 200px; height: 200px; top: 50%; left: 50%; transform: translate(-50%,-50%); background: radial-gradient(circle, rgba(223,107,79,0.05), transparent 70%); }

.login-card {
  position: relative; z-index: 1;
  width: 100%; max-width: 400px;
  background: rgba(35,31,27,0.9);
  border: 1px solid rgba(196,169,110,0.12);
  border-radius: 20px; padding: 36px 32px;
  backdrop-filter: blur(20px);
  box-shadow: 0 32px 80px rgba(0,0,0,0.6), inset 0 1px 0 rgba(196,169,110,0.06);
}
@media (max-width: 400px) {
  .login-card { padding: 28px 20px; border-radius: 16px; }
  .heading { font-size: 1.2rem; }
}
@media (max-height: 600px) and (orientation: landscape) {
  .login-card { padding: 20px 24px; }
  .brand { margin-bottom: 16px; }
  .heading { font-size: 1.1rem; margin-bottom: 4px; }
  .subheading { margin-bottom: 14px; }
}

.brand { display: flex; align-items: center; gap: 12px; margin-bottom: 28px; }
.brand-icon {
  width: 44px; height: 44px; border-radius: 13px; flex-shrink: 0;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  display: flex; align-items: center; justify-content: center;
  box-shadow: 0 0 0 1px rgba(223,107,79,0.3), 0 6px 20px rgba(223,107,79,0.35);
}
.brand-name { font-size: 1.1rem; font-weight: 700; color: #e8ddd0; letter-spacing: -0.03em; }
.brand-sub  { font-size: 0.64rem; color: rgba(196,169,110,0.4); margin-top: 1px; letter-spacing: 0.06em; text-transform: uppercase; }

.heading    { font-size: 1.4rem; font-weight: 700; color: #e8ddd0; margin: 0 0 6px; letter-spacing: -0.03em; }
.subheading { font-size: 0.84rem; color: rgba(232,221,208,0.35); margin: 0 0 24px; }

.error-box {
  display: flex; align-items: center; gap: 8px;
  background: rgba(223,107,79,0.1); border: 1px solid rgba(223,107,79,0.25);
  border-radius: 9px; padding: 10px 14px; margin-bottom: 16px;
  color: #e8906e; font-size: 0.82rem;
}

.form { display: flex; flex-direction: column; gap: 14px; }

.field        { display: flex; flex-direction: column; gap: 6px; }
.field-label  { font-size: 0.74rem; font-weight: 600; color: rgba(232,221,208,0.42); letter-spacing: 0.02em; }
.field-input  {
  background: #111009; border: 1px solid rgba(196,169,110,0.14);
  border-radius: 10px; padding: 12px 14px; font-size: 0.88rem; color: #e8ddd0;
  outline: none; font-family: inherit; transition: all 0.15s; width: 100%; box-sizing: border-box;
  min-height: 48px;
}
.field-input::placeholder { color: rgba(232,221,208,0.2); }
.field-input:focus { border-color: rgba(223,107,79,0.4); box-shadow: 0 0 0 3px rgba(223,107,79,0.08); }
.field-input:disabled { opacity: 0.45; }
.field-input--pass { padding-right: 44px; }

.pass-wrap   { position: relative; }
.pass-toggle {
  position: absolute; right: 14px; top: 50%; transform: translateY(-50%);
  background: none; border: none; cursor: pointer; color: rgba(232,221,208,0.25);
  display: flex; align-items: center; transition: color 0.15s;
}
.pass-toggle:hover { color: rgba(232,221,208,0.6); }

.btn-login {
  display: flex; align-items: center; justify-content: center; gap: 8px;
  padding: 14px; border-radius: 11px; border: none; margin-top: 4px;
  background: linear-gradient(135deg, #df6b4f, #b85438);
  color: #faf5ef; font-size: 0.9rem; font-weight: 700; letter-spacing: -0.01em;
  cursor: pointer; min-height: 50px; font-family: inherit;
  box-shadow: 0 4px 22px rgba(223,107,79,0.4);
  transition: opacity 0.15s, transform 0.15s;
}
.btn-login:hover:not(:disabled) { opacity: 0.92; transform: translateY(-1px); }
.btn-login:disabled { opacity: 0.4; cursor: not-allowed; }

.spinner {
  width: 16px; height: 16px;
  border: 2px solid rgba(250,245,239,0.3);
  border-top-color: #faf5ef; border-radius: 50%;
  animation: spin 0.7s linear infinite;
}
@keyframes spin { to { transform: rotate(360deg); } }


</style>
