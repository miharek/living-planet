import { describe, expect, it } from 'vitest';
import { FIND_CHANCE, FIND_MIN_DISTANCE, FINDS, RARE_FIND, SITES } from '../../src/balance';
import { apply, cannotSearch, leftBehind } from '../../src/sim/actions';
import { exploreCost } from '../../src/sim/explore';
import { canBuild } from '../../src/sim/buildings';
import {
  FIND_NAMES,
  findAt,
  findBonus,
  findGifts,
  lastingBonus,
  siteBoost,
} from '../../src/sim/finds';
import { rates } from '../../src/sim/economy';
import { fromSave, toSave } from '../../src/save/format';
import { newWorld, type State } from '../../src/sim/state';
import { disc, revealed, terrain } from '../../src/sim/world';
import { placeReasons } from '../../src/ui/text';
import { must, near, place, rich } from './helpers';
import { needOf, planAt } from '../../src/sim/plans';

/** The world with everything within `radius` of the start explored. */
const opened = (state: State, radius = 30): State => ({ ...state, reveals: [[0, 0, radius]] });

/** Every find on land within `radius` of the start, nearest first. Wrecks and reefs lie on
 * water and are searched from a boat: tests/sim/wrecks.test.ts. */
function findsNear(state: State, radius = 30) {
  return disc(0, 0, radius)
    .map(([x, y]) => ({ x, y, find: findAt(state, x, y) }))
    .filter((f) => f.find !== null && terrain(state, f.x, f.y) !== 'water')
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
}

describe('finds', () => {
  it('come from the seed: the same world always has the same finds', () => {
    const a = findsNear(newWorld(7));
    expect(findsNear(newWorld(7))).toEqual(a);
    expect(findsNear(newWorld(8))).not.toEqual(a);
  });

  it('lie only on their own terrain, never on water, and never near the start', () => {
    for (const seed of [1, 2, 3, 4, 5]) {
      const s = newWorld(seed);
      for (const { x, y, find } of findsNear(s)) {
        expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(FIND_MIN_DISTANCE);
        expect(FINDS[find!].on as readonly string[]).toContain(terrain(s, x, y));
      }
    }
  });

  it('are rare: about FIND_CHANCE of the land tiles far enough out', () => {
    let land = 0;
    let found = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = newWorld(seed);
      for (const [x, y] of disc(0, 0, 30)) {
        if (Math.hypot(x, y) < FIND_MIN_DISTANCE || terrain(s, x, y) === 'water') continue;
        land++;
        if (findAt(s, x, y)) found++;
      }
    }
    expect(found / land).toBeGreaterThan(FIND_CHANCE * 0.7);
    expect(found / land).toBeLessThan(FIND_CHANCE * 1.3);
  });

  it('give more the farther out they are', () => {
    const near = findGifts('ruins', 5, 0);
    const far = findGifts('ruins', 25, 0);
    expect(near.stone).toBeGreaterThanOrEqual(FINDS.ruins.gives.stone);
    expect(far.stone!).toBeGreaterThan(near.stone!);
    expect(Number.isInteger(far.stone)).toBe(true);
  });

  // Review 16: supplies in finds paid for exploring many times over (76 to 90 per explore
  // with star paths, against a cost of 20 to 58), so camps stopped mattering. Supplies in finds
  // are halved and do not grow with distance: exploring far costs supplies, finds soften it.
  it('give supplies that do not grow with distance', () => {
    expect(findGifts('cairn', 40, 0).supplies).toBe(FINDS.cairn.gives.supplies);
    expect(findGifts('ruins', 30, 0).supplies).toBe(FINDS.ruins.gives.supplies);
    expect(findGifts('ruins', 30, 0).stone).toBeGreaterThan(FINDS.ruins.gives.stone);
  });

  it('never pay for exploring: supplies found per explore are under its cost', () => {
    for (const [lo, hi] of [
      [15, 25],
      [25, 40],
      [40, 60],
    ]) {
      let tiles = 0;
      let supplies = 0;
      for (const seed of [1, 2, 3]) {
        const w = newWorld(seed);
        for (const [x, y] of disc(0, 0, hi!)) {
          const d = Math.hypot(x, y);
          if (d < lo! || d >= hi! || terrain(w, x, y) === 'water') continue;
          tiles++;
          const f = findAt(w, x, y);
          if (f) supplies += findGifts(f, x, y).supplies ?? 0;
        }
      }
      // An explore with star paths reveals about 44 new tiles. Measured: 9.5 against 10,
      // 10.5 against 16 and 10.1 against 24 (it was 47, 76 and 87).
      expect((supplies / tiles) * 44, `${lo}-${hi}`).toBeLessThan(exploreCost(lo!, 0));
    }
  });

  // Review 15: gifts grew without end, so pushing straight out paid for itself many times
  // over (a ruin 721 tiles out gave 2,178 stone). They stop growing 40 tiles out.
  it('stop growing 40 tiles out, at 4.5 times what they hold', () => {
    expect(findGifts('ruins', 40, 0).stone).toBe(FINDS.ruins.gives.stone * 4.5);
    expect(findGifts('ruins', 721, 0)).toEqual(findGifts('ruins', 40, 0));
    expect(findGifts('ruins', 30, 0).stone!).toBeLessThan(findGifts('ruins', 40, 0).stone!);
  });
});

