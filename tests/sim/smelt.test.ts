import { describe, expect, it } from 'vitest';
import { SMELT } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { melt } from '../../src/sim/smelt';
import { newWorld, type State } from '../../src/sim/state';
import { must } from './helpers';

const base = newWorld(1);
const far: State = {
  ...base,
  me: { x: 30, y: 0, facing: 0 },
  buildings: [{ type: 'furnace', x: 31, y: 0 }],
  bag: { ore: 4, wood: 5 },
};

describe('smelting by hand', () => {
  it('turns what is carried into metal beside a furnace, far from any store', () => {
    const s = must(far, { type: 'smelt' });
    expect(s.bag).toEqual({
      ore: 4 - SMELT.uses.ore,
      wood: 5 - SMELT.uses.wood,
      metal: SMELT.makes.metal,
    });
    expect(s.resources).toEqual(far.resources);
    expect(s.produced.metal).toBe(SMELT.makes.metal);
  });

  it('needs a furnace close by, and ore and wood', () => {
    expect(apply({ ...far, buildings: [] }, { type: 'smelt' })).toMatchObject({ ok: false });
    expect(apply({ ...far, bag: { ore: 1, wood: 5 } }, { type: 'smelt' })).toEqual({
      ok: false,
      reason: `${SMELT.uses.ore - 1} more ore for a melt`,
    });
  });

  it('melts only in the gold: cold or too hot, nothing is lost and nothing is gained', () => {
    const [low, high] = SMELT.gold;
    expect(melt(low - 0.05, 0.4, 0.1)).toMatchObject({ done: 0.4, right: false });
    expect(melt(high + 0.05, 0.4, 0.1)).toMatchObject({ done: 0.4, right: false });
    expect(melt((low + high) / 2, 0.4, 0.1).done).toBeGreaterThan(0.4);
    expect(melt(0.01, 0, 1).heat).toBe(0);
  });

  it('is done in well under half a minute by someone who pumps whenever it falls low', () => {
    let [heat, done, t] = [0, 0, 0];
    for (; done < 1 && t < 60; t += 0.05) {
      if (heat < SMELT.gold[0] + 0.03) heat = Math.min(1, heat + SMELT.pump);
      ({ heat, done } = melt(heat, done, 0.05));
    }
    expect(t).toBeLessThan(15);
    // Pumping without looking boils over: it takes the eye, not only the thumb.
    [heat, done] = [0, 0];
    for (t = 0; t < 15; t += 0.05) {
      if (Math.round(t * 20) % 4 === 0) heat = Math.min(1, heat + SMELT.pump);
      ({ heat, done } = melt(heat, done, 0.05));
    }
    expect(done).toBeLessThan(1);
  });
});
