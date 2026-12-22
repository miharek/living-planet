import { BufferAttribute, BufferGeometry, Color } from 'three';
import type { Season } from '../sim/time';
import { WATER_LEVEL, type Land } from './land';
import { PALETTE as P, SEASON_COLORS } from './palette';

/**
 * Meshes for the land (docs/REWORK.md step R1): the ground, the walls around the island's edge,
 * and the water. The edge is where `land.inside` crosses one half, found on a fine grid, so it
 * curves with no step at the cells. The land is built in chunks, each kept while the cells
 * that shape it stay the same: placing a building rebuilds only the chunks around it.
 */

/** Grid points per cell side. */
const STEPS = 4;
const STEP = 1 / STEPS;
/** How far past the revealed cells the grid reaches, in cells. */
const REACH = 1.5;
/** A chunk is this many cells a side. */
const CHUNK = 8;
/**
 * Cells this far outside a chunk can still change it: heights and colours blend over two
 * cells, and the edge wanders less than half a cell more.
 */
const INFLUENCE = 3;
/** Ground this far under the water is never seen, so it is not drawn. */
const UNSEEN = 0.03;
/** The island's sides: the lip under the ground, then two bands of soil and one of stone. */
const LIP = 0.12;
const SOIL = -0.4;
const DEEP_SOIL = -0.64;
const BOTTOM = -0.98;
/**
 * Waterfalls fall a little below the wall, paling into foam row by row. They hang where the
 * wall would, which is not drawn behind them. Their moving stripes come from the water's shader.
 */
const FALL_BOTTOM = -1.05;
const FALL_ROWS = 4;

/** Values on the grid points (x0 + i·STEP, z0 + j·STEP). */
interface Grid {
  nx: number;
  nz: number;
  x0: number;
  z0: number;
  /** How far inside the island. */
  f: Float32Array;
  h: Float32Array;
  /** How much rock. */
  r: Float32Array;
}

function grid(land: Land, x0: number, z0: number, nx: number, nz: number, rock = true): Grid {
  const f = new Float32Array(nx * nz);
  const h = new Float32Array(nx * nz);
  const r = new Float32Array(nx * nz);
  for (let j = 0; j < nz; j++) {
    for (let i = 0; i < nx; i++) {
      const [x, z] = [x0 + i * STEP, z0 + j * STEP];
      f[j * nx + i] = land.inside(x, z);
      h[j * nx + i] = land.ground(x, z);
      if (rock) r[j * nx + i] = land.rockAt(x, z);
    }
  }
  return { nx, nz, x0, z0, f, h, r };
}

/** A point of the mesh: on the grid, or where the edge cuts a grid line between two. */
interface Point {
  x: number;
  z: number;
  h: number;
  r: number;
  /** For a cut: the grid line's two ends, smaller first; for a grid point: itself twice. */
  a: number;
  b: number;
}

/** The two triangles of each grid square from (i0, j0) up to (i1, j1), as point indices. */
function* triangles(
  g: Grid,
  [i0, i1, j0, j1] = [0, g.nx - 1, 0, g.nz - 1],
): Generator<[number, number, number]> {
  for (let j = j0; j < j1; j++) {
    for (let i = i0; i < i1; i++) {
      const p = j * g.nx + i;
      // Turned so each faces up: x across, z towards the viewer.
      yield [p, p + g.nx, p + 1];
      yield [p + 1, p + g.nx, p + g.nx + 1];
    }
  }
}

function gridPoint(g: Grid, i: number): Point {
  return {
    x: g.x0 + (i % g.nx) * STEP,
    z: g.z0 + Math.floor(i / g.nx) * STEP,
    h: g.h[i]!,
    r: g.r[i]!,
    a: i,
    b: i,
  };
}

/** Where the edge crosses the grid line between points i and k: the same from either side. */
function cut(g: Grid, i: number, k: number): Point {
  const [a, b] = i < k ? [i, k] : [k, i];
  const pa = gridPoint(g, a);
  const pb = gridPoint(g, b);
  const t = (0.5 - g.f[a]!) / (g.f[b]! - g.f[a]!);
  return {
    x: pa.x + (pb.x - pa.x) * t,
    z: pa.z + (pb.z - pa.z) * t,
    h: pa.h + (pb.h - pa.h) * t,
    r: pa.r + (pb.r - pa.r) * t,
    a,
    b,
  };
}

