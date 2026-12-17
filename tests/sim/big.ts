import { BUILDINGS, widen } from '../../src/sim/buildings';
import { veinAt } from '../../src/sim/machines';
import type { Placed, State } from '../../src/sim/state';
import { revealedTiles } from '../../src/sim/world';
import { rich } from './helpers';

/** A large world for the performance bar (SPEC section 20): about 2,000 tiles, 100 buildings. */
export function bigWorld(seed = 1): State {
  const base = rich(seed, 500);
  const s: State = {
    ...base,
    reveals: [[0, 0, 25]],
    resources: { ...base.resources, ore: 500, metal: 500 },
  };
  const kinds = { grass: 'hut', forest: 'woodcutter', sand: 'camp', rock: 'quarry' } as const;
  const buildings: Placed[] = [];
  for (const t of revealedTiles(s)) {
    // Machines too (step 4): drills on veins, some furnaces and belts.
    const type =
      t.terrain === 'rock' && veinAt(s, t.x, t.y)
        ? 'drill'
        : t.terrain === 'sand' && t.y % 2 === 0
          ? 'furnace'
          : t.terrain === 'grass' && t.x % 5 === 0
            ? 'belt'
            : kinds[t.terrain as keyof typeof kinds];
    if (type && BUILDINGS[type] && buildings.length < 100 && (t.x + t.y) % 3 === 0)
      buildings.push({ type, x: t.x, y: t.y });
  }
  // Homes of every kind: the two huts nearest home become a stone and a brick house, two cells
  // each (step 5, rooms).
  const near = buildings
    .filter((b) => b.type === 'hut')
    .sort((a, b) => Math.hypot(a.x, a.y) - Math.hypot(b.x, b.y));
  const homes = ['stone-house', 'brick-house'] as const;
  const mixed = buildings.map((b): Placed => {
    const n = near.indexOf(b);
    return n >= 0 && n < homes.length ? { ...b, type: homes[n]! } : b;
  });
  let world: State = { ...s, buildings: mixed };
  for (let i = 0; i < mixed.length; i++) world = widen(world, i);
  return world;
}