describe('searching', () => {
  const world = opened(rich(3, 100));
  const first = findsNear(world)[0]!;

  it('gives what the find holds, once', () => {
    const result = apply(world, { type: 'search', x: first.x, y: first.y });
    if (!result.ok) throw new Error(result.reason);
    const gifts = findGifts(first.find!, first.x, first.y);
    for (const [res, n] of Object.entries(gifts))
      expect(result.state.resources[res as keyof typeof gifts]).toBe(100 + n);
    expect(result.state.found).toEqual([`${first.x},${first.y}`]);
    expect(apply(result.state, { type: 'search', x: first.x, y: first.y })).toEqual({
      ok: false,
      reason: 'Already searched',
    });
  });

  it('needs explored land with a find on it', () => {
    expect(apply(newWorld(3), { type: 'search', x: first.x, y: first.y })).toEqual({
      ok: false,
      reason: 'Explore this land first',
    });
    expect(apply(world, { type: 'search', x: 0, y: 0 })).toEqual({
      ok: false,
      reason: 'Nothing to find here',
    });
  });

  // Finds once filled stores past their cap, which made storage, time away and winter
  // meaningless (Review 13). A find then waited while any store it filled was full, which
  // kept explorers from ever searching standing stones (Review 14). Now it gives what fits.
  it('can always be searched, and gives what fits up to the cap', () => {
    const gifts = findGifts(first.find!, first.x, first.y);
    const res = Object.keys(gifts)[0] as keyof typeof gifts;
    const full = { ...world, resources: { ...world.resources, [res]: 150 } };
    expect(cannotSearch(full, first.x, first.y)).toBeNull();
    const kept = apply(full, { type: 'search', x: first.x, y: first.y });
    if (!kept.ok) throw new Error(kept.reason);
    expect(kept.state.resources[res]).toBe(150);
    expect(kept.state.found).toContain(`${first.x},${first.y}`);
    expect(leftBehind(full, first.x, first.y)).toEqual([res]);
    expect(leftBehind(world, first.x, first.y)).toEqual([]);
    const nearly = { ...world, resources: { ...world.resources, [res]: 149 } };
    const result = apply(nearly, { type: 'search', x: first.x, y: first.y });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.resources[res]).toBe(150);
  });

  it('comes before building: a find blocks the tile until it is searched', () => {
    const buildable = findsNear(world).find((f) => terrain(world, f.x, f.y) === 'grass')!;
    expect(canBuild(world, 'hut', buildable.x, buildable.y)).toBe('Search here first');
    const searched = apply(world, { type: 'search', x: buildable.x, y: buildable.y });
    if (!searched.ok) throw new Error(searched.reason);
    expect(canBuild(searched.state, 'hut', buildable.x, buildable.y)).toBeNull();
  });
});

describe('lasting finds (SPEC section 14a)', () => {
  // Stores with room, so every search below can give.
  const world = place(opened(rich(3, 100)), 'hut');
  const all = findsNear(world);
  const search = (s: State, f: { x: number; y: number }) => must(s, { type: 'search', ...f });

  it('make each resource a find gives 3% faster to make, for good', () => {
    const ruin = all.find((f) => f.find === 'ruins')!;
    const working = place(place(world, 'quarry'), 'camp');
    const before = rates(working);
    const after = rates(search(working, ruin));
    expect(after.stone).toBeCloseTo(before.stone * 1.03);
    expect(after.supplies).toBeCloseTo(before.supplies * 1.03);
    expect(findBonus(search(working, ruin))).toEqual({ stone: 0.03, supplies: 0.03 });
  });

  it('add up, each a little less than the last, and touch nothing else', () => {
    const ruins = all.filter((f) => f.find === 'ruins').slice(0, 2);
    const s = ruins.reduce(search, world);
    expect(findBonus(s)).toEqual({ stone: 0.0591, supplies: 0.0591 });
    expect(findBonus(world)).toEqual({});
  });

  // Unbounded, 945 finds made wood 5 times and supplies 20 times faster (Review 13).
  it('level off: never more than twice as fast, however many are searched', () => {
    expect(lastingBonus(0)).toBe(0);
    expect(lastingBonus(1)).toBe(0.03);
    expect(lastingBonus(23)).toBeCloseTo(0.5, 1);
    expect(lastingBonus(1000)).toBeLessThanOrEqual(1);
    expect(lastingBonus(1000)).toBeGreaterThan(0.99);
  });

  it('are kept by the save, which already lists what was searched', () => {
    const s = search(world, all[0]!);
    expect(findBonus(fromSave(JSON.parse(JSON.stringify(toSave(s, 1)))).state)).toEqual(
      findBonus(s),
    );
  });
});