/**
 * The part of a triangle inside the island, in the triangle's own turn, and the edge across it
 * (inside on its left), if the edge crosses it.
 */
function clip(g: Grid, tri: [number, number, number]): { poly: Point[]; edge?: [Point, Point] } {
  const inside = tri.map((i) => g.f[i]! >= 0.5);
  if (inside.every(Boolean)) return { poly: tri.map((i) => gridPoint(g, i)) };
  if (!inside.some(Boolean)) return { poly: [] };
  const poly: Point[] = [];
  const cuts: Point[] = [];
  for (let n = 0; n < 3; n++) {
    const i = tri[n]!;
    const k = tri[(n + 1) % 3]!;
    if (inside[n]) poly.push(gridPoint(g, i));
    if (inside[n] !== inside[(n + 1) % 3]) {
      const c = cut(g, i, k);
      poly.push(c);
      cuts.push(c);
    }
  }
  let [p, q] = cuts as [Point, Point];
  const v = gridPoint(g, tri[inside.indexOf(true)]!);
  if ((q.x - p.x) * (v.z - p.z) - (q.z - p.z) * (v.x - p.x) < 0) [p, q] = [q, p];
  return { poly, edge: [p, q] };
}

/** The island's edge as closed loops of [x, z], inside on the left. */
export function outline(land: Land): [number, number][][] {
  const { minX, maxX, minY, maxY } = land.bounds;
  const g = grid(
    land,
    minX - REACH,
    minY - REACH,
    Math.round((maxX - minX + 2 * REACH) * STEPS) + 1,
    Math.round((maxY - minY + 2 * REACH) * STEPS) + 1,
    false,
  );
  const from = new Map<string, [Point, Point]>();
  for (const tri of triangles(g)) {
    const { edge } = clip(g, tri);
    if (edge) from.set(`${edge[0].a},${edge[0].b}`, edge);
  }
  const loops: [number, number][][] = [];
  const seen = new Set<string>();
  for (const [start, first] of from) {
    if (seen.has(start)) continue;
    const loop: [number, number][] = [];
    let at: [Point, Point] | undefined = first;
    let k = start;
    while (at && !seen.has(k)) {
      seen.add(k);
      loop.push([at[0].x, at[0].z]);
      k = `${at[1].a},${at[1].b}`;
      at = from.get(k);
    }
    loops.push(loop);
  }
  return loops;
}

/** The upward normal of a triangle's face. */
function faceNormal([a, b, c]: readonly [Point, Point, Point]): [number, number, number] {
  const [ux, uy, uz] = [b.x - a.x, b.h - a.h, b.z - a.z];
  const [vx, vy, vz] = [c.x - a.x, c.h - a.h, c.z - a.z];
  let n: [number, number, number] = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx];
  if (n[1] < 0) n = [-n[0], -n[1], -n[2]];
  const l = Math.hypot(...n) || 1;
  return [n[0] / l, n[1] / l, n[2] / l];
}

/** Triangles with a normal and colour at each corner, as flat arrays. */
interface Arrays {
  /** What the ground is made of at each corner (land.ts, madeOf). */
  skin: Float32Array;
  pos: Float32Array;
  nrm: Float32Array;
  col: Float32Array;
}

/** Collects triangles with a normal and colour at each corner. */
class Builder {
  pos: number[] = [];
  nrm: number[] = [];
  col: number[] = [];
  skin: number[] = [];
  vertex(
    x: number,
    y: number,
    z: number,
    n: [number, number, number],
    c: Color,
    skin: readonly [number, number, number] = [0, 0, 0],
  ) {
    this.skin.push(...skin);
    this.pos.push(x, y, z);
    this.nrm.push(...n);
    this.col.push(c.r, c.g, c.b);
  }
  /** A quad from a to b along the top and down to the bottoms, facing `n`. */
  wall(
    a: [number, number],
    b: [number, number],
    tops: [number, number],
    bottoms: [number, number],
    n: [number, number, number],
    c: Color,
  ) {
    const [ax, az] = a;
    const [bx, bz] = b;
    // Turned so the face points along n, outwards, with the edge's inside on its left.
    this.vertex(ax, tops[0], az, n, c);
    this.vertex(bx, tops[1], bz, n, c);
    this.vertex(ax, bottoms[0], az, n, c);
    this.vertex(bx, tops[1], bz, n, c);
    this.vertex(bx, bottoms[1], bz, n, c);
    this.vertex(ax, bottoms[0], az, n, c);
  }
  done(): Arrays {
    return {
      skin: new Float32Array(this.skin),
      pos: new Float32Array(this.pos),
      nrm: new Float32Array(this.nrm),
      col: new Float32Array(this.col),
    };
  }
}

