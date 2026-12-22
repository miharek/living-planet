import { Color } from 'three';
import { PLANET, TERRAIN } from '../balance';
import { valueNoise } from '../sim/noise';
import { heightNoise, moistureAt, seaDepth, wrapX } from '../sim/planet';
import type { Season } from '../sim/time';
import { terrainAt, type Terrain, type Tile } from '../sim/world';
import { PALETTE as P, SEASON_COLORS } from './palette';

/**
 * The land as smooth ground (docs/REWORK.md step R1). Each cell keeps the class the rules give
 * it at its centre; between centres its height and colour blend into its neighbours', so the
 * grid never shows. Pure: no WebGL, so it is tested directly.
 */

/** The water surface, where the tiles had it. Water cells' beds lie below it. */
export const WATER_LEVEL = -0.06;
/** How far a cell's height and colour spread into its neighbours: a Gaussian's width, in cells. */
const SPREAD = 0.45;
/** A building's pad is flat out to PAD_IN from the cell centre and back to the ground by PAD_OUT. */
const PAD_IN = 0.34;
const PAD_OUT = 0.6;
/**
 * How far the island's edge wanders from the line between cells, in cells, as two waves, broad
 * and fine. The edge is found where revealed and hidden cells blend half and half, read at a
 * point shifted by the waves: shifting the reading moves the edge by the full amount, where
 * adding to the blend moved it a tenth of a cell and left straight tile edges (screen rule 1).
 */
const EDGE_WAVES = [
  { size: 0.28, grain: 1.3 },
  { size: 0.08, grain: 2.3 },
] as const;
/** Gentle rolling within the land, and how finely. */
const ROLL = 0.05;
/** Crags on rock: bumps up to this high, this fine, so rock reads as rising stone. */
const CRAG = 0.28;
const CRAG_GRAIN = 1.3;
const ROLL_GRAIN = 0.9;
/** Colour mottling within the land. */
const MOTTLE = 0.05;
const MOTTLE_GRAIN = 2.2;
/** Cells looked up around the box of revealed land, so its edge has neighbours to blend with. */
const MARGIN = 4;
const KINDS: readonly Terrain[] = ['water', 'sand', 'grass', 'forest', 'rock', 'ice'];
/** Land the town has not explored yet is drawn this much toward the haze, so where it can build shows. */
const UNKNOWN_HAZE = 0.22;
const HAZE = new Color('#D6E2EA');
const ICE = new Color('#EEF4F8');
const ROCK = KINDS.indexOf('rock');

export interface LandInput {
  seed: number;
  /** The start cell in noise coordinates, as the state keeps it. */
  origin: { x: number; y: number };
  /** Revealed cells, with clearing already applied. */
  tiles: Tile[];
  /** Cells flattened for buildings, each to its own height or to the height of `of`. */
  pads?: { x: number; y: number; of?: { x: number; y: number } }[];
  season: Season;
  /** Steps people walk between cells, as `x,y,h` and `x,y,v` (render/life.ts): worn paths. */
  worn?: Set<string>;
  /** Cells the town has explored and may build on; the rest are drawn but hazed. All, if absent. */
  known?: Set<string>;
  /** Cells with a road laid, as `x,y` (P3b): drawn joined to the roads beside them. */
  roads?: Set<string>;
}

/** A worn path's colour, and how far either side of its line it shows. */
const PATH = new Color('#B9A27A');
const PATH_WIDTH = 0.16;
/** A road's colour, and how far either side of its line it is paved, fading out to `ROAD_EDGE`. */
const ROAD = new Color('#A39D90');
const ROAD_WIDTH = 0.3;
const ROAD_EDGE = 0.42;

