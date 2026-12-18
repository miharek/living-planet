import { needOf } from '../../src/sim/plans';
import { describe, expect, it } from 'vitest';
import { PRODUCER_STORE_MINUTES } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import {
  aName,
  BUILDINGS,
  canBuild,
  costOf,
  idle,
  staffed,
  type BuildingId,
} from '../../src/sim/buildings';
import { caps, helpers, rates } from '../../src/sim/economy';
import { ageBoost } from '../../src/sim/lean';
import { noResources, newWorld, type Resource, type State } from '../../src/sim/state';
import { hash2 } from '../../src/sim/hash';
import { revealed, type Terrain } from '../../src/sim/world';
import { must, near, place, rich, spot } from './helpers';

type Row = {
  cost: Partial<Record<Resource, number>>;
  on: Terrain[];
  near?: Terrain | 'land';
  homes?: number;
  makes?: Partial<Record<Resource, number>>;
  storage?: Partial<Record<Resource, number>>;
};

// SPEC section 11, written out by hand so the data table is checked against the spec itself.
const SPEC: Record<string, Row> = {
  hut: { cost: { wood: 15 }, on: ['grass', 'sand'], homes: 2 },
  woodcutter: { cost: { wood: 10 }, on: ['grass', 'sand'], near: 'forest', makes: { wood: 8 } },
  quarry: { cost: { wood: 20 }, on: ['grass', 'sand'], near: 'rock', makes: { stone: 5 } },
  dock: { cost: { wood: 15 }, on: ['grass', 'sand'], near: 'water', makes: { food: 6 } },
  farm: { cost: { wood: 10, stone: 5 }, on: ['grass'], makes: { food: 5 } },
  camp: { cost: { wood: 20, food: 20 }, on: ['grass', 'sand'], makes: { supplies: 3 } },
  storehouse: {
    cost: { wood: 30, stone: 15 },
    on: ['grass', 'sand'],
    storage: { wood: 200, stone: 200, supplies: 200 },
  },
  'stilt-house': { cost: { wood: 30 }, on: ['water'], near: 'land', homes: 3 },
  sawmill: {
    cost: { wood: 40, stone: 30 },
    on: ['grass', 'sand'],
    near: 'forest',
    makes: { wood: 20 },
  },
  'stone-house': { cost: { stone: 50, wood: 20 }, on: ['grass', 'sand'], homes: 4 },
  mason: {
    cost: { wood: 80, stone: 60 },
    on: ['grass', 'sand'],
    near: 'rock',
    makes: { stone: 12 },
  },
  orchard: {
    cost: { wood: 60, stone: 30 },
    on: ['grass'],
    near: 'forest',
    makes: { food: 6, wood: 3 },
  },
  lantern: { cost: { wood: 5, stone: 5 }, on: ['grass', 'sand'] },
  smokehouse: {
    cost: { wood: 30, stone: 15 },
    on: ['grass', 'sand'],
    near: 'water',
    makes: { food: 4 },
    storage: { food: 150 },
  },
  granary: { cost: { wood: 60, stone: 40 }, on: ['grass', 'sand'], storage: { food: 400 } },
  harbour: {
    cost: { wood: 80, stone: 40 },
    on: ['water'],
    near: 'land',
    makes: { food: 10, supplies: 2 },
  },
  lighthouse: {
    cost: { wood: 400, stone: 400, supplies: 150 },
    on: ['grass', 'sand'],
    near: 'water',
    makes: { supplies: 6 },
  },
  'long-hall': { cost: { wood: 600, stone: 300, food: 400 }, on: ['grass', 'sand'], homes: 8 },
  tower: {
    cost: { stone: 700, wood: 300 },
    on: ['grass', 'sand'],
    storage: { wood: 500, stone: 500, supplies: 500 },
  },
  // docs/EVOLVE.md, E2: it teaches knowledge rather than making a resource.
  school: { cost: { wood: 50, stone: 25 }, on: ['grass', 'sand'] },
  // docs/LOOP.md, cycle 1: bricks.
  kiln: {
    cost: { wood: 40, stone: 20 },
    on: ['grass', 'sand'],
    near: 'water',
    makes: { bricks: 4 },
  },
  'brick-house': { cost: { bricks: 40, wood: 20 }, on: ['grass', 'sand'], homes: 5 },
};
const LANDMARKS: BuildingId[] = ['lighthouse', 'long-hall', 'tower'];
const TERRAINS: Terrain[] = ['water', 'sand', 'grass', 'forest', 'rock'];

