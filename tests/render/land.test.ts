import { Color } from 'three';
import { describe, expect, it } from 'vitest';
import { createLand, WATER_LEVEL } from '../../src/render/land';
import { buildTerrain, outline, type TerrainCache } from '../../src/render/terrain';
import { newWorld, type State } from '../../src/sim/state';
import { frontier, key, revealedTiles, type Tile } from '../../src/sim/world';
import { bigWorld } from '../sim/big';

const landOf = (s: State, pads: { x: number; y: number }[] = []) =>
  createLand({ seed: s.seed, origin: s.origin, tiles: revealedTiles(s), pads, season: 'summer' });

const near = (tiles: Tile[], c: Tile, kind: string) =>
  tiles.some((t) => t.terrain === kind && Math.max(Math.abs(t.x - c.x), Math.abs(t.y - c.y)) === 1);

describe('the land agrees with the rules at every cell centre', () => {
  const worlds = [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => newWorld(seed)).concat(bigWorld());

  it('puts water under the water line and land above it', () => {
    for (const s of worlds) {
      const land = landOf(s);
      for (const t of revealedTiles(s)) {
        const h = land.ground(t.x, t.y);
        if (t.terrain === 'water') expect(h, key(t.x, t.y)).toBeLessThan(WATER_LEVEL);
        else expect(h, key(t.x, t.y)).toBeGreaterThan(WATER_LEVEL);
      }
    }
  });

  it('raises rock above the grass and sand beside it', () => {
    const s = bigWorld();
    const land = landOf(s);
    const tiles = revealedTiles(s);
    for (const t of tiles.filter((t) => t.terrain === 'grass' || t.terrain === 'sand')) {
      if (!near(tiles, t, 'rock')) continue;
      const rock = tiles.filter(
        (r) => r.terrain === 'rock' && Math.max(Math.abs(r.x - t.x), Math.abs(r.y - t.y)) === 1,
      );
      for (const r of rock) expect(land.ground(r.x, r.y)).toBeGreaterThan(land.ground(t.x, t.y));
    }
  });

  it('colours each cell centre nearest its own kind', () => {
    for (const s of worlds) {
      const land = landOf(s);
      for (const t of revealedTiles(s)) {
        if (t.terrain === 'water') continue;
        expect(land.kindAt(t.x, t.y), key(t.x, t.y)).toBe(t.terrain);
      }
    }
  });

  it('lays cleared rock as low as grass', () => {
    const s = bigWorld();
    const rock = revealedTiles(s).find((t) => t.terrain === 'rock')!;
    const cleared = { ...s, cleared: [key(rock.x, rock.y)] };
    const before = landOf(s).ground(rock.x, rock.y);
    const after = landOf(cleared).ground(rock.x, rock.y);
    expect(after).toBeLessThan(before);
    expect(after).toBeLessThan(0.3);
  });

  it('flattens a pad under a building', () => {
    const s = bigWorld();
    const cell = revealedTiles(s).find(
      (t) => t.terrain === 'grass' && near(revealedTiles(s), t, 'rock'),
    )!;
    const land = landOf(s, [cell]);
    const centre = land.ground(cell.x, cell.y);
    for (const [dx, dz] of [
      [0.3, 0],
      [-0.3, 0],
      [0, 0.3],
      [0, -0.3],
      [0.2, 0.2],
    ])
      expect(land.ground(cell.x + dx!, cell.y + dz!)).toBeCloseTo(centre, 3);
  });
});

