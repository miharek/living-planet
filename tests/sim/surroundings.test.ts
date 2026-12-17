import { describe, expect, it } from 'vitest';
import { surroundings } from '../../src/sim/buildings';
import { rates } from '../../src/sim/economy';
import { crowding, placeReasons } from '../../src/ui/text';
import { findHere } from '../../src/sim/finds';
import type { State } from '../../src/sim/state';
import { AROUND, key, revealed, terrain } from '../../src/sim/world';
import { around, must, place, rich, spot as anySpot } from './helpers';

/** An empty tile with no find on it, where a building can go. */
const spot = (s: State, test: Parameters<typeof anySpot>[1]) =>
  anySpot(s, (x, y, t) => !findHere(s, x, y) && test(x, y, t));

/** The first seed with grass beside each number of forests the test needs, near the start. */
const SEED = Array.from({ length: 40 }, (_, i) => i + 1).find((seed) =>
  [1, 2, 3, 4, 6].every((n) => {
    try {
      const s = rich(seed);
      return !!spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === n);
    } catch {
      return false;
    }
  }),
);

/** A world with one hut, so one building gets a helper. */
const base = (): State => place(rich(SEED), 'hut');

describe('surroundings (SPEC section 12)', () => {
  it('make a woodcutter 25% faster for each forest beyond the first, up to 75%', () => {
    const s = base();
    const land = revealed(s);
    for (const [count, factor] of [
      [1, 1],
      [2, 1.25],
      [3, 1.5],
      [4, 1.75],
      [6, 1.75],
    ] as const) {
      const at = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === count);
      expect(surroundings(s, 'woodcutter', at.x, at.y, land), `${count} forests`).toBe(factor);
      const built = must(s, { type: 'build', building: 'woodcutter', ...at });
      expect(rates(built).wood, `${count} forests`).toBe(8 * factor);
    }
  });

  it('count only explored land', () => {
    const s = base();
    const at = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') >= 3);
    const alone: State = {
      ...s,
      reveals: [
        [at.x, at.y, 0],
        [at.x + 1, at.y, 0],
      ],
    };
    expect(surroundings(alone, 'woodcutter', at.x, at.y, revealed(alone))).toBe(1);
  });

  it('leave buildings that need no terrain, or only land, as they are', () => {
    const s = base();
    const land = revealed(s);
    const grass = spot(s, (_x, _y, t) => t === 'grass');
    expect(surroundings(s, 'farm', grass.x, grass.y, land)).toBe(1);
    expect(surroundings(s, 'hut', grass.x, grass.y, land)).toBe(1);
    const water = spot(s, (_x, _y, t) => t === 'water');
    expect(surroundings(s, 'harbour', water.x, water.y, land)).toBe(1);
  });

  // Review 16: producers packed side by side all counted the same tiles, so placement hardly
  // mattered. Now a tile is shared: beside two buildings that need it, it counts half for each.
  describe('shared', () => {
    const land = (s: State) => revealed(s);
    const forests = (s: State, x: number, y: number) =>
      AROUND.map(([dx, dy]) => key(x + dx, y + dy)).filter((k) => {
        const [fx, fy] = k.split(',').map(Number) as [number, number];
        return land(s).has(k) && terrain(s, fx, fy) === 'forest';
      });
    const factor = (share: number) => 1 + 0.25 * Math.min(3, Math.max(0, share - 1));

    const add = (
      s: State,
      type: 'woodcutter' | 'sawmill' | 'quarry',
      at: { x: number; y: number },
    ) => ({ ...s, buildings: [...s.buildings, { type, ...at }] }) as State;

    it('split a tile between the buildings beside it that need it', () => {
      const s = base();
      const a = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === 4);
      const one = add(s, 'woodcutter', a);
      expect(surroundings(one, 'woodcutter', a.x, a.y, land(one))).toBe(1.75);
      const mine = new Set(forests(one, a.x, a.y));
      const b = spot(
        one,
        (x, y, t) =>
          (t === 'grass' || t === 'sand') &&
          forests(one, x, y).filter((k) => mine.has(k)).length === 2,
      );
      const two = add(one, 'woodcutter', b);
      // Two of A's four forests are shared, so they count half: 2 + 1 = 3 forests.
      expect(surroundings(two, 'woodcutter', a.x, a.y, land(two))).toBe(factor(4 - 1));
      const theirs = forests(two, b.x, b.y).length;
      expect(surroundings(two, 'woodcutter', b.x, b.y, land(two))).toBe(factor(theirs - 1));
    });

    it('show a new building what it would get, sharing with those already there', () => {
      const s = base();
      const a = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') >= 3);
      const one = add(s, 'woodcutter', a);
      const mine = new Set(forests(one, a.x, a.y));
      // Two to four forests, so sharing one shows below the 75% cap.
      const b = spot(one, (x, y, t) => {
        const near = forests(one, x, y);
        return (
          (t === 'grass' || t === 'sand') &&
          near.length >= 2 &&
          near.length <= 4 &&
          near.some((k) => mine.has(k))
        );
      });
      const before = surroundings(one, 'sawmill', b.x, b.y, land(one));
      const two = add(one, 'sawmill', b);
      expect(surroundings(two, 'sawmill', b.x, b.y, land(two))).toBe(before);
      expect(before).toBeLessThan(surroundings(s, 'sawmill', b.x, b.y, land(s)));
    });

    it('is shared by every kind that needs it, and only by those', () => {
      const s = base();
      const a = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === 4);
      const alone = surroundings(s, 'woodcutter', a.x, a.y, land(s));
      const mine = new Set(forests(s, a.x, a.y));
      const b = spot(
        s,
        (x, y, t) =>
          (x !== a.x || y !== a.y) &&
          (t === 'grass' || t === 'sand') &&
          forests(s, x, y).some((k) => mine.has(k)),
      );
      expect(surroundings(add(s, 'quarry', b), 'woodcutter', a.x, a.y, land(s))).toBe(alone);
      const sawmill = add(s, 'sawmill', b);
      expect(surroundings(sawmill, 'woodcutter', a.x, a.y, land(s))).toBeLessThan(alone);
    });

    it('never takes away the base output, however crowded', () => {
      const s = base();
      const a = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === 1);
      const [fx, fy] = forests(s, a.x, a.y)[0]!.split(',').map(Number) as [number, number];
      const crowd = AROUND.map(([dx, dy]) => ({ x: fx + dx, y: fy + dy })).map((p) => ({
        type: 'woodcutter' as const,
        ...p,
      }));
      const packed = { ...s, buildings: [...s.buildings, ...crowd] };
      expect(surroundings(packed, 'woodcutter', a.x, a.y, land(s))).toBe(1);
    });
  });

  it('fall when the forest beside a woodcutter is cleared', () => {
    const s = base();
    const at = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === 3);
    let built = must(s, { type: 'build', building: 'woodcutter', ...at });
    expect(rates(built).wood).toBe(12);
    const forest = spot(
      built,
      (x, y, t) =>
        t === 'forest' &&
        !findHere(built, x, y) &&
        Math.max(Math.abs(x - at.x), Math.abs(y - at.y)) === 1,
    );
    built = must(built, { type: 'clear', ...forest });
    expect(rates(built).wood).toBe(10);
  });
});

