import { describe, expect, it } from 'vitest';
import { AWAY_SECONDS, PLAY_GAP_SECONDS } from '../../src/balance';
import { resume } from '../../src/sim/away';
import { place, rich } from './helpers';

describe('the world while the player is away', () => {
  const town = place(place(rich(), 'hut'), 'woodcutter');
  it('stands still: no resources, no time, no hunger, however long', () => {
    for (const gap of [PLAY_GAP_SECONDS + 1, AWAY_SECONDS, 8 * 3600, 30 * 86400]) {
      const back = resume(town, gap);
      expect(back.time).toBe(town.time);
      expect(back.resources).toEqual(town.resources);
      expect(back.produced).toEqual(town.produced);
    }
  });
  it('gives a rested explorer and a fresh day of grace after a real absence', () => {
    const tired = { ...town, time: 5000, homeSince: 0, body: { warmth: 0.2, fullness: 0.1 } };
    const back = resume(tired, 3600);
    expect(back.body).toEqual({ warmth: 1, fullness: 1 });
    expect(back.homeSince).toBe(5000);
  });
  it('moves on while it is played, and never back', () => {
    expect(resume(town, 0.5).time).toBeCloseTo(town.time + 0.5);
    expect(resume(town, 0.5).resources.wood).toBeGreaterThan(town.resources.wood);
    expect(resume(town, -9).time).toBe(town.time);
  });
});
