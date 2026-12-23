import { describe, expect, it } from 'vitest';
import { apply } from '../../src/sim/actions';
import { explorations, exploreCost } from '../../src/sim/explore';
import { advance } from '../../src/sim/economy';
import { newWorld, type State } from '../../src/sim/state';
import { nights } from '../../src/sim/time';
import { disc, frontier, key, revealed } from '../../src/sim/world';
import { must, openSeed } from './helpers';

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
