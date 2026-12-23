import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, PLANET, VEHICLES, WALK } from '../../src/balance';
import { fromSave } from '../../src/save/format';
import { apply } from '../../src/sim/actions';
import { canPlace } from '../../src/sim/buildings';
import { live } from '../../src/sim/night';
import { seaDepth } from '../../src/sim/planet';
import { craftSpot, RECIPES, stash } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { AROUND, disc, natural, revealed, shallowAt } from '../../src/sim/world';
import { must, rich, laden } from './helpers';

const BOAT_PARTS = ['hull-planks', 'oars', 'rudder'];

/** Along a row west from home: the first water cell, and the first that is deep sea. */
function westCoast(s: State) {
  let x = 0;
  while (natural(s, x, 0) !== 'water' || seaDepth(s.seed, s.origin.x + x, s.origin.y) <= 0) x--;
  let deep = x;
  while (seaDepth(s.seed, s.origin.x + deep, s.origin.y) < PLANET.shallow * 1.5) deep--;
  return { shore: x + 1, water: x, deep };
}

/** Seed 1 with its boat afloat on the first sea cell west of home, the explorer on it. */
function afloat(): { s: State; coast: ReturnType<typeof westCoast> } {
  const base = newWorld(1);
  const coast = westCoast(base);
  const at = { x: coast.water, y: 0 };
  const s: State = {
    ...base,
    me: { ...at, facing: 0 },
    pack: ['boat'],
    vehicles: { boat: at },
    riding: 'boat',
  };
  return { s, coast };
}

describe('the shallows (run 1, the seas)', () => {
  it('are fixed by the seed: shallow by the shore, not far out, never on land', () => {
    const s = newWorld(1);
    const { shore, water, deep } = westCoast(s);
    expect(shallowAt(s, water, 0)).toBe(true);
    expect(shallowAt(s, water, 0)).toBe(shallowAt({ ...s }, water, 0));
    expect(shallowAt(s, deep, 0)).toBe(false);
    expect(shallowAt(s, shore, 0)).toBe(false);
    expect(shallowAt(s, 0, 0)).toBe(false);
  });
});

