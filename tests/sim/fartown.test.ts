import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, NEIGHBOUR, TOWNS } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { findAt } from '../../src/sim/finds';
import {
  homesOf,
  offers,
  standingOf,
  teaches,
  townLine,
  townName,
  townsfolk,
  visiting,
} from '../../src/sim/neighbour';
import { BARRIER } from '../../src/sim/planet';
import { homeLand, landmassOf, openSea } from '../../src/sim/sea';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { AROUND, disc, key, natural } from '../../src/sim/world';
import { must } from './helpers';

/** The steps on foot from (x, y) to water of the open sea, or Infinity past `most`. Written apart. */
function toSea(s: State, x: number, y: number, most: number): number {
  const seen = new Set([key(x, y)]);
  let ring: [number, number][] = [[x, y]];
  for (let step = 1; step <= most; step++) {
    const next: [number, number][] = [];
    for (const [cx, cy] of ring)
      for (const [dx, dy] of AROUND) {
        const [nx, ny] = [cx + dx, cy + dy];
        if (seen.has(key(nx, ny))) continue;
        seen.add(key(nx, ny));
        const kind = natural(s, nx, ny);
        if (kind === 'water' && openSea(s, nx, ny)) return step;
        if (kind !== 'water' && !BARRIER.includes(kind)) next.push([nx, ny]);
      }
    ring = next;
  }
  return Infinity;
}

/** A world with the explorer a few cells from town 1, with plenty in the stores. */
function byFarTown(seed = 1, extra: Partial<State> = {}): State {
  const s = newWorld(seed);
  const at = townAt(s, 1);
  return {
    ...s,
    me: { x: at.x, y: at.y + 1, facing: 0 },
    // Come by ship, as every visitor does.
    pack: ['ship'],
    resources: { ...s.resources, wood: 400, stone: 400, food: 400, metal: 400 },
    ...extra,
  };
}