describe('standing stones, the rare far find (SPEC section 14a)', () => {
  const ring = (seed: number) =>
    findsNear(newWorld(seed), 40).filter((f) => f.find === RARE_FIND.kind);

  it('lie only far out, on land, and only where no other find would be', () => {
    let land = 0;
    let rings = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const s = newWorld(seed);
      for (const { x, y } of ring(seed)) {
        expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(RARE_FIND.distance);
        expect(terrain(s, x, y)).not.toBe('water');
      }
      rings += ring(seed).length;
      for (const [x, y] of disc(0, 0, 40))
        if (Math.hypot(x, y) >= RARE_FIND.distance && terrain(s, x, y) !== 'water') land++;
    }
    expect(rings / land).toBeGreaterThan(RARE_FIND.chance * 0.5);
    expect(rings / land).toBeLessThan(RARE_FIND.chance * 1.5);
  });

  it('make every resource 3% faster, for good, once searched', () => {
    const [stones] = ring(1);
    const s = {
      ...rich(1, 100),
      reveals: [[stones!.x, stones!.y, 1]] as [number, number, number][],
    };
    const searched = must(s, { type: 'search', x: stones!.x, y: stones!.y });
    expect(findBonus(searched)).toEqual({ wood: 0.03, stone: 0.03, food: 0.03, supplies: 0.03 });
  });
});

// Review 14: nothing far out was worth building on. A far site, once searched, lets its
// building make twice as much on that very tile. Review 15 added two farther out, since finds
// stop growing at 40 tiles: a seam of good stone and a sheltered cove.
describe.each(SITES.map((site) => [site.kind, site] as const))(
  'far site %s (SPEC section 14a)',
  (kind, site) => {
    const sites = (seed: number) =>
      findsNear(newWorld(seed), site.distance + 20).filter((f) => f.find === kind);

    it('lies only where its building can stand, far out', () => {
      let total = 0;
      for (const seed of [1, 2, 3, 4, 5, 6]) {
        const s = newWorld(seed);
        for (const { x, y } of sites(seed)) {
          expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(site.distance);
          expect(site.on).toContain(terrain(s, x, y));
          if ('near' in site) expect(near(s, x, y, site.near)).toBe(true);
        }
        total += sites(seed).length;
      }
      // A few in reach of every world, on average.
      expect(total / 6).toBeGreaterThan(2);
    });

    it('lets its building on the searched tile make twice as much, and says why', () => {
      const [at] = sites(1);
      const s = {
        ...place(rich(1, 500), 'hut'),
        reveals: [
          [0, 0, 25],
          [at!.x, at!.y, 1],
        ] as [number, number, number][],
      };
      const build = { type: 'build' as const, building: site.building, ...at! };
      expect(apply(s, build)).toEqual({ ok: false, reason: 'Search here first' });
      const searched = must(s, { type: 'search', x: at!.x, y: at!.y });
      let built = must(searched, build);
      // Far out, the plan waits for the van (P3b), which brings what it needs.
      const i = planAt(built, at!.x, at!.y);
      if (i >= 0)
        built = must(
          {
            ...built,
            me: { ...built.me, x: at!.x, y: at!.y },
            pack: [...built.pack, 'van'],
            vehicles: { van: { x: at!.x, y: at!.y } },
            cargo: needOf(built, i),
          },
          { type: 'haul' },
        );
      const b = built.buildings.at(-1)!;
      expect(siteBoost(built, b)).toBe(2);
      expect(siteBoost(built, { ...b, type: 'hut' })).toBe(1);
      expect(placeReasons(built, b, revealed(built))).toContain(
        `100% more on ${FIND_NAMES[kind].toLowerCase()}`,
      );
      // Elsewhere, the same building makes half as much.
      const plain = {
        ...built,
        buildings: built.buildings.map((p) => (p === b ? { ...p, x: 0, y: 0 } : p)),
      };
      expect(siteBoost(plain, plain.buildings.at(-1)!)).toBe(1);
    });
  },
);
