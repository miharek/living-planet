import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, DELIVERY, RECIPE_NUMBERS, ROADS, VEHICLES } from '../../src/balance';
import { fromSave, toSave } from '../../src/save/format';
import { apply } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import { awaitsVan, needOf } from '../../src/sim/plans';
import { craftSpot, RECIPES } from '../../src/sim/recipes';
import { haulVerb } from '../../src/sim/roads';
import type { Placed, State } from '../../src/sim/state';
import { canBuild } from '../../src/sim/buildings';
import { disc } from '../../src/sim/world';
import { must, rich, spot } from './helpers';

/** A rich world on seed 1 with metal in, standing at home. */
const world = (): State => {
  const s = rich(1);
  return { ...s, reveals: [[0, 0, DELIVERY.far + 12]], resources: { ...s.resources, metal: 500 } };
};

/** A grass cell a hut can be planned on, past the stores' reach, within the revealed land. */
const farCell = (s: State) => {
  const [x, y] = disc(0, 0, DELIVERY.far + 10).find(
    ([x, y]) => Math.hypot(x, y) > DELIVERY.far + 2 && canBuild(s, 'hut', x, y) === null,
  )!;
  return { x, y };
};

/** Road cells in a line from home to (x, y), stepping one cell at a time, diagonals too. */
function roadTo(x: number, y: number): Placed[] {
  const n = Math.max(Math.abs(x), Math.abs(y));
  const cells = new Set<string>();
  for (let i = 1; i < n; i++) cells.add(`${Math.round((x * i) / n)},${Math.round((y * i) / n)}`);
  return [...cells].map((k) => {
    const [rx, ry] = k.split(',').map(Number) as [number, number];
    return { type: 'road', x: rx, y: ry };
  });
}

/** A world with a van standing at home and a hut planned far out. */
function farPlan(withVan = true) {
  let s = world();
  const at = farCell(s);
  s = must(s, { type: 'build', building: 'hut', ...at });
  if (withVan) s = { ...s, pack: [...s.pack, 'van'], vehicles: { van: { x: 0, y: 0 } } };
  return { s, at };
}

describe('roads (P3b)', () => {
  it('are laid from the recipe book in reach, never planned', () => {
    const s = world();
    const at = craftSpot(s, 'road')!;
    expect(Math.hypot(at.x - s.me.x, at.y - s.me.y)).toBeLessThanOrEqual(1.6);
    const laid = must(s, { type: 'craft', recipe: 'road', ...at });
    expect(laid.buildings).toContainEqual({ type: 'road', x: at.x, y: at.y });
    expect(laid.resources.stone).toBe(s.resources.stone - RECIPE_NUMBERS.road.stone);
    const planned = apply(s, { type: 'build', building: 'road', ...at });
    expect(planned.ok).toBe(false);
    // A road is laid underfoot first, where the explorer stands.
    expect(at).toEqual({ x: 0, y: 0 });
  });

  it('make a ridden vehicle faster, and a walker no faster', () => {
    const base = { ...world(), pack: ['car'], vehicles: { car: { x: 0, y: 0 } } } as State;
    const step = (s: State) => {
      const r = apply(s, { type: 'walk', dx: 0, dy: 0.05, seconds: 0.2 });
      if (!r.ok) throw new Error(r.reason);
      return Math.hypot(r.state.me.x - s.me.x, r.state.me.y - s.me.y);
    };
    const road: Placed = { type: 'road', x: 0, y: 0 };
    const onRoad = { ...base, buildings: [road] };
    expect(step(onRoad)).toBeCloseTo(step(base), 6);
    const driving = must(base, { type: 'ride' });
    const drivingOnRoad = { ...driving, buildings: [road] };
    expect(step(driving)).toBeCloseTo(step(base) * VEHICLES.car.pace, 6);
    expect(step(drivingOnRoad)).toBeCloseTo(step(base) * VEHICLES.car.pace * ROADS.pace, 6);
  });

  it('give back half a road when one is taken up, however many stand', () => {
    const roads = roadTo(20, 0);
    const s = { ...world(), buildings: roads };
    const last = roads.at(-1)!;
    const after = must(s, { type: 'remove', x: last.x, y: last.y });
    expect(after.resources.stone - s.resources.stone).toBe(
      Math.floor(RECIPE_NUMBERS.road.stone / 2),
    );
  });
});

