import { describe, expect, it } from 'vitest';
import { START } from '../../src/balance';
import { hash2 } from '../../src/sim/hash';
import { newWorld, type State } from '../../src/sim/state';
import {
  disc,
  frontier,
  revealed,
  type Terrain,
  terrain,
  terrainAt,
  worldName,
} from '../../src/sim/world';

const seedFor = (i: number) => Math.floor(hash2(2026, i, 0) * 2 ** 32);

describe('terrain', () => {
  it('is the same for the same seed and differs between seeds', () => {
    let differs = 0;
    for (let i = 0; i < 400; i++) {
      const [x, y] = [i * 7 - 1400, 1200 + i * 7];
      expect(terrainAt(42, x, y)).toBe(terrainAt(42, x, y));
      if (terrainAt(42, x, y) !== terrainAt(43, x, y)) differs++;
    }
    expect(differs).toBeGreaterThan(100);
  });

  // Changing generation moves every saved world: update this snapshot only on purpose.
  it('has not changed for seed 1', () => {
    const { origin } = newWorld(1);
    const map = Array.from({ length: 12 }, (_, y) =>
      Array.from(
        { length: 24 },
        (_, x) => terrainAt(1, origin.x + x - 12, origin.y + y - 6)[0],
      ).join(''),
    );
    expect(map).toMatchInlineSnapshot(`
      [
        "rgffgfffffffffffffffffff",
        "gffgggffffffffffffffffff",
        "ffffggffffffffffffffffff",
        "ffffgfffffffffffffffffff",
        "ffffffffffffffffgffffggg",
        "fffgggfswwwwfgggggfffggg",
        "ggggggfwwwwsgggggggfffgg",
        "ggggggfffsssfggrgggfffgg",
        "gggssgfffsssfffrrggfrrfg",
        "ggswwwsffffsfffrrrrrrrfg",
        "ggswwwsffffffffffrrrrffr",
        "gggfffffswwsffffffffffff",
      ]
    `);
  });

  // Around the start, where a town begins, the land is as varied as the old island's was.
  it('lands within 5 points of each target share over 100,000 tiles around starts', () => {
    const target: Record<Terrain, number> = {
      water: 0.12,
      sand: 0.08,
      rock: 0.09,
      forest: 0.23,
      grass: 0.48,
      ice: 0,
    };
    const count: Record<Terrain, number> = {
      water: 0,
      sand: 0,
      rock: 0,
      forest: 0,
      grass: 0,
      ice: 0,
    };
    for (let s = 0; s < 10; s++) {
      const { origin } = newWorld(seedFor(s));
      for (let x = -50; x < 50; x++)
        for (let y = -50; y < 50; y++) count[terrainAt(seedFor(s), origin.x + x, origin.y + y)]++;
    }
    for (const kind of Object.keys(target) as Terrain[]) {
      expect(Math.abs(count[kind] / 100_000 - target[kind]), kind).toBeLessThanOrEqual(0.05);
    }
  });
});

describe('start position', () => {
  it('is grass with forest, water and rock in sight, for 200 seeds', { timeout: 60_000 }, () => {
    for (let i = 0; i < 200; i++) {
      const world = newWorld(seedFor(i));
      const inSight = [...revealed(world)].map((k) => {
        const [x, y] = k.split(',').map(Number) as [number, number];
        return terrain(world, x, y);
      });
      const count = (kind: Terrain) => inSight.filter((t) => t === kind).length;
      expect(terrain(world, 0, 0)).toBe('grass');
      expect(count('forest')).toBeGreaterThanOrEqual(START.minForest);
      expect(count('water')).toBeGreaterThanOrEqual(START.minWater);
      expect(count('rock')).toBeGreaterThanOrEqual(START.minRock);
    }
  });
});

describe('revealed land', () => {
  it('starts as every tile within the start radius, stored as one reveal operation', () => {
    const world = newWorld(7);
    expect(world.reveals).toEqual([[0, 0, START.revealRadius]]);
    const tiles = revealed(world);
    expect(tiles.size).toBe(disc(0, 0, START.revealRadius).length);
    expect(tiles.has('0,0')).toBe(true);
    expect(tiles.has(`${START.revealRadius + 1},0`)).toBe(false);
  });

  it('is rebuilt from every reveal operation', () => {
    const world: State = {
      ...newWorld(7),
      reveals: [
        [0, 0, 1],
        [5, 0, 1],
      ],
    };
    expect(revealed(world).size).toBe(disc(0, 0, 1).length * 2);
  });

  it('has a frontier of unrevealed tiles touching revealed land in the four main directions', () => {
    const world: State = { ...newWorld(7), reveals: [[0, 0, 0]] };
    expect(frontier(world).sort()).toEqual(
      [
        [-1, 0],
        [0, -1],
        [0, 1],
        [1, 0],
      ].sort(),
    );
  });
});

describe('disc', () => {
  it('is a rounded disc of tiles', () => {
    expect(disc(0, 0, 0)).toEqual([[0, 0]]);
    expect(disc(0, 0, 1)).toHaveLength(9);
    expect(disc(10, -4, 3)).toContainEqual([13, -3]);
    expect(disc(10, -4, 3)).not.toContainEqual([13, -2]);
  });
});

describe('world name', () => {
  it('is one capitalised word, fixed by the seed, and varied', () => {
    expect(worldName(5)).toBe(worldName(5));
    expect(worldName(5)).toMatch(/^[A-Z][a-z]+$/);
    const names = new Set(Array.from({ length: 100 }, (_, i) => worldName(seedFor(i))));
    expect(names.size).toBeGreaterThan(60);
  });
});
