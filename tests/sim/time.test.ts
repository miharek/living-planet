import { describe, expect, it } from 'vitest';
import { hash2 } from '../../src/sim/hash';
import { phaseAt } from '../../src/sim/time';

describe('phaseAt', () => {
  it.each([
    [0, 'night'],
    [4.99, 'night'],
    [5, 'dawn'],
    [7.49, 'dawn'],
    [7.5, 'morning'],
    [10.99, 'morning'],
    [11, 'midday'],
    [14, 'afternoon'],
    [17, 'golden hour'],
    [19, 'dusk'],
    [20.49, 'dusk'],
    [20.5, 'night'],
    [23.99, 'night'],
  ])('hour %f is %s', (hour, phase) => {
    expect(phaseAt(hour)).toBe(phase);
  });

  it('wraps past midnight', () => {
    expect(phaseAt(24 + 12)).toBe('midday');
    expect(phaseAt(-1)).toBe('night');
  });
});

describe('hash2', () => {
  it('is deterministic and in [0, 1)', () => {
    for (let x = -50; x < 50; x++) {
      const v = hash2(7, x, x * 3);
      expect(v).toBe(hash2(7, x, x * 3));
      expect(v).toBeGreaterThanOrEqual(0);
      expect(v).toBeLessThan(1);
    }
  });

  it('changes with seed and coordinates', () => {
    expect(hash2(1, 0, 0)).not.toBe(hash2(2, 0, 0));
    expect(hash2(1, 1, 0)).not.toBe(hash2(1, 0, 1));
  });
});