describe('the car and the van (P3b)', () => {
  it('the car is level 2, made at a garage from its parts with metal', () => {
    expect(RECIPES.car).toMatchObject({ level: 2, at: 'garage', known: true });
    expect(RECIPES.van).toMatchObject({ level: 2, at: 'garage', known: false });
    expect(RECIPE_NUMBERS.car.metal).toBeGreaterThan(0);
    expect(RECIPE_NUMBERS.garage.metal).toBeGreaterThan(0);
    let s: State = { ...world(), pack: [...RECIPES.car.parts] };
    expect(apply(s, { type: 'craft', recipe: 'car' }).ok).toBe(false);
    s = must(s, { type: 'craft', recipe: 'garage', ...craftSpot(s, 'garage')! });
    s = must(s, { type: 'craft', recipe: 'car' });
    expect(s.vehicles.car).toEqual({ x: s.me.x, y: s.me.y });
    expect(s.pack).toEqual(['car']);
    expect(VEHICLES.car.pace).toBe(4);
    expect(VEHICLES.van.pace).toBe(3);
    expect(VEHICLES.van.carries).toBeGreaterThan(0);
  });

  it('are saved, and never lost while the world runs for days', () => {
    let s: State = {
      ...world(),
      pack: ['car', 'van'],
      vehicles: { car: { x: 1.5, y: 0 }, van: { x: -1, y: 0.5 } },
      cargo: { wood: 10 },
    };
    s = fromSave(toSave(s, 0)).state;
    s = advance(s, 3 * DAY_SECONDS);
    s = fromSave(toSave(s, 0)).state;
    expect(s.vehicles).toEqual({ car: { x: 1.5, y: 0 }, van: { x: -1, y: 0.5 } });
    expect(s.cargo).toEqual({ wood: 10 });
  });
});

describe('deliveries (P3b)', () => {
  it('a plan near home fills from the stores, a far one does not, however long', () => {
    const { s } = farPlan();
    expect(awaitsVan(s, 0)).toBe(true);
    const later = advance(s, DAY_SECONDS);
    expect(later.plans).toHaveLength(1);
    expect(later.plans[0]!.delivered).toEqual({});
    const near = must(s, {
      type: 'build',
      building: 'hut',
      ...spot(s, (x, y, t) => t === 'grass' && Math.hypot(x, y) < 4),
    });
    expect(near.buildings.filter((b) => b.type === 'hut')).toHaveLength(1);
  });

  it('a far plan fills after the van is loaded, driven out and unloaded', () => {
    const plan = farPlan();
    const { at } = plan;
    let { s } = plan;
    s = must(s, { type: 'ride' });
    expect(haulVerb(s)).toBe('Load the van');
    const before = s.resources.wood;
    s = must(s, { type: 'haul' });
    expect(s.cargo).toEqual({ wood: 15 });
    expect(before - s.resources.wood).toBe(15);
    // Out of reach of the stores and of the plan, the van can do nothing.
    const mid = { x: Math.round(at.x / 2), y: Math.round(at.y / 2) };
    s = { ...s, me: { ...s.me, ...mid }, vehicles: { van: mid } };
    if (
      Math.hypot(mid.x, mid.y) > DELIVERY.near &&
      Math.hypot(at.x - mid.x, at.y - mid.y) > DELIVERY.near
    )
      expect(haulVerb(s)).toBeNull();
    // Driven beside the plan, it unloads, and the plan stands.
    const by = { x: at.x + 1, y: at.y };
    s = { ...s, me: { ...s.me, ...by }, vehicles: { van: by } };
    expect(haulVerb(s)).toBe('Unload');
    s = must(s, { type: 'haul' });
    expect(s.plans).toHaveLength(0);
    expect(s.buildings).toContainEqual({ type: 'hut', x: at.x, y: at.y });
    expect(s.cargo).toEqual({});
  });

  it('cargo a plan does not need stays in the van, and goes back to the stores', () => {
    const plan = farPlan();
    const { at } = plan;
    let { s } = plan;
    s = { ...s, cargo: { wood: 40, stone: 5 } };
    const by = { x: at.x + 1, y: at.y };
    s = must({ ...s, me: { ...s.me, ...by }, vehicles: { van: by } }, { type: 'haul' });
    expect(s.plans).toHaveLength(0);
    expect(s.cargo).toEqual({ wood: 25, stone: 5 });
    s = { ...s, me: { ...s.me, x: 0, y: 0 }, vehicles: { van: { x: 0, y: 0 } } };
    const wood = s.resources.wood;
    expect(haulVerb(s)).toBe('Unload');
    s = must(s, { type: 'haul' });
    expect(s.cargo).toEqual({});
    expect(s.resources.wood).toBe(wood + 25);
  });

  it('a far plan linked to the stores by road fills once a van is made, not before', () => {
    const { s: noVan, at } = farPlan(false);
    const roads = roadTo(at.x, at.y);
    const linked = { ...noVan, buildings: [...noVan.buildings, ...roads] };
    expect(awaitsVan(linked, 0)).toBe(true);
    expect(advance(linked, 60).plans).toHaveLength(1);
    const withVan = { ...linked, pack: ['van'], vehicles: { van: { x: 0, y: 0 } } } as State;
    expect(awaitsVan(withVan, 0)).toBe(false);
    const after = advance(withVan, 60);
    expect(after.plans).toHaveLength(0);
    expect(after.buildings).toContainEqual({ type: 'hut', x: at.x, y: at.y });
    // A gap in the road stops it.
    const gap = roads.filter((_, i) => i !== Math.floor(roads.length / 2));
    const broken = { ...withVan, buildings: [...noVan.buildings, ...gap] };
    expect(awaitsVan(broken, 0)).toBe(true);
    expect(needOf(advance(broken, 60), 0)).toEqual({ wood: 15 });
  });
});
