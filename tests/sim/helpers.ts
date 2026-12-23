import { apply, type Action } from '../../src/sim/actions';
import { BUILDINGS, type BuildingId } from '../../src/sim/buildings';
import { noResources, newWorld, type Resource, type State } from '../../src/sim/state';
import { findHere } from '../../src/sim/finds';
import { cellsOf } from '../../src/sim/rooms';
import { AROUND, disc, key, revealed, terrain, type Land, type Terrain } from '../../src/sim/world';
import { caveMouthAt, caveOf, openAt, openBelow, seamAt, type Cave } from '../../src/sim/caves';
import { CAVES, LEVELS } from '../../src/balance';

/** The insights that unlock buildings, and nothing else. */
export const UNLOCKING = [
  'stilts',
  'saw-blades',
  'masonry',
  'lanterns',
  'preserving',
  'granaries',
  'shipwrights',
  'great-works',
  'stonecutters',
  'grafting',
  'letters',
  'clay',
];

/**
 * A world with plenty revealed, plenty of everything and every building unlocked, for testing
 * rules in isolation.
 */
export function rich(seed = 1, amount = 1000): State {
  return {
    ...newWorld(seed),
    reveals: [[0, 0, 25]],
    resources: {
      ...noResources(),
      wood: amount,
      stone: amount,
      food: amount,
      supplies: amount,
      bricks: amount,
    },
    insights: [...UNLOCKING],
  };
}

/** Whether any of the 8 tiles around (x, y) has this terrain; land is anything but water. */
export function near(state: State, x: number, y: number, kind: Terrain | 'land'): boolean {
  return AROUND.some(([dx, dy]) => {
    const t = terrain(state, x + dx, y + dy);
    return kind === 'land' ? t !== 'water' : t === kind;
  });
}

/**
 * The first empty tile, scanning outward from the start, that passes `test`. Tiles with a find
 * still to search are skipped, as nothing can be built there, unless `finds` is set.
 */
export function spot(
  state: State,
  test: (x: number, y: number, t: Terrain) => boolean,
  finds = false,
) {
  // A grown home or hall covers the cell beside it too (step 5, rooms).
  const taken = new Set(
    state.buildings.flatMap((b) => cellsOf(state.seed, b).map(([x, y]) => `${x},${y}`)),
  );
  for (const [x, y] of disc(0, 0, 24)) {
    if (taken.has(`${x},${y}`) || (!finds && findHere(state, x, y))) continue;
    if (test(x, y, terrain(state, x, y))) return { x, y };
  }
  throw new Error('No tile in reach passes the test');
}

/** The same world with as much as is in the stores carried too, to make things far from camp. */
export const laden = (state: State): State => ({ ...state, bag: { ...state.resources } });

/** How much of a thing there is, carried or in the stores. */
export const owned = (state: State, res: Resource) => state.resources[res] + (state.bag[res] ?? 0);

/** Applies a move that must succeed. */
export function must(state: State, action: Action): State {
  const result = apply(state, action);
  if (!result.ok) throw new Error(`${action.type} failed: ${result.reason}`);
  return result.state;
}

/** How many of the 8 explored tiles around (x, y) have this terrain. */
export function around(state: State, x: number, y: number, kind: Terrain): number {
  const land = revealed(state);
  return AROUND.filter(
    ([dx, dy]) => land.has(key(x + dx, y + dy)) && terrain(state, x + dx, y + dy) === kind,
  ).length;
}

/**
 * Builds `building` on the first tile where its placement and nearby rules hold, preferring a
 * tile with just one of the terrain it needs, so it makes exactly its table's amount.
 */
export function place(state: State, building: BuildingId): State {
  const def = BUILDINGS[building];
  const fits = (x: number, y: number, t: Terrain) =>
    !findHere(state, x, y) &&
    (def.placedOn as readonly Terrain[]).includes(t) &&
    (!def.needsNearby || near(state, x, y, def.needsNearby));
  const needs = def.needsNearby;
  let at;
  try {
    at = spot(
      state,
      (x, y, t) =>
        fits(x, y, t) && (!needs || needs === 'land' || around(state, x, y, needs) === 1),
    );
  } catch {
    at = spot(state, fits);
  }
  return must(state, { type: 'build', building, ...at });
}

