import { describe, expect, it } from 'vitest';
import { BUILDING_NUMBERS } from '../../src/balance';
import { BUILDINGS, type BuildingId } from '../../src/sim/buildings';
import { advance, helpers } from '../../src/sim/economy';
import { discover, learnedWhen, unlocked } from '../../src/sim/insights';
import { known, newWorld, type State } from '../../src/sim/state';
import { place, rich } from './helpers';

// docs/LOOP.md, cycle 1 (Evolve): clay and a kiln, bricks, and brick houses.
const row = (type: BuildingId, n: number) =>
  Array.from({ length: n }, (_, i) => ({ type, x: 40 + i, y: 40 }));

describe('bricks', () => {
  it('are learned at the shore, from a mason, or by study', () => {
    const s = newWorld(1);
    expect(unlocked(s, 'kiln')).toBe(false);
    expect(unlocked(discover({ ...s, buildings: row('dock', 2) }), 'kiln')).toBe(false);
    // A water world finds clay where it fishes; a stone world in its masons' fires.
    expect(unlocked(discover({ ...s, buildings: row('dock', 3) }), 'kiln')).toBe(true);
    expect(unlocked(discover({ ...s, buildings: row('mason', 1) }), 'kiln')).toBe(true);
    expect(unlocked({ ...s, insights: ['pottery'] }, 'kiln')).toBe(true);
    for (const way of [['clay'], ['kilns'], ['pottery']])
      expect(unlocked({ ...s, insights: way }, 'brick-house'), way[0]).toBe(true);
    expect(learnedWhen(s, 'kiln')).toBe(
      'Learned when 3 fishing docks stand. 0 so far. Or study pottery at a school.',
    );
  });

  it('come from a kiln beside water, and a brick house is home for five', () => {
    // No bricks in store, so none of what it fires is lost to a full store.
    const built = place(place(rich(), 'hut'), 'kiln');
    const s: State = { ...built, resources: { ...built.resources, bricks: 0 } };
    expect(BUILDINGS.kiln.needsNearby).toBe('water');
    expect(advance(s, 60).produced.bricks).toBeCloseTo(BUILDING_NUMBERS.kiln.produces.bricks, 6);
    const home = place(rich(), 'brick-house');
    expect(helpers(home).total).toBe(5);
  });

  it('join the bar only once there are some or something makes them', () => {
    const s = newWorld(1);
    expect(known(s, 'wood')).toBe(true);
    expect(known(s, 'bricks')).toBe(false);
    expect(known({ ...s, resources: { ...s.resources, bricks: 3 } }, 'bricks')).toBe(true);
    expect(known({ ...s, buildings: row('kiln', 1) }, 'bricks')).toBe(true);
  });

  it('come to an old world that already qualifies, as soon as it loads', () => {
    const old: State = { ...newWorld(1), buildings: row('dock', 3) };
    expect(old.insights).not.toContain('clay');
    expect(advance(old, 1).insights).toContain('clay');
  });
});
