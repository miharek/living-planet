import { describe, expect, it } from 'vitest';
import { AWAY_CAP_SECONDS, BUILDING_NUMBERS, LEVELS } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { caveMouthAt, caveOf, mouthsFrom, openBelow, seamAt, type Cave } from '../../src/sim/caves';
import { advance } from '../../src/sim/economy';
import { awayReport } from '../../src/sim/explore';
import { linked, machineWhy } from '../../src/sim/machines';
import { placeName } from '../../src/sim/names';
import { missing, RECIPES } from '../../src/sim/recipes';
import { newWorld, type Placed, type State } from '../../src/sim/state';
import { key } from '../../src/sim/world';
import { must, rich, laden } from './helpers';

const RATE = BUILDING_NUMBERS.mine.machine;
const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The nearest mouth to home in the level 2 band. */
function mouthOf(s: State): { x: number; y: number } {
  const { from, to } = LEVELS[2];
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = -to; y <= to; y++)
    for (let x = -to; x <= to; x++) {
      const d = Math.hypot(x, y);
      if (d < from || d > to || (best && d >= best.d) || !caveMouthAt(s, x, y)) continue;
      best = { x, y, d };
    }
  return { x: best!.x, y: best!.y };
}

/**
 * A cave with a seam beside its floor (`joined`), and a seam cut off from the floor by one
 * cell of plain rock (`cut`, behind `gap`), on the first seed that has both.
 */
function fixture() {
  for (let seed = 1; seed <= 40; seed++) {
    const r = rich(seed, 500);
    const s = { ...r, resources: { ...r.resources, metal: 500 }, pack: ['pickaxe'] };
    const cave: Cave = caveOf(s, 1, mouthOf(s));
    const floor = [...cave.open].map((k) => k.split(',').map(Number) as [number, number]);
    const next = ([x, y]: [number, number]) =>
      STEPS.map(([dx, dy]) => [x + dx, y + dy] as [number, number]);
    const solid = ([x, y]: [number, number]) => !openBelow(s, 1, x, y);
    let joined: [number, number] | undefined;
    let cut: [number, number] | undefined;
    let gap: [number, number] | undefined;
    let by: [number, number] | undefined;
    for (const f of floor)
      for (const n of next(f)) {
        if (!solid(n)) continue;
        if (!joined && seamAt(s, 1, ...n)) joined = n;
        if (cut || seamAt(s, 1, ...n)) continue;
        const behind = next(n).find((c) => seamAt(s, 1, ...c) && next(c).every(solid));
        if (behind) [cut, gap, by] = [behind, n, f];
      }
    if (joined && cut && gap && by)
      return { s, cave, joined, cut, gap, by, from: floorBeside(joined) };
    function floorBeside(c: [number, number]) {
      return next(c).find((n) => cave.open.has(key(...n)))!;
    }
  }
  throw new Error('no seed has both seams');
}

const F = fixture();
/** A world with a mine at `at`, and a storehouse by the mouth if `stored`. */
function withMine(at: [number, number], stored = true): State {
  const mine: Placed = { type: 'mine', x: at[0], y: at[1], depth: 1 };
  const store: Placed = { type: 'storehouse', x: F.cave.mouth.x + 1, y: F.cave.mouth.y };
  return { ...F.s, buildings: stored ? [mine, store] : [mine] };
}
const gives = (at: [number, number]) => (seamAt(F.s, 1, ...at) === 'tin' ? 'tin' : 'ore');