let open: number | undefined;
/**
 * The first seed whose start has land along both axes out to 13 cells, so scouts sent there
 * walk straight out and back. Scenario tests that send scouts to fixed places use it.
 */
export function openSeed(): number {
  for (let seed = 1; open === undefined; seed++) {
    const s = newWorld(seed);
    const line = Array.from({ length: 27 }, (_, i) => i - 13);
    if (
      line.every((i) => !['water', 'ice'].includes(terrain(s, i, 0))) &&
      line.every((i) => !['water', 'ice'].includes(terrain(s, 0, i)))
    )
      open = seed;
  }
  return open;
}

/** The way through rock from a cave's open floor to its working: the solid cells, in order. */
export function wayIn(l: Land, cave: Cave): [number, number][] {
  const from = new Map<string, string | null>([...cave.open].map((k) => [k, null]));
  const queue = [...cave.open].map((k) => k.split(',').map(Number) as [number, number]);
  const goal = key(cave.working!.x, cave.working!.y);
  for (let i = 0; i < queue.length && !from.has(goal); i++) {
    const [x, y] = queue[i]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const k = key(x + dx, y + dy);
      if (from.has(k) || openAt(l, 1, x + dx, y + dy)) continue;
      if (Math.hypot(x + dx - cave.mouth.x, y + dy - cave.mouth.y) > CAVES.window) continue;
      from.set(k, key(x, y));
      queue.push([x + dx, y + dy]);
    }
  }
  const path: [number, number][] = [];
  for (let k = from.get(goal); k && !cave.open.has(k); k = from.get(k))
    path.unshift(k.split(',').map(Number) as [number, number]);
  return path;
}

/** Digs the way from a cave's floor to its old working and searches it, with a pickaxe. */
export function searchWorking(state: State, cave: Cave): State {
  const way = wayIn(state, cave);
  const beside = ([x, y]: [number, number], ok: (k: string) => boolean) =>
    AROUND.filter(([dx, dy]) => !dx || !dy)
      .map(([dx, dy]) => [x + dx!, y + dy!] as [number, number])
      .find(([nx, ny]) => ok(key(nx, ny)))!;
  let at = beside(way[0]!, (k) => cave.open.has(k));
  let s: State = state.pack.includes('pickaxe')
    ? state
    : { ...state, pack: [...state.pack, 'pickaxe'] };
  for (const cell of way) {
    s = must(
      { ...s, me: { x: at[0], y: at[1], facing: 0, depth: 1 } },
      { type: 'dig', x: cell[0], y: cell[1] },
    );
    at = cell;
  }
  s = { ...s, me: { x: at[0], y: at[1], facing: 0, depth: 1 } };
  return must(s, { type: 'search', ...cave.working! });
}

/**
 * On the first seed from 1 that has one, the cave under the nearest mouth to home in the level
 * 2 band, a seam in its wall beside its floor, and that floor cell (run 3, cycle 3).
 */
export function seamBeside(): {
  seed: number;
  cave: Cave;
  seam: [number, number];
  from: [number, number];
} {
  for (let seed = 1; seed <= 40; seed++) {
    const s = newWorld(seed);
    const { from, to } = LEVELS[2];
    let mouth: { x: number; y: number; d: number } | null = null;
    for (const [x, y] of disc(0, 0, to)) {
      const d = Math.hypot(x, y);
      if (d >= from && (!mouth || d < mouth.d) && caveMouthAt(s, x, y)) mouth = { x, y, d };
    }
    if (!mouth) continue;
    const cave = caveOf(s, 1, { x: mouth.x, y: mouth.y });
    for (const k of cave.open) {
      const [x, y] = k.split(',').map(Number) as [number, number];
      for (const [dx, dy] of AROUND.filter(([dx, dy]) => !dx || !dy))
        if (seamAt(s, 1, x + dx!, y + dy!) && !openBelow(s, 1, x + dx!, y + dy!))
          return { seed, cave, seam: [x + dx!, y + dy!], from: [x, y] };
    }
  }
  throw new Error('No seam beside a cave floor');
}
