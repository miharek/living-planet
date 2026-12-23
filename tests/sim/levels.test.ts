import { describe, expect, it } from 'vitest';
import { CAVES, LEVELS, RECIPE_NUMBERS, WALK } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import { findAt } from '../../src/sim/finds';
import { BARRIER } from '../../src/sim/planet';
import {
  craftSpot,
  hint,
  isBelow,
  LEVELLED,
  missing,
  PARTS,
  RECIPES,
  whereIs,
  type Loot,
  type RecipeId,
} from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { disc, key, natural, revealed } from '../../src/sim/world';
import { canPlace } from '../../src/sim/buildings';
import { caveOf, cavesNear, type Cave } from '../../src/sim/caves';
import { searchWorking } from './helpers';

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

/**
 * The way on foot from home to every cell within `far`, along the axes over land that is not
 * water or ice: for each cell, the cell it was reached from. Written apart from the game's own.
 */
function paths(land: State, far: number, sx = 0, sy = 0): Map<string, string | null> {
  const from = new Map<string, string | null>([[key(sx, sy), null]]);
  const queue: [number, number][] = [[sx, sy]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as [number, number][]) {
      if (from.has(key(nx, ny)) || Math.hypot(nx, ny) > far) continue;
      if (BARRIER.includes(natural(land, nx, ny))) continue;
      from.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return from;
}

// Level 3 lies out on the water and is reached by boat: tests/sim/wrecks.test.ts.
const levelled = (Object.keys(RECIPES) as RecipeId[]).filter(
  (id) => RECIPES[id].level && RECIPES[id].level < 3,
);
const thingsOf = (id: RecipeId): Loot[] => [
  ...(RECIPES[id].known ? [] : [{ recipe: id }]),
  ...RECIPES[id].parts.map((part) => ({ part })),
];

describe('levels 1 and 2, placed by the seed (P2)', () => {
  it('has the bike at level 1, made at a workshop from a frame, wheels and a chain', () => {
    expect(RECIPES.bike).toMatchObject({ level: 1, at: 'workshop', known: true });
    expect(RECIPES.bike.parts.sort()).toEqual(['chain', 'frame', 'wheels']);
    expect(levelled.some((id) => RECIPES[id].level === 2)).toBe(true);
    for (const p of Object.values(PARTS)) expect(p.name && p.said).toBeTruthy();
  });

  it(
    'leaves no dead end on 40 seeds: every level 1 and 2 thing lies at a find reached on foot',
    { timeout: 120_000 },
    () => {
      for (let seed = 1; seed <= 40; seed++) {
        const s = newWorld(seed);
        const reach = paths(s, LEVELS[2].to);
        for (const id of levelled) {
          const band = LEVELS[RECIPES[id].level as 1 | 2];
          let got: State = { ...s, reveals: [[0, 0, LEVELS[2].to + 2]] };
          for (const loot of thingsOf(id)) {
            const at = whereIs(s, loot);
            const what = `seed ${seed}, ${JSON.stringify(loot)}`;
            expect(at, what).not.toBeNull();
            const d = Math.hypot(at!.x, at!.y);
            expect(reach.has(key(at!.x, at!.y)), `${what} on foot`).toBe(true);
            expect(findAt(s, at!.x, at!.y), what).not.toBeNull();
            if (RECIPES[id].level === 1) expect(d, what).toBeLessThanOrEqual(band.to);
            else expect(d, what).toBeGreaterThan(LEVELS[1].to);
            got = move(got, { type: 'search', ...at! });
          }
          // With what the seed placed, and the materials and the place, it can be made.
          got = {
            ...got,
            resources: { ...got.resources, wood: 150, stone: 150, metal: 150 },
            bag: { wood: 150, stone: 150, metal: 150 },
          };
          if (RECIPES[id].at) {
            // A place that needs something beside it, as a shipyard needs water, is set down
            // where it can stand: the explorer goes to the first such cell from home.
            const place = RECIPES[id].at!;
            if (!craftSpot(got, place)) {
              const land = revealed(got);
              const [x, y] = disc(0, 0, LEVELS[2].to).find(
                ([x, y]) => canPlace(got, place, x, y, land) === null,
              )!;
              got = { ...got, me: { x, y, facing: 0 } };
            }
            const bench = craftSpot(got, place)!;
            got = move(got, { type: 'craft', recipe: RECIPES[id].at as RecipeId, ...bench });
          }
          expect(missing(got, id), `seed ${seed}, ${id}`).toEqual([]);
          // A building, as the watchtower is (run 2, cycle 4), is set down where it can stand.
          const makes = RECIPES[id].makes;
          const where = 'building' in makes ? craftSpot(got, makes.building)! : {};
          move(got, { type: 'craft', recipe: id, ...where });
        }
        // Every thing placed at a find has a find of its own; level 4 lies below in an old
        // working, or is held only in a market.
        const placed = LEVELLED.filter((l) => l.level < 4 || isBelow(l.loot));
        expect(new Set(placed.map((l) => JSON.stringify(whereIs(s, l.loot)))).size).toBe(
          placed.length,
        );
      }
    },
  );

  it(
    'leaves no dead end below on 40 seeds: level 4 below lies in old workings a bike reaches',
    { timeout: 120_000 },
    () => {
      const below = LEVELLED.filter((l) => isBelow(l.loot));
      expect(below.map((l) => l.level)).toEqual([4, 4]);
      // The bow saw's steel stays in the market across the sea.
      expect(whereIs(newWorld(1), { part: 'spring-steel' })).toBe(null);
      for (let seed = 1; seed <= 40; seed++) {
        const s0 = newWorld(seed);
        const reach = paths(s0, LEVELS[2].to);
        let s: State = s0;
        let last: Cave | undefined;
        for (const { loot } of below) {
          const at = whereIs(s0, loot);
          const what = `seed ${seed}, ${JSON.stringify(loot)}`;
          expect(at?.depth, what).toBe(1);
          const cave = cavesNear(s0, 1, at!.x, at!.y, CAVES.workingWithin).find(
            (c) => c.working?.x === at!.x && c.working.y === at!.y,
          )!;
          const d = Math.hypot(cave.mouth.x, cave.mouth.y);
          expect(reach.has(key(cave.mouth.x, cave.mouth.y)), `${what} on foot`).toBe(true);
          expect(d, what).toBeGreaterThanOrEqual(LEVELS[4].from);
          expect(d, what).toBeLessThanOrEqual(LEVELS[4].to);
          s = searchWorking(s, cave);
          last = cave;
          expect(s.pack, what).toContain('part' in loot && loot.part);
        }
        // With both parts, the materials and a workbench, the lamp can be made.
        s = {
          ...s,
          me: { x: 0, y: 0, facing: 0 },
          reveals: [[0, 0, 12]],
          resources: { ...s.resources, wood: 150, stone: 150, metal: 150 },
        };
        s = move(s, { type: 'craft', recipe: 'workbench', ...craftSpot(s, 'workbench')! });
        expect(missing(s, 'safety-lamp'), `seed ${seed}`).toEqual([]);
        s = move(s, { type: 'craft', recipe: 'safety-lamp' });
        expect(s.pack).toContain('safety-lamp');
        // With the lamp, down the way in the cave of the last working, to the Crystal Hall
        // (run 3, cycle 4).
        const cave = last!;
        s = move({ ...s, me: { ...cave.down!, facing: 0, depth: 1 } }, { type: 'go-down' });
        expect(s.me.depth, `seed ${seed}`).toBe(2);
        const hall = caveOf(s0, 2, cave.mouth).sight!;
        expect(hall.id, `seed ${seed}`).toBe('crystal-hall');
        s = move(
          { ...s, me: { ...hall, facing: 0, depth: 2 } },
          { type: 'walk', dx: 0.1, dy: 0, seconds: 0.1 },
        );
        expect(
          s.journal.some((e) => e.depth === 2),
          `seed ${seed}`,
        ).toBe(true);
      }
    },
  );

  it('gives hints of a kind of place and a way to go, never a cell', () => {
    const s = newWorld(1);
    // Level 4 lies at no find: its hint names the market across the sea (run 1, cycle 4), or
    // an old working below (run 3, cycle 2).
    for (const { loot } of LEVELLED.filter((l) => l.level === 4))
      expect(hint(s, loot)).toBe(
        isBelow(loot) ? 'in an old working, under a hill' : 'in a market across the sea',
      );
    for (const { loot } of LEVELLED.filter((l) => l.level < 4)) {
      const line = hint(s, loot);
      expect(line).toMatch(
        /^at [a-z ]+(, (a short walk|far|far out) to the (north|south|east|west|north-east|north-west|south-east|south-west)| close by)$/,
      );
      expect(line).not.toMatch(/\d/);
      // The way points within an eighth of a turn of where the thing lies.
      const at = whereIs(s, loot)!;
      const way = line.match(/to the ([a-z-]+)$/)?.[1];
      if (!way) continue;
      const angle = Math.atan2(at.x, -at.y);
      const ways = [
        'north',
        'north-east',
        'east',
        'south-east',
        'south',
        'south-west',
        'west',
        'north-west',
      ];
      const said = (ways.indexOf(way) * Math.PI) / 4;
      const off = Math.abs(((angle - said + 3 * Math.PI) % (2 * Math.PI)) - Math.PI);
      expect(off).toBeLessThanOrEqual(Math.PI / 8 + 1e-9);
    }
    // The book lists a missing part with its hint.
    expect(missing(s, 'bike')).toContain(`${PARTS.frame.name}, ${hint(s, { part: 'frame' })}`);
  });

  it(
    'a scripted player walks to the bike parts, home again, and makes the bike',
    { timeout: 60_000 },
    () => {
      for (const seed of [1, 2, 3]) {
        let s: State = {
          ...newWorld(seed),
          resources: {
            ...newWorld(seed).resources,
            wood: RECIPE_NUMBERS.workshop.wood + RECIPE_NUMBERS.bike.wood,
            stone: RECIPE_NUMBERS.workshop.stone,
          },
        };
        /** Walks the way on foot to (x, y), cell by cell, the clock running. */
        const walkTo = (x: number, y: number) => {
          const from = paths(s, LEVELS[1].to + 4, Math.round(s.me.x), Math.round(s.me.y));
          const way: [number, number][] = [];
          for (
            let at = from.get(key(x, y)) === undefined ? null : key(x, y);
            at;
            at = from.get(at)!
          )
            way.unshift(at.split(',').map(Number) as [number, number]);
          for (const [cx, cy] of way) {
            for (let i = 0; i < 20 && Math.hypot(cx - s.me.x, cy - s.me.y) > 0.1; i++) {
              const d = Math.hypot(cx - s.me.x, cy - s.me.y);
              const seconds = Math.min(WALK.longest, d / WALK.speed);
              const step = { type: 'walk', dx: cx - s.me.x, dy: cy - s.me.y, seconds } as const;
              s = advance(move(s, step), seconds);
            }
          }
        };
        for (const part of RECIPES.bike.parts) {
          const at = whereIs(s, { part })!;
          walkTo(at.x, at.y);
          expect(Math.hypot(at.x - s.me.x, at.y - s.me.y)).toBeLessThan(0.5);
          s = move(s, { type: 'search', ...at });
          expect(s.pack, `seed ${seed}`).toContain(part);
        }
        walkTo(0, 0);
        s = move(s, { type: 'craft', recipe: 'workshop', ...craftSpot(s, 'workshop')! });
        expect(missing(s, 'bike')).toEqual([]);
        s = move(s, { type: 'craft', recipe: 'bike' });
        expect(s.pack, `seed ${seed}`).toContain('bike');
        expect(s.pack.filter((p) => p in PARTS)).toEqual([]);
      }
    },
  );
});