describe('the second people, across the sea (run 1, cycle 4)', { timeout: 120_000 }, () => {
  it('stands across water on seeds 1 to 40: off home land, by the open sea, with room', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = newWorld(seed);
      const at = townAt(s, 1);
      expect(['grass', 'sand'], `seed ${seed}`).toContain(natural(s, at.x, at.y));
      const mass = landmassOf(s, at.x, at.y);
      expect(mass, `seed ${seed}`).not.toBeNull();
      expect(mass, `seed ${seed}`).not.toBe(homeLand(s));
      expect(toSea(s, at.x, at.y, TOWNS[1]!.coast), `seed ${seed}`).toBeLessThanOrEqual(
        TOWNS[1]!.coast,
      );
      for (const [x, y] of disc(at.x, at.y, NEIGHBOUR.radius))
        expect(findAt(s, x, y), `seed ${seed} ${x},${y}`).toBeNull();
      // Room for every home it will have: all of them stand at its level.
      expect(
        homesOf(s, 1).filter((h) => !h.hall),
        `seed ${seed}`,
      ).toHaveLength(NEIGHBOUR.homes.at(-1)!);
      expect(townAt(newWorld(seed), 1)).toEqual(at);
    }
  });

  it('has its own name, look, people and temper', () => {
    const s = newWorld(1);
    expect(townName(s, 1)).toMatch(/^[A-Z][a-z]+$/);
    expect(townName(s, 1)).not.toBe(townName(s, 0));
    expect(TOWNS[1]!.lines).toContain(townLine(s, 1));
    expect(townLine(s, 1)).toMatch(/flat roofs?|flat-roofed/i);
    const work = TOWNS[1]!.work.map((w) => w.work);
    for (const p of townsfolk(s, 1)) expect(work).toContain(p.work);
    expect(TOWNS[1]!.teach).toBeLessThan(TOWNS[0]!.teach);
  });

  it('is met once, on the first walk into it, and only it', () => {
    const s0 = newWorld(2);
    const at = townAt(s0, 1);
    // A cell of its land at the edge of where it is met: the first step there meets it.
    const [x, y] = disc(at.x, at.y, NEIGHBOUR.meet).find(
      ([x, y]) =>
        Math.abs(Math.hypot(x - at.x, y - at.y) - NEIGHBOUR.meet + 0.5) <= 0.5 &&
        ['grass', 'sand'].includes(natural(s0, x, y)),
    )!;
    let s: State = { ...s0, me: { x, y, facing: 0 }, time: 500 };
    expect(s.towns[0]!.met).toBeNull();
    s = must(s, { type: 'walk', dx: 0, dy: 0.0001, seconds: 0 });
    expect(s.towns[0]!.met).toBe(500);
    expect(s.neighbour.met).toBeNull();
    s = must({ ...s, time: 900 }, { type: 'walk', dx: 0, dy: 1, seconds: 0.1 });
    expect(s.towns[0]!.met).toBe(500);
  });

  it('trades and teaches on the same rules, with its own standing', () => {
    let s = byFarTown(1);
    s = must(s, { type: 'walk', dx: 0, dy: 1, seconds: 0.01 });
    expect(visiting(s)).toBe(1);
    const list = offers(s, 1);
    expect(list.length).toBeGreaterThan(0);
    // It holds the level 4 spring steel the first neighbour never has.
    expect(list.map((o) => o.loot)).toContainEqual({ part: 'spring-steel' });
    const steel = list.find((o) => 'part' in o.loot && o.loot.part === 'spring-steel')!;
    expect(steel.price).toEqual(TOWNS[1]!.price[4]);
    const before = s.neighbour;
    s = must(s, { type: 'trade', loot: { part: 'spring-steel' }, town: 1 });
    expect(s.pack).toContain('spring-steel');
    expect(s.towns[0]).toMatchObject({ trades: 1, standing: 0.6 });
    expect(s.neighbour).toEqual(before);
    expect(standingOf(s, 1).word).toBe('warm');
    // Town 0 is a long way off: a trade named for it is refused.
    const far = apply(s, { type: 'trade', loot: { part: 'whetstone' } });
    expect(far).toEqual({ ok: false, reason: `Go to ${townName(s)} to trade` });
    // Warm after one fair trade, they teach what they know.
    const taught = teaches(s, 1);
    expect(taught).not.toBeNull();
    s = must(s, { type: 'learn', town: 1 });
    expect(s.recipes).toContain(taught);
    expect(s.towns[0]!.taught).toBe(true);
    expect(s.neighbour.taught).toBe(false);
  });

  it('holds levels the first neighbour has no price for', () => {
    const s = byFarTown(3, { time: 3 * DAY_SECONDS });
    const levels = new Set(
      offers(s, 1).map((o) => Object.entries(TOWNS[1]!.price).find(([, p]) => p === o.price)![0]),
    );
    for (const l of levels) expect(l in TOWNS[0]!.price).toBe(false);
    expect(levels.size).toBeGreaterThan(0);
  });

  it('leaves the first neighbour where it was, with the same offers, on seeds 1 to 3', () => {
    // The watchtower's parts (run 2, cycle 4) are level 1 things a town may hold like any
    // other, so on seeds 1 and 3 a lookout platform now takes a place among the three.
    const was = [
      {
        at: { x: -46, y: 42 },
        offers: ['lookout-platform', 'whetstone', 'bone-hook'],
        teaches: 'fishing-rod',
      },
      { at: { x: 66, y: 9 }, offers: ['axle', 'whetstone', 'wheels'], teaches: 'handcart' },
      {
        at: { x: 51, y: 2 },
        offers: ['wheels', 'lookout-platform', 'axle'],
        teaches: 'fishing-rod',
      },
    ];
    for (const [i, w] of was.entries()) {
      const s = newWorld(i + 1);
      const at = townAt(s);
      expect(at).toEqual(w.at);
      const there = { ...s, me: { x: at.x, y: at.y + 1, facing: 0 } };
      expect(offers(there).map((o) => ('part' in o.loot ? o.loot.part : o.loot.recipe))).toEqual(
        w.offers,
      );
      expect(teaches(there)).toBe(w.teaches);
      expect(homesOf(there)).toHaveLength(5);
    }
  });
});
