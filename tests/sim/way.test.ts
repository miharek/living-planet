import { describe, expect, it } from 'vitest';
import { VIEW } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { newWorld, type State } from '../../src/sim/state';
import { wayTo } from '../../src/sim/way';
import { disc, terrain } from '../../src/sim/world';

/** Walks a way as the app does: straight to each corner in turn. */
function follow(s: State, path: { x: number; y: number }[]): State {
  for (const p of path)
    for (let i = 0; i < 400 && Math.hypot(p.x - s.me.x, p.y - s.me.y) > 0.15; i++) {
      const r = apply(s, { type: 'walk', dx: p.x - s.me.x, dy: p.y - s.me.y, seconds: 0.1 });
      if (r.ok) s = r.state;
    }
  return s;
}

describe('the way to a tapped place', () => {
  it('leads round water on foot, on many seeds, to where it says it ends', () => {
    let round = 0;
    for (const seed of [1, 2, 3, 4]) {
      const s = newWorld(seed);
      const spots = disc(0, 0, 9).filter(([x, y]) => terrain(s, x, y) === 'forest');
      for (const [x, y] of spots.filter((_, i) => i % 6 === 0)) {
        const { path, short } = wayTo(s, x, y);
        if (path.length > 1) round++;
        const { me } = follow(s, path);
        expect(Math.hypot(me.x - x, me.y - y), `seed ${seed} to ${x},${y}`).toBeLessThan(
          short + 0.3,
        );
      }
    }
    expect(round).toBeGreaterThan(3);
  });

  it('ends at the shore of the water tapped, and says how far short that is', () => {
    const s = newWorld(1);
    const [x, y] = disc(0, 0, 12)
      .filter(([cx, cy]) => disc(cx, cy, 1).every(([a, b]) => terrain(s, a, b) === 'water'))
      .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
    const { path, short } = wayTo(s, x, y);
    expect(short).toBeGreaterThan(0.9);
    expect(short).toBeLessThan(VIEW.way);
    const end = path.at(-1)!;
    expect(terrain(s, Math.round(end.x), Math.round(end.y))).not.toBe('water');
  });
});
