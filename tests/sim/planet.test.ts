import { describe, expect, it } from 'vitest';
import { PLANET, WALK } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { BARRIER, chunkOf, H, latitude, nearX, W } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { terrain, terrainAt } from '../../src/sim/world';

const walk = (s: State, dx: number, dy: number, seconds = 1): State => {
  const r = apply(s, { type: 'walk', dx, dy, seconds });
  if (!r.ok) throw new Error(r.reason);
  return r.state;
};

describe('the planet', () => {
  it('wraps east to west, the same cell a whole world apart', () => {
    for (let i = 0; i < 200; i++) {
      const [x, y] = [i * 97, 1000 + i * 9];
      expect(terrainAt(5, x, y)).toBe(terrainAt(5, x + W, y));
      expect(terrainAt(5, x, y)).toBe(terrainAt(5, x - W, y));
    }
  });

  it('joins at the seam as smoothly as anywhere else', () => {
    const same = (x: number) => {
      let n = 0;
      for (let y = 600; y < H - 600; y += 4) if (terrainAt(9, x, y) === terrainAt(9, x + 1, y)) n++;
      return n;
    };
    // Neighbouring columns across the seam agree about as often as columns elsewhere do.
    const elsewhere = [1000, 3000, 5000, 7000].map(same).reduce((a, b) => a + b) / 4;
    expect(Math.abs(same(W - 1) - elsewhere)).toBeLessThan(elsewhere * 0.1);
  });

  it('ends in ice at both poles', () => {
    for (let x = 0; x < W; x += 512) {
      expect(terrainAt(3, x, 0)).toBe('ice');
      expect(terrainAt(3, x, H - 1)).toBe('ice');
      expect(terrainAt(3, x, -5)).toBe('ice');
    }
    expect(latitude(0)).toBeGreaterThan(89.9);
    expect(latitude(H - 1)).toBeLessThan(-89.9);
  });

  it('has seas and continents: between a quarter and a half of it is land', () => {
    let land = 0;
    let all = 0;
    for (let y = 300; y < H - 300; y += 37)
      for (let x = 0; x < W; x += 41) {
        all++;
        if (terrainAt(11, x, y) !== 'water' && terrainAt(11, x, y) !== 'ice') land++;
      }
    expect(land / all).toBeGreaterThan(0.25);
    expect(land / all).toBeLessThan(0.5);
  });

  it('takes about an hour to walk around', () => {
    expect(W / WALK.speed / 60).toBeGreaterThan(55);
    expect(W / WALK.speed / 60).toBeLessThan(70);
  });
});

describe('walking', () => {
  it('goes east around the world and arrives home', () => {
    // Boats come later, so where the sea stops the walker the test carries them over it.
    let s = newWorld(21);
    let walked = 0;
    let carried = 0;
    while (walked + carried < W) {
      const before = s.me.x;
      s = walk(s, 1, 0, Math.min(WALK.longest, (W - walked - carried) / WALK.speed));
      const step = nearX(s.me.x - before);
      walked += step;
      if (step < 1e-6) {
        s = { ...s, me: { ...s.me, x: nearX(s.me.x + 1) } };
        carried += 1;
      }
    }
    expect(walked).toBeGreaterThan(W / 10);
    expect(Math.abs(nearX(s.me.x))).toBeLessThan(1e-6);
    expect(s.me.y).toBe(0);
    // Every chunk along the way is on the map, and none twice.
    expect(new Set(s.mapped).size).toBe(s.mapped.length);
    for (let x = 0; x < W; x += PLANET.chunk)
      expect(s.mapped).toContain(chunkOf(s.origin.x + x, s.origin.y));
  });

  it('keeps the place within half a world of home', () => {
    let s = newWorld(21);
    s = { ...s, me: { x: W / 2 - 0.5, y: 0, facing: 0 } };
    for (let i = 0; i < 3; i++) s = walk(s, 1, 0);
    expect(s.me.x).toBeGreaterThanOrEqual(-W / 2);
    expect(s.me.x).toBeLessThan(W / 2);
  });

  it('never ends in water or ice, and slides along a shore', () => {
    for (const seed of [1, 2, 3]) {
      let s = newWorld(seed);
      for (let i = 0; i < 400; i++) {
        const a = i * 0.37;
        s = walk(s, Math.cos(a), Math.sin(a), 0.5);
        expect(BARRIER).not.toContain(terrain(s, Math.round(s.me.x), Math.round(s.me.y)));
      }
    }
  });

  it('cannot cross the ice at the pole', () => {
    let s = newWorld(4);
    for (let i = 0; i < 2000; i++) s = walk(s, 0, -1);
    expect(s.origin.y + s.me.y).toBeGreaterThan(0);
  });

  it('faces the way it walks, and a walk of nothing changes nothing', () => {
    const s = newWorld(1);
    expect(apply(s, { type: 'walk', dx: 0, dy: 0, seconds: 1 })).toEqual({ ok: true, state: s });
    const turned = walk(s, 1, 0, 0);
    expect(turned.me.facing).toBeCloseTo(Math.PI / 2);
    expect(apply(s, { type: 'walk', dx: NaN, dy: 0, seconds: 1 }).ok).toBe(false);
  });

  it('goes no further than the walking speed allows', () => {
    const s = newWorld(1);
    const after = walk(s, 1, 0, 50);
    expect(Math.hypot(after.me.x, after.me.y)).toBeLessThanOrEqual(
      WALK.speed * WALK.longest + 1e-9,
    );
  });

  it('fills the map in, chunk by chunk, around where the character has been', () => {
    const s = newWorld(1);
    expect(s.mapped).toContain(chunkOf(s.origin.x, s.origin.y));
    expect(s.mapped.length).toBeGreaterThan(1);
  });
});
