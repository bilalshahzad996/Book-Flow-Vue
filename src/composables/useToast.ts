import { ref } from 'vue';

export type ToastType = 'success' | 'error' | 'info';

export interface Toast {
  id: string;
  message: string;
  type: ToastType;
}

// Module-level singleton so every component shares the same toast stack.
const toasts = ref<Toast[]>([]);

export function useToast() {
  function addToast(message: string, type: ToastType = 'info', durationMs = 3800): void {
    const id = `t-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
    toasts.value.push({ id, message, type });
    setTimeout(() => dismiss(id), durationMs);
  }

  function dismiss(id: string): void {
    toasts.value = toasts.value.filter((t) => t.id !== id);
  }

  const success = (msg: string) => addToast(msg, 'success');
  const error   = (msg: string) => addToast(msg, 'error', 5000);
  const info    = (msg: string) => addToast(msg, 'info');

  return { toasts, dismiss, success, error, info };
}
