import { BUILDINGS } from '../../src/sim/buildings';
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
  return { ...s, buildings };
}
