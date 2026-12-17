import type { ComponentChildren } from 'preact';
import { useEffect, useRef } from 'preact/hooks';

interface Props {
  title: string;
  /** The label of the button that closes it. */
  action: string;
  close: () => void;
  children: ComponentChildren;
}

/** A card in the middle of the screen that keeps focus until it is closed. */
export function Modal({ title, action, close, children }: Props) {
  const dialog = useRef<HTMLElement>(null);
  // Focus goes to the dialog itself, so screen readers start at its title and no ring shows.
  useEffect(() => dialog.current?.focus(), []);
  return (
    <div
      class="backdrop"
      // Escape closes it, and so does Enter while the card itself, not a control, has focus.
      onKeyDown={(e) =>
        (e.key === 'Escape' || (e.key === 'Enter' && e.target === dialog.current)) && close()
      }
      // A tap on the dimmed space around the card closes it, as the button does.
      onClick={(e) => e.target === e.currentTarget && close()}
    >
      <section
        ref={dialog}
        tabIndex={-1}
        class="card modal"
        role="dialog"
        aria-modal="true"
        aria-label={title}
      >
        <h2>{title}</h2>
        {children}
        <button class="primary" onClick={close}>
          {action}
        </button>
      </section>
    </div>
  );
}
