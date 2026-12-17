import { expect, it } from 'vitest';
import { INSIGHTS } from '../../src/sim/insights';
import { PROJECTS } from '../../src/sim/research';
import { play } from './bot';

/** The six insights of 0.1; the rest came later and take longer by design. */
const FIRST = ['stilts', 'saw-blades', 'masonry', 'irrigation', 'lanterns', 'map-making'];

// SPEC section 21: the balance bot finds the first six insights within 60 minutes of active
// play, all of them within 120, and is never stuck. It guards against soft locks. Insights
// that wait on a far find are destinations beyond that arc; a test in insights.test.ts
// proves each can fire.
const FAR = INSIGHTS.filter((i) => 'searched' in i.when).map((i) => i.id);
// Review 15: these are for the third hour, after the 120-minute arc (tested below).
const LATE = ['stonecutters', 'grafting'];
// Studies are a longer arc of their own (docs/EVOLVE.md, E2), tested with the third hour.
const STUDIES = PROJECTS.map((p) => p.id);
it.each([1, 2, 3, 4, 5, 6, 7, 8])(
  'the balance bot finds every insight in time and is never stuck, seed %i',
  (seed) => {
    const { found, stuckAt, state } = play(seed, 120);
    expect(stuckAt).toBeNull();
    expect(
      Object.keys(found)
        .filter((id) => !FAR.includes(id) && !LATE.includes(id) && !STUDIES.includes(id))
        .sort(),
    ).toEqual(
      INSIGHTS.map((i) => i.id)
        .filter((id) => !FAR.includes(id) && !LATE.includes(id) && !STUDIES.includes(id))
        .sort(),
    );
    for (const [id, seconds] of Object.entries(found))
      expect(seconds, id).toBeLessThanOrEqual(FIRST.includes(id) ? 3600 : 7200);
    expect(state.buildings.length).toBeGreaterThanOrEqual(21);
    // The landmarks give the second hour's surplus somewhere to go.
    for (const id of ['lighthouse', 'long-hall', 'tower'])
      expect(
        state.buildings.some((b) => b.type === id),
        id,
      ).toBe(true);
  },
  60_000,
);

it.each([1, 4, 8])(
  'the third hour brings something new, seed %i',
  (seed) => {
    const { found } = play(seed, 240);
    for (const id of LATE) {
      expect(found[id], id).toBeGreaterThan(95 * 60);
      expect(found[id], id).toBeLessThanOrEqual(240 * 60);
    }
    // A first study within the first half hour, and every study within four hours.
    expect(Math.min(...STUDIES.map((id) => found[id] ?? Infinity))).toBeLessThanOrEqual(30 * 60);
    for (const id of STUDIES) expect(found[id], id).toBeLessThanOrEqual(240 * 60);
  },
  120_000,
);
