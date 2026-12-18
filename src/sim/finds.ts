import {
  FIND_BOOST,
  FIND_BOOST_MAX,
  FIND_CHANCE,
  FIND_GROWTH,
  FIND_GROWTH_UNTIL,
  FIND_MIN_DISTANCE,
  FINDS,
  RARE_FIND,
  SEA_FIND_CHANCE,
  SIGHT_CHANCE,
  SIGHTS,
  SITES,
} from '../balance';
import { hash2 } from './hash';
import type { Placed, Resource, Resources } from './state';
import { AROUND, key, natural, shallowAt, type Land, type Terrain } from './world';

export type FindId = keyof typeof FINDS;

/** What the player reads on the tile sheet. */
export const FIND_NAMES: Record<FindId, string> = {
  ruins: 'Old ruins',
  berries: 'A berry thicket',
  driftwood: 'Driftwood',
  cairn: 'A stone cairn',
  stones: 'A ring of standing stones',
  spring: 'A clear spring',
  seam: 'A seam of good stone',
  cove: 'A sheltered cove',
  wreck: 'A wreck',
  reef: 'A reef',
};

const FIND_SALT = 0x2c1b3c6d;
const KIND_SALT = 0x7f4a7c15;
const RARE_SALT = 0x5bd1e995;
const SITE_SALT = 0x1b873593;
const SITE_STEP = 0x27d4eb2f;
const SIGHT_SALT = 0x3c6ef372;
const SIGHT_KIND_SALT = 0x6a09e667;
const SEA_SALT = 0x510e527f;
const SEA_KINDS: FindId[] = ['wreck', 'reef'];
const KINDS = (Object.keys(FINDS) as FindId[]).filter(
  (k) => k !== RARE_FIND.kind && !SITES.some((site) => site.kind === k),
);

export type Site = (typeof SITES)[number];

/** The far site a find is, if it is one. */
export const siteOf = (find: FindId | null): Site | undefined =>
  SITES.find((site) => site.kind === find);

/** The find on a tile, from the seed alone, or null. Searched finds still count here. */
export function findAt(land: Land, x: number, y: number): FindId | null {
  const far = Math.hypot(x, y);
  if (far < FIND_MIN_DISTANCE) return null;
  // Where the find is fixed by the world as made, so clearing never moves one.
  const here = natural(land, x, y);
  // No water cell held a find before wrecks and reefs, so every land find stays where it was.
  if (here === 'water') return seaFind(land, x, y);
  if (hash2(land.seed ^ FIND_SALT, x, y) >= FIND_CHANCE) {
    const rare = far >= RARE_FIND.distance;
    if (rare && hash2(land.seed ^ RARE_SALT, x, y) < RARE_FIND.chance) return RARE_FIND.kind;
    // Checked after the stones and in order, so every find that was already there stays.
    for (const [i, site] of SITES.entries()) {
      if (far < site.distance || !(site.on as readonly Terrain[]).includes(here)) continue;
      if (hash2(land.seed ^ SITE_SALT ^ (i * SITE_STEP), x, y) >= site.chance) continue;
      if ('near' in site && !AROUND.some(([dx, dy]) => natural(land, x + dx, y + dy) === site.near))
        continue;
      return site.kind;
    }
    return null;
  }
  const fits = KINDS.filter((k) => (FINDS[k].on as readonly Terrain[]).includes(here));
  if (!fits.length) return null;
  return fits[Math.floor(hash2(land.seed ^ KIND_SALT, x, y) * fits.length)]!;
}

/**
 * A wreck or a reef, out on shallow water with water all around (run 1, the seas), or null.
 * A big lake holds them as the sea does: many homes lie far inland.
 */
function seaFind(land: Land, x: number, y: number): FindId | null {
  const at = hash2(land.seed ^ SEA_SALT, x, y);
  if (at >= SEA_FIND_CHANCE || !shallowAt(land, x, y)) return null;
  if (!AROUND.every(([dx, dy]) => natural(land, x + dx, y + dy) === 'water')) return null;
  return SEA_KINDS[Math.floor((at / SEA_FIND_CHANCE) * SEA_KINDS.length)]!;
}

