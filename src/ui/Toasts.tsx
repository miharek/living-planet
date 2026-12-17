import type { Signal } from '@preact/signals';
import { useEffect } from 'preact/hooks';

const SHOW_MS = 6000;
/** With more waiting behind it, a toast shows for this long instead. */
const BUSY_MS = 3000;

/** Short messages at the top that go away on their own, or on a tap. */
export function Toasts({ toasts }: { toasts: Signal<string[]> }) {
  const first = toasts.value[0];
  const busy = toasts.value.length > 1;
  useEffect(() => {
    if (!first) return;
    const timer = setTimeout(
      () => (toasts.value = toasts.value.slice(1)),
      busy ? BUSY_MS : SHOW_MS,
    );
    return () => clearTimeout(timer);
  }, [first, busy, toasts]);
  if (!first) return null;
  // On a phone, below the title card, whose height changes with what it shows, so its bars
  // stay in sight. On a wide screen the card is to one side.
  const card =
    innerWidth < 720 && document.querySelector('.title-card')?.getBoundingClientRect().bottom;
  return (
    <div class="toasts" role="status" style={card ? { top: `${card + 8}px` } : undefined}>
      <button class="card toast" onClick={() => (toasts.value = toasts.value.slice(1))}>
        {first}
      </button>
    </div>
  );
}