/** One chunk's share of each mesh. */
interface Chunk {
  ground: Arrays;
  walls: Arrays;
  water: Arrays;
}

/** Chunks kept between builds, by what shaped them. */
export type TerrainCache = Map<string, Chunk>;

export interface TerrainMeshes {
  ground: BufferGeometry;
  walls: BufferGeometry;
  water: BufferGeometry;
}

/** The meshes for the whole land, reusing the chunks in `cache` whose cells are unchanged. */
export function buildTerrain(
  land: Land,
  season: Season,
  cache: TerrainCache = new Map(),
): TerrainMeshes {
  const { minX, maxX, minY, maxY } = land.bounds;
  const chunks: Chunk[] = [];
  const used = new Set<string>();
  const [cx0, cx1] = [Math.floor((minX - 1) / CHUNK), Math.floor((maxX + 1) / CHUNK)];
  const [cz0, cz1] = [Math.floor((minY - 1) / CHUNK), Math.floor((maxY + 1) / CHUNK)];
  for (let cz = cz0; cz <= cz1; cz++) {
    for (let cx = cx0; cx <= cx1; cx++) {
      const codes: string[] = [season];
      for (let y = cz * CHUNK - INFLUENCE; y < (cz + 1) * CHUNK + INFLUENCE; y++)
        for (let x = cx * CHUNK - INFLUENCE; x < (cx + 1) * CHUNK + INFLUENCE; x++)
          codes.push(land.code(x, y));
      const id = `${cx},${cz} ${codes.join('')}`;
      let chunk = cache.get(id);
      if (!chunk) cache.set(id, (chunk = buildChunk(land, season, cx, cz)));
      chunks.push(chunk);
      used.add(id);
    }
  }
  for (const id of cache.keys()) if (!used.has(id)) cache.delete(id);
  const join = (part: keyof Chunk) => geometry(chunks.map((c) => c[part]));
  return { ground: join('ground'), walls: join('walls'), water: join('water') };
}

function geometry(parts: Arrays[]): BufferGeometry {
  const join = (key: keyof Arrays) => {
    const out = new Float32Array(parts.reduce((n, p) => n + p[key].length, 0));
    let at = 0;
    for (const p of parts) {
      out.set(p[key], at);
      at += p[key].length;
    }
    return new BufferAttribute(out, 3);
  };
  const geo = new BufferGeometry();
  geo.setAttribute('position', join('pos'));
  geo.setAttribute('normal', join('nrm'));
  geo.setAttribute('color', join('col'));
  geo.setAttribute('skin', join('skin'));
  geo.computeBoundingSphere();
  return geo;
}

