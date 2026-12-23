import { describe, expect, it } from 'vitest';
import { BAG, BUILDING_NUMBERS, GATHER, REGROW, SPENT_MOST, VIEW } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import { HAND, isSpent, nearestGather, yieldOf } from '../../src/sim/gather';
import { newWorld, type State } from '../../src/sim/state';
import { disc, key, terrain, type Terrain } from '../../src/sim/world';
import { must, owned, rich, spot } from './helpers';

/** The world with the explorer standing on (x, y). */
const standOn = (state: State, x: number, y: number): State => ({
  ...state,
  me: { x, y, facing: 0 },
});
const cellOf = (state: State, kind: Terrain) => spot(state, (_x, _y, t) => t === kind);

describe('gathering by hand', () => {
  it('says what a cell gives before it is gathered, as gathering gives it', () => {
    const state = rich(1, 0);
    const at = cellOf(state, 'forest');
    const by = standOn(state, at.x, at.y + 1);
    expect(yieldOf(by, at.x, at.y)).toEqual({ wood: GATHER.forest.wood });
    const axe = { ...by, pack: ['stone-axe'] };
    const after = must(axe, { type: 'gather', ...at });
    expect(yieldOf(axe, at.x, at.y)).toEqual({ wood: owned(after, 'wood') });
  });

  it.each([
    ['forest', 'wood'],
    ['rock', 'stone'],
    ['water', 'food'],
    ['grass', 'food'],
  ] as const)('on %s gives %s, within reach', (kind, res) => {
    const state = rich(1, 100);
    const at = cellOf(state, kind);
    const after = must(standOn(state, at.x, at.y + 1), { type: 'gather', ...at });
    const gives = GATHER[kind] as Partial<Record<typeof res, number>>;
    expect(owned(after, res) - owned(state, res)).toBe(gives[res]);
    expect(apply(standOn(state, at.x, at.y + VIEW.reach + 1), { type: 'gather', ...at })).toEqual({
      ok: false,
      reason: 'Too far to reach',
    });
  });

  it('gives nothing on sand, and stops when the pile at camp and the bag are full', () => {
    const sand = cellOf(rich(1, 100), 'sand');
    expect(apply(standOn(rich(1, 100), sand.x, sand.y), { type: 'gather', ...sand })).toEqual({
      ok: false,
      reason: 'Nothing to gather here',
    });
    const laden: State = { ...rich(1, 150), bag: { wood: BAG.places * BAG.stack } };
    const by = (from: number, to: number) => {
      const [x, y] = disc(0, 0, to).find(
        ([x, y]) => Math.hypot(x, y) >= from && terrain(laden, x, y) === 'forest',
      )!;
      return apply(standOn(laden, x, y), { type: 'gather', x, y });
    };
    expect(by(0, BAG.near - 1)).toEqual({ ok: false, reason: 'Wood storage is full' });
    expect(by(BAG.near + 1, 20)).toEqual({ ok: false, reason: 'Your hands are full' });
  });

  it('leaves a cell spent until it grows back', () => {
    const state = rich(1, 100);
    const at = cellOf(state, 'forest');
    const here = standOn(state, at.x, at.y);
    const once = must(here, { type: 'gather', ...at });
    expect(isSpent(once, at.x, at.y)).toBe(true);
    expect(apply(once, { type: 'gather', ...at }).ok).toBe(false);
    expect(apply(advance(once, REGROW.forest - 5), { type: 'gather', ...at }).ok).toBe(false);
    const later = advance(once, REGROW.forest + 1);
    expect(isSpent(later, at.x, at.y)).toBe(false);
    expect(apply(later, { type: 'gather', ...at }).ok).toBe(true);
  });

  it('forgets what has grown back, and never keeps more than it may', () => {
    let state = rich(1, 100);
    const cells = disc(0, 0, 20).filter(([x, y]) => terrain(state, x, y) === 'grass');
    expect(cells.length).toBeGreaterThan(SPENT_MOST);
    for (const [x, y] of cells) {
      const r = apply(standOn(state, x, y), { type: 'gather', x, y });
      if (r.ok) state = { ...r.state, resources: { ...r.state.resources, food: 0 }, bag: {} };
    }
    expect(state.spent.length).toBe(SPENT_MOST);
    const [x, y] = cells.at(-1)!;
    state = must(advance(state, REGROW.grass + 1), { type: 'gather', ...{ x, y } });
    expect(state.spent).toEqual([[key(x, y), state.time]]);
  });

  it('names a verb for every kind it gathers, and offers grass only when nothing else is near', () => {
    for (const kind of Object.keys(GATHER)) expect(HAND[kind as keyof typeof HAND]).toBeTruthy();
    const state = rich(1, 100);
    // On grass beside a tree: something to chop, break or fish, not the grass underfoot.
    const by = spot(
      state,
      (x, y, t) =>
        t === 'grass' && disc(x, y, 1).some(([fx, fy]) => terrain(state, fx, fy) === 'forest'),
    );
    expect(nearestGather(standOn(state, by.x, by.y))?.kind).not.toBe('grass');
    // With no more room for wood, no tree is offered.
    const full = {
      ...state,
      resources: { ...state.resources, wood: 150 },
      bag: { wood: BAG.places * BAG.stack },
    };
    expect(nearestGather(standOn(full, by.x, by.y))?.kind).not.toBe('forest');
  });

  it('a sawmill makes more wood than every tree in reach can give', () => {
    const inReach = disc(0, 0, Math.ceil(VIEW.reach)).filter(
      ([x, y]) => Math.hypot(x, y) <= VIEW.reach,
    ).length;
    const handPerMinute = (GATHER.forest.wood * inReach * 60) / REGROW.forest;
    expect(BUILDING_NUMBERS.sawmill.produces.wood).toBeGreaterThan(handPerMinute);
  });
});

describe('the first hut', () => {
  it.each([1, 2, 3, 4, 5, 6, 7, 8, 9, 10])(
    'is chopped for within three minutes of walking, seed %i',
    (seed) => {
      let s = newWorld(seed);
      expect(s.resources.wood).toBeLessThan(BUILDING_NUMBERS.hut.cost.wood);
      const home = spot(s, (x, y, t) => t === 'grass' && Math.hypot(x, y) <= 2);
      s = must(s, { type: 'build', building: 'hut', ...home });
      const skip = new Set<string>();
      const forests = disc(0, 0, 14).filter(([x, y]) => terrain(s, x, y) === 'forest');
      while (!s.buildings.length && s.time < 180) {
        const [tx, ty] = forests
          .filter(([x, y]) => !skip.has(key(x, y)) && !isSpent(s, x, y))
          .sort(
            (a, b) =>
              Math.hypot(a[0] - s.me.x, a[1] - s.me.y) - Math.hypot(b[0] - s.me.x, b[1] - s.me.y),
          )[0]!;
        const d = Math.hypot(tx - s.me.x, ty - s.me.y);
        if (d <= VIEW.reach) {
          s = advance(must(s, { type: 'gather', x: tx, y: ty }), 1);
          continue;
        }
        const before = s.me;
        s = advance(must(s, { type: 'walk', dx: tx - s.me.x, dy: ty - s.me.y, seconds: 0.5 }), 0.5);
        // Water in the way: try the next tree.
        if (Math.hypot(s.me.x - before.x, s.me.y - before.y) < 0.05) skip.add(key(tx, ty));
      }
      expect(s.buildings.map((b) => b.type)).toEqual(['hut']);
    },
  );
});
