import { PLANET, SEA } from '../balance';
import { localHour } from './night';
import { layered3 } from './noise';
import { H, latitude, nearX, seaDepth, spherePoint, W, wrapX } from './planet';
import { wayOf } from './recipes';
import type { State } from './state';
import { phaseAt, type Phase } from './time';
import { AROUND, key, natural, type Land } from './world';

/**
 * The seas and the lands across them (run 1, the seas). The planet is read at the scale of
 * its chunks: each chunk is land or sea by the continent noise at its middle, as the globe
 * draws it, and land chunks joined side by side are one landmass.
 * shortcut: islands smaller than a chunk belong to no landmass; read finer if they must count.
 */

const C = PLANET.chunk;
const [GW, GH] = [W / C, H / C];
const CONTINENTS = 0x68e31da4;

/**
 * Each chunk's landmass, or -1 for sea and -2 for ice; each sea chunk's sea, or -1; and the
 * landmasses along each sea's shores.
 */
type Chart = { mass: Int32Array; sea: Int32Array; shores: Set<number>[] };
const made = new Map<number, Chart>();

function chart(seed: number): Chart {
  const known = made.get(seed);
  if (known) return known;
  const mass = new Int32Array(GW * GH);
  for (let j = 0; j < GH; j++)
    for (let i = 0; i < GW; i++) {
      const [cx, cy] = [i * C + C / 2, j * C + C / 2];
      // As planetTerrain reads it, without the local detail.
      if (Math.abs(latitude(cy)) > PLANET.iceFrom) mass[j * GW + i] = -2;
      else {
        const c = layered3(seed + CONTINENTS, spherePoint(cx, cy), PLANET.continents);
        mass[j * GW + i] = c < PLANET.seaBelow ? -1 : -3;
      }
    }
  // Label each landmass, then each sea, by flooding it in chunk order: the same seed, the same.
  let next = 0;
  for (let start = 0; start < mass.length; start++) {
    if (mass[start] !== -3) continue;
    flood(
      start,
      (n) => mass[n] === -3,
      (n) => (mass[n] = next),
    );
    next++;
  }
  const sea = new Int32Array(GW * GH).fill(-1);
  const shores: Set<number>[] = [];
  for (let start = 0; start < mass.length; start++) {
    if (mass[start] !== -1 || sea[start]! >= 0) continue;
    const id = shores.length;
    const shore = new Set<number>();
    const ok = (n: number) => {
      if (mass[n]! >= 0) shore.add(mass[n]!);
      return mass[n] === -1 && sea[n]! < 0;
    };
    flood(start, ok, (n) => (sea[n] = id));
    shores.push(shore);
  }
  const out = { mass, sea, shores };
  made.set(seed, out);
  return out;
}

/** Every chunk joined to `start` side by side through chunks `ok` lets in, each marked. */
function flood(start: number, ok: (n: number) => boolean, mark: (n: number) => void): number[] {
  mark(start);
  const queue = [start];
  for (let q = 0; q < queue.length; q++)
    for (const n of around(queue[q]!))
      if (ok(n)) {
        mark(n);
        queue.push(n);
      }
  return queue;
}

/** The chunks beside chunk `n` along the axes, east and west wrapping. */
function around(n: number): number[] {
  const [i, j] = [n % GW, Math.floor(n / GW)];
  const out = [j * GW + ((i + 1) % GW), j * GW + ((i + GW - 1) % GW)];
  if (j > 0) out.push(n - GW);
  if (j < GH - 1) out.push(n + GW);
  return out;
}

/** The chunk of a game cell. */
const chunkAt = (land: Land, x: number, y: number) => {
  const [px, py] = [wrapX(Math.round(x) + land.origin.x), Math.round(y) + land.origin.y];
  return py < 0 || py >= H ? -1 : Math.floor(py / C) * GW + Math.floor(px / C);
};

/** The game cell at the middle of a chunk, the short way round from home. */
const middleOf = (land: Land, n: number) => ({
  x: nearX((n % GW) * C + C / 2 - land.origin.x),
  y: Math.floor(n / GW) * C + C / 2 - land.origin.y,
});

/**
 * The landmass a game cell belongs to, as a number fixed by the seed, or null on open sea and
 * on islands too small for the chunk grid. A coast cell in a sea chunk takes the landmass of
 * the nearest land chunk beside it.
 */
