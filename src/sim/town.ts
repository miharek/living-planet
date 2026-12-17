import { NEIGHBOUR, PLANET, TOWNS, VEHICLES } from '../balance';
import { findAt } from './finds';
import { hash2 } from './hash';
import { BARRIER, nearX } from './planet';
import { farShores, landmassOf, openSea } from './sea';
import { AROUND, disc, key, natural, type Land, type Terrain } from './world';

const OPEN: readonly Terrain[] = ['grass', 'sand'];
const TOWN_SALT = 0x63d83595;
const towns = new Map<string, { x: number; y: number }>();

/** Where town `t` stands (TOWNS): fixed by the seed, worked out once. */
export function townAt(land: Land, t = 0): { x: number; y: number } {
  const id = `${land.seed},${t}`;
  let at = towns.get(id);
  if (!at) towns.set(id, (at = PLACES[TOWNS[t]!.place](land, t)));
  return at;
}

// Room for every home it will ever have, and nothing of the player's to find inside it.
const clear = (land: Land, [x, y]: [number, number]) =>
  openAround(land, { x, y }).length >= NEIGHBOUR.homes.at(-1)! &&
  disc(x, y, NEIGHBOUR.radius).every(([cx, cy]) => findAt(land, cx, cy) === null);

const PLACES = { band: inBand, across: acrossSea };

/**
 * The first neighbouring town (P3c): a grass cell `NEIGHBOUR.from` to `.to` cells from home,
 * reached from home over land a bike crosses, with no find within its radius; the nearest
 * open land past the band if the seed has none in it.
 */
function inBand(land: Land): { x: number; y: number } {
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
  const salt = land.seed ^ TOWN_SALT;
  const pick =
    fits.sort((a, b) => hash2(salt, ...a) - hash2(salt, ...b)).find((c) => clear(land, c)) ??
    // shortcut: no seed tested lacks a place in the band; this keeps any other one playable.
    fits[0] ??
    queue.at(-1)!;
  return { x: pick[0], y: pick[1] };
}

/**
 * A town across the sea (run 1, cycle 4): a grass cell, or sand on a land with no grass to
 * spare, on land not home's, within `coast`
 * steps on foot of water joined to the open sea, so a ship lands by it, with room for its
 * homes and no find within its radius. The shores nearest home over the sea are tried first,
 * each chunk's cells in an order from the seed.
 */
function acrossSea(land: Land, t: number): { x: number; y: number } {
  const { coast, salt } = TOWNS[t]!;
  const s = land.seed ^ TOWN_SALT ^ salt;
  const C = PLANET.chunk;
  for (const shoreAt of farShores(land)) {
    const sandy = ([x, y]: [number, number]) => (natural(land, x, y) === 'sand' ? 1 : 0);
    const fits = disc(shoreAt.x, shoreAt.y, C / 2 + 2)
      .filter(([x, y]) => OPEN.includes(natural(land, x, y)))
      .filter(([x, y]) => landmassOf(land, x, y) === shoreAt.mass)
      .sort((a, b) => sandy(a) - sandy(b) || hash2(s, ...a) - hash2(s, ...b));
    const pick = fits.find((c) => clear(land, c) && shore(land, c, coast));
    if (pick) return { x: nearX(pick[0]), y: pick[1] };
  }
  // shortcut: every seed tested has a shore that fits; a planet with none keeps it at home.
  return inBand(land);
}

/** Whether, from cell `at`, `most` steps over land reach water joined to the open sea. */
function shore(land: Land, at: [number, number], most: number): boolean {
  const seen = new Set([key(...at)]);
  let ring: [number, number][] = [at];
  for (let step = 0; step < most && ring.length; step++) {
    const next: [number, number][] = [];
    for (const [x, y] of ring)
      for (const [dx, dy] of AROUND) {
        const [nx, ny] = [x + dx, y + dy];
        if (seen.has(key(nx, ny))) continue;
        seen.add(key(nx, ny));
        const kind = natural(land, nx, ny);
        if (kind === 'water') {
          if (openSea(land, nx, ny)) return true;
        } else if (!BARRIER.includes(kind)) next.push([nx, ny]);
      }
    ring = next;
  }
  return false;
}

/** The town whose ground (x, y) lies in, or null: there only its people build. */
export function townHere(land: Land, x: number, y: number): number | null {
  const r = NEIGHBOUR.radius;
  const t = TOWNS.findIndex((_, i) => {
    const at = townAt(land, i);
    const [dx, dy] = [nearX(x - at.x), y - at.y];
    return dx * dx + dy * dy <= r * r + r;
  });
  return t < 0 ? null : t;
}

/** Whether (x, y) lies in a neighbouring town, where only they build. */
export const inTown = (land: Land, x: number, y: number) => townHere(land, x, y) !== null;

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