it('has exactly the twenty-two buildings of SPEC section 11 and eleven crafted, with stable ids', () => {
  // The workbench, the campfire, the machines, the workshop, roads, the garage, the shipyard,
  // the watchtower and the mine come from the recipe book.
  expect(Object.keys(BUILDINGS).sort()).toEqual(
    [
      ...Object.keys(SPEC),
      ...['workbench', 'campfire', 'furnace', 'drill', 'belt', 'workshop', 'road', 'garage'],
      'shipyard',
      'watchtower',
      'mine',
    ].sort(),
  );
});

describe.each(Object.entries(SPEC))('%s', (id, row) => {
  const building = id as BuildingId;

  it('costs what SPEC section 11 says', () => {
    const before = rich();
    const after = place(before, building);
    for (const [res, amount] of Object.entries(before.resources) as [Resource, number][]) {
      expect(amount - after.resources[res], res).toBe(row.cost[res] ?? 0);
    }
  });

  it('goes only on its terrains', () => {
    const state = rich();
    for (const kind of TERRAINS) {
      const at = spot(state, (_x, _y, t) => t === kind);
      const reason = canBuild(state, building, at.x, at.y) ?? '';
      // On its own terrains any refusal is about something else, such as the nearby rule.
      if (row.on.includes(kind)) expect(reason, kind).not.toMatch(/ goes on /);
      else expect(reason, kind).toMatch(new RegExp(` goes on ${row.on.join(' or ')}$`));
    }
  });

  if (row.near) {
    it(`needs ${row.near} next to it`, () => {
      const state = rich();
      const kind = row.near!;
      const lonely = spot(state, (x, y, t) => t === row.on[0] && !near(state, x, y, kind));
      expect(canBuild(state, building, lonely.x, lonely.y)).toBe(
        `${aName(building)} needs ${kind} beside it`,
      );
    });
  }

  it('has the effect SPEC section 11 says', () => {
    // A hut first, so a building that needs a worker gets one.
    const base = building === 'hut' ? rich() : place(rich(), 'hut');
    const after = place(base, building);
    expect(helpers(after).total - helpers(base).total).toBe(row.homes ?? 0);
    // A producer also keeps 4 hours of its own output, except food, which needs its stores.
    for (const res of ['wood', 'stone', 'food', 'supplies'] as Resource[])
      expect(caps(after)[res] - caps(base)[res], res).toBe(
        (row.storage?.[res] ?? 0) +
          (res === 'food' ? 0 : (row.makes?.[res] ?? 0) * PRODUCER_STORE_MINUTES),
      );
    const made = rates(after);
    // A landmark can begin an age by itself, which adds its bonus; the table is before it.
    const age = ageBoost(after, building);
    for (const res of ['wood', 'stone', 'food', 'supplies'] as Resource[]) {
      expect((made[res] - rates(base)[res]) / age, res).toBeCloseTo(row.makes?.[res] ?? 0);
    }
  });
});

