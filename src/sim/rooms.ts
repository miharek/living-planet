import { ROOMS } from '../balance';
import { hash2 } from './hash';
import type { Placed } from './state';

/**
 * Buildings you walk into (step 5). A walled building is a room with a door in the middle of
 * its front wall. Rooms stand square to the cells, so a wall runs along x or along y.
 */

/** A room: its centre, the way along its length and the way its front faces, and half sizes. */
export interface Room {
  x: number;
  y: number;
  along: [number, number];
  front: [number, number];
  /** Half the room along its length, and half its depth, centre to wall. */
  long: number;
  deep: number;
}

/** A building's quarter turn, 0 to 3, from the seed and its cell: which way its front faces. */
export const quarterOf = (seed: number, x: number, y: number) =>
  Math.floor(hash2(seed + 101, x, y) * 4);

/** For each quarter turn, the way the front faces and the way along the length, in cells. */
const FRONT: [number, number][] = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
];
const ALONG: [number, number][] = [
  [1, 0],
  [0, -1],
  [-1, 0],
  [0, 1],
];

/** Whether a building has a room. */
export const walled = (type: Placed['type']) => ROOMS.walled[type] !== undefined;

/** Whether a walled building has grown enough to cover two cells, if there is room for it. */
export const growsWide = (b: Placed) =>
  walled(b.type) && (b.level ?? 1) >= (ROOMS.walled[b.type] ?? Infinity);

/** The cell a building grows into: the next one along its length. */
export function nextCell(seed: number, b: Placed): [number, number] {
  const [ax, ay] = ALONG[quarterOf(seed, b.x, b.y)]!;
  return [b.x + ax, b.y + ay];
}

/** The cells a building covers: its own, and the next one once it is wide. */
export const cellsOf = (seed: number, b: Placed): [number, number][] =>
  b.wide ? [[b.x, b.y], nextCell(seed, b)] : [[b.x, b.y]];

/** Whether any building covers (x, y). */
export const covered = (seed: number, buildings: readonly Placed[], x: number, y: number) =>
  // A mine below covers nothing up here (run 3, cycle 3).
  buildings.some((b) => !b.depth && cellsOf(seed, b).some(([cx, cy]) => cx === x && cy === y));

/** A building's room, or null if it has none. */
export function roomOf(seed: number, b: Placed): Room | null {
  if (!walled(b.type)) return null;
  const q = quarterOf(seed, b.x, b.y);
  const along = ALONG[q]!;
  const shift = b.wide ? 0.5 : 0;
  return {
    x: b.x + along[0] * shift,
    y: b.y + along[1] * shift,
    along,
    front: FRONT[q]!,
    long: ROOMS.half + shift,
    deep: ROOMS.half,
  };
}

/** Every building's room, in build order; null for those without one. */
export const rooms = (seed: number, buildings: readonly Placed[]) =>
  buildings.map((b) => roomOf(seed, b));

/** A point in a room's own measure: u along its length, v toward its front. */
function local(r: Room, x: number, y: number): [number, number] {
  const [dx, dy] = [x - r.x, y - r.y];
  return [dx * r.along[0] + dy * r.along[1], dx * r.front[0] + dy * r.front[1]];
}

const inside = (r: Room, x: number, y: number) => {
  const [u, v] = local(r, x, y);
  return Math.abs(u) < r.long && Math.abs(v) < r.deep;
};

/** The index of the room (x, y) stands in, or -1. */
export const roomAt = (list: readonly (Room | null)[], x: number, y: number) =>
  list.findIndex((r) => r !== null && inside(r, x, y));

/**
 * Whether a step from (x0, y0) to (x1, y1) runs into a wall: it goes into or out of a room
 * anywhere but through the door. Steps are short beside a room, so one cannot jump a wall.
 */
export function walls(
  list: readonly (Room | null)[],
  x0: number,
  y0: number,
  x1: number,
  y1: number,
): boolean {
  return list.some((r) => {
    if (!r) return false;
    const a = inside(r, x0, y0);
    if (a === inside(r, x1, y1)) return false;
    const [[ui, vi], [uo, vo]] = a
      ? [local(r, x0, y0), local(r, x1, y1)]
      : [local(r, x1, y1), local(r, x0, y0)];
    // Through the door: the step crosses the front wall's line within the doorway.
    if (vo < r.deep) return true;
    const u = ui + ((r.deep - vi) / (vo - vi)) * (uo - ui);
    return Math.abs(u) >= ROOMS.door;
  });
}