export function landmassOf(land: Land, x: number, y: number): number | null {
  const { mass } = chart(land.seed);
  const n = chunkAt(land, x, y);
  if (n < 0) return null;
  if (mass[n]! >= 0) return mass[n]!;
  const d = (m: number) => {
    const c = middleOf(land, m);
    return Math.hypot(nearX(c.x - x), c.y - y);
  };
  const [near] = [...around(n), ...twoSteps(n)]
    .filter((m) => mass[m]! >= 0)
    .sort((a, b) => d(a) - d(b) || a - b);
  return near === undefined ? null : mass[near]!;
}

/** The chunks within two steps of chunk `n` along the axes, but `n` itself. */
const twoSteps = (n: number) =>
  around(n)
    .flatMap((m) => around(m))
    .filter((m) => m !== n);

/** Home's landmass: the one the first cell lies on. */
export const homeLand = (land: Land) => landmassOf(land, 0, 0);

/** The landmass each landfall was made on. */
const landedOn = (state: State) => new Set(state.landfalls.map((l) => landmassOf(state, l.x, l.y)));

/** Where the explorer would make a landfall standing where they are, or null. */
export function landfallHere(state: State): number | null {
  const m = landmassOf(state, state.me.x, state.me.y);
  return m === null || m === homeLand(state) || landedOn(state).has(m) ? null : m;
}

export interface Unseen {
  /** The land found, in game cells: the middle of its nearest chunk. */
  x: number;
  y: number;
  /** The way to sail now, and as a compass word. */
  dx: number;
  dy: number;
  way: string;
}

/** The land found and the route of sea chunks there, by seed, chunk and landfalls. */
type Found = { x: number; y: number; route: number[] };
let last: { at: string; found: Found | null } | null = null;

/**
 * The way over the sea to the nearest land not on home's landmass and not landed on yet, or
 * null. The sea is searched chunk by chunk from the explorer, the same way every time; the way
 * points along that route as far as open water shows, so it bends round any cape between.
 */
export function nearestUnseen(state: State): Unseen | null {
  const at = `${state.seed},${chunkAt(state, state.me.x, state.me.y)},${state.landfalls.length}`;
  if (last?.at !== at) last = { at, found: search(state) };
  const found = last.found;
  if (!found) return null;
  const aim = aimAlong(state, found.route);
  const [dx, dy] = [nearX(aim.x - state.me.x), aim.y - state.me.y];
  return { x: found.x, y: found.y, dx, dy, way: wayOf(dx, dy) };
}

/**
 * The sea chunks to set out from at a game cell: its own, or by a coast whose chunk is land,
 * the sea chunks within four steps of it, nearest first.
 */
function seaBy(land: Land, x: number, y: number): number[] {
  const { mass } = chart(land.seed);
  const start = chunkAt(land, x, y);
  if (start < 0) return [];
  if (mass[start] === -1) return [start];
  const d = (m: number) => {
    const c = middleOf(land, m);
    return Math.hypot(nearX(c.x - x), c.y - y);
  };
  return [...new Set(twoSteps(start).flatMap(twoSteps))]
    .filter((m) => mass[m] === -1)
    .sort((a, b) => d(a) - d(b) || a - b);
}

/** Water cells reached from (x, y) cell by cell within `SEA.near`, each with the one before. */
function waterAround(land: Land, x: number, y: number): Map<string, string | null> {
  const [sx, sy] = [Math.round(x), Math.round(y)];
  const from = new Map<string, string | null>([[key(sx, sy), null]]);
  const queue: [number, number][] = [[sx, sy]];
  for (let q = 0; q < queue.length; q++) {
    const [cx, cy] = queue[q]!;
    for (const [dx, dy] of AROUND) {
      const [nx, ny] = [cx + dx, cy + dy];
      const k = key(nx, ny);
      if (from.has(k) || Math.hypot(nx - sx, ny - sy) > SEA.near) continue;
      if (natural(land, nx, ny) !== 'water') continue;
      from.set(k, key(cx, cy));
      queue.push([nx, ny]);
    }
  }
  return from;
}

const cellOf = (k: string) => k.split(',').map(Number) as [number, number];

/**
 * Whether a game cell lies on the open sea: sea joined by water nearby to a sea whose shores
 * reach a land besides home's, not an inland sea, a lake or a river.
 */
export function openSea(land: Land, x: number, y: number): boolean {
  if (seaDepth(land.seed, wrapX(x + land.origin.x), y + land.origin.y) <= 0) return false;
  const { mass, sea, shores } = chart(land.seed);
  const home = homeLand(land);
  const far = (m: number) => [...shores[sea[m]!]!].some((k) => k !== home);
  for (const k of waterAround(land, x, y).keys()) {
    const m = chunkAt(land, ...cellOf(k));
    if (m >= 0 && mass[m] === -1 && far(m)) return true;
  }
  return false;
}

