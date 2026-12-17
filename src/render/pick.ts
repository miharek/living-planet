import type { Land } from './land';

interface V3 {
  x: number;
  y: number;
  z: number;
}

/** Where a ray meets the land, or the mist at ground level when it misses the island. */
export interface Hit extends V3 {
  land: boolean;
}

/** Length of each step along the ray: small against a cell, so no slope is stepped over. */
const STEP = 0.04;

/**
 * Follows a ray (`dir` of length 1, pointing down) over the land and returns the first point
 * where it meets the ground or water inside the island. Picking on a flat plane instead picks
 * cells behind raised ground.
 */
export function pick(land: Land, from: V3, dir: V3): Hit {
  const at = (t: number) => ({
    x: from.x + dir.x * t,
    y: from.y + dir.y * t,
    z: from.z + dir.z * t,
  });
  const under = (t: number) => {
    const p = at(t);
    return land.inside(p.x, p.z) >= 0.5 && p.y <= land.surface(p.x, p.z);
  };
  // From where the ray comes down past the highest land to where it is below any water.
  const end = (from.y + 0.5) / -dir.y;
  let before = Math.max(0, (from.y - land.top) / -dir.y);
  for (let t = before; t <= end; t += STEP) {
    if (under(t)) {
      let lo = before;
      let hi = t;
      for (let i = 0; i < 16; i++) {
        const mid = (lo + hi) / 2;
        if (under(mid)) hi = mid;
        else lo = mid;
      }
      return { ...at(hi), land: true };
    }
    before = t;
  }
  return { ...at(from.y / -dir.y), land: false };
}
