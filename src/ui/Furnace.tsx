import { useEffect, useRef, useState } from 'preact/hooks';
import { SMELT } from '../balance';
import type { Action } from '../sim/actions';
import { cannotSmelt, melt } from '../sim/smelt';
import type { State } from '../sim/state';
import { Cost } from './Cost';

/**
 * Working the furnace (run 5): each press of the bellows raises the heat, which falls on its own.
 * Held in the gold it melts; too cold or too hot it only waits.
 */
export function Furnace({ state: s, act }: { state: State; act: (a: Action) => void }) {
  const [now, setNow] = useState({ heat: 0, done: 0, right: false });
  const live = useRef(now);
  const why = cannotSmelt(s);
  const ready = useRef(!why);
  ready.current = !why;
  const poured = useRef(act);
  poured.current = act;
  useEffect(() => {
    let last = performance.now();
    const timer = setInterval(() => {
      const t = performance.now();
      // A page left and come back to does not melt in the meantime.
      const dt = Math.min(0.2, (t - last) / 1000);
      last = t;
      let next = melt(live.current.heat, live.current.done, dt);
      if (!ready.current) next = { ...next, done: 0, right: false };
      if (next.done >= 1) {
        next = { ...next, done: 0 };
        poured.current({ type: 'smelt' });
      }
      live.current = next;
      setNow(next);
    }, 50);
    return () => clearInterval(timer);
  }, []);
  const pump = () => {
    live.current = { ...live.current, heat: Math.min(1, live.current.heat + SMELT.pump) };
    setNow(live.current);
  };
  const [low, high] = SMELT.gold;
  const said =
    why ??
    (now.right
      ? 'Just right: it is melting'
      : now.heat > high
        ? 'Too hot: let it cool'
        : 'Pump the bellows');
  return (
    <div class="furnace" data-testid="furnace" data-heat={now.heat.toFixed(2)}>
      <p>
        A melt takes <Cost cost={SMELT.uses} /> and gives <Cost cost={SMELT.makes} />
      </p>
      <div class="kiln">
        <span class="fire" style={{ transform: `scale(${0.25 + now.heat * 0.95})` }} />
        <span class="pot">
          <i style={{ height: `${100 * now.done}%` }} />
        </span>
        <span class="heat" aria-hidden="true">
          <i class="gold" style={{ bottom: `${100 * low}%`, height: `${100 * (high - low)}%` }} />
          <i class="mark" style={{ bottom: `${100 * now.heat}%` }} />
        </span>
      </div>
      <p class="said" role="status">
        {said}
      </p>
      <button
        class="pump"
        disabled={!!why}
        onPointerDown={pump}
        onKeyDown={(e) => {
          if (!e.repeat && (e.key === 'Enter' || e.key === ' ')) pump();
        }}
      >
        Pump
      </button>
    </div>
  );
}
