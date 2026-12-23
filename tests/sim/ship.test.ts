import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, PLANET, START_HOUR, VEHICLES, WALK } from '../../src/balance';
import { fromSave, toSave } from '../../src/save/format';
import { apply } from '../../src/sim/actions';
import { canPlace } from '../../src/sim/buildings';
import { craftSpot, missing, RECIPES } from '../../src/sim/recipes';
import { homeLand, landmassOf, nearestUnseen, openSea, signOf } from '../../src/sim/sea';
import { newWorld, type State } from '../../src/sim/state';
import { AROUND, disc, natural, revealed, shallowAt } from '../../src/sim/world';
import { landName } from '../../src/sim/names';
import { must, rich, laden } from './helpers';

const sample = (v: number) =>
  JSON.parse(readFileSync(new URL(`./saves/v${v}.json`, import.meta.url), 'utf8'));

/** The nearest cell of open sea to home that lies beside home's land, by rings out from home. */
function homeCoast(s: State): { x: number; y: number } {
  const home = homeLand(s);
  for (let r = 1; r < 3000; r++)
    for (let i = -r; i <= r; i++)
      for (const [x, y] of [
        [i, -r],
        [i, r],
        [-r, i],
        [r, i],
      ] as const)
        if (
          natural(s, x, y) === 'water' &&
          AROUND.some(([dx, dy]) => natural(s, x + dx, y + dy) !== 'water') &&
          landmassOf(s, x, y) === home &&
          openSea(s, x, y)
        )
          return { x, y };
  throw new Error('no coast');
}

/** A world with the explorer on its ship at (x, y), at an hour of the day. */
function aboard(seed: number, at: { x: number; y: number }, hour = 12): State {
  const base = newWorld(seed);
  return {
    ...base,
    time: (((hour - START_HOUR + 24) % 24) / 24) * DAY_SECONDS,
    me: { ...at, facing: 0 },
    pack: ['ship'],
    vehicles: { ship: at },
    riding: 'ship',
  };
}

/** Sails the way the sign points until a landfall, or gives up; the steps taken. */
function sailForLand(s: State, most: number): { s: State; steps: number } {
  for (let steps = 0; steps < most; steps++) {
    if (s.landfalls.length) return { s, steps };
    const way = nearestUnseen(s);
    if (!way) return { s, steps: Infinity };
    s = must(s, { type: 'walk', dx: way.dx, dy: way.dy, seconds: 1 });
    // Run aground anywhere but on a new land: a dead end.
    if (!s.riding && !s.landfalls.length) return { s, steps: Infinity };
  }
  return { s, steps: Infinity };
}

// Charting a planet's seas and sailing across them takes seconds, more with other files running.
describe('the ship (run 1, the seas)', { timeout: 60_000 }, () => {
  it('sails any water at four times walking pace, over the deep sea where a boat stops', () => {
    expect(VEHICLES.ship).toMatchObject({ pace: 4, on: 'water' });
    const s0 = newWorld(1);
    const coast = homeCoast(s0);
    const ship = aboard(1, coast);
    const nudged = must(ship, { type: 'walk', dx: 0, dy: 0.0001, seconds: 0 });
    expect(nudged.me).toMatchObject(coast);
    // Out along the sign's way for a while: the ship reaches deep water and keeps going.
    let r = ship;
    let deep = false;
    for (let i = 0; i < 400 && !deep; i++) {
      const way = nearestUnseen(r)!;
      r = must(r, { type: 'walk', dx: way.dx, dy: way.dy, seconds: 1 });
      const [x, y] = [Math.round(r.me.x), Math.round(r.me.y)];
      deep = natural(r, x, y) === 'water' && !shallowAt(r, x, y);
    }
    expect(deep).toBe(true);
    expect(r.riding).toBe('ship');
    const before = r.me;
    const step = must(r, { type: 'walk', dx: 1, dy: 0, seconds: 0.25 });
    if (natural(r, Math.round(r.me.x + 1), Math.round(r.me.y)) === 'water')
      expect(step.me.x - before.x).toBeCloseTo(WALK.speed * 0.25 * VEHICLES.ship.pace, 6);
    // A boat in the same place is aground on the deep sea: it does not move.
    const boat: State = { ...r, pack: ['boat'], vehicles: { boat: r.me }, riding: 'boat' };
    const still = must(boat, { type: 'walk', dx: 1, dy: 0, seconds: 1 });
    expect(still.me).toMatchObject({ x: r.me.x, y: r.me.y });
  });

  it('is made at a shipyard on the open sea, and launched there', () => {
    expect(RECIPES.ship).toMatchObject({ level: 3, at: 'shipyard', known: true });
    expect(RECIPES.ship.how).toMatch(/Polynesian/);
    const coast = homeCoast(newWorld(4));
    const [lx, ly] = AROUND.map(([dx, dy]) => [coast.x + dx, coast.y + dy] as const).find(
      ([x, y]) => natural(newWorld(4), x, y) !== 'water',
    )!;
    const s0 = rich(4);
    let s: State = {
      ...s0,
      reveals: [...s0.reveals, [lx, ly, 6]],
      me: { x: lx, y: ly, facing: 0 },
      resources: { ...s0.resources, metal: 100 },
      pack: ['keel', 'sail', 'compass'],
    };
    expect(missing(laden(s), 'ship')).toEqual(['A shipyard close by']);
    s = must(laden(s), { type: 'craft', recipe: 'shipyard', ...craftSpot(s, 'shipyard')! });
    // More than anyone carries: the shipyard is a camp of its own (run 5).
    s = { ...s, bag: {} };
    expect(missing(s, 'ship')).toEqual([]);
    s = must(s, { type: 'craft', recipe: 'ship' });
    const ship = s.vehicles.ship!;
    expect(openSea(s, ship.x, ship.y)).toBe(true);
    s = must(s, { type: 'ride' });
    expect(s.riding).toBe('ship');
  });

  it('wants a shipyard on the open sea, not on a lake', () => {
    // Seed 1's home lies far inland, by lakes only.
    const s0 = rich(1);
    const land = revealed(s0);
    const [sx, sy] = disc(0, 0, 24).find(
      ([x, y]) => canPlace(s0, 'shipyard', x, y, land) === null,
    )!;
    let s: State = {
      ...s0,
      me: { x: sx, y: sy, facing: 0 },
      resources: { ...s0.resources, metal: 100 },
      pack: ['keel', 'sail', 'compass'],
    };
    s = must(laden(s), { type: 'craft', recipe: 'shipyard', ...craftSpot(s, 'shipyard')! });
    expect(missing(s, 'ship')).toEqual(['A shipyard on the open sea close by']);
    expect(apply(s, { type: 'craft', recipe: 'ship' }).ok).toBe(false);
  });
});

