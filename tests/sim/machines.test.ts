import { describe, expect, it } from 'vitest';
import {
  AWAY_CAP_SECONDS,
  BASE_CAP,
  BUILDING_NUMBERS,
  GATHER,
  MACHINES,
  TOOLS,
} from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { BUILDINGS, caps } from '../../src/sim/buildings';
import { advance } from '../../src/sim/economy';
import { awayReport } from '../../src/sim/explore';
import { HAND, nearestGather } from '../../src/sim/gather';
import { linked, machineWhy, veinAt, VEINS } from '../../src/sim/machines';
import { missing } from '../../src/sim/recipes';
import { known, newWorld, type Placed, type State } from '../../src/sim/state';
import { disc, terrain } from '../../src/sim/world';
import { must, rich, spot, laden, owned } from './helpers';

const DRILL = BUILDING_NUMBERS.drill.machine;
const FURNACE = BUILDING_NUMBERS.furnace.machine;

const standOn = (state: State, x: number, y: number): State => ({
  ...state,
  me: { x, y, facing: 0 },
});
/** A vein with open ground beside it, nearest home. */
const vein = (s: State) =>
  spot(s, (x, y, t) => t === 'rock' && veinAt(s, x, y) !== null && Math.hypot(x, y) > 1);
/** A rich world with no helpers' buildings, `amount` of every resource, and these standing. */
const world = (amount: number, buildings: Placed[] = []): State => ({
  ...rich(1, amount),
  resources: { ...rich(1, amount).resources, ore: amount, metal: amount },
  buildings,
});
/** A drill on a vein far from home: alone, or with a storehouse beside it if `stored`. */
function drillAt(stored: boolean): Placed[] {
  const s = rich();
  const at = spot(
    s,
    (x, y, t) => t === 'rock' && veinAt(s, x, y) !== null && Math.hypot(x, y) > MACHINES.reach + 4,
  );
  const drill: Placed = { type: 'drill', ...at };
  return stored ? [drill, { type: 'storehouse', x: at.x + 1, y: at.y }] : [drill];
}

describe('ore', () => {
  it('lies only on rock, from the seed, and gives every vein a name and a sentence', () => {
    const s = rich();
    for (const [x, y] of disc(0, 0, 20)) if (veinAt(s, x, y)) expect(terrain(s, x, y)).toBe('rock');
    expect(veinAt(s, 3, 4)).toBe(veinAt(rich(), 3, 4));
    for (const v of Object.values(VEINS)) expect(v.name && v.said).toBeTruthy();
  });

  it('lies within 12 cells of home on seeds 1 to 10', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = newWorld(seed);
      expect(
        disc(0, 0, 12).some(([x, y]) => veinAt(s, x, y) !== null),
        `seed ${seed}`,
      ).toBe(true);
    }
  });

  it('is mined with a pickaxe, and breaks for stone without one', () => {
    const s = rich(1, 10);
    const at = vein(s);
    const bare = standOn(s, at.x, at.y);
    const broke = must(bare, { type: 'gather', ...at });
    expect(owned(broke, 'stone') - owned(bare, 'stone')).toBeGreaterThan(0);
    expect(owned(broke, 'ore')).toBe(0);
    const picked = { ...bare, pack: ['pickaxe'] };
    expect(HAND.ore).toBe('Mine');
    expect(nearestGather(picked)?.kind).toBe('ore');
    const mined = must(picked, { type: 'gather', ...at });
    expect(owned(mined, 'ore')).toBe(
      GATHER.ore.ore * (TOOLS.pickaxe as Record<string, number>).ore!,
    );
    expect(owned(mined, 'stone')).toBe(owned(picked, 'stone'));
    expect(known(mined, 'ore')).toBe(true);
    expect(known(s, 'ore')).toBe(false);
  });
});

