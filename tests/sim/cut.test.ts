import { describe, expect, it } from 'vitest';
import { BUILDING_NUMBERS, CUT, CUTTING, GATHER, TOOLS } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { blowsFor, cutAt } from '../../src/sim/cut';
import { isSpent } from '../../src/sim/gather';
import { newWorld, type State } from '../../src/sim/state';
import { disc, terrain, type Terrain } from '../../src/sim/world';
import { must, owned, seamBeside } from './helpers';

/** The explorer beside the nearest cell of a kind, `off` cells from its middle. */
function beside(kind: Terrain, off = 1.2) {
  const s = newWorld(1);
  const [x, y] = disc(0, 0, 25)
    .filter(([cx, cy]) => terrain(s, cx, cy) === kind)
    // Inland: a tree at the water's edge may become a bridge instead (cross.test.ts).
    .filter(
      ([cx, cy]) =>
        kind !== 'forest' || disc(cx, cy, 1).every(([a, b]) => terrain(s, a, b) !== 'water'),
    )
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
  return { s: { ...s, me: { x: x + off, y, facing: 0 } } as State, x, y };
}
const blows = (s: State, x: number, y: number, n: number) =>
  Array.from({ length: n }).reduce<State>((w) => must(w, { type: 'strike', x, y }), s);
const lying = (s: State) => s.drops.reduce((n, d) => n + d.n, 0);

describe('cutting by hand', () => {
  it('brings a tree down after enough blows, and its wood lies on the ground', () => {
    const { s, x, y } = beside('forest');
    const almost = blows(s, x, y, CUT.forest.byHand - 1);
    expect(cutAt(almost, x, y)).toEqual({ down: 0, blows: CUT.forest.byHand - 1 });
    expect(almost.drops).toEqual([]);
    const down = must(almost, { type: 'strike', x, y });
    expect(cutAt(down, x, y)).toEqual({ down: 1, blows: 0 });
    expect(lying(down) + down.resources.wood).toBe(GATHER.forest.wood);
    expect(isSpent(down, x, y)).toBe(false);
  });

  it('is picked up by walking over it, each once', () => {
    const { s, x, y } = beside('forest');
    let w = blows(s, x, y, CUT.forest.byHand);
    for (const d of w.drops)
      w = must(
        { ...w, me: { x: d.x, y: d.y, facing: 0 } },
        { type: 'walk', dx: 0.01, dy: 0, seconds: 0.01 },
      );
    expect(w.drops).toEqual([]);
    expect(w.resources.wood).toBe(GATHER.forest.wood);
    expect(w.produced.wood).toBe(GATHER.forest.wood);
  });

  it('leaves the cell spent once every piece is down', () => {
    const { s, x, y } = beside('forest');
    const all = blows(s, x, y, CUT.forest.byHand * CUT.forest.pieces);
    expect(isSpent(all, x, y)).toBe(true);
    expect(all.cut).toEqual({});
    expect(lying(all) + all.resources.wood).toBe(GATHER.forest.wood * CUT.forest.pieces);
    expect(apply(all, { type: 'strike', x, y })).toMatchObject({ ok: false });
  });

  it('takes fewer blows and gives more with the right tool, not with a cart', () => {
    const { s, x, y } = beside('forest');
    expect(blowsFor({ ...s, pack: ['handcart'] }, 'forest')).toBe(CUT.forest.byHand);
    const axe = { ...s, pack: ['stone-axe'] };
    const down = blows(axe, x, y, CUT.forest.blows);
    expect(lying(down) + down.resources.wood).toBe(GATHER.forest.wood * TOOLS['stone-axe'].forest);
  });

  it('leaves what no longer fits on the ground', () => {
    const { s, x, y } = beside('forest');
    const full = { ...blows(s, x, y, CUT.forest.byHand) };
    const [d] = full.drops.length ? full.drops : [{ x, y, res: 'wood' as const, n: 1 }];
    const w = {
      ...full,
      drops: [d!],
      me: { x: d!.x, y: d!.y, facing: 0 },
      resources: { ...full.resources, wood: 99999 },
      bag: { wood: 60 },
    };
    expect(must(w, { type: 'walk', dx: 0.01, dy: 0, seconds: 0.01 }).drops).toHaveLength(1);
  });

  it('breaks a seam below, which falls at the feet', () => {
    const { seed, seam, from } = seamBeside();
    const s: State = {
      ...newWorld(seed),
      pack: ['pickaxe'],
      me: { x: from[0], y: from[1], facing: 0, depth: 1 },
    };
    const after = blows(s, ...seam, CUT.tin.blows);
    expect(after.drops).toEqual([]);
    expect(owned(after, 'ore') + owned(after, 'tin')).toBeGreaterThan(0);
  });

  it('strikes only what can be cut, and within reach', () => {
    const { s, x, y } = beside('water');
    expect(apply(s, { type: 'strike', x, y })).toMatchObject({ ok: false });
    const far = beside('forest', 3);
    expect(apply(far.s, { type: 'strike', x: far.x, y: far.y })).toEqual({
      ok: false,
      reason: 'Too far to reach',
    });
  });

  it('beats waiting: a minute with an axe outdoes ten woodcutters', () => {
    // A third of the time goes on walking to the next trees.
    const perMinute =
      ((60 / CUTTING.every / CUT.forest.blows) *
        GATHER.forest.wood *
        TOOLS['stone-axe'].forest *
        2) /
      3;
    expect(perMinute).toBeGreaterThan(10 * BUILDING_NUMBERS.woodcutter.produces.wood);
  });
});
