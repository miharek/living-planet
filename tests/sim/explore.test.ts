import { DAY_SECONDS } from '../../src/balance';
import { describe, expect, it } from 'vitest';
import { apply } from '../../src/sim/actions';
import { awayReport, explorations, exploreCost } from '../../src/sim/explore';
import { advance, caps } from '../../src/sim/economy';
import { noResources, newWorld, type State } from '../../src/sim/state';
import { nights } from '../../src/sim/time';
import { disc, frontier, key, revealed } from '../../src/sim/world';
import { must, openSeed, place, rich, spot } from './helpers';

describe('explore', () => {
  it('costs 4 supplies plus 2 for every 4 tiles from the start (SPEC section 14)', () => {
    expect(exploreCost(3, 2)).toBe(4);
    expect(exploreCost(4, 0)).toBe(6);
    expect(exploreCost(0, -8)).toBe(8);
    expect(exploreCost(9, 9)).toBe(10);
  });

  it('sends a scout who reveals radius 2 around the place, for supplies', () => {
    const state = newWorld(openSeed());
    const sent = must(state, { type: 'explore', x: 4, y: 0 });
    expect(sent.resources.supplies).toBe(state.resources.supplies - 6);
    // Four cells there and four back, a cell a second.
    const after = advance(sent, 8);
    expect(after.reveals.at(-1)).toEqual([4, 0, 2]);
    expect(after.trips).toEqual([]);
    const land = revealed(after);
    for (const [x, y] of disc(4, 0, 2)) expect(land.has(key(x, y))).toBe(true);
    expect(explorations(after)).toBe(1);
    expect(frontier(after).some(([x, y]) => x === 7 && y === 0)).toBe(true);
  });

  it('says why it cannot explore', () => {
    const state = newWorld(1);
    expect(apply(state, { type: 'explore', x: 0, y: 0 })).toEqual({
      ok: false,
      reason: 'Already explored',
    });
    expect(apply(state, { type: 'explore', x: 9, y: 0 })).toEqual({
      ok: false,
      reason: 'Send scouts next to land you know',
    });
    // Short of supplies the trip waits in the queue, like a plan (REWORK R3).
    const poor: State = { ...state, resources: { ...state.resources, supplies: 5 } };
    const waiting = must(poor, { type: 'explore', x: 4, y: 0 });
    expect(waiting.trips).toEqual([{ x: 4, y: 0, home: [0, 0] }]);
    expect(waiting.resources.supplies).toBe(5);
    expect(apply(waiting, { type: 'explore', x: 4, y: 0 })).toEqual({
      ok: false,
      reason: 'A scout is already going there',
    });
  });
});

describe('nights', () => {
  it('counts a night once its dawn has come', () => {
    const state = newWorld(1);
    const hour = 480 / 24;
    expect(nights(state)).toBe(0);
    expect(nights(advance(state, hour * 20))).toBe(0); // 04:00 on day 2
    expect(nights(advance(state, hour * 21))).toBe(1); // 05:00 on day 2
    expect(nights(advance(state, hour * 21 + 480 * 2))).toBe(3);
  });
});

describe('away report', () => {
  it('says how long, what was made and how many nights passed', () => {
    const built = place(place(rich(), 'hut'), 'woodcutter');
    // 150 below the wood cap, which the woodcutter's own storage raises (Review 14).
    const state: State = {
      ...built,
      resources: { ...noResources(), wood: caps(built).wood - 150, stone: 0, food: 0, supplies: 0 },
      insights: [],
    };
    const later = advance(state, 3600);
    expect(awayReport(state, later)).toEqual({
      seconds: 3600,
      winters: 0,
      fed: false,
      burned: 0,
      cold: false,
      gained: { wood: 150, stone: 0, food: 0, supplies: 0, bricks: 0, ore: 0, metal: 0, tin: 0 },
      nights: 7,
      // The first night brings lanterns, the sixth preserving.
      learned: ['lanterns', 'preserving'],
      // No food at all: two people went hungry from the start, at half speed.
      eaten: 0,
      hungry: true,
      season: 'autumn',
      // Wood reached its cap, 150 away, so the store stopped it: at 4 a minute, after 37.5 min.
      full: ['wood'],
      filledAfter: 2250,
      idle: [],
      finished: [],
      discovered: [],
      complaints: [],
      machined: {},
      smelted: 0,
      mined: [],
    });
  });

  it('names the plans that were finished, in the order they were', () => {
    let s = place(place(rich(), 'hut'), 'woodcutter');
    s = { ...s, resources: { ...noResources(), wood: 0, stone: 20, food: 500, supplies: 0 } };
    const free = (w: State) =>
      spot(
        w,
        (x, y, t) =>
          t === 'grass' && ![...w.buildings, ...w.plans].some((b) => b.x === x && b.y === y),
      );
    s = must(s, { type: 'build', building: 'lantern', ...free(s) });
    s = must(s, { type: 'build', building: 'hut', ...free(s) });
    expect(awayReport(s, advance(s, 600)).finished).toEqual(['lantern', 'hut']);
  });

  it('says a store was full from the start, and nothing when none filled', () => {
    const s = place(place(rich(1, 100), 'hut'), 'woodcutter');
    const full = { ...s, resources: { ...s.resources, wood: caps(s).wood } };
    expect(awayReport(full, advance(full, 600)).filledAfter).toBe(0);
    const empty = { ...s, resources: { ...s.resources, wood: 0 } };
    expect(awayReport(empty, advance(empty, 60)).filledAfter).toBeNull();
  });

  it('names the buildings that stood idle for want of a helper', () => {
    const state = place(place(place(rich(), 'hut'), 'woodcutter'), 'woodcutter');
    const crowded = place(state, 'camp');
    expect(awayReport(crowded, advance(crowded, 600)).idle).toEqual(['camp']);
    expect(awayReport(state, advance(state, 600)).idle).toEqual([]);
  });

  it('counts the winters that came while the player was away', () => {
    const s = place(rich(), 'hut');
    const year = 12 * DAY_SECONDS;
    expect(awayReport(s, advance(s, 60)).winters).toBe(0);
    expect(awayReport(s, advance(s, year)).winters).toBe(1);
    expect(awayReport(s, advance(s, 2 * year + 60)).winters).toBe(2);
  });

  it('says how much people ate', () => {
    const built = place(place(rich(), 'hut'), 'woodcutter');
    const state: State = { ...built, resources: { ...built.resources, food: 100 } };
    const report = awayReport(state, advance(state, 600));
    // One of the hut's two people works and eats 0.75 a minute; the other finds their own.
    expect(report.eaten).toBeCloseTo(7.5);
    expect(report.hungry).toBe(false);
    expect(report.season).toBeNull();
  });
});