describe('the signs of land (run 1, the seas)', { timeout: 60_000 }, () => {
  it('home has a landmass, the open sea has none, and the same seed gives the same', () => {
    const s = newWorld(1);
    expect(homeLand(s)).not.toBeNull();
    expect(landmassOf(s, 0, 0)).toBe(landmassOf({ ...s }, 0, 0));
  });

  it('names the clouds by day and the terns at dusk, with the way', () => {
    const coast = homeCoast(newWorld(2));
    const day = signOf(aboard(2, coast, 12))!;
    expect(day.line).toBe(`Clouds stand still over the sea to the ${day.way}`);
    const dusk = signOf(aboard(2, coast, 20))!;
    expect(dusk.line).toBe(`The terns fly home to the ${dusk.way}`);
    expect(day.way).toBe(dusk.way);
  });

  it('on seeds 1 to 10, sailing the way the sign points from home reaches another land', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const start = aboard(seed, homeCoast(newWorld(seed)));
      const { s, steps } = sailForLand(start, 3000);
      expect(steps, `seed ${seed}`).toBeLessThan(3000);
      const [fall] = s.landfalls;
      const mass = landmassOf(s, fall!.x, fall!.y);
      expect(mass, `seed ${seed}`).not.toBeNull();
      expect(mass, `seed ${seed}`).not.toBe(homeLand(s));
      expect(natural(s, fall!.x, fall!.y)).not.toBe('water');
    }
  });
});

describe('the landfall (run 1, the seas)', { timeout: 60_000 }, () => {
  it('is recorded once, with the day, and kept through a save', () => {
    const start = aboard(3, homeCoast(newWorld(3)));
    const { s } = sailForLand(start, 3000);
    expect(s.landfalls).toHaveLength(1);
    const fall = s.landfalls[0]!;
    expect(fall.day).toBe(1);
    expect(fall).toMatchObject({ x: Math.round(s.me.x), y: Math.round(s.me.y) });
    // Walking on, and back on board and ashore again, adds no second one.
    let r = must(s, { type: 'ride' });
    r = must(r, { type: 'ride' });
    for (let i = 0; i < 5; i++) r = must(r, { type: 'walk', dx: 1, dy: 0, seconds: 1 });
    expect(r.landfalls).toEqual([fall]);
    const back = fromSave(JSON.parse(JSON.stringify(toSave(r, 1)))).state;
    expect(back.landfalls).toEqual([fall]);
    // The sign now points to another land, or to none.
    const next = nearestUnseen({ ...start, landfalls: [fall] });
    if (next) expect(landmassOf(r, next.x, next.y)).not.toBe(landmassOf(r, fall.x, fall.y));
    const { name, line } = landName(r.seed, landmassOf(r, fall.x, fall.y)!);
    expect(name).toMatch(/^The \w+ \w+$/);
    expect(line.length).toBeGreaterThan(20);
  });

  it('a version 12 world opens with no landfalls; a version 13 one keeps its own', () => {
    expect(fromSave(sample(12)).state.landfalls).toEqual([]);
    expect(fromSave(sample(13)).state.landfalls).toEqual([{ x: -900, y: 40, day: 3 }]);
    const odd = sample(13);
    odd.landfalls = [{ x: 1, y: 2 }];
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });

  it('never on home land: rowing ashore at home makes none', () => {
    const coast = homeCoast(newWorld(1));
    const s = aboard(1, coast);
    const off = must(s, { type: 'ride' });
    expect(off.riding).toBeNull();
    expect(off.landfalls).toEqual([]);
    expect(PLANET.chunk).toBeGreaterThan(0);
  });
});