describe('canBuild', () => {
  it('never refuses for cost, even one the stores could never hold at once (REWORK R2)', () => {
    // A plan waits for its materials instead; the tower's 700 stone arrives a little at a time.
    const state: State = {
      ...rich(),
      resources: { ...noResources(), wood: 0, stone: 0, food: 0, supplies: 0 },
    };
    const at = spot(state, (_x, _y, t) => t === 'grass');
    expect(canBuild(state, 'hut', at.x, at.y)).toBeNull();
    expect(canBuild(state, 'tower', at.x, at.y)).toBeNull();
  });

  it.each(LANDMARKS)('lets only one %s stand in a world', (landmark) => {
    const once = place(rich(5, 5000), landmark);
    const at = spot(once, (_x, _y, t) => BUILDINGS[landmark].placedOn.includes(t));
    expect(canBuild(once, landmark, at.x, at.y)).toBe('Only one can be built');
    expect(canBuild(once, 'hut', at.x, at.y)).toBeNull();
  });

  it('refuses land that is not explored, and tiles that are taken', () => {
    const state = newWorld(1);
    expect(canBuild(state, 'hut', 10, 10)).toBe('Explore this land first');
    // With the wood in, so the hut stands at once rather than waiting as a plan.
    const stocked = { ...state, resources: { ...state.resources, wood: 60 } };
    const built = must(stocked, { type: 'build', building: 'hut', x: 0, y: 0 });
    expect(canBuild(built, 'hut', 0, 0)).toBe('Something is already built here');
  });

  it('counts only explored land as nearby', () => {
    const state = rich();
    const at = spot(state, (x, y, t) => t === 'grass' && near(state, x, y, 'forest'));
    expect(canBuild(state, 'woodcutter', at.x, at.y)).toBeNull();
    const alone: State = { ...state, reveals: [[at.x, at.y, 0]] };
    expect(canBuild(alone, 'woodcutter', at.x, at.y)).toBe('A woodcutter needs forest beside it');
  });
});

describe('remove', () => {
  it('refunds half the cost, rounded down', () => {
    const built = place(rich(), 'farm');
    const farm = built.buildings[0]!;
    const result = apply(built, { type: 'remove', x: farm.x, y: farm.y });
    if (!result.ok) throw new Error(result.reason);
    expect(result.state.buildings).toEqual([]);
    expect(result.state.resources.wood - built.resources.wood).toBe(5);
    expect(result.state.resources.stone - built.resources.stone).toBe(2);
  });

  it('needs a building on the tile', () => {
    expect(apply(rich(), { type: 'remove', x: 0, y: 0 })).toEqual({
      ok: false,
      reason: 'Nothing is built here',
    });
  });
});

describe('helpers and jobs', () => {
  it('gives helpers to buildings in the order they were built', () => {
    let state = place(rich(), 'hut');
    state = place(state, 'woodcutter');
    state = place(state, 'woodcutter');
    state = place(state, 'woodcutter');
    expect(staffed(state)).toEqual([true, true, true, false]);
    expect(helpers(state)).toEqual({ total: 2, used: 2 });
    expect(rates(state).wood).toBe(16);

    // Removing the first woodcutter frees a helper for the idle one.
    const first = state.buildings[1]!;
    state = must(state, { type: 'remove', x: first.x, y: first.y });
    expect(staffed(state)).toEqual([true, true, true]);
  });

  it('leaves buildings idle without a home for their helper', () => {
    const state = place(rich(), 'woodcutter');
    expect(staffed(state)).toEqual([false]);
    expect(helpers(state)).toEqual({ total: 0, used: 0 });
    expect(rates(state).wood).toBe(0);
    expect(idle(state)).toEqual([true]);
  });

  it('lets a building rest, so its helpers go to the next in line', () => {
    let state = place(rich(), 'hut');
    state = place(state, 'woodcutter');
    state = place(state, 'woodcutter');
    state = place(state, 'quarry');
    expect(staffed(state)).toEqual([true, true, true, false]);
    expect(idle(state)).toEqual([false, false, false, true]);

    const first = state.buildings[1]!;
    state = must(state, { type: 'rest', x: first.x, y: first.y });
    expect(state.buildings[1]!.resting).toBe(true);
    // Resting is chosen, so it is not idle; its helper now works the quarry.
    expect(staffed(state)).toEqual([true, false, true, true]);
    expect(idle(state)).toEqual([false, false, false, false]);
    expect(helpers(state)).toEqual({ total: 2, used: 2 });
    expect(rates(state).wood).toBe(8);
    expect(rates(state).stone).toBeGreaterThan(0);

    // Back to work: it takes its place in the build order again.
    state = must(state, { type: 'rest', x: first.x, y: first.y });
    expect(state.buildings[1]!.resting).toBeUndefined();
    expect(staffed(state)).toEqual([true, true, true, false]);
  });

  it('rests only buildings that have helpers to free', () => {
    const state = place(rich(), 'hut');
    const hut = state.buildings[0]!;
    expect(apply(state, { type: 'rest', x: hut.x, y: hut.y })).toEqual({
      ok: false,
      reason: 'Nobody works here',
    });
    expect(apply(rich(), { type: 'rest', x: 0, y: 0 })).toEqual({
      ok: false,
      reason: 'Nothing is built here',
    });
  });
});

