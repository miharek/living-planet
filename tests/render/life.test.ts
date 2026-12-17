import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, DAYS_PER_SEASON, START_HOUR } from '../../src/balance';
import {
  creatures,
  growth,
  habitats,
  LIFE,
  people,
  pose,
  weather,
  worn,
} from '../../src/render/life';
import { BUILDINGS, staffed } from '../../src/sim/buildings';
import { bigWorld } from '../sim/big';
import { grow } from '../sim/player';

/** Game time at an hour of the given day (day 1 starts at START_HOUR). */
const at = (day: number, hour: number) => ((day - 1) * 24 + hour - START_HOUR) * (DAY_SECONDS / 24);

describe('people walking (REWORK R4, drawing only)', () => {
  const { state } = grow(1, ['hut', 'woodcutter', 'storehouse', 'hut', 'quarry']);

  it('gives every helper a home, a name, and a job while there is one', () => {
    const list = people(state);
    const working = staffed(state);
    const jobs = state.buildings.reduce(
      (n, b, i) => n + (working[i] ? BUILDINGS[b.type].workers : 0),
      0,
    );
    expect(list).toHaveLength(4);
    expect(list.every((p) => p.name.length > 1)).toBe(true);
    expect(list.filter((p) => p.job !== undefined)).toHaveLength(jobs);
    // Each name is the same on every call: they follow from the home, not from the order.
    expect(people(state).map((p) => p.name)).toEqual(list.map((p) => p.name));
  });

  it('walks to work at dawn, works by day, walks home at dusk and sleeps at night', () => {
    const p = people(state).find((q) => q.job !== undefined && q.toWork.length > 1)!;
    // Every three game minutes: a walk to work takes a few game seconds.
    const day = Array.from({ length: 24 * 20 }, (_, i) => 2 + i / 20).filter((h) => h < 24);
    const doing = day.map((h) => pose(p, at(3, h)).doing);
    expect(doing[0]).toBe('asleep');
    expect(doing.indexOf('to work')).toBeGreaterThan(0);
    expect(doing).toContain('working');
    expect(doing.lastIndexOf('to home')).toBeGreaterThan(doing.indexOf('working'));
    expect(doing.at(-1)).toBe('asleep');
    // On the way they are on the path, between home and work.
    const leave = at(3, LIFE.leave + LIFE.spread * p.rest);
    const mid = pose(p, leave + (p.toWork.length - 1) / 2);
    const [hx, hz] = p.home;
    const [wx, wz] = p.toWork.at(-1)!;
    expect(Math.hypot(mid.x - hx, mid.z - hz)).toBeGreaterThan(0.4);
    expect(Math.hypot(mid.x - wx, mid.z - wz)).toBeGreaterThan(0.4);
  });

  it('carries what they make to the nearest store now and then, and comes back', () => {
    const p = people(state).find((q) => q.toStore.length > 1)!;
    expect(p.makes).toBeDefined();
    const seen = new Set<string>();
    for (let t = at(2, 11); t < at(2, 15); t += 1) seen.add(pose(p, t).doing);
    expect(seen).toEqual(new Set(['working', 'carrying', 'back']));
    const load = Array.from({ length: 400 }, (_, i) => pose(p, at(2, 11) + i)).find(
      (q) => q.doing === 'carrying',
    )!;
    expect(load.carrying).toBe(p.makes);
  });

  it('moves smoothly: no jump of more than a step between half seconds', () => {
    for (const p of people(state)) {
      let last = pose(p, at(2, 5));
      for (let t = at(2, 5); t < at(2, 22); t += 0.5) {
        const now = pose(p, t);
        const both =
          !['asleep', 'home'].includes(now.doing) && !['asleep', 'home'].includes(last.doing);
        if (both && now.doing !== 'working' && last.doing !== 'working')
          expect(Math.hypot(now.x - last.x, now.z - last.z)).toBeLessThanOrEqual(
            LIFE.speed * 0.5 + 1e-9,
          );
        last = now;
      }
    }
  });

  it('wears paths where people walk, and no more than 150 things are drawn', () => {
    const list = people(state);
    const paths = worn(list);
    expect(paths.size).toBeGreaterThan(0);
    const big = people(bigWorld());
    expect(big.length).toBeLessThanOrEqual(LIFE.most);
    expect(LIFE.most + LIFE.animals + LIFE.smoke).toBeLessThanOrEqual(150);
  });
});