/** The cells (cx·CHUNK, cz·CHUNK) up to the next chunk's, with an extra grid point around. */
function buildChunk(land: Land, season: Season, cx: number, cz: number): Chunk {
  const C = SEASON_COLORS[season];
  const n = CHUNK * STEPS + 3;
  const g = grid(land, cx * CHUNK - 0.5 - STEP, cz * CHUNK - 0.5 - STEP, n, n);
  const ground = new Builder();
  const walls = new Builder();
  const water = new Builder();
  const colors = new Map<number, Color>();
  const colorOf = (p: Point) => {
    if (p.a === p.b) {
      let c = colors.get(p.a);
      if (!c) colors.set(p.a, (c = land.color(p.x, p.z, new Color())));
      return c;
    }
    return land.color(p.x, p.z, new Color());
  };
  const skins = new Map<number, [number, number, number]>();
  const skinOf = (p: Point) => {
    let s = p.a === p.b ? skins.get(p.a) : undefined;
    if (!s) s = land.madeOf(p.x, p.z);
    if (p.a === p.b) skins.set(p.a, s);
    return s;
  };
  // Normals from the height grid: a point's slope is its neighbours' difference.
  const normalOf = (p: Point): [number, number, number] => {
    const i = Math.round((p.x - g.x0) / STEP);
    const j = Math.round((p.z - g.z0) / STEP);
    const hAt = (ii: number, jj: number) =>
      g.h[Math.min(g.nz - 1, Math.max(0, jj)) * g.nx + Math.min(g.nx - 1, Math.max(0, ii))]!;
    const dx = (hAt(i + 1, j) - hAt(i - 1, j)) / (2 * STEP);
    const dz = (hAt(i, j + 1) - hAt(i, j - 1)) / (2 * STEP);
    const l = Math.hypot(dx, 1, dz);
    return [-dx / l, 1 / l, -dz / l];
  };
  const up: [number, number, number] = [0, 1, 0];
  const waterColor = new Color(C.water);
  const shallowColor = new Color(P.waterHighlight);
  // Pale over the shallows, darkening where the bed falls away into deep sea (run 1, the seas).
  // Shallow beds lie at most 0.39 down, the deep sea's at 0.5 (land.ts).
  const shallow = (h: number) => {
    const z = WATER_LEVEL - h;
    const deep = Math.min(1, Math.max(0, (z - 0.4) / 0.1));
    const pale = Math.max(Math.min(1, Math.max(0, 1 - z / 0.12)) * 0.75, 0.3 * (1 - deep));
    return waterColor
      .clone()
      .lerp(shallowColor, pale)
      .multiplyScalar(1 - 0.35 * deep);
  };

  for (const tri of triangles(g, [1, n - 2, 1, n - 2])) {
    const { poly, edge } = clip(g, tri);
    if (!poly.length) continue;
    const fan = poly.slice(1, -1).map((p, n) => [poly[0]!, p, poly[n + 2]!] as const);
    const wet = poly.some((p) => p.h < WATER_LEVEL);
    const seen = poly.some((p) => p.h > WATER_LEVEL - UNSEEN);
    for (const t of fan) {
      if (seen) {
        // Rock is faceted like the peaks on it; the rest of the ground is smooth.
        const facet = t[0].r + t[1].r + t[2].r > 1.5 ? faceNormal(t) : null;
        for (const p of t)
          ground.vertex(p.x, p.h, p.z, facet ?? normalOf(p), colorOf(p), skinOf(p));
      }
      if (wet) for (const p of t) water.vertex(p.x, WATER_LEVEL, p.z, up, shallow(p.h));
    }
    if (!edge) continue;
    const [p, q] = edge;
    const ux = q.x - p.x;
    const uz = q.z - p.z;
    const l = Math.hypot(ux, uz) || 1;
    // Outwards is on the edge's right.
    const out: [number, number, number] = [uz / l, 0, -ux / l];
    const a: [number, number] = [p.x, p.z];
    const b: [number, number] = [q.x, q.z];
    const tops: [number, number] = [Math.max(p.h, WATER_LEVEL), Math.max(q.h, WATER_LEVEL)];
    if (p.h < WATER_LEVEL && q.h < WATER_LEVEL) {
      // Water spills over the edge.
      for (let r = 0; r < FALL_ROWS; r++) {
        const t0 = r / FALL_ROWS;
        const t1 = (r + 1) / FALL_ROWS;
        const y = (t: number, top: number) => top + (FALL_BOTTOM - top) * t;
        const c = waterColor.clone().lerp(shallowColor, t1 * t1 * 0.8);
        water.wall(
          a,
          b,
          [y(t0, tops[0]), y(t0, tops[1])],
          [y(t1, tops[0]), y(t1, tops[1])],
          out,
          c,
        );
      }
      continue;
    }
    const kind = land.kindAt((p.x + q.x) / 2, (p.z + q.z) / 2);
    const lip = new Color(kind === 'rock' ? P.rockShade : kind === 'sand' ? C.sand : C.grassLip);
    const under: [number, number] = [tops[0] - LIP, tops[1] - LIP];
    walls.wall(a, b, tops, under, out, lip);
    if (kind === 'rock') {
      walls.wall(a, b, under, [BOTTOM, BOTTOM], out, new Color(P.stone[0]));
      continue;
    }
    walls.wall(a, b, under, [SOIL, SOIL], out, new Color(P.soil[0]));
    walls.wall(a, b, [SOIL, SOIL], [DEEP_SOIL, DEEP_SOIL], out, new Color(P.soil[1]));
    walls.wall(a, b, [DEEP_SOIL, DEEP_SOIL], [BOTTOM, BOTTOM], out, new Color(P.stone[0]));
  }
  return { ground: ground.done(), walls: walls.done(), water: water.done() };
}
