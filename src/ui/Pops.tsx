import type { Signal } from '@preact/signals';

export interface Pop {
  id: number;
  text: string;
  x: number;
  y: number;
}

/** Little "+2 wood" texts that float up from where something was gathered. */
export function Pops({ pops }: { pops: Signal<Pop[]> }) {
  return (
    <div class="pops" aria-hidden="true">
      {pops.value.map((p) => (
        <span key={p.id} class="pop" style={{ left: `${p.x}px`, top: `${p.y}px` }}>
          {p.text}
        </span>
      ))}
    </div>
  );
}
