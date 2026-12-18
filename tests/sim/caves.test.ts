import { describe, expect, it } from 'vitest';
import { CAVES, LEVELS } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { caveMouthAt, mouthNear, openAt } from '../../src/sim/caves';
import { newWorld, type State } from '../../src/sim/state';
import { findStart, key, natural, type Land } from '../../src/sim/world';

const land = (seed: number): Land => ({ seed, origin: findStart(seed), reveals: [] });

/** A mouth a bike reaches in the level 2 band, the nearest to home, or null. */
function bikeMouth(l: Land): { x: number; y: number } | null {
  const { from, to } = LEVELS[2];
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = -to; y <= to; y++)
    for (let x = -to; x <= to; x++) {
      const d = Math.hypot(x, y);
      if (d < from || d > to || (best && d >= best.d) || !caveMouthAt(l, x, y)) continue;
      const beside = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => ['grass', 'sand', 'forest'].includes(natural(l, x + dx!, y + dy!)));
      if (beside) best = { x, y, d };
    }
  return best && { x: best.x, y: best.y };
}

/** The open cells joined to (x, y), side to side, within the window. */
function flood(l: Land, x: number, y: number): Set<string> {
  const seen = new Set([key(x, y)]);
  const queue: [number, number][] = [[x, y]];
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [nx, ny] = [cx + dx, cy + dy];
      if (seen.has(key(nx, ny)) || Math.hypot(nx - x, ny - y) > CAVES.window) continue;
      if (!openAt(l, 1, nx, ny)) continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  return seen;
}

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

describe('caves', () => {
  it('leaves a mouth a bike reaches in the level 2 band on every seed', () => {
    for (let seed = 1; seed <= 40; seed++)
      expect(bikeMouth(land(seed)), `seed ${seed}`).not.toBe(null);
  }, 60_000);

  it('opens the same cells for the same seed, and others for another', () => {
    const a = land(1);
    const m = bikeMouth(a)!;
    const cells = (l: Land) => {
      const out: boolean[] = [];
      for (let y = m.y - 10; y <= m.y + 10; y++)
        for (let x = m.x - 10; x <= m.x + 10; x++) out.push(openAt(l, 1, x, y));
      return out;
    };
    expect(cells(a)).toEqual(cells(land(1)));
    // Another seed's cave lies elsewhere, if anywhere, under the same cells.
    expect(cells({ ...a, seed: 2 })).not.toEqual(cells(a));
    // Far from any mouth, the rock is whole.
    expect(openAt(a, 1, 0, 0)).toBe(false);
  });

  it('opens a joined area of at least CAVES.minOpen cells round each mouth', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const l = land(seed);
      const m = bikeMouth(l)!;
      expect(openAt(l, 1, m.x, m.y)).toBe(true);
      expect(flood(l, m.x, m.y).size, `seed ${seed}`).toBeGreaterThanOrEqual(CAVES.minOpen);
    }
  });

  it('goes in only beside a mouth, walks only the open floor, and comes out at the mouth', () => {
    const s0 = newWorld(1);
    const m = bikeMouth(s0)!;
    expect(apply(s0, { type: 'go-in' })).toEqual({ ok: false, reason: 'No way down here' });
    expect(apply(s0, { type: 'go-out' }).ok).toBe(false);
    // Standing on the ground beside the mouth.
    const at = { ...s0, me: { x: m.x + 0.9, y: m.y, facing: 0 } };
    expect(mouthNear(at, at.me.x, at.me.y)).toEqual(m);
    const below = move(at, { type: 'go-in' });
    expect(below.me).toMatchObject({ x: m.x, y: m.y, depth: 1 });
    expect(apply(below, { type: 'go-in' }).ok).toBe(false);
    // A long walk one way stops at the rock: every place stood on is open.
    let s = below;
    for (let i = 0; i < 40; i++) {
      s = move(s, { type: 'walk', dx: 1, dy: 0.3, seconds: 0.25 });
      expect(openAt(s, 1, Math.round(s.me.x), Math.round(s.me.y))).toBe(true);
    }
    // Nothing on the surface is seen from below.
    expect(s.reveals).toEqual(below.reveals);
    expect(apply(s, { type: 'gather', x: m.x, y: m.y })).toEqual({
      ok: false,
      reason: 'Go out first',
    });
    // Back to the mouth and out, onto the mouth cell on the surface.
    const back = { ...s, me: { ...s.me, x: m.x, y: m.y + 0.5 } };
    const out = move(back, { type: 'go-out' });
    expect(out.me).toEqual({ x: m.x, y: m.y, facing: back.me.facing });
    expect(out.me.depth ?? 0).toBe(0);
  });

  it('leaves a vehicle at the mouth when the rider goes in', () => {
    const s0 = newWorld(1);
    const m = bikeMouth(s0)!;
    const by = { x: m.x + 1, y: m.y };
    const riding: State = {
      ...s0,
      me: { ...by, facing: 0 },
      vehicles: { bike: by },
      riding: 'bike',
    };
    const below = move(riding, { type: 'go-in' });
    expect(below.riding).toBe(null);
    expect(below.vehicles.bike).toEqual(by);
    expect(apply(below, { type: 'ride' }).ok).toBe(false);
  });
});
