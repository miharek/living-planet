import { OCTAVES, PLANET, TERRAIN, WALK } from '../balance';
import { hash2 } from './hash';
import { layered3 } from './noise';
import type { Terrain } from './world';

/**
 * The home planet (docs/PLANET.md section 4). A map of cells that wraps east to west, with ice
 * at both poles. Each cell's noise is sampled at its longitude and latitude on a sphere of
 * radius width / 2π, so the map joins without a seam and a cell is about one unit across.
 */

export const W = PLANET.width;
export const H = PLANET.height;
const R = W / (2 * Math.PI);
const CONTINENTS = 0x68e31da4;
const MOISTURE = 0x5bd1e995;
const CLIMATE = 0x1b873593;
const LAKES = 0x7feb352d;
const RIVERS = 0x2c1b3c6d;

/** A column of cells as the planet knows it, from 0 to width - 1. */
export const wrapX = (x: number) => ((x % W) + W) % W;
/** An east-west offset brought into [-width / 2, width / 2): the short way round. */
export const nearX = (dx: number) => wrapX(dx + W / 2) - W / 2;

/** Latitude of a row of cells in degrees: 90 at the north edge, -90 at the south. */
export const latitude = (cy: number) => 90 - ((cy + 0.5) / H) * 180;

/** The point on the sphere for a cell, in cell units. */
export function spherePoint(cx: number, cy: number): [number, number, number] {
  const lon = (cx / W) * 2 * Math.PI;
  const lat = (latitude(cy) * Math.PI) / 180;
  return [R * Math.cos(lat) * Math.cos(lon), R * Math.sin(lat), R * Math.cos(lat) * Math.sin(lon)];
}

/** The large shapes of a place: continent height, climate moisture and latitude. */
function broad(seed: number, cx: number, cy: number) {
  const p = spherePoint(cx, cy);
  return {
    p,
    lat: Math.abs(latitude(cy)),
    c: layered3(seed + CONTINENTS, p, PLANET.continents),
    wet: layered3(seed + CLIMATE, p, [{ weight: 1, scale: 300 }]),
  };
}

const dry = (lat: number, m: number) =>
  lat >= PLANET.dryLatitudes[0] && lat <= PLANET.dryLatitudes[1] && m < PLANET.dryBelow;
/** How much higher than the lowland a place rises toward mountains, 0 in the lowland. */
const rise = (c: number) => Math.max(0, c - PLANET.seaBelow - PLANET.mountainsFrom) * 2.5;

/** What lies at a cell of the planet, a pure function of the seed. */
export function planetTerrain(seed: number, cx: number, cy: number): Terrain {
  if (cy < 0 || cy >= H) return 'ice';
  const { p, lat, c, wet } = broad(seed, cx, cy);
  if (lat > PLANET.iceFrom) return 'ice';
  if (c < PLANET.seaBelow) return 'water';
  if (c < PLANET.seaBelow + PLANET.coast) return 'sand';
  // shortcut: rivers follow a noise line, not the slope; trace flow downhill if they must join up.
  const r = layered3(seed + RIVERS, p, PLANET.rivers);
  if (Math.abs(r - 0.5) < PLANET.riverWidth && c < PLANET.seaBelow + PLANET.mountainsFrom)
    return 'water';
  const d = layered3(seed, p, OCTAVES);
  const lakeland = layered3(seed + LAKES, p, PLANET.lakes) < PLANET.lakesBelow;
  if (d < TERRAIN.waterBelow) return lakeland ? 'water' : 'grass';
  if (d < TERRAIN.sandBelow) return lakeland ? 'sand' : 'grass';
  if (d > TERRAIN.rockAbove - rise(c)) return 'rock';
  const m = layered3(seed + MOISTURE, p, OCTAVES);
  if (dry(lat, wet)) return m > TERRAIN.forestMoistureAbove + 0.06 ? 'grass' : 'sand';
  return m > TERRAIN.forestMoistureAbove + (0.5 - wet) * 0.3 ? 'forest' : 'grass';
}

/** Height noise for drawing a cell: the local detail, raised toward mountains, low at sea. */
export function heightNoise(seed: number, cx: number, cy: number): number {
  const { p, c } = broad(seed, cx, cy);
  const d = layered3(seed, p, OCTAVES);
  return c < PLANET.seaBelow ? d * 0.4 : d + rise(c);
}

/** Moisture for drawing a cell's grass. */
export const moistureAt = (seed: number, cx: number, cy: number) =>
  layered3(seed + MOISTURE, spherePoint(cx, cy), OCTAVES);

/** The kind of land seen from far away, without the local detail: for the globe. */
export function broadTerrain(seed: number, cx: number, cy: number): Terrain {
  const { lat, c, wet } = broad(seed, cx, cy);
  if (lat > PLANET.iceFrom) return 'ice';
  if (c < PLANET.seaBelow) return 'water';
  if (c < PLANET.seaBelow + PLANET.coast || dry(lat, wet)) return 'sand';
  if (rise(c) > 0.12) return 'rock';
  return wet > 0.5 ? 'forest' : 'grass';
}

/** Continent noise at a cell: over the sea level is land. */
export const continentAt = (seed: number, cx: number, cy: number) => broad(seed, cx, cy).c;

/** How far under the sea level the continent noise lies at a cell: 0 or less under land. */
export const seaDepth = (seed: number, cx: number, cy: number) =>
  PLANET.seaBelow - continentAt(seed, cx, cy);

/**
 * A place to begin, in planet cells: the lowland of a continent, between the start latitudes,
 * chosen by the seed. The start search then looks around it.
 */
export function startRegion(seed: number): { x: number; y: number } {
  const [low, high] = PLANET.startLatitudes;
  for (let i = 0; ; i++) {
    const x = Math.floor(hash2(seed, i, 11) * W);
    const lat = (low + hash2(seed, i, 12) * (high - low)) * (hash2(seed, i, 13) < 0.5 ? 1 : -1);
    const y = Math.round(((90 - lat) / 180) * H);
    const c = continentAt(seed, x, y);
    // Well inside the land, below the mountains.
    if (c > PLANET.seaBelow + 0.03 && c < PLANET.seaBelow + PLANET.mountainsFrom) return { x, y };
  }
}

/** Kinds a walker cannot enter on foot. */
export const BARRIER: readonly Terrain[] = ['water', 'ice'];

/** The chunk a planet cell lies in, as one number. */
export const chunkOf = (cx: number, cy: number) =>
  Math.floor(cy / PLANET.chunk) * (W / PLANET.chunk) + Math.floor(wrapX(cx) / PLANET.chunk);

/** Chunks within `r` cells of a planet cell. */
export function chunksAround(cx: number, cy: number, r: number): number[] {
  const out: number[] = [];
  const C = PLANET.chunk;
  for (let y = Math.floor((cy - r) / C); y <= Math.floor((cy + r) / C); y++) {
    if (y < 0 || y >= H / C) continue;
    for (let x = Math.floor((cx - r) / C); x <= Math.floor((cx + r) / C); x++) {
      // The nearest point of the chunk to the cell.
      const nx = Math.min(Math.max(cx, x * C), x * C + C - 1);
      const ny = Math.min(Math.max(cy, y * C), y * C + C - 1);
      if (Math.hypot(nx - cx, ny - cy) <= r)
        out.push(y * (W / C) + (((x % (W / C)) + W / C) % (W / C)));
    }
  }
  return out;
}

/** How far a walk action may carry the character, in cells. */
export const stride = (seconds: number) =>
  WALK.speed * Math.min(Math.max(seconds, 0), WALK.longest);
