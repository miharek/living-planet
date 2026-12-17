import { OCTAVES } from '../balance';
import { hash2 } from './hash';

const smooth = (t: number) => t * t * (3 - 2 * t);

/** Value noise in [0, 1): hashed lattice values, blended with smoothstep. */
export function valueNoise(seed: number, x: number, y: number): number {
  const ix = Math.floor(x);
  const iy = Math.floor(y);
  const fx = smooth(x - ix);
  const fy = smooth(y - iy);
  const a = hash2(seed, ix, iy);
  const b = hash2(seed, ix + 1, iy);
  const c = hash2(seed, ix, iy + 1);
  const d = hash2(seed, ix + 1, iy + 1);
  return a + (b - a) * fx + (c - a) * fy + (a - b - c + d) * fx * fy;
}

/** The weighted octaves of SPEC section 8. Each octave hashes with its own seed. */
export function layered(seed: number, x: number, y: number): number {
  return OCTAVES.reduce(
    (sum, o, i) => sum + o.weight * valueNoise(seed + i * 0x3c6ef372, x / o.scale, y / o.scale),
    0,
  );
}

/** Value noise in [0, 1) over three dimensions, for sampling on a sphere without a seam. */
export function valueNoise3(seed: number, x: number, y: number, z: number): number {
  const [ix, iy, iz] = [Math.floor(x), Math.floor(y), Math.floor(z)];
  const [fx, fy, fz] = [smooth(x - ix), smooth(y - iy), smooth(z - iz)];
  const at = (dx: number, dy: number, dz: number) =>
    hash2(seed ^ Math.imul(iz + dz, 0x2c1b3c6d), ix + dx, iy + dy);
  const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
  const plane = (dz: number) =>
    lerp(lerp(at(0, 0, dz), at(1, 0, dz), fx), lerp(at(0, 1, dz), at(1, 1, dz), fx), fy);
  return lerp(plane(0), plane(1), fz);
}

/** Weighted octaves of 3D value noise; `octaves` give each one's weight and size in cells. */
export function layered3(
  seed: number,
  p: readonly [number, number, number],
  octaves: readonly { weight: number; scale: number }[],
): number {
  return octaves.reduce(
    (sum, o, i) =>
      sum +
      o.weight * valueNoise3(seed + i * 0x3c6ef372, p[0] / o.scale, p[1] / o.scale, p[2] / o.scale),
    0,
  );
}