export interface Land {
  /** Ground height: the bed under water. */
  ground(x: number, z: number): number;
  /** What a ray from above meets: the ground, or the water over it. */
  surface(x: number, z: number): number;
  /** How far inside the island a point is: 0.5 on the edge, more inside. */
  inside(x: number, z: number): number;
  /** The ground's colour at a point. */
  color(x: number, z: number, out: Color): Color;
  /** How much of the ground at a point is rock, bare earth and cobbles; the rest is grass. */
  madeOf(x: number, z: number): [number, number, number];
  /** The class that weighs most at a point: a cell's own at its centre. */
  kindAt(x: number, z: number): Terrain;
  /** How much of a point's blend is rock, 0 to 1: rock is drawn faceted. */
  rockAt(x: number, z: number): number;
  /** Whether a cell is revealed land. */
  revealed(x: number, y: number): boolean;
  /**
   * A short code for what a cell adds to the land: its kind and any pad if revealed, '.' if not.
   * The land around a cell is the same while the codes near it are.
   */
  code(x: number, y: number): string;
  /** Above every point of the land. */
  top: number;
  /** The box of revealed cells. */
  bounds: { minX: number; maxX: number; minY: number; maxY: number };
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const smoothstep = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
/**
 * Blend weights of the 4 by 4 cells from (floor - 1) around a point, a row for each axis: a
 * Gaussian is the product of the two, which costs 8 exponentials, not 16. `power` 2 squares
 * each weight.
 */
const WX = new Float64Array(4);
const WZ = new Float64Array(4);
function spread(x: number, z: number, power = 1) {
  const [ix, iz] = [Math.floor(x), Math.floor(z)];
  for (let k = 0; k < 4; k++) {
    WX[k] = Math.exp((-power * (x - (ix - 1 + k)) ** 2) / (2 * SPREAD * SPREAD));
    WZ[k] = Math.exp((-power * (z - (iz - 1 + k)) ** 2) / (2 * SPREAD * SPREAD));
  }
}

/** The bed of the deep sea, past the shallows (run 1, the seas): drawn dark, never seen. */
const DEEP_BED = WATER_LEVEL - 0.5;

/** Height at a cell's centre from its class and elevation, before blending. */
function cellHeight(kind: Terrain, e: number, deep = false): number {
  const t = (v: number, a: number, b: number) => clamp01((v - a) / (b - a));
  switch (kind) {
    case 'water':
      // The shallows a boat floats on lie well above the deep sea's bed (run 1, the seas).
      if (deep) return DEEP_BED;
      return WATER_LEVEL - 0.09 - 0.3 * t(TERRAIN.waterBelow - e, 0, 0.12);
    case 'sand':
      return WATER_LEVEL + 0.08 + 0.04 * t(e, TERRAIN.waterBelow, TERRAIN.sandBelow);
    case 'grass':
    case 'forest':
      // Cleared rock has rock's elevation: it lies at the top of the grass, not on a peak.
      return 0.04 + 0.16 * t(e, TERRAIN.sandBelow, TERRAIN.rockAbove);
    case 'rock':
      return 0.26 + 0.34 * t(e, TERRAIN.rockAbove, TERRAIN.rockAbove + 0.15);
    case 'ice':
      return 0.14;
  }
}

export function createLand({
  seed,
  origin,
  tiles,
  pads = [],
  season,
  worn = new Set(),
  known,
  roads = new Set(),
}: LandInput): Land {
  /**
   * How paved the ground is at a point, 0 to 1: a road cell is paved around its centre and
   * along the line to each road beside it, straight or diagonal.
   */
  const paved = (x: number, z: number) => {
    if (!roads.size) return 0;
    const [fx, fz] = [Math.floor(x), Math.floor(z)];
    const on = (a: number, b: number) => roads.has(`${a},${b}`);
    const [u, v] = [x - fx, z - fz];
    let d = ROAD_EDGE;
    for (const [cx, cz] of [
      [fx, fz],
      [fx + 1, fz],
      [fx, fz + 1],
      [fx + 1, fz + 1],
    ] as const)
      if (on(cx, cz)) d = Math.min(d, Math.hypot(x - cx, z - cz));
    if (on(fx, fz) && on(fx + 1, fz)) d = Math.min(d, v);
    if (on(fx, fz + 1) && on(fx + 1, fz + 1)) d = Math.min(d, 1 - v);
    if (on(fx, fz) && on(fx, fz + 1)) d = Math.min(d, u);
    if (on(fx + 1, fz) && on(fx + 1, fz + 1)) d = Math.min(d, 1 - u);
    if (on(fx, fz) && on(fx + 1, fz + 1)) d = Math.min(d, Math.abs(u - v) / Math.SQRT2);
    if (on(fx + 1, fz) && on(fx, fz + 1)) d = Math.min(d, Math.abs(u + v - 1) / Math.SQRT2);
    return 1 - smoothstep(ROAD_WIDTH, ROAD_EDGE, d);
  };
  /** How worn the ground is at a point: 1 on a path's line, fading to 0 at PATH_WIDTH. */
  const wear = (x: number, z: number) => {
    if (!worn.size) return 0;
    const [rx, rz, fx, fz] = [Math.round(x), Math.round(z), Math.floor(x), Math.floor(z)];
    let d = PATH_WIDTH;
    if (worn.has(`${fx},${rz},h`)) d = Math.min(d, Math.abs(z - rz));
    if (worn.has(`${rx},${fz},v`)) d = Math.min(d, Math.abs(x - rx));
    return 1 - d / PATH_WIDTH;
  };
  const C = SEASON_COLORS[season];
  const xs = tiles.map((t) => t.x);
  const ys = tiles.map((t) => t.y);
  const bounds = {
    minX: Math.min(...xs),
    maxX: Math.max(...xs),
    minY: Math.min(...ys),
    maxY: Math.max(...ys),
  };
  // Dense arrays over the box of revealed cells and a margin around it.
  const x0 = bounds.minX - MARGIN;
  const y0 = bounds.minY - MARGIN;
  const w = bounds.maxX - bounds.minX + 1 + 2 * MARGIN;
  const h = bounds.maxY - bounds.minY + 1 + 2 * MARGIN;
  const kind = new Uint8Array(w * h);
  const open = new Uint8Array(w * h);
  const explored = new Uint8Array(w * h);
  const height = new Float32Array(w * h);
  const rgb = new Float32Array(w * h * 3);
  const padAt = new Float32Array(w * h).fill(NaN);
  const at = (x: number, y: number) =>
    x < x0 || y < y0 || x >= x0 + w || y >= y0 + h ? -1 : (y - y0) * w + (x - x0);

  const revealedKind = new Map(tiles.map((t) => [`${t.x},${t.y}`, t.terrain]));
  const c = new Color();
  const floor = new Color(C.grass[1]).lerp(new Color(C.pine), 0.35);
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const i = at(x, y);
      const here = revealedKind.get(`${x},${y}`);
      const k = here ?? terrainAt(seed, x + origin.x, y + origin.y);
      const [px, py] = [wrapX(x + origin.x), y + origin.y];
      const e = heightNoise(seed, px, py);
      kind[i] = KINDS.indexOf(k);
      open[i] = here ? 1 : 0;
      explored[i] = here && (!known || known.has(`${x},${y}`)) ? 1 : 0;
      height[i] = cellHeight(k, e, k === 'water' && seaDepth(seed, px, py) >= PLANET.shallow);
      const wet = moistureAt(seed, px, py);
      if (k === 'grass')
        c.set(C.grass[0]).lerp(c.clone().set(C.grass[2]), clamp01((0.55 - wet) * 4));
      else if (k === 'forest') c.copy(floor);
      else if (k === 'sand') c.set(C.sand);
      else if (k === 'rock')
        c.set(P.stone[1]).lerp(new Color(P.stone[0]), clamp01((e - TERRAIN.rockAbove) / 0.1));
      else if (k === 'ice') c.copy(ICE);
      else c.set(C.sand).lerp(new Color(C.water), 0.5);
      if (here && !explored[i]) c.lerp(HAZE, UNKNOWN_HAZE);
      c.toArray(rgb, i * 3);
    }
  }

  /** Height from the blended cells and the rolling, before any pad. */
  function base(x: number, z: number): number {
    const ix = Math.floor(x);
    const iz = Math.floor(z);
    spread(x, z);
    let sw = 0;
    let sh = 0;
    let sr = 0;
    for (let cz = iz - 1; cz <= iz + 2; cz++) {
      for (let cx = ix - 1; cx <= ix + 2; cx++) {
        const i = at(cx, cz);
        const wt = WX[cx - ix + 1]! * WZ[cz - iz + 1]!;
        sw += wt;
        sh += wt * (i < 0 ? 0 : height[i]!);
        sr += i >= 0 && kind[i] === ROCK ? wt : 0;
      }
    }
    const blended = sh / sw;
    // Rolling fades out at the waterline, so it never moves a coast.
    const land = clamp01((blended - WATER_LEVEL) / 0.1);
    const roll = ROLL * (valueNoise(seed ^ 0x2f6b, x * ROLL_GRAIN, z * ROLL_GRAIN) - 0.5) * land;
    // Crags only push up, and only where rock is most of the blend, so rock stays above grass.
    const crag = CRAG * valueNoise(seed ^ 0x7c15, x * CRAG_GRAIN, z * CRAG_GRAIN);
    return blended + roll + crag * smoothstep(0.4, 0.9, sr / sw);
  }

  for (const p of pads) {
    const i = at(p.x, p.y);
    if (i >= 0) padAt[i] = base(p.of?.x ?? p.x, p.of?.y ?? p.y);
  }

  function ground(x: number, z: number): number {
    const raw = base(x, z);
    if (!pads.length) return raw;
    const rx = Math.round(x);
    const rz = Math.round(z);
    let sk = 0;
    let sh = 0;
    for (let cz = rz - 1; cz <= rz + 1; cz++) {
      for (let cx = rx - 1; cx <= rx + 1; cx++) {
        const i = at(cx, cz);
        if (i < 0 || Number.isNaN(padAt[i]!)) continue;
        const k = smoothstep(PAD_OUT, PAD_IN, Math.hypot(x - cx, z - cz));
        sk += k;
        sh += k * padAt[i]!;
      }
    }
    return sk ? raw + (sh / sk - raw) * Math.min(1, sk) : raw;
  }

  let top = WATER_LEVEL;
  for (let i = 0; i < height.length; i++) top = Math.max(top, height[i]!);
  top += ROLL + CRAG + 0.05;

  return {
    ground,
    surface: (x, z) => Math.max(ground(x, z), WATER_LEVEL),
    inside(px, pz) {
      let x = px;
      let z = pz;
      for (const [n, { size, grain }] of EDGE_WAVES.entries()) {
        x += size * 2 * (valueNoise(seed ^ (0x6a09 + 2 * n), px * grain, pz * grain) - 0.5);
        z += size * 2 * (valueNoise(seed ^ (0x6a0a + 2 * n), px * grain, pz * grain) - 0.5);
      }
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      spread(x, z);
      let sw = 0;
      let so = 0;
      for (let cz = iz - 1; cz <= iz + 2; cz++) {
        for (let cx = ix - 1; cx <= ix + 2; cx++) {
          const i = at(cx, cz);
          const wt = WX[cx - ix + 1]! * WZ[cz - iz + 1]!;
          sw += wt;
          so += i < 0 ? 0 : wt * open[i]!;
        }
      }
      return so / sw;
    },
    color(x, z, out) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      // Squared weights: colours blend over a narrower band than heights, so kinds stay distinct.
      spread(x, z, 2);
      let sw = 0;
      let r = 0;
      let g = 0;
      let b = 0;
      for (let cz = iz - 1; cz <= iz + 2; cz++) {
        for (let cx = ix - 1; cx <= ix + 2; cx++) {
          const i = at(cx, cz);
          if (i < 0) continue;
          const wt = WX[cx - ix + 1]! * WZ[cz - iz + 1]!;
          sw += wt;
          r += wt * rgb[i * 3]!;
          g += wt * rgb[i * 3 + 1]!;
          b += wt * rgb[i * 3 + 2]!;
        }
      }
      const m =
        1 + MOTTLE * 2 * (valueNoise(seed ^ 0x51ed, x * MOTTLE_GRAIN, z * MOTTLE_GRAIN) - 0.5);
      out.setRGB((r / sw) * m, (g / sw) * m, (b / sw) * m);
      return out.lerp(PATH, 0.55 * wear(x, z)).lerp(ROAD, 0.95 * paved(x, z));
    },
    madeOf(x, z) {
      const [ix, iz] = [Math.floor(x), Math.floor(z)];
      spread(x, z, 2);
      let [sw, rock, bare] = [0, 0, 0];
      for (let cz = iz - 1; cz <= iz + 2; cz++) {
        for (let cx = ix - 1; cx <= ix + 2; cx++) {
          const i = at(cx, cz);
          if (i < 0) continue;
          const wt = WX[cx - ix + 1]! * WZ[cz - iz + 1]!;
          const k = KINDS[kind[i]!];
          sw += wt;
          if (k === 'rock') rock += wt;
          else if (k === 'sand' || k === 'water' || k === 'ice') bare += wt;
        }
      }
      const road = paved(x, z);
      const path = Math.max(bare / sw, 0.85 * wear(x, z));
      return [(rock / sw) * (1 - road), path * (1 - road), road];
    },
    kindAt(x, z) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      spread(x, z);
      const sums = new Float32Array(KINDS.length);
      for (let cz = iz - 1; cz <= iz + 2; cz++) {
        for (let cx = ix - 1; cx <= ix + 2; cx++) {
          const i = at(cx, cz);
          if (i >= 0) sums[kind[i]!]! += WX[cx - ix + 1]! * WZ[cz - iz + 1]!;
        }
      }
      return KINDS[sums.indexOf(Math.max(...sums))]!;
    },
    rockAt(x, z) {
      const ix = Math.floor(x);
      const iz = Math.floor(z);
      spread(x, z);
      let sw = 0;
      let sr = 0;
      for (let cz = iz - 1; cz <= iz + 2; cz++) {
        for (let cx = ix - 1; cx <= ix + 2; cx++) {
          const i = at(cx, cz);
          const wt = WX[cx - ix + 1]! * WZ[cz - iz + 1]!;
          sw += wt;
          sr += i >= 0 && kind[i] === ROCK ? wt : 0;
        }
      }
      return sr / sw;
    },
    revealed(x, y) {
      const i = at(x, y);
      return i >= 0 && explored[i] === 1;
    },
    code(x, y) {
      const i = at(x, y);
      if (i < 0 || !open[i]) return '.';
      const path = [`${x},${y},h`, `${x - 1},${y},h`, `${x},${y},v`, `${x},${y - 1},v`].some((s) =>
        worn.has(s),
      );
      return (
        'wsgfri'[kind[i]!]! +
        (explored[i] ? '' : '?') +
        (Number.isNaN(padAt[i]!) ? '' : '*') +
        (path ? '~' : '') +
        (roads.has(`${x},${y}`) ? '=' : '')
      );
    },
    top,
    bounds,
  };
}
