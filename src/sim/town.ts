import { NEIGHBOUR, VEHICLES } from '../balance';
import { findAt } from './finds';
import { hash2 } from './hash';
import { BARRIER, nearX } from './planet';
import { disc, key, natural, type Land, type Terrain } from './world';

const OPEN: readonly Terrain[] = ['grass', 'sand'];
const TOWN_SALT = 0x63d83595;
const towns = new Map<number, { x: number; y: number }>();

/**
 * Where the first neighbouring town stands (P3c): a grass cell `NEIGHBOUR.from` to `.to` cells
 * from home, reached from home over land a bike crosses, with no find within its radius. Fixed
 * by the seed; the nearest open land past the band if the seed has none in it.
 */
export function townAt(land: Land): { x: number; y: number } {
  const known = towns.get(land.seed);
  if (known) return known;
  const barred: readonly Terrain[] = [...BARRIER, ...VEHICLES.bike.barred];
  const seen = new Set([key(0, 0)]);
  const queue: [number, number][] = [[0, 0]];
  const fits: [number, number][] = [];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    const d = Math.hypot(x, y);
    if (d >= NEIGHBOUR.from && natural(land, x, y) === 'grass') fits.push([x, y]);
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as [number, number][]) {
      if (seen.has(key(nx, ny)) || Math.hypot(nx, ny) > NEIGHBOUR.to) continue;
      if (barred.includes(natural(land, nx, ny))) continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  // Room for every home it will ever have, and nothing of the player's to find inside it.
  const clear = ([x, y]: [number, number]) =>
    openAround(land, { x, y }).length >= NEIGHBOUR.homes.at(-1)! &&
    disc(x, y, NEIGHBOUR.radius).every(([cx, cy]) => findAt(land, cx, cy) === null);
  const salt = land.seed ^ TOWN_SALT;
  const pick =
    fits.sort((a, b) => hash2(salt, ...a) - hash2(salt, ...b)).find(clear) ??
    // shortcut: no seed tested lacks a place in the band; this keeps any other one playable.
    fits[0] ??
    queue.at(-1)!;
  const at = { x: pick[0], y: pick[1] };
  towns.set(land.seed, at);
  return at;
}

/** Whether (x, y) lies in the neighbour's town, where only they build. */
export function inTown(land: Land, x: number, y: number): boolean {
  const at = townAt(land);
  const [dx, dy] = [nearX(x - at.x), y - at.y];
  const r = NEIGHBOUR.radius;
  return dx * dx + dy * dy <= r * r + r;
}

/**
 * The open cells (grass or sand) around a town's centre where its homes may stand, in the order
 * they are built: nearest first, ties in an order from the seed.
 */
export function openAround(land: Land, at: { x: number; y: number }): { x: number; y: number }[] {
  return (
    disc(at.x, at.y, NEIGHBOUR.radius - 1)
      .filter(([x, y]) => OPEN.includes(natural(land, x, y)))
      .map(([x, y]) => ({ x, y, d: Math.round(Math.hypot(x - at.x, y - at.y)) }))
      // The cells next to the hall stay open, a green before it.
      .filter(({ d }) => d >= 2)
      .sort((a, b) => a.d - b.d || hash2(land.seed, a.x, a.y) - hash2(land.seed, b.x, b.y))
      .map(({ x, y }) => ({ x, y }))
  );
}
