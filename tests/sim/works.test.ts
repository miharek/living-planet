import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, PACES } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { canBuild, level, raiseCost } from '../../src/sim/buildings';
import { advance } from '../../src/sim/economy';
import { craftSpot } from '../../src/sim/recipes';
import type { State } from '../../src/sim/state';
import { paceOf } from '../../src/sim/works';
import { disc } from '../../src/sim/world';
import { must, place, rich } from './helpers';

/** A free cell for a hut whose helper has this pace. */
function hutSpot(s: State, pace: string) {
  const at = disc(0, 0, 20).find(
    ([x, y]) => paceOf(s.seed, { x, y }) === pace && canBuild(s, 'hut', x, y) === null,
  )!;
  return { x: at[0], y: at[1] };
}

/** A rich town with an eager and a slow helper's hut, a woodcutter, and the cottage made. */
function town(): State {
  let s = rich(1, 400);
  s = must(s, { type: 'build', building: 'hut', ...hutSpot(s, 'eager') });
  s = must(s, { type: 'build', building: 'hut', ...hutSpot(s, 'slow') });
  s = place(s, 'woodcutter');
  s = place(s, 'woodcutter');
  s = must(s, { type: 'craft', recipe: 'workbench', ...craftSpot(s, 'workbench')! });
  return { ...s, pack: [...s.pack, 'lintel'] };
}

const hut = (s: State, pace: string) =>
  s.buildings.find((b) => b.type === 'hut' && paceOf(s.seed, b) === pace)!;

describe('helpers improve their own buildings (P2)', () => {
  it('fill only after the player plans, each helper at their own pace', () => {
    let s = town();
    // The player is saving wood for a plan: the stores hold none.
    s = { ...s, resources: { ...s.resources, wood: 0 } };
    s = must(s, { type: 'build', building: 'hut', ...hutSpot(s, 'steady') });
    expect(s.plans).toHaveLength(1);
    s = must(s, { type: 'craft', recipe: 'cottage' });
    expect(s.made.cottage).toBe(s.time);
    // The eager helper starts at once; the slow one not yet.
    expect(s.works.map((w) => paceOf(s.seed, w))).toEqual(['eager']);
    const done: Record<string, number> = {};
    let planDone = Infinity;
    for (let t = 0; t < 8 * DAY_SECONDS && Object.keys(done).length < 2; t += 10) {
      s = advance(s, 10);
      if (s.plans.length) {
        // While the player's plan waits for wood, no helper's work holds any.
        for (const w of s.works) expect(w.delivered.wood ?? 0).toBe(0);
      } else planDone = Math.min(planDone, s.time);
      for (const pace of ['eager', 'slow']) if (level(hut(s, pace)) === 2) done[pace] ??= s.time;
    }
    expect(planDone).toBeLessThan(done.eager!);
    expect(done.slow! - done.eager!).toBeGreaterThan((PACES.slow - PACES.eager - 1) * DAY_SECONDS);
    // Each paid what raising costs, and the town's buildings are all still standing.
    expect(s.buildings.filter((b) => b.type === 'hut')).toHaveLength(3);
    expect(s.works).toEqual([]);
  });

  it('cost what raising does, and are made once', () => {
    const s = town();
    const after = must(s, { type: 'craft', recipe: 'cottage' });
    expect(level(hut(after, 'eager'))).toBe(2);
    expect(s.resources.wood - after.resources.wood).toBe(raiseCost(hut(s, 'eager')).wood);
    expect(after.pack).not.toContain('lintel');
    const again = { ...after, pack: ['lintel'] };
    expect(apply(again, { type: 'craft', recipe: 'cottage' })).toEqual({
      ok: false,
      reason: 'Your helpers know it already',
    });
  });

  it('leave a building as it is when told, giving back what the work held', () => {
    let s = town();
    s = { ...s, resources: { ...s.resources, wood: 10 } };
    s = must(s, { type: 'craft', recipe: 'cottage' });
    const w = s.works[0]!;
    expect(w.delivered.wood).toBe(10);
    s = must(s, { type: 'cancel', x: w.x, y: w.y });
    expect(s.works).toEqual([]);
    expect(s.resources.wood).toBe(10);
    s = advance(s, 6 * DAY_SECONDS);
    const left = s.buildings.find((b) => b.x === w.x && b.y === w.y)!;
    expect(left).toMatchObject({ asIs: true });
    expect(level(left)).toBe(1);
  });

  it('drop a work whose building the player raised or removed, giving back what it held', () => {
    let s = town();
    s = { ...s, resources: { ...s.resources, wood: 10 } };
    s = must(s, { type: 'craft', recipe: 'cottage' });
    const w = s.works[0]!;
    s = { ...s, resources: { ...s.resources, wood: 100 } };
    s = must(s, { type: 'remove', x: w.x, y: w.y });
    expect(s.works).toEqual([]);
    expect(s.resources.wood).toBeGreaterThanOrEqual(110);
  });
});
