import type { Signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';

const SHOW_MS = 6000;

/** Short messages at the top that go away on their own, or on a tap. */
export function Toasts({ toasts }: { toasts: Signal<string[]> }) {
  const first = toasts.value[0];
  useEffect(() => {
    if (!first) return;
    const timer = setTimeout(() => (toasts.value = toasts.value.slice(1)), SHOW_MS);
    return () => clearTimeout(timer);
  }, [first, toasts]);
  if (!first) return null;
  return (
    <div class="toasts" role="status">
      <button class="card toast" onClick={() => (toasts.value = toasts.value.slice(1))}>
        {first}
      </button>
    </div>
  );
}
