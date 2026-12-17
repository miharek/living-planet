import { describe, expect, it } from 'vitest';
import { VIEW, WALK } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { canBuild } from '../../src/sim/buildings';
import { advance, helpers, rates } from '../../src/sim/economy';
import { findHere } from '../../src/sim/finds';
import { cannotGather } from '../../src/sim/gather';
import { nearX, W } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { disc, key, revealed, terrain } from '../../src/sim/world';

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

/** Walks straight at (x, y) until within `near` cells, the clock running as it goes. */
function walkTo(s: State, x: number, y: number, near = 0.3): State {
  for (let i = 0; i < 400; i++) {
    const d = Math.hypot(x - s.me.x, y - s.me.y);
    if (d <= near) return s;
    const seconds = Math.min(WALK.longest, d / WALK.speed);
    const after = move(s, { type: 'walk', dx: x - s.me.x, dy: y - s.me.y, seconds });
    if (after.me.x === s.me.x && after.me.y === s.me.y) return s;
    s = advance(after, seconds);
  }
  return s;
}

describe('the town on the planet (P1b)', () => {
  it('builds on land reached on foot, and not before', () => {
    let s = newWorld(1);
    const open = (st: State) =>
      disc(12, 0, 3).find(([x, y]) => canBuild(st, 'hut', x, y) === null) ??
      disc(12, 0, 3).find(([x, y]) => terrain(st, x, y) === 'grass');
    const [hx, hy] = open(s)!;
    expect(canBuild(s, 'hut', hx, hy)).toBe('Explore this land first');
    s = walkTo(s, hx, hy, 1.5);
    expect(canBuild(s, 'hut', hx, hy)).toBeNull();
    s = move(s, { type: 'build', building: 'hut', x: hx, y: hy });
    expect(s.plans.length + s.buildings.length).toBe(1);
  });

  it('finds reached on foot can be searched, and go into the journal as found by you', () => {
    for (const seed of [1, 2, 3]) {
      let s = newWorld(seed);
      const find = disc(0, 0, 30)
        .filter(([x, y]) => findHere(s, x, y))
        .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
      s = walkTo(s, find[0], find[1], 1);
      if (Math.hypot(find[0] - s.me.x, find[1] - s.me.y) > 4) continue; // water between
      expect(revealed(s).has(key(...find))).toBe(true);
      expect(s.journal.some((e) => e.x === find[0] && e.y === find[1] && e.by === 'You')).toBe(
        true,
      );
      s = move(s, { type: 'search', x: find[0], y: find[1] });
      expect(s.found).toContain(key(...find));
      return;
    }
    throw new Error('No find reached on foot on seeds 1 to 3');
  });

  it('walking over land already explored adds nothing to the journal or the reveals', () => {
    let s = newWorld(1);
    s = walkTo(s, 10, 0);
    s = walkTo(s, 0, 0);
    const [reveals, journal] = [s.reveals.length, s.journal.length];
    s = walkTo(s, 10, 0);
    expect(s.reveals.length).toBe(reveals);
    expect(s.journal.length).toBe(journal);
    // And a place is written once, however many walks see it.
    expect(new Set(s.journal.map((e) => key(e.x, e.y))).size).toBe(s.journal.length);
  });

  it('explores along the way around the world: half a world east can take a hut', () => {
    let s = newWorld(21);
    let gone = 0;
    let built = false;
    while (gone < W) {
      const before = s.me.x;
      s = move(s, { type: 'walk', dx: 1, dy: 0, seconds: Math.min(1, (W - gone) / WALK.speed) });
      let step = nearX(s.me.x - before);
      // Boats come later: where the sea stops the walker, the test carries them over it.
      if (step < 1e-6) {
        s = { ...s, me: { ...s.me, x: nearX(s.me.x + 1) } };
        step = 1;
      }
      gone += step;
      if (!built && gone > W / 2 && terrain(s, Math.round(s.me.x), 1) === 'grass') {
        built = canBuild(s, 'hut', Math.round(s.me.x), 1) === null;
      }
    }
    expect(built).toBe(true);
    expect(Math.abs(nearX(s.me.x))).toBeLessThan(1e-6);
  });

  it('a new player walks, gathers, builds a hut and sees a helper work within five minutes', () => {
    let s = newWorld(1);
    const trees = disc(0, 0, 14)
      .filter(([x, y]) => terrain(s, x, y) === 'forest')
      .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));
    for (const [x, y] of trees) {
      if (s.resources.wood >= 25) break;
      s = walkTo(s, x, y, VIEW.reach - 0.2);
      if (cannotGather(s, x, y) === null) s = move(s, { type: 'gather', x, y });
    }
    expect(s.resources.wood).toBeGreaterThanOrEqual(25);
    const near = disc(Math.round(s.me.x), Math.round(s.me.y), 4);
    const cutter = near.find(([x, y]) => canBuild(s, 'woodcutter', x, y) === null)!;
    s = move(s, { type: 'build', building: 'woodcutter', x: cutter[0], y: cutter[1] });
    const hut = near.find(([x, y]) => canBuild(s, 'hut', x, y) === null)!;
    s = move(s, { type: 'build', building: 'hut', x: hut[0], y: hut[1] });
    for (let i = 0; i < 60 && helpers(s).used === 0; i++) s = advance(s, 1);
    expect(s.buildings.map((b) => b.type).sort()).toEqual(['hut', 'woodcutter']);
    expect(helpers(s).used).toBe(1);
    expect(rates(s).wood).toBeGreaterThan(0);
    const wood = s.resources.wood;
    s = advance(s, 30);
    expect(s.resources.wood).toBeGreaterThan(wood);
    expect(s.time).toBeLessThan(5 * 60);
  });
});
