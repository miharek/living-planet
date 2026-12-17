import { START, TERRAIN } from '../balance';
import { hash2 } from './hash';
import { layered } from './noise';

export type Terrain = 'water' | 'sand' | 'grass' | 'forest' | 'rock';

export interface Tile {
  x: number;
  y: number;
  terrain: Terrain;
}

/** A reveal operation: every tile within `radius` of (x, y) becomes revealed land. */
export type Reveal = [x: number, y: number, radius: number];

/** The part of the game state that describes the land. */
export interface Land {
  seed: number;
  /** The start tile in noise coordinates. Game coordinate (0, 0) is this tile. */
  origin: { x: number; y: number };
  reveals: Reveal[];
  /** Forest and rock tiles the player cleared to grass, as "x,y" (SPEC section 11a). */
  cleared?: string[];
}

export const MOISTURE_SALT = 0x5bd1e995;
/** How far from the noise origin the start search looks before giving up. */
const SEARCH_LIMIT = 300;

/** Terrain at noise coordinates, a pure function of the seed (SPEC section 8). */
export function terrainAt(seed: number, x: number, y: number): Terrain {
  const k = `${seed},${x},${y}`;
  let t = memo.get(k);
  if (!t) {
    // shortcut: cleared whole when large; an LRU would keep hot tiles if this ever shows in profiles.
    if (memo.size > MEMO_LIMIT) memo.clear();
    memo.set(k, (t = noiseTerrain(seed, x, y)));
  }
  return t;
}

/** Terrain is a pure function of seed and place, so it is remembered: noise is the costly part. */
const memo = new Map<string, Terrain>();
const MEMO_LIMIT = 200_000;

function noiseTerrain(seed: number, x: number, y: number): Terrain {
  const e = layered(seed, x, y);
  if (e < TERRAIN.waterBelow) return 'water';
  if (e < TERRAIN.sandBelow) return 'sand';
  if (e > TERRAIN.rockAbove) return 'rock';
  return layered(seed + MOISTURE_SALT, x, y) > TERRAIN.forestMoistureAbove ? 'forest' : 'grass';
}

/** Terrain at game coordinates, after any clearing. */
export function terrain(state: Land, x: number, y: number): Terrain {
  // shortcut: a list scan per lookup; a Set if worlds ever hold thousands of cleared tiles.
  if (state.cleared?.length && state.cleared.includes(key(x, y))) return 'grass';
  return natural(state, x, y);
}

/** Terrain as the world was made, before any clearing. */
export function natural(state: Land, x: number, y: number): Terrain {
  return terrainAt(state.seed, x + state.origin.x, y + state.origin.y);
}

/** Tiles within radius `r` of (x, y): a rounded disc, dx² + dy² <= r² + r. */
export function disc(x: number, y: number, r: number): [number, number][] {
  const tiles: [number, number][] = [];
  for (let dy = -r; dy <= r; dy++) {
    for (let dx = -r; dx <= r; dx++)
      if (dx * dx + dy * dy <= r * r + r) tiles.push([x + dx, y + dy]);
  }
  return tiles;
}

export const key = (x: number, y: number) => `${x},${y}`;

/** The 8 tiles around a tile: what "nearby" means (SPEC section 11). */
export const AROUND = [
  [-1, -1],
  [0, -1],
  [1, -1],
  [-1, 0],
  [1, 0],
  [-1, 1],
  [0, 1],
  [1, 1],
] as const;

/** The start area has a grass or sand tile next to each of these: room for a woodcutter, a dock and a quarry. */
const ROOM_BESIDE: Terrain[] = ['forest', 'water', 'rock'];

/** Nearest grass tile to the noise origin with forest, water and rock close by (SPEC section 8). */
export function findStart(seed: number): { x: number; y: number } {
  const cache = new Map<string, Terrain>();
  const at = (x: number, y: number) => {
    const k = key(x, y);
    let t = cache.get(k);
    if (!t) cache.set(k, (t = terrainAt(seed, x, y)));
    return t;
  };
  const count = (x: number, y: number, r: number, kind: Terrain) =>
    disc(x, y, r).filter(([tx, ty]) => at(tx, ty) === kind).length;
  const roomBeside = (x: number, y: number, kind: Terrain) => {
    const area = disc(x, y, START.nearRadius);
    const inArea = new Set(area.map(([tx, ty]) => key(tx, ty)));
    return area.some(
      ([tx, ty]) =>
        (at(tx, ty) === 'grass' || at(tx, ty) === 'sand') &&
        AROUND.some(
          ([dx, dy]) => inArea.has(key(tx + dx, ty + dy)) && at(tx + dx, ty + dy) === kind,
        ),
    );
  };

  for (let d = 0; d <= SEARCH_LIMIT; d++) {
    // The square ring at distance d, nearest tiles first.
    const ring: [number, number][] = [];
    for (let i = -d; i <= d; i++) ring.push([i, -d], [i, d], [-d, i], [d, i]);
    ring.sort(([ax, ay], [bx, by]) => ax * ax + ay * ay - (bx * bx + by * by));
    for (const [x, y] of ring) {
      if (
        at(x, y) === 'grass' &&
        count(x, y, START.nearRadius, 'forest') >= START.minForest &&
        count(x, y, START.nearRadius, 'water') >= START.minWater &&
        count(x, y, START.nearRadius, 'rock') >= START.minRock &&
        ROOM_BESIDE.every((kind) => roomBeside(x, y, kind))
      ) {
        return { x, y };
      }
    }
  }
  throw new Error(`No start tile within ${SEARCH_LIMIT} tiles for seed ${seed}`);
}

/** The set of revealed tiles, rebuilt from the reveal operations. Keys come from `key`. */
export function revealed(state: Pick<Land, 'reveals'>): Set<string> {
  const tiles = new Set<string>();
  for (const [x, y, r] of state.reveals)
    for (const [tx, ty] of disc(x, y, r)) tiles.add(key(tx, ty));
  return tiles;
}

/** Unrevealed tiles with a revealed neighbour in one of the four main directions. */
export function frontier(state: Land, land = revealed(state)): [number, number][] {
  const found = new Map<string, [number, number]>();
  for (const k of land) {
    const [x, y] = k.split(',').map(Number) as [number, number];
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as const) {
      const nk = key(nx, ny);
      if (!land.has(nk)) found.set(nk, [nx, ny]);
    }
  }
  return [...found.values()];
}

/** Revealed tiles with their terrain, for drawing. */
export function revealedTiles(state: Land, land = revealed(state)): Tile[] {
  return [...land].map((k) => {
    const [x, y] = k.split(',').map(Number) as [number, number];
    return { x, y, terrain: terrain(state, x, y) };
  });
}

const FIRST = [
  'River',
  'Moss',
  'Heron',
  'Willow',
  'Fern',
  'Amber',
  'Thistle',
  'Lark',
  'Elder',
  'Hazel',
  'Cloud',
  'Bramble',
  'Otter',
  'Clover',
  'Wren',
  'Copper',
];
const LAST = [
  'bend',
  'ford',
  'reach',
  'mere',
  'vale',
  'hollow',
  'brook',
  'wick',
  'dale',
  'haven',
  'field',
  'shore',
  'combe',
  'holt',
  'stead',
  'gate',
];

/** World name from two word lists, fixed by the seed (SPEC section 8). */
export function worldName(seed: number): string {
  const pick = (list: string[], salt: number) =>
    list[Math.floor(hash2(seed, salt, 0) * list.length)]!;
  return pick(FIRST, 1) + pick(LAST, 2);
}
