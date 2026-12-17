import { SCOUT } from '../balance';
import { exploreCost } from './explore';
import { exploreRadius } from './insights';
import { placeAt, sightAt } from './finds';
import { personAt } from './names';
import type { State, Trip } from './state';
import { clock } from './time';
import { disc, frontier, key, revealed, terrain } from './world';

/**
 * Scouts (REWORK R3). The player sends a scout into the mist; the scout sets out once home and
 * once the supplies are in, walks there over land, and walks back. The mist rolls back around
 * them as they go.
 */

type Cell = [number, number];

/** Where scouts live: each explorer camp, or the start cell while no camp stands. */
export function homes(state: State): Cell[] {
  const camps = state.buildings.filter((b) => b.type === 'camp').map((b): Cell => [b.x, b.y]);
  return camps.length ? camps : [[0, 0]];
}

const same = (a: Cell, b: Cell) => a[0] === b[0] && a[1] === b[1];
const far = (a: Cell, b: Cell) => Math.hypot(a[0] - b[0], a[1] - b[1]);

/** The scout who would go to (x, y): the nearest one with room in their queue, or null. */
export function scoutFor(state: State, x: number, y: number): Cell | null {
  return (
    homes(state)
      .filter((home) => state.trips.filter((t) => same(t.home, home)).length < SCOUT.queue)
      .sort((a, b) => far(a, [x, y]) - far(b, [x, y]))[0] ?? null
  );
}

/** The trip going to (x, y), or -1. */
export const tripTo = (state: State, x: number, y: number) =>
  state.trips.findIndex((t) => t.x === x && t.y === y);

/** Null if a scout can be sent to (x, y), otherwise the one reason not. Supplies never refuse. */
export function cannotSend(state: State, x: number, y: number): string | null {
  const land = revealed(state);
  if (land.has(key(x, y))) return 'Already explored';
  if (!frontier(state, land).some(([fx, fy]) => fx === x && fy === y))
    return 'Send scouts next to land you know';
  if (tripTo(state, x, y) >= 0) return 'A scout is already going there';
  if (!scoutFor(state, x, y)) return `Every scout has ${SCOUT.queue} trips to make`;
  return null;
}

/** Puts a trip in the nearest free scout's queue. Check `cannotSend` first. */
export function send(state: State, x: number, y: number): State {
  return { ...state, trips: [...state.trips, { x, y, home: scoutFor(state, x, y)! }] };
}

/** Calls off a trip that has not set out. */
export function callOff(state: State, x: number, y: number): State {
  return {
    ...state,
    trips: state.trips.filter((t) => t.x !== x || t.y !== y || t.left !== undefined),
  };
}

/** The game time a trip under way gets home. */
export const homeAt = (t: Trip) => t.left! + (2 * (t.path!.length - 1)) / SCOUT.speed;

/** Supplies the trips that have not set out wait for: plans leave them be. */
export const heldSupplies = (state: State) =>
  state.trips.reduce((n, t) => (t.left === undefined ? n + exploreCost(t.x, t.y) : n), 0);

/**
 * The way on foot from `from` towards `to`, over land, and over water near a harbour. If the
 * place cannot be reached, the way ends at the nearest cell that can.
 */
export function route(state: State, from: Cell, to: Cell): Cell[] {
  const harbours = state.buildings.filter((b) => b.type === 'harbour');
  const pad = SCOUT.roam;
  const [x0, x1] = [Math.min(from[0], to[0]) - pad, Math.max(from[0], to[0]) + pad];
  const [y0, y1] = [Math.min(from[1], to[1]) - pad, Math.max(from[1], to[1]) + pad];
  const walkable = (x: number, y: number) =>
    terrain(state, x, y) !== 'water' ||
    harbours.some((h) => Math.hypot(h.x - x, h.y - y) <= SCOUT.harbourReach);
  const came = new Map<string, Cell | null>([[key(...from), null]]);
  const queue: Cell[] = [from];
  let best = from;
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i]!;
    if (far(cell, to) < far(best, to)) best = cell;
    if (same(cell, to)) break;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [x, y] = [cell[0] + dx, cell[1] + dy];
      if (x < x0 || x > x1 || y < y0 || y > y1 || came.has(key(x, y)) || !walkable(x, y)) continue;
      came.set(key(x, y), cell);
      queue.push([x, y]);
    }
  }
  const path: Cell[] = [];
  for (let c: Cell | null = best; c; c = came.get(key(...c))!) path.unshift(c);
  return path;
}

/**
 * Moves the scouts on to the state's time: they reveal the land around each cell they reach,
 * note the places they come upon, and are home again once they have walked back. Then those
 * who are home set out on their next trip if the supplies are in. Runs after every move and
 * every step of time, as plans do.
 */
export function scout(state: State): State {
  return walk(depart(walk(state)));
}

function walk(state: State): State {
  if (!state.trips.some((t) => t.left !== undefined)) return state;
  let land: Set<string> | null = null;
  const reveals = [...state.reveals];
  const journal = [...state.journal];
  let explored = state.explored;
  const trips: Trip[] = [];
  for (const t of state.trips) {
    if (t.left === undefined) {
      trips.push(t);
      continue;
    }
    const path = t.path!;
    const reached = Math.min(
      path.length,
      Math.floor((state.time - t.left) * SCOUT.speed + 1e-9) + 1,
    );
    for (let i = t.walked!; i < reached; i++) {
      const [x, y] = path[i]!;
      const sees = t.sees! + (sightAt(state, x, y) === 'lookout' ? SCOUT.lookout : 0);
      land ??= new Set(revealed({ ...state, reveals }));
      const fresh = disc(x, y, sees).filter(([cx, cy]) => !land!.has(key(cx, cy)));
      if (!fresh.length) continue;
      reveals.push([x, y, sees]);
      const day = clock({ time: t.left + i / SCOUT.speed }).day;
      for (const [cx, cy] of fresh) {
        land.add(key(cx, cy));
        if (placeAt(state, cx, cy))
          journal.push({ x: cx, y: cy, day, by: personAt(state.seed, ...t.home) });
      }
    }
    if (reached === path.length && t.walked! < path.length) explored++;
    if (state.time < homeAt(t)) trips.push({ ...t, walked: reached });
  }
  return { ...state, reveals, journal, explored, trips };
}

function depart(state: State): State {
  const scouts = homes(state);
  let supplies = state.resources.supplies;
  let changed = false;
  const busy = new Set(state.trips.filter((t) => t.left !== undefined).map((t) => key(...t.home)));
  const trips = state.trips.map((t) => {
    if (t.left !== undefined) return t;
    // A camp taken down hands its waiting trips to the nearest scout left.
    const home = scouts.some((h) => same(h, t.home))
      ? t.home
      : [...scouts].sort((a, b) => far(a, [t.x, t.y]) - far(b, [t.x, t.y]))[0]!;
    const cost = exploreCost(t.x, t.y);
    if (busy.has(key(...home)) || supplies < cost) {
      // Only the first trip in each scout's queue may go; the rest wait behind it.
      busy.add(key(...home));
      if (!same(home, t.home)) changed = true;
      return same(home, t.home) ? t : { ...t, home };
    }
    busy.add(key(...home));
    supplies -= cost;
    changed = true;
    const path = route(state, home, [t.x, t.y]);
    return { ...t, home, left: state.time, path, sees: exploreRadius(state), walked: 0 };
  });
  return changed ? { ...state, trips, resources: { ...state.resources, supplies } } : state;
}