function search(state: State): Found | null {
  const { mass } = chart(state.seed);
  const home = homeLand(state);
  const done = landedOn(state);
  const queue = seaBy(state, state.me.x, state.me.y);
  const from = new Map<number, number>(queue.map((m) => [m, -1]));
  for (let q = 0; q < queue.length && q < SEA.most; q++) {
    const n = queue[q]!;
    for (const m of around(n)) {
      if (from.has(m)) continue;
      const k = mass[m]!;
      if (k >= 0 && k !== home && !done.has(k)) {
        const route = [m];
        for (let p = n; p >= 0; p = from.get(p)!) route.unshift(p);
        return { ...middleOf(state, m), route };
      }
      // Only the sea is sailed.
      if (k !== -1) continue;
      from.set(m, n);
      queue.push(m);
    }
  }
  return null;
}

/** Whether `to` lies over open water from the explorer, with water a berth wide all the way. */
function inSight(state: State, to: { x: number; y: number }): boolean {
  const { x, y } = state.me;
  const [dx, dy] = [nearX(to.x - x), to.y - y];
  const n = Math.ceil(Math.hypot(dx, dy) * 2);
  const wet = (cx: number, cy: number) =>
    [-BERTH, BERTH].every((ox) =>
      [-BERTH, BERTH].every(
        (oy) => natural(state, Math.round(cx + ox), Math.round(cy + oy)) === 'water',
      ),
    );
  for (let i = 1; i <= n; i++) if (!wet(x + (dx * i) / n, y + (dy * i) / n)) return false;
  return true;
}
const BERTH = 0.4;

/**
 * Where to sail for now along a route of chunks: the middle of the farthest one up to
 * `SEA.ahead` seen over open water, and the last chunk, the land, once it is the next. With
 * none in sight, round the cape: the water nearby that comes closest to the route, by the
 * farthest cell of the way there in sight.
 */
function aimAlong(state: State, route: number[]): { x: number; y: number } {
  const ahead = Math.min(SEA.ahead, route.length - 1);
  for (let i = ahead; i >= 0; i--) {
    const to = middleOf(state, route[i]!);
    if (i === route.length - 1 || inSight(state, to)) return to;
  }
  const goal = middleOf(state, route[ahead]!);
  const from = waterAround(state, state.me.x, state.me.y);
  const d = (k: string) => {
    const [x, y] = cellOf(k);
    return Math.hypot(nearX(goal.x - x), goal.y - y);
  };
  let best = key(Math.round(state.me.x), Math.round(state.me.y));
  for (const k of from.keys()) if (d(k) < d(best)) best = k;
  const way: string[] = [];
  for (let k: string | null = best; k !== null; k = from.get(k) ?? null) way.unshift(k);
  for (let i = way.length - 1; i > 0; i--) {
    const [x, y] = cellOf(way[i]!);
    if (inSight(state, { x, y })) return { x, y };
  }
  return goal;
}

/** What tells of land by each time of day: real signs Polynesian navigators read. */
const SIGNS: Record<Phase, string> = {
  dawn: 'The terns fly out from the {way}',
  morning: 'Clouds stand still over the sea to the {way}',
  midday: 'Clouds stand still over the sea to the {way}',
  afternoon: 'Clouds stand still over the sea to the {way}',
  'golden hour': 'The terns fly home to the {way}',
  dusk: 'The terns fly home to the {way}',
  night: 'The swell rolls back from land to the {way}',
};

/** The sign of land the explorer reads now, with its way, or null when there is none. */
export function signOf(state: State): { line: string; way: string } | null {
  const unseen = nearestUnseen(state);
  if (!unseen) return null;
  const line = SIGNS[phaseAt(localHour(state))].replace('{way}', unseen.way);
  return { line, way: unseen.way };
}

/**
 * The chunks of land not home's that the sea touches, nearest home first by chunk steps
 * through home's land and the sea, each with its landmass and middle cell (run 1, cycle 4).
 */
export function farShores(land: Land): { mass: number; x: number; y: number }[] {
  const { mass } = chart(land.seed);
  const home = homeLand(land);
  const start = chunkAt(land, 0, 0);
  const seen = new Set([start]);
  const queue = [start];
  const out: { mass: number; x: number; y: number }[] = [];
  for (let q = 0; q < queue.length; q++)
    for (const m of around(queue[q]!)) {
      if (seen.has(m)) continue;
      seen.add(m);
      const k = mass[m]!;
      if (k >= 0 && k !== home) out.push({ mass: k, ...middleOf(land, m) });
      else if (k === -1 || k === home) queue.push(m);
    }
  return out;
}