describe('machines', () => {
  it('set a drill down only on a vein within reach', () => {
    const s = world(100);
    const at = vein(s);
    expect(missing(s, 'drill')).toContain('A copper or iron vein within reach');
    const by = laden(standOn(s, at.x, at.y - 1));
    expect(missing(by, 'drill')).toEqual([]);
    const after = must(by, { type: 'craft', recipe: 'drill', ...at });
    expect(after.buildings.at(-1)).toEqual({ type: 'drill', ...at });
    const grass = spot(by, (x, y, t) => t === 'grass' && Math.hypot(x - at.x, y - at.y + 1) < 1.6);
    expect(apply(by, { type: 'craft', recipe: 'drill', ...grass }).ok).toBe(false);
  });

  it('keep the rock under a drill: it cannot be cleared away', () => {
    const s = world(100);
    const at = vein(s);
    const after = must(laden(standOn(s, at.x, at.y - 1)), {
      type: 'craft',
      recipe: 'drill',
      ...at,
    });
    expect(apply(after, { type: 'clear', ...at })).toEqual({
      ok: false,
      reason: 'Something is built here',
    });
    expect(terrain(after, at.x, at.y)).toBe('rock');
  });

  it('take no helpers: a linked drill with wood digs ore and burns wood at its rates', () => {
    const s = world(100, drillAt(true));
    expect(linked(s)[0]).toBe(true);
    expect(machineWhy(s, 0)).toBeNull();
    const after = advance(s, 60);
    expect(after.resources.ore - s.resources.ore).toBeCloseTo(DRILL.makes.ore, 5);
    expect(s.resources.wood - after.resources.wood).toBeCloseTo(DRILL.uses.wood, 5);
  });

  it('make nothing out of reach of a store, until a chain of belts links it', () => {
    const [far] = drillAt(false) as [Placed];
    const s = world(100, [far]);
    expect(linked(s)).toEqual([false]);
    expect(machineWhy(s, 0)).toMatch(/belt/);
    expect(advance(s, 60).resources.ore).toBe(100);
    // A straight line of belts from home to the drill.
    const steps = Math.ceil(Math.hypot(far.x, far.y));
    const belts: Placed[] = [];
    for (let i = 1; i < steps; i++) {
      const [x, y] = [Math.round((far.x * i) / steps), Math.round((far.y * i) / steps)];
      if (!belts.some((b) => b.x === x && b.y === y)) belts.push({ type: 'belt', x, y });
    }
    const chained = world(100, [far, ...belts]);
    expect(linked(chained)[0]).toBe(true);
    expect(advance(chained, 60).resources.ore).toBeGreaterThan(100);
  });

  it('smelt ore and wood into metal at the furnace, and with no ore make nothing', () => {
    const furnace: Placed = { type: 'furnace', x: 1, y: 0 };
    const s = world(100, [furnace]);
    const after = advance(s, 60);
    expect(after.resources.metal - s.resources.metal).toBeCloseTo(FURNACE.makes.metal, 5);
    expect(s.resources.ore - after.resources.ore).toBeCloseTo(FURNACE.uses.ore, 5);
    const none = { ...s, resources: { ...s.resources, ore: 0 } };
    const idle = advance(none, 60);
    expect(idle.resources.metal).toBe(100);
    expect(idle.resources.wood).toBe(100);
    expect(machineWhy(none, 0)).toMatch(/ore/);
  });

  it('make their share when fuel is short, and nothing without it', () => {
    const s = { ...world(0, drillAt(true)) };
    expect(advance(s, 60).resources.ore).toBe(0);
    expect(machineWhy(s, 0)).toMatch(/wood/);
    const half = { ...s, resources: { ...s.resources, wood: DRILL.uses.wood / 2 } };
    const after = advance(half, 60);
    expect(after.resources.ore).toBeCloseTo(DRILL.makes.ore / 2, 5);
    expect(after.resources.wood).toBeCloseTo(0, 5);
  });

  it('stop at the store cap and take nothing more', () => {
    const s = world(100, drillAt(true));
    const cap = caps(s).ore;
    expect(cap).toBe(BASE_CAP + BUILDING_NUMBERS.drill.storage.ore);
    const full = { ...s, resources: { ...s.resources, ore: cap } };
    const after = advance(full, 600);
    expect(after.resources.ore).toBe(cap);
    expect(after.resources.wood).toBe(100);
    expect(machineWhy(full, 0)).toMatch(/full/);
  });

  it('run while the player is away, within capacity, and the report counts what they made', () => {
    const s = world(100, drillAt(true));
    const rich500 = { ...s, resources: { ...s.resources, ore: 0, wood: caps(s).wood } };
    const after = advance(rich500, AWAY_CAP_SECONDS);
    expect(after.resources.ore).toBeCloseTo(caps(after).ore, 5);
    const report = awayReport(rich500, after);
    expect(report.machined.ore).toBeGreaterThan(0);
  });

  it('make metal known once a furnace stands', () => {
    expect(known(world(0), 'metal')).toBe(false);
    expect(known(world(0, [{ type: 'furnace', x: 1, y: 0 }]), 'metal')).toBe(true);
    expect(BUILDINGS.drill.workers + BUILDINGS.furnace.workers + BUILDINGS.belt.workers).toBe(0);
  });
});