describe('the shipyard and the boat (run 1, the seas)', () => {
  it('the shipyard is refused away from water, with the one reason', () => {
    const s = rich(1);
    const land = revealed(s);
    const [x, y] = disc(0, 0, 20).find(
      ([x, y]) =>
        natural(s, x, y) === 'grass' &&
        AROUND.every(([dx, dy]) => natural(s, x + dx, y + dy) !== 'water'),
    )!;
    expect(canPlace(s, 'shipyard', x, y, land)).toBe('A shipyard needs water beside it');
  });

  it('the boat is level 2, from three parts, made at a shipyard and moored on the water', () => {
    expect(RECIPES.boat).toMatchObject({ level: 2, at: 'shipyard', known: true });
    expect([...RECIPES.boat.parts].sort()).toEqual(BOAT_PARTS);
    const s0 = rich(1);
    // Stand where a shipyard can go, by the water.
    const land = revealed(s0);
    const [sx, sy] = disc(0, 0, 24).find(
      ([x, y]) => canPlace(s0, 'shipyard', x, y, land) === null,
    )!;
    let s: State = { ...s0, me: { x: sx, y: sy, facing: 0 }, pack: [...BOAT_PARTS] };
    expect(apply(s, { type: 'craft', recipe: 'boat' }).ok).toBe(false);
    s = must(laden(s), { type: 'craft', recipe: 'shipyard', ...craftSpot(s, 'shipyard')! });
    // The shipyard is a camp of its own, so nothing need be carried to it (run 5).
    s = must({ ...s, bag: {} }, { type: 'craft', recipe: 'boat' });
    expect(s.pack).toEqual(['boat']);
    const boat = s.vehicles.boat!;
    expect(shallowAt(s, boat.x, boat.y)).toBe(true);
    const yard = s.buildings.find((b) => b.type === 'shipyard')!;
    expect(Math.max(Math.abs(boat.x - yard.x), Math.abs(boat.y - yard.y))).toBe(1);
    // Boarded from the shore: the explorer steps into it.
    s = must(s, { type: 'ride' });
    expect(s.riding).toBe('boat');
    expect(s.me).toMatchObject(boat);
  });

  it('rows over shallow water at twice walking pace and stops where the sea turns deep', () => {
    const { s, coast } = afloat();
    expect(VEHICLES.boat.pace).toBe(2);
    const nudged = must(s, { type: 'walk', dx: -1, dy: 0, seconds: 0.2 });
    expect(s.me.x - nudged.me.x).toBeCloseTo(WALK.speed * 0.2 * VEHICLES.boat.pace, 6);
    let r = s;
    for (let i = 0; i < 200; i++) r = must(r, { type: 'walk', dx: -1, dy: 0, seconds: 1 });
    expect(r.me.x).toBeLessThan(coast.water - 2);
    expect(r.me.x).toBeGreaterThan(coast.deep);
    expect(shallowAt(r, Math.round(r.me.x), 0)).toBe(true);
    expect(shallowAt(r, Math.round(r.me.x) - 1, 0)).toBe(false);
    expect(r.vehicles.boat).toEqual({ x: r.me.x, y: r.me.y });
    expect(r.riding).toBe('boat');
  });

  it('puts the rider ashore on the land it touches, the boat left moored', () => {
    const { s, coast } = afloat();
    let r = s;
    for (let i = 0; i < 10 && r.riding; i++)
      r = must(r, { type: 'walk', dx: 1, dy: 0, seconds: 0.5 });
    expect(r.riding).toBeNull();
    expect(r.me).toMatchObject({ x: coast.shore, y: 0 });
    const boat = r.vehicles.boat!;
    expect(shallowAt(r, Math.round(boat.x), Math.round(boat.y))).toBe(true);
    // Within reach from the shore, to board again.
    expect(must(r, { type: 'ride' }).riding).toBe('boat');
  });

  it('gets off only by the shore, onto land, and a worn night leaves the boat afloat', () => {
    const { s } = afloat();
    let far = s;
    for (let i = 0; i < 5; i++) far = must(far, { type: 'walk', dx: -1, dy: 0, seconds: 1 });
    expect(apply(far, { type: 'ride' })).toEqual({
      ok: false,
      reason: 'Row to the shore to get off',
    });
    const off = must(s, { type: 'ride' });
    expect(off.riding).toBeNull();
    expect(natural(off, off.me.x, off.me.y)).not.toBe('water');
    expect(off.vehicles.boat).toEqual(s.vehicles.boat);
    let worn: State = { ...far, body: { warmth: 0, fullness: 0 } };
    for (let t = 0; t < DAY_SECONDS && worn.riding; t += 0.5)
      worn = live({ ...worn, time: worn.time + 0.5 }, 0.5);
    expect(worn.riding).toBeNull();
    expect(worn.vehicles.boat).toEqual(far.vehicles.boat);
  });

  it('places the boat parts last, so every earlier thing stays where it lay (seeds 1 to 3)', () => {
    const before = JSON.parse(
      readFileSync(new URL('./stash-before-boat.json', import.meta.url), 'utf8'),
    ) as Record<string, Record<string, string>>;
    for (const seed of [1, 2, 3]) {
      const now = Object.fromEntries(
        [...stash(newWorld(seed))].map(([k, l]) => [
          'part' in l ? l.part : `recipe:${l.recipe}`,
          k,
        ]),
      );
      for (const part of BOAT_PARTS) expect(now[part], `seed ${seed}, ${part}`).toBeDefined();
      for (const part of BOAT_PARTS) delete now[part];
      // Things added after the boat (the ship's parts) are checked in their own test.
      const earlier = Object.fromEntries(Object.keys(before[seed]!).map((k) => [k, now[k]]));
      expect(earlier, `seed ${seed}`).toEqual(before[seed]);
    }
  });

  it('opens a version 11 world, giving a boat part at a find it searched', () => {
    const old = JSON.parse(readFileSync(new URL('./saves/v11.json', import.meta.url), 'utf8'));
    const oars = [...stash(old)].find(([, loot]) => 'part' in loot && loot.part === 'oars')!;
    old.found.push(oars[0]);
    const { state } = fromSave(old);
    expect(state.pack).toContain('oars');
    expect(state.pack.filter((p) => p === 'oars')).toHaveLength(1);
  });

  it('keeps a version 12 boat where it was moored', () => {
    const v12 = JSON.parse(readFileSync(new URL('./saves/v12.json', import.meta.url), 'utf8'));
    const { state } = fromSave(v12);
    expect(state.vehicles.boat).toEqual({ x: -4.5, y: 6 });
    expect(state.pack).toContain('boat');
  });
});