describe('the sheet says when terrain is shared', () => {
  it('names the share, and says so even when sharing leaves no bonus', () => {
    const s = base();
    const a = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === 4);
    const one = { ...s, buildings: [...s.buildings, { type: 'woodcutter' as const, ...a }] };
    const wc = one.buildings.at(-1)!;
    expect(placeReasons(one, wc, revealed(one))).toEqual(['75% more for the forest around it']);
    // Crowd every forest tile it touches, so each counts an eighth or less.
    const crowd = AROUND.flatMap(([dx, dy]) => {
      const [x, y] = [a.x + dx, a.y + dy];
      if (terrain(one, x, y) !== 'forest') return [];
      return AROUND.map(([ex, ey]) => ({ type: 'sawmill' as const, x: x + ex, y: y + ey }));
    }).filter((p) => !(p.x === a.x && p.y === a.y));
    const packed = { ...one, buildings: [...one.buildings, ...crowd] };
    expect(placeReasons(packed, wc, revealed(packed))).toEqual([
      'nothing more for the forest it shares',
    ]);
  });
});

describe('a build card says what the buildings beside it would lose', () => {
  it('is what the island makes less, not counting the new building itself', () => {
    const s = base();
    const a = spot(s, (x, y, t) => t === 'grass' && around(s, x, y, 'forest') === 4);
    const one = must(s, { type: 'build', building: 'woodcutter', ...a });
    const forestsOf = (x: number, y: number) =>
      AROUND.filter(([dx, dy]) => terrain(one, x + dx, y + dy) === 'forest').map(
        ([dx, dy]) => `${x + dx},${y + dy}`,
      );
    const mine = new Set(forestsOf(a.x, a.y));
    const b = spot(
      one,
      (x, y, t) =>
        (t === 'grass' || t === 'sand') && forestsOf(x, y).filter((k) => mine.has(k)).length === 2,
    );
    // A's four forests become three: 8 * 1.75 = 14 falls to 8 * 1.5 = 12.
    expect(crowding(one, { type: 'woodcutter', ...b })).toEqual({ wood: 2 });
    expect(crowding(one, { type: 'quarry', ...b })).toEqual({});
    expect(crowding(s, { type: 'woodcutter', ...b })).toEqual({});
  });
});