describe('animals, weather and crops (REWORK R4, drawing only)', () => {
  const tiles = [
    ...Array.from({ length: 9 }, (_, i) => ({
      x: (i % 3) - 1,
      y: Math.floor(i / 3) - 1,
      terrain: 'grass' as const,
    })),
    { x: 2, y: 0, terrain: 'forest' as const },
    { x: 2, y: 1, terrain: 'forest' as const },
    { x: 1, y: 2, terrain: 'forest' as const },
    { x: -2, y: 0, terrain: 'water' as const },
    { x: -2, y: 1, terrain: 'water' as const },
  ];
  const wild = habitats(1, tiles, [[0, 0]]);

  it('puts deer in meadows and by the forest, fish in water, and the fox by the forest', () => {
    expect(wild.deer.length).toBeGreaterThan(0);
    expect(wild.fish.every(([x, y]) => x === -2 && (y === 0 || y === 1))).toBe(true);
    expect(wild.den).toBeDefined();
  });

  it('shows deer and birds by day, the fox only at dusk, and no birds in winter', () => {
    const kinds = (day: number, hour: number) =>
      new Set(creatures(wild, at(day, hour)).map((c) => c.kind));
    expect(kinds(1, 12).has('deer')).toBe(true);
    expect(kinds(1, 12).has('bird')).toBe(true);
    expect(kinds(1, 12).has('fox')).toBe(false);
    expect(kinds(1, 19).has('fox')).toBe(true);
    expect(kinds(1, 2).size).toBe(0);
    const winter = 3 * DAYS_PER_SEASON + 1;
    expect(kinds(winter, 12).has('bird')).toBe(false);
    // Fish jump now and then: within ten seconds at least one is in the air.
    const jumps = Array.from({ length: 20 }, (_, i) =>
      creatures(wild, at(1, 12) + i / 2).some((c) => c.kind === 'fish'),
    );
    expect(jumps).toContain(true);
    expect(jumps).toContain(false);
  });

  it('rains some spring days, snows in winter, never in summer', () => {
    const days = (from: number) => Array.from({ length: DAYS_PER_SEASON }, (_, i) => from + i);
    const spring = days(1).flatMap((d) => [9, 12, 15].map((h) => weather(1, at(d, h))));
    const summer = days(DAYS_PER_SEASON + 1).flatMap((d) =>
      [9, 12, 15].map((h) => weather(1, at(d, h))),
    );
    const winter = days(3 * DAYS_PER_SEASON + 1).flatMap((d) =>
      [9, 12, 15].map((h) => weather(1, at(d, h))),
    );
    expect(spring).toContain('rain');
    expect(summer.every((w) => w === null)).toBe(true);
    expect(winter).toContain('snow');
  });

  it('grows the crops through spring, ripens them in autumn and leaves bare soil in winter', () => {
    const spring = [growth(at(1, 9)), growth(at(DAYS_PER_SEASON, 20))];
    expect(spring[0]!.height).toBeLessThan(spring[1]!.height);
    expect(growth(at(DAYS_PER_SEASON + 2, 12))).toEqual({ height: 1, ripe: false });
    expect(growth(at(2 * DAYS_PER_SEASON + 2, 12)).ripe).toBe(true);
    expect(growth(at(3 * DAYS_PER_SEASON + 2, 12)).height).toBe(0);
  });
});