it(
  'leaves room at the start for a woodcutter, a quarry and a fishing dock, for 200 seeds',
  { timeout: 180_000 },
  () => {
    for (let i = 0; i < 200; i++) {
      const seed = Math.floor(hash2(2026, i, 0) * 2 ** 32);
      const state: State = { ...newWorld(seed), resources: rich().resources };
      const land = revealed(state);
      for (const building of ['woodcutter', 'quarry', 'dock'] as const) {
        const room = [...land].some((k) => {
          const [x, y] = k.split(',').map(Number) as [number, number];
          return canBuild(state, building, x, y, land) === null;
        });
        expect(room, `${building}, seed ${seed}`).toBe(true);
      }
    }
  },
);

describe('rising costs (SPEC section 11)', () => {
  it('make each building of a kind cost 15% more than the one before, rounded', () => {
    let s = rich();
    const paid: number[] = [];
    for (let i = 0; i < 4; i++) {
      const before = s.resources.wood;
      expect(costOf(s, 'woodcutter').wood).toBe(Math.round(10 * 1.15 ** i));
      s = place(s, 'woodcutter');
      paid.push(before - s.resources.wood);
    }
    expect(paid).toEqual([10, 12, 13, 15]);
    // Other kinds keep their own price.
    expect(costOf(s, 'hut')).toEqual(BUILDINGS.hut.cost);
  });

  it('refund half of what the last one cost, and lower the price again', () => {
    let s = place(place(place(rich(), 'woodcutter'), 'woodcutter'), 'woodcutter');
    const one = s.buildings.find((b) => b.type === 'woodcutter')!;
    const before = s.resources.wood;
    s = must(s, { type: 'remove', x: one.x, y: one.y });
    expect(s.resources.wood - before).toBe(Math.floor(13 / 2));
    expect(costOf(s, 'woodcutter').wood).toBe(13);
  });

  it('are what a plan waits for', () => {
    const s = place(place(rich(), 'woodcutter'), 'woodcutter');
    const poor: State = { ...s, resources: { ...s.resources, wood: 12 } };
    const at = spot(
      poor,
      (x, y, t) =>
        t === 'grass' &&
        near(poor, x, y, 'forest') &&
        !poor.buildings.some((b) => b.x === x && b.y === y),
    );
    const planned = must(poor, { type: 'build', building: 'woodcutter', ...at });
    expect(planned.plans).toEqual([{ type: 'woodcutter', ...at, delivered: { wood: 12 } }]);
    expect(needOf(planned, 0).wood).toBeCloseTo(1);
    const paid = must(
      { ...poor, resources: { ...poor.resources, wood: 13 } },
      {
        type: 'build',
        building: 'woodcutter',
        ...at,
      },
    );
    expect(paid.plans).toEqual([]);
    expect(paid.resources.wood).toBe(0);
  });
});

it('gives every landmark, and only a landmark, news to tell when it is built', () => {
  for (const [id, def] of Object.entries(BUILDINGS))
    expect(Boolean(def.news), id).toBe(Boolean(def.unique));
});