describe('the island edge', () => {
  it('holds every revealed cell centre inside and every frontier cell centre outside', () => {
    for (const seed of [1, 2, 3, 4, 5, 6, 7, 8]) {
      const s = newWorld(seed);
      const land = landOf(s);
      for (const t of revealedTiles(s)) expect(land.inside(t.x, t.y)).toBeGreaterThan(0.55);
      for (const [x, y] of frontier(s)) expect(land.inside(x, y)).toBeLessThan(0.45);
    }
  });

  // Screen rule 1: no straight tile edge on the coast. A smooth curve is briefly straight where
  // it turns from bending one way to the other, so the bars are measured, not zero: over 33
  // islands the longest straight run (turning under 2 degrees a quarter cell) was 0.71 of a
  // cell, and the longest stretch along a cell border (within 5 degrees of it and 0.06 of the
  // line) was 0.51. A board of tiles has whole sides of cells on both.
  it('has no straight stretch along a cell border, and no long straight run anywhere', () => {
    const frac = (v: number) => Math.abs((((v % 1) + 1) % 1) - 0.5);
    for (const s of [1, 2, 3, 4, 5, 6, 7, 8].map((seed) => newWorld(seed)).concat(bigWorld())) {
      const loops = outline(landOf(s));
      expect(loops.length).toBeGreaterThan(0);
      let straight = 0;
      let border = 0;
      for (const loop of loops) {
        const segs = loop.map((p, i) => {
          const q = loop[(i + 1) % loop.length]!;
          const dir = Math.atan2(q[1] - p[1], q[0] - p[0]);
          const deg = Math.abs(((dir * 180) / Math.PI) % 90);
          const across = Math.abs(Math.cos(dir)) > 0.9 ? 1 : 0;
          const onBorder =
            Math.min(deg, 90 - deg) < 5 && frac(p[across]!) < 0.06 && frac(q[across]!) < 0.06;
          return { len: Math.hypot(q[0] - p[0], q[1] - p[1]), dir, onBorder };
        });
        let run = 0;
        let along = 0;
        for (let i = 0; i < segs.length; i++) {
          const seg = segs[i]!;
          const turn = Math.abs(seg.dir - segs[(i + segs.length - 1) % segs.length]!.dir);
          const bend = Math.min(turn % (2 * Math.PI), 2 * Math.PI - (turn % (2 * Math.PI)));
          run = bend < (2 * Math.PI) / 180 ? run + seg.len : seg.len;
          along = seg.onBorder ? along + seg.len : 0;
          straight = Math.max(straight, run);
          border = Math.max(border, along);
        }
      }
      expect(border, `seed ${s.seed} along a border`).toBeLessThan(0.6);
      expect(straight, `seed ${s.seed} straight`).toBeLessThan(0.8);
    }
  });
});

describe('the land meshes', () => {
  it('come out the same rebuilt from kept chunks as built afresh', () => {
    const s = bigWorld();
    const cache: TerrainCache = new Map();
    buildTerrain(landOf(s, s.buildings), 'summer', cache);
    const grass = revealedTiles(s).find(
      (t) => t.terrain === 'grass' && !s.buildings.some((b) => b.x === t.x && b.y === t.y),
    )!;
    const after = landOf(s, [...s.buildings, grass]);
    const kept = buildTerrain(after, 'summer', cache);
    const fresh = buildTerrain(after, 'summer');
    for (const part of ['ground', 'walls', 'water'] as const)
      for (const name of ['position', 'normal', 'color'])
        expect(kept[part].getAttribute(name).array, `${part} ${name}`).toEqual(
          fresh[part].getAttribute(name).array,
        );
    // Three builds of a 2,000-cell island: over 5 s on CI's slower machines.
  }, 30_000);
});

describe('roads (P3b)', () => {
  it('pave a road cell and the line to the road beside it, and nothing away from them', () => {
    const s = newWorld(1);
    const make = (roads: Set<string>) =>
      createLand({
        seed: s.seed,
        origin: s.origin,
        tiles: revealedTiles(s),
        season: 'summer',
        roads,
      });
    const bare = make(new Set());
    const paved = make(new Set(['1,1', '2,1']));
    const shift = (x: number, z: number) => {
      const [a, b] = [bare.color(x, z, new Color()), paved.color(x, z, new Color())];
      return Math.abs(a.r - b.r) + Math.abs(a.g - b.g) + Math.abs(a.b - b.b);
    };
    expect(shift(1, 1)).toBeGreaterThan(0.1);
    expect(shift(1.5, 1)).toBeGreaterThan(0.1);
    expect(shift(1.5, 1.45)).toBe(0);
    expect(shift(1, 2)).toBe(0);
  });
});
