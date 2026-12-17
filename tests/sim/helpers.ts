import { apply, type Action } from '../../src/sim/actions';
import { BUILDINGS, type BuildingId } from '../../src/sim/buildings';
import { noResources, newWorld, type State } from '../../src/sim/state';
import { findHere } from '../../src/sim/finds';
import { cellsOf } from '../../src/sim/rooms';
import { AROUND, disc, key, revealed, terrain, type Terrain } from '../../src/sim/world';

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
