<script setup lang="ts">
import { useToast } from '@/composables/useToast';

const { toasts, dismiss } = useToast();
</script>

<template>
  <Teleport to="body">
    <div class="toast-stack" aria-live="polite" aria-atomic="false">
      <TransitionGroup name="toast">
        <div
          v-for="toast in toasts"
          :key="toast.id"
          class="toast-item"
          :class="`toast-item--${toast.type}`"
          role="alert"
        >
          <span class="toast-icon">
            <svg v-if="toast.type === 'success'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><polyline points="20 6 9 17 4 12"/></svg>
            <svg v-else-if="toast.type === 'error'" width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 8v4M12 16h.01"/></svg>
            <svg v-else width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="12" r="9"/><path d="M12 16v-4M12 8h.01"/></svg>
          </span>
          <span class="toast-message">{{ toast.message }}</span>
          <button class="toast-dismiss" :aria-label="`Dismiss`" @click="dismiss(toast.id)">
            <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><path d="M18 6 6 18M6 6l12 12"/></svg>
          </button>
        </div>
      </TransitionGroup>
    </div>
  </Teleport>
</template>

<style scoped>
.toast-stack {
  position: fixed;
  top: 20px;
  right: 20px;
  z-index: 9999;
  display: flex;
  flex-direction: column;
  gap: 8px;
  pointer-events: none;
  width: 320px;
}

@media (max-width: 639px) {
  .toast-stack {
    top: auto;
    bottom: 80px;
    left: 12px;
    right: 12px;
    width: auto;
  }
}

.toast-item {
  display: flex;
  align-items: center;
  gap: 10px;
  padding: 13px 14px;
  border-radius: 11px;
  font-size: 0.82rem;
  font-weight: 500;
  pointer-events: auto;
  backdrop-filter: blur(16px);
  box-shadow: 0 8px 30px rgba(0,0,0,0.4), 0 1px 3px rgba(0,0,0,0.2);
  border: 1px solid transparent;
  font-family: 'Space Grotesk', -apple-system, sans-serif;
}

.toast-item--success { background: rgba(29,46,34,0.98); color: #6db888; border-color: rgba(109,184,136,0.2); }
.toast-item--error   { background: rgba(46,25,22,0.98); color: #e8906e; border-color: rgba(223,107,79,0.25); }
.toast-item--info    { background: rgba(35,31,27,0.98); color: #c4a96e; border-color: rgba(196,169,110,0.18); }

.toast-icon    { flex-shrink: 0; display: flex; align-items: center; }
.toast-message { flex: 1; line-height: 1.4; }
.toast-dismiss {
  flex-shrink: 0; background: none; border: none; cursor: pointer;
  opacity: 0.35; color: inherit; padding: 3px; border-radius: 4px;
  display: flex; align-items: center; transition: opacity 0.15s;
}
.toast-dismiss:hover { opacity: 0.75; }

.toast-enter-active { transition: all 0.28s cubic-bezier(0.34, 1.3, 0.64, 1); }
.toast-leave-active { transition: all 0.2s ease-in; }
.toast-enter-from, .toast-leave-to { opacity: 0; transform: translateY(-12px) scale(0.96); }
@media (max-width: 639px) {
  .toast-enter-from, .toast-leave-to { transform: translateY(12px) scale(0.96); }
}
.toast-move { transition: transform 0.22s ease; }
</style>
