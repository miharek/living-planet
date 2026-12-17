import { BUILDINGS } from '../../src/sim/buildings';
import type { Placed, State } from '../../src/sim/state';
import { revealedTiles } from '../../src/sim/world';
import { rich } from './helpers';

/** A large world for the performance bar (SPEC section 20): about 2,000 tiles, 100 buildings. */
export function bigWorld(seed = 1): State {
  const base = rich(seed, 500);
  const s: State = { ...base, reveals: [[0, 0, 25]] };
  const kinds = { grass: 'hut', forest: 'woodcutter', sand: 'camp', rock: 'quarry' } as const;
  const buildings: Placed[] = [];
  for (const t of revealedTiles(s)) {
    const type = kinds[t.terrain as keyof typeof kinds];
    if (type && BUILDINGS[type] && buildings.length < 100 && (t.x + t.y) % 3 === 0)
      buildings.push({ type, x: t.x, y: t.y });
  }
  return { ...s, buildings };
}
