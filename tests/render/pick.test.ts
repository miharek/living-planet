import { describe, expect, it } from 'vitest';
import { viewDir } from '../../src/render/camera';
import { createLand, type Land } from '../../src/render/land';
import { pick } from '../../src/render/pick';
import { revealedTiles } from '../../src/sim/world';
import { bigWorld } from '../sim/big';

/** The land of the big test world: 2,000 cells with rock slopes and peaks. */
function bigLand(): { land: Land; cells: { x: number; y: number; terrain: string }[] } {
  const s = bigWorld();
  const tiles = revealedTiles(s);
  return {
    land: createLand({ seed: s.seed, origin: s.origin, tiles, season: 'summer' }),
    cells: tiles,
  };
}

const YAWS = Array.from({ length: 8 }, (_, i) => (i * Math.PI) / 4);

describe('picking on sloped ground', () => {
  const { land, cells } = bigLand();
  // Rock and the cells beside it: where the ground slopes most.
  const rocky = new Set(cells.filter((c) => c.terrain === 'rock').map((c) => `${c.x},${c.y}`));
  const sloped = cells.filter((c) =>
    [-1, 0, 1].some((dx) => [-1, 0, 1].some((dy) => rocky.has(`${c.x + dx},${c.y + dy}`))),
  );

  it.each(YAWS)('picks the cell under its own centre, at a turn of %f', (yaw) => {
    const back = viewDir(yaw);
    const dir = { x: -back.x, y: -back.y, z: -back.z };
    let exact = 0;
    for (const c of sloped) {
      const p = { x: c.x, y: land.surface(c.x, c.y), z: c.y };
      const from = { x: p.x + back.x * 30, y: p.y + back.y * 30, z: p.z + back.z * 30 };
      const hit = pick(land, from, dir);
      expect(hit.land, `${c.x},${c.y}`).toBe(true);
      if (Math.round(hit.x) === c.x && Math.round(hit.z) === c.y) exact++;
      // Otherwise something nearer the camera covers it, never something behind it: picking
      // on a flat plane under raised ground picks cells farther away.
      else expect(Math.hypot(hit.x - from.x, hit.y - from.y, hit.z - from.z)).toBeLessThan(30);
    }
    expect(sloped.length).toBeGreaterThan(100);
    expect(exact / sloped.length).toBeGreaterThan(0.9);
  });

  it('meets the water surface, not the bed under it', () => {
    const water = cells.find((c) => c.terrain === 'water')!;
    const back = viewDir(Math.PI / 4);
    const top = { x: water.x + back.x * 30, y: back.y * 30, z: water.y + back.z * 30 };
    const hit = pick(land, top, { x: -back.x, y: -back.y, z: -back.z });
    expect(hit.y).toBeGreaterThanOrEqual(land.surface(hit.x, hit.z) - 0.01);
    expect(land.surface(water.x, water.y)).toBeGreaterThan(land.ground(water.x, water.y));
  });

  it('misses the land past the edge, meeting the mist at ground level', () => {
    const back = viewDir(Math.PI / 4);
    const far = { x: 60 + back.x * 30, y: back.y * 30, z: 60 + back.z * 30 };
    const hit = pick(land, far, { x: -back.x, y: -back.y, z: -back.z });
    expect(hit.land).toBe(false);
    expect(hit.y).toBeCloseTo(0, 5);
    expect(Math.round(hit.x)).toBe(60);
  });
});