export type SightId = keyof typeof SIGHTS;

/** A sight's placement rule (balance.ts SIGHTS), read the same way for every sight. */
interface SightRule {
  on: readonly Terrain[];
  distance: number;
  near?: Terrain;
  atLeast?: number;
  across?: boolean;
}
const SIGHT_RULES: Record<SightId, SightRule> = SIGHTS;

/**
 * The sight on a cell, from the seed alone, or null (REWORK R3). Only on cells that hold no
 * find, so every find already there keeps its kind.
 */
export function sightAt(land: Land, x: number, y: number): SightId | null {
  if (hash2(land.seed ^ SIGHT_SALT, x, y) >= SIGHT_CHANCE) return null;
  const far = Math.hypot(x, y);
  if (far < FIND_MIN_DISTANCE || findAt(land, x, y)) return null;
  const here = natural(land, x, y);
  const land_ = (dx: number, dy: number) => natural(land, x + dx, y + dy) !== 'water';
  const fits = (Object.keys(SIGHT_RULES) as SightId[]).filter((id) => {
    const rule = SIGHT_RULES[id];
    if (far < rule.distance || !rule.on.includes(here)) return false;
    if (rule.across) return (land_(-1, 0) && land_(1, 0)) || (land_(0, -1) && land_(0, 1));
    if (rule.near)
      return (
        AROUND.filter(([dx, dy]) => natural(land, x + dx, y + dy) === rule.near).length >=
        rule.atLeast!
      );
    return true;
  });
  if (!fits.length) return null;
  return fits[Math.floor(hash2(land.seed ^ SIGHT_KIND_SALT, x, y) * fits.length)]!;
}

/** What lies on a cell for the journal: a find, a sight, or nothing. */
export const placeAt = (land: Land, x: number, y: number): FindId | SightId | null =>
  findAt(land, x, y) ?? sightAt(land, x, y);

/**
 * The lasting bonus from every find searched: 3% for each find that gave a resource
 * (SPEC section 14a). It follows from the save's list of searched tiles.
 */
export function findBonus(state: Land & { found: string[] }): Partial<Record<Resource, number>> {
  const count: Partial<Record<Resource, number>> = {};
  for (const tile of state.found) {
    // An old working below gives no lasting bonus (run 3, cycle 2).
    if (tile.includes(':')) continue;
    const [x, y] = tile.split(',').map(Number) as [number, number];
    const find = findAt(state, x, y);
    if (!find) continue;
    for (const res of Object.keys(FINDS[find].gives) as Resource[])
      count[res] = (count[res] ?? 0) + 1;
  }
  return Object.fromEntries(Object.entries(count).map(([res, n]) => [res, lastingBonus(n)]));
}

/** The lasting bonus of `n` finds for one resource: each adds a little less, up to the max. */
export function lastingBonus(n: number): number {
  const total = FIND_BOOST_MAX * (1 - (1 - FIND_BOOST / FIND_BOOST_MAX) ** n);
  return Math.round(total * 1e6) / 1e6;
}

/** A find not yet searched, or null. */
export function findHere(state: Land & { found: string[] }, x: number, y: number): FindId | null {
  const find = findAt(state, x, y);
  return find && !state.found.includes(key(x, y)) ? find : null;
}

/** What searching a find at (x, y) gives: more the farther it is from the start. */
export function findGifts(find: FindId, x: number, y: number): Partial<Resources> {
  const far = Math.min(Math.hypot(x, y), FIND_GROWTH_UNTIL);
  const bonus = 1 + FIND_GROWTH * Math.max(0, far - FIND_MIN_DISTANCE);
  // Supplies do not grow, so going far costs supplies rather than paying for itself.
  return Object.fromEntries(
    Object.entries(FINDS[find].gives).map(([res, n]) => [
      res,
      res === 'supplies' ? n : Math.round(n * bonus),
    ]),
  );
}

/** A searched far site lets its building make more on that very tile: a farm on a spring. */
export function siteBoost(state: Land & { found: string[] }, b: Placed): number {
  const site = siteOf(findAt(state, b.x, b.y));
  return site?.building === b.type && state.found.includes(key(b.x, b.y)) ? site.factor : 1;
}
