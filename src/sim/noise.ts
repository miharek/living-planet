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
