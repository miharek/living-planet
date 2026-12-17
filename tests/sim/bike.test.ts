import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, LEVELS, RECIPE_NUMBERS, VEHICLES, WALK } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import { BARRIER } from '../../src/sim/planet';
import { craftSpot, LEVELLED, RECIPES, whereIs } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { key, natural, type Terrain } from '../../src/sim/world';

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

/** A world on seed `seed` with the bike made at a workshop beside home. */
function withBike(seed: number): State {
  const s0 = newWorld(seed);
  let s: State = {
    ...s0,
    reveals: [[0, 0, LEVELS[1].to + 2]],
    resources: {
      ...s0.resources,
      wood: RECIPE_NUMBERS.workshop.wood + RECIPE_NUMBERS.bike.wood,
      stone: RECIPE_NUMBERS.workshop.stone,
    },
  };
  for (const part of RECIPES.bike.parts) s = move(s, { type: 'search', ...whereIs(s, { part })! });
  s = move(s, { type: 'craft', recipe: 'workshop', ...craftSpot(s, 'workshop')! });
  return move(s, { type: 'craft', recipe: 'bike' });
}

/**
 * The way from (sx, sy) to every cell within `far` of home, along the axes, over land not in
 * `barred`: for each cell, the cell it was reached from. Written apart from the game's own.
 */
function paths(land: State, far: number, barred: readonly Terrain[], sx = 0, sy = 0) {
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
      if (barred.includes(natural(land, nx, ny))) continue;
      from.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return from;
}

const wayTo = (from: Map<string, string | null>, x: number, y: number) => {
  const way: [number, number][] = [];
  for (let at = from.has(key(x, y)) ? key(x, y) : null; at; at = from.get(at)!)
    way.unshift(at.split(',').map(Number) as [number, number]);
  return way;
};

/** Goes cell by cell along `way`, the clock running; returns the state and the seconds taken. */
function go(start: State, way: [number, number][]): [State, number] {
  let s = start;
  let took = 0;
  for (const [cx, cy] of way)
    for (let i = 0; i < 40 && Math.hypot(cx - s.me.x, cy - s.me.y) > 0.1; i++) {
      const d = Math.hypot(cx - s.me.x, cy - s.me.y);
      const pace = WALK.speed * (s.riding ? VEHICLES[s.riding].pace : 1);
      const seconds = Math.min(WALK.longest, d / pace);
      s = advance(move(s, { type: 'walk', dx: cx - s.me.x, dy: cy - s.me.y, seconds }), seconds);
      took += seconds;
    }
  return [s, took];
}

describe('the bike (P3a)', () => {
  it('stands where it was made, with nobody on it', () => {
    const s = withBike(1);
    expect(s.vehicles.bike).toEqual({ x: s.me.x, y: s.me.y });
    expect(s.riding).toBeNull();
  });

  it('is got on only in reach, and left where the explorer gets off, for good', () => {
    let s = withBike(1);
    s = move(s, { type: 'ride' });
    expect(s.riding).toBe('bike');
    s = move(s, { type: 'walk', dx: 0, dy: 1, seconds: 1 });
    s = move(s, { type: 'ride' });
    expect(s.riding).toBeNull();
    expect(s.vehicles.bike).toEqual({ x: s.me.x, y: s.me.y });
    const left = s.vehicles.bike;
    // Farther off than its reach, it cannot be got on.
    const away = { ...s, me: { ...s.me, x: s.me.x + VEHICLES.bike.reach + 1 } };
    expect(apply(away, { type: 'ride' })).toEqual({
      ok: false,
      reason: 'Nothing to ride close by',
    });
    // Days pass, the bike stays.
    s = advance(s, DAY_SECONDS * 5);
    expect(s.vehicles.bike).toEqual(left);
  });

  it('rides three times as far as walking, and stops at water and rock', () => {
    const s = withBike(2);
    const on = move(s, { type: 'ride' });
    const a = move(s, { type: 'walk', dx: 0.2, dy: 0, seconds: 0.2 });
    const b = move(on, { type: 'walk', dx: 0.2, dy: 0, seconds: 0.2 });
    const walked = Math.hypot(a.me.x - s.me.x, a.me.y - s.me.y);
    const rode = Math.hypot(b.me.x - s.me.x, b.me.y - s.me.y);
    expect(rode).toBeCloseTo(walked * VEHICLES.bike.pace, 5);
    // Next to rock, a rider stays off it where a walker climbs on.
    const land = newWorld(2);
    let rock: [number, number] | null = null;
    for (let r = 2; r < 30 && !rock; r++)
      for (let x = -r; x <= r && !rock; x++)
        if (natural(land, x, 0) === 'rock' && natural(land, x - 1, 0) === 'grass') rock = [x, 0];
    expect(rock).not.toBeNull();
    const [rx, ry] = rock!;
    const beside: State = { ...on, me: { x: rx - 1, y: ry, facing: 0 } };
    const rider = move(beside, { type: 'walk', dx: 1, dy: 0, seconds: 1 });
    expect(Math.round(rider.me.x)).toBe(rx - 1);
    const walker = move({ ...beside, riding: null }, { type: 'walk', dx: 1, dy: 0, seconds: 1 });
    expect(Math.round(walker.me.x)).toBeGreaterThanOrEqual(rx);
    for (const kind of [...BARRIER, ...VEHICLES.bike.barred]) expect(kind).not.toBe('grass');
  });

  it(
    'rides to a level 2 part far beyond a worthwhile walk, on seeds 1 to 3',
    { timeout: 120_000 },
    () => {
      const level2 = LEVELLED.filter((l) => l.level === 2);
      for (const seed of [1, 2, 3]) {
        const start = withBike(seed);
        const barred = [...BARRIER, ...VEHICLES.bike.barred];
        const from = paths(
          start,
          LEVELS[2].to + 4,
          barred,
          Math.round(start.me.x),
          Math.round(start.me.y),
        );
        // A level 2 thing whose find, or a cell beside it, the bike can reach.
        let target: { x: number; y: number; way: [number, number][] } | null = null;
        for (const { loot } of level2) {
          const at = whereIs(start, loot)!;
          for (const [dx, dy] of [
            [0, 0],
            [1, 0],
            [-1, 0],
            [0, 1],
            [0, -1],
          ] as const) {
            const way = wayTo(from, at.x + dx, at.y + dy);
            if (way.length && !target) target = { ...at, way };
          }
        }
        expect(target, `seed ${seed}`).not.toBeNull();
        const { x, y, way } = target!;
        // On the bike to the find, off, a step on foot, and search it.
        const [there, rode] = go(move(start, { type: 'ride' }), way);
        let s = move(there, { type: 'ride' });
        const left = { x: s.me.x, y: s.me.y };
        [s] = go(s, [[x, y]]);
        const before = s.pack.length + s.recipes.length;
        s = move(s, { type: 'search', x, y });
        expect(s.pack.length + s.recipes.length, `seed ${seed}`).toBe(before + 1);
        expect(s.vehicles.bike, `seed ${seed}`).toEqual(left);
        // The same way on foot.
        const [, walked] = go(start, way);
        expect(walked, `seed ${seed}`).toBeGreaterThan(rode * 2.5);
        // More than two game hours one way: too far to be worth walking.
        expect(walked, `seed ${seed}`).toBeGreaterThan((2 * DAY_SECONDS) / 24);
      }
    },
  );
});