describe('the mine (run 3, cycle 3)', () => {
  it('is known from the start and set down only on a seam below, in reach', () => {
    expect(RECIPES.mine.known).toBe(true);
    const up = F.s;
    expect(missing(up, 'mine')).toContain('A seam in a cave wall within reach');
    expect(apply(up, { type: 'craft', recipe: 'mine', x: 2, y: 0 }).ok).toBe(false);
    const by = laden({ ...F.s, me: { x: F.from[0], y: F.from[1], facing: 0, depth: 1 } });
    expect(missing(by, 'mine')).toEqual([]);
    // Not on the open floor.
    expect(apply(by, { type: 'craft', recipe: 'mine', x: F.from[0], y: F.from[1] })).toEqual({
      ok: false,
      reason: 'A mine goes on a seam in a cave wall',
    });
    const after = must(by, { type: 'craft', recipe: 'mine', x: F.joined[0], y: F.joined[1] });
    expect(after.buildings.at(-1)).toEqual({
      type: 'mine',
      x: F.joined[0],
      y: F.joined[1],
      depth: 1,
    });
    // Only one on a seam.
    expect(apply(after, { type: 'craft', recipe: 'mine', x: F.joined[0], y: F.joined[1] }).ok).toBe(
      false,
    );
    // Other things are still set down up on the surface only.
    expect(apply(by, { type: 'craft', recipe: 'campfire', x: F.from[0], y: F.from[1] }).ok).toBe(
      false,
    );
  });

  it('joined to its mouth, with a store by the mouth, digs its seam a minute', () => {
    const s = withMine(F.joined);
    expect(linked(s)[0]).toBe(true);
    expect(machineWhy(s, 0)).toBe(null);
    const res = gives(F.joined);
    const after = advance(s, 60);
    expect(after.resources[res] - s.resources[res]).toBeCloseTo(RATE.makes.ore, 5);
    expect(s.resources.wood - after.resources.wood).toBeGreaterThan(0);
  });

  it('with its mouth far from the stores makes nothing, and says why', () => {
    const s = withMine(F.joined, false);
    expect(linked(s)[0]).toBe(false);
    expect(machineWhy(s, 0)).toBe(
      'The mouth is too far from your stores: set a store or a belt near it.',
    );
    expect(advance(s, 600).resources[gives(F.joined)]).toBe(s.resources[gives(F.joined)]);
  });

  it('cut off by solid rock makes nothing and says why; digging the gap links it', () => {
    const s = withMine(F.cut);
    expect(linked(s)[0]).toBe(false);
    expect(machineWhy(s, 0)).toBe(
      'Solid rock lies between it and the cave mouth: dig a way through.',
    );
    const res = gives(F.cut);
    expect(advance(s, 600).resources[res]).toBe(s.resources[res]);
    const dug = must(
      { ...s, me: { x: F.by[0], y: F.by[1], facing: 0, depth: 1 } },
      {
        type: 'dig',
        x: F.gap[0],
        y: F.gap[1],
      },
    );
    expect(linked(dug)[0]).toBe(true);
    expect(advance(dug, 600).resources[res]).toBeGreaterThan(dug.resources[res]);
  });

  it('works through 8 hours away: adds ore, names the cave, and loses nothing', () => {
    const s = withMine(F.joined);
    const after = advance(s, AWAY_CAP_SECONDS);
    const res = gives(F.joined);
    expect(after.resources[res]).toBeGreaterThan(s.resources[res]);
    expect(after.buildings).toEqual(s.buildings);
    const report = awayReport(s, after);
    const cave = placeName(s, 'cave', F.cave.mouth.x, F.cave.mouth.y);
    expect(report.mined).toEqual([{ cave, res, n: after.produced[res] - s.produced[res] }]);
  });

  it('stands below: it covers no surface cell and is no surface machine', () => {
    const s = withMine(F.cut);
    // A storehouse over the mine's own cell does not link it: only the mouth does.
    const odd = {
      ...s,
      buildings: [...s.buildings, { type: 'storehouse' as const, x: F.cut[0] + 1, y: F.cut[1] }],
    };
    expect(linked(odd)[0]).toBe(false);
    expect(newWorld(1).buildings.some((b) => b.depth)).toBe(false);
  });
});

describe('a mine at depth 2 (run 3, cycle 4)', () => {
  it('links up through the way down and out through the mouth', () => {
    const deep = caveOf(F.s, 2, F.cave.mouth);
    // A seam beside the floor at depth 2.
    const seam = [...deep.open]
      .map((k) => k.split(',').map(Number) as [number, number])
      .flatMap(([x, y]) => STEPS.map(([dx, dy]) => [x + dx, y + dy] as [number, number]))
      .find((c) => seamAt(F.s, 2, ...c));
    expect(seam).toBeTruthy();
    const mine: Placed = { type: 'mine', x: seam![0], y: seam![1], depth: 2 };
    const store: Placed = { type: 'storehouse', x: F.cave.mouth.x + 1, y: F.cave.mouth.y };
    const s = { ...F.s, buildings: [mine, store] };
    expect(mouthsFrom(s, 2, ...seam!)).toContainEqual(F.cave.mouth);
    expect(linked(s)[0]).toBe(true);
    const res = seamAt(F.s, 2, ...seam!) === 'tin' ? 'tin' : 'ore';
    expect(advance(s, 60).resources[res]).toBeGreaterThan(s.resources[res]);
    // With no store by the mouth, it says so.
    expect(linked({ ...s, buildings: [mine] })[0]).toBe(false);
  });
});
