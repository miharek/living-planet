import { describe, expect, it } from 'vitest';
import { DELIVERY, NEIGHBOUR } from '../../src/balance';
import { fromSave, toSave } from '../../src/save/format';
import { apply } from '../../src/sim/actions';
import { homesOf, townsfolk } from '../../src/sim/neighbour';
import { haulVerb } from '../../src/sim/roads';
import { cellsOf } from '../../src/sim/rooms';
import type { Placed, State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { rich } from './helpers';

/** A town grown to its most homes. */
const grown = (s: State): State => ({ ...s, reached: [0, 0, 0], time: 1e9 });

describe('the neighbouring town and what the player built before it', () => {
  it('never stands on a hut or plan an older save had where its homes go', () => {
    for (const seed of [1, 2, 3]) {
      const s0 = rich(seed);
      const homes = homesOf(grown(s0));
      const [a, b] = homes.filter((h) => !h.hall);
      const hall = homes.find((h) => h.hall)!;
      const s: State = {
        ...s0,
        buildings: [
          ...s0.buildings,
          { type: 'hut', x: a!.x, y: a!.y } as Placed,
          { type: 'hut', x: hall.x, y: hall.y } as Placed,
        ],
        plans: [...s0.plans, { type: 'hut', x: b!.x, y: b!.y, delivered: {} }],
      };
      // Saved as a version 10 save was, before the town existed.
      const old = JSON.parse(JSON.stringify(toSave(s, 0))) as Record<string, unknown>;
      old.version = 10;
      delete old.neighbour;
      delete old.reached;
      const back = grown(fromSave(old).state);
      const taken = [
        ...back.buildings.flatMap((o) => cellsOf(seed, o)),
        ...back.plans.map((p) => [p.x, p.y]),
      ].map(([x, y]) => `${x},${y}`);
      const now = homesOf(back);
      expect(back.buildings.some((o) => o.x === a!.x && o.y === a!.y)).toBe(true);
      expect(now.filter((h) => taken.includes(`${h.x},${h.y}`))).toEqual([]);
      // Still its full count of homes, on other open cells.
      expect(now.filter((h) => !h.hall).length).toBe(homes.filter((h) => !h.hall).length);
    }
  });

  it('has walls: the explorer walks out of a home but not into one', () => {
    const s0 = grown(rich(1));
    const home = homesOf(s0).find((h) => !h.hall)!;
    const at = { x: home.x + 1.5, y: home.y, facing: 0 };
    const s: State = { ...s0, me: at, reveals: [...s0.reveals, [home.x, home.y, 6]] };
    const r = apply(s, { type: 'walk', dx: -1, dy: 0, seconds: 3 });
    expect(r.ok && Math.abs(r.state.me.x - home.x)).toBeGreaterThanOrEqual(NEIGHBOUR.walls.home);
    const inside = { ...s, me: { x: home.x + 0.05, y: home.y, facing: 0 } };
    const out = apply(inside, { type: 'walk', dx: 1, dy: 0, seconds: 1 });
    expect(out.ok && out.state.me.x).toBeGreaterThan(home.x + 0.3);
  });

  it('stands its people by their doors, as far as balance.ts says', () => {
    const s = grown(rich(1));
    const at = townAt(s);
    const homes = homesOf(s).filter((h) => !h.hall);
    townsfolk(s).forEach((p, i) => {
      const h = homes[i % homes.length]!;
      const d = Math.hypot(p.x - NEIGHBOUR.aside - h.x, p.y - h.y);
      expect(d).toBeCloseTo(NEIGHBOUR.door, 6);
      expect(Math.hypot(p.x - at.x, p.y - at.y)).toBeLessThan(Math.hypot(h.x - at.x, h.y - at.y));
    });
  });
});

describe('the van among many roads', () => {
  it('works out its button quickly over 300 road cells', () => {
    const s0 = rich(1);
    const roads = Array.from({ length: 300 }, (_, i) => ({
      type: 'road',
      x: i % 2 ? Math.ceil(i / 2) : -Math.ceil(i / 2),
      y: 0,
    })) as Placed[];
    const y = DELIVERY.far + 5;
    const s: State = {
      ...s0,
      buildings: [...s0.buildings, ...roads],
      plans: [0, 1, 2].map((x) => ({ type: 'hut' as const, x, y, delivered: {} })),
      pack: [...s0.pack, 'van'],
      vehicles: { van: { x: 0, y } },
      riding: 'van',
      me: { ...s0.me, x: 0, y },
      cargo: { stone: 1 },
    };
    haulVerb(s);
    const t = performance.now();
    for (let i = 0; i < 10; i++) haulVerb({ ...s, time: s.time + i });
    expect((performance.now() - t) / 10).toBeLessThan(2);
  });
});
