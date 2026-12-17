import { describe, expect, it } from 'vitest';
import { AGE_NAMES, ageBoost, ageOf, lean } from '../../src/sim/lean';
import { DAY_SECONDS, FUEL_PER_MINUTE } from '../../src/balance';
import { fuel, rates, seasonFactor, upkeep } from '../../src/sim/economy';
import { ageText } from '../../src/ui/text';
import type { Placed, State } from '../../src/sim/state';
import { rich } from './helpers';

const world = (types: Placed['type'][], age = 'first'): State => ({
  ...rich(),
  age,
  buildings: types.map((type, i) => ({ type, x: i, y: 50 })),
});

describe('lean and age (SPEC section 16)', () => {
  // Restated in Review 15: homes no longer count, so the age follows the producers chosen,
  // not where houses happened to fit.
  it('scores water, growth and stone, and homes not at all', () => {
    expect(
      lean(
        world([
          'dock',
          'stilt-house',
          'farm',
          'woodcutter',
          'quarry',
          'sawmill',
          'stone-house',
          'hut',
        ]),
      ),
    ).toEqual({ water: 1, growth: 1.5, stone: 3 });
    expect(lean(world(Array<'stilt-house'>(10).fill('stilt-house')))).toEqual({
      water: 0,
      growth: 0,
      stone: 0,
    });
  });

  it('names the age after the highest score, once it reaches 3', () => {
    expect(ageOf(world([]))).toBe('first');
    expect(ageOf(world(['hut', 'lantern', 'storehouse']))).toBe('first');
    expect(ageOf(world(['dock']))).toBe('first');
    expect(ageOf(world(['dock', 'dock']))).toBe('first');
    expect(ageOf(world(['dock', 'dock', 'dock']))).toBe('water');
    expect(ageOf(world(['farm', 'farm', 'farm', 'dock', 'woodcutter']))).toBe('growth');
    expect(ageOf(world(['quarry', 'farm', 'sawmill']))).toBe('stone');
  });

  // A lead of 3, not 1, since the age now gives a bonus: changing it is a commitment.
  it('keeps the age until another lean leads it by at least 3', () => {
    const docks = ['dock', 'dock', 'dock'] as const;
    const farms = (n: number) => Array<'farm'>(n).fill('farm');
    expect(ageOf(world([...docks, ...farms(3)], 'water'))).toBe('water');
    expect(ageOf(world([...docks, ...farms(5)], 'water'))).toBe('water');
    expect(ageOf(world([...docks, ...farms(5), 'woodcutter'], 'water'))).toBe('water');
    expect(ageOf(world([...docks, ...farms(6)], 'water'))).toBe('growth');
    // A tie at the start keeps the first days.
    expect(ageOf(world(['dock', 'dock', 'dock', 'farm', 'farm', 'farm'], 'first'))).toBe('first');
  });

  // Restated in Review 15: 30%, not 20%, so leaning one way is worth planning for.
  it('gives the buildings of its lean 30% more, and nothing to the others', () => {
    const made = (types: Placed['type'][], age: string) => rates(world(['hut', ...types], age));
    expect(made(['dock'], 'water').food / made(['dock'], 'first').food).toBeCloseTo(1.3);
    expect(made(['farm'], 'water').food / made(['farm'], 'first').food).toBeCloseTo(1);
    expect(made(['quarry'], 'stone').stone / made(['quarry'], 'first').stone).toBeCloseTo(1.3);
    expect(made(['woodcutter'], 'growth').wood / made(['woodcutter'], 'first').wood).toBeCloseTo(
      1.3,
    );
    expect(ageBoost(world([], 'first'), 'dock')).toBe(1);
    expect(ageBoost(world([], 'water'), 'hut')).toBe(1);
  });

  it('says what the age gives, naming only buildings already discovered', () => {
    expect(ageText(world([], 'first'))).toBe('');
    // Smokehouses and harbours not yet known are not named; the one lighthouse never is.
    const fresh = { ...world(['dock', 'dock', 'dock'], 'water'), insights: [] };
    expect(ageText(fresh)).toBe('Fishing docks make 30% more. In winter the catch does not slow.');
    expect(ageText(world([], 'water'))).toBe(
      'Fishing docks, smokehouses and harbours make 30% more. In winter the catch does not slow.',
    );
    expect(ageText(world([], 'stone'))).toBe(
      "Quarries, sawmills and mason's yards make 30% more. In winter stone homes need half the firewood.",
    );
    expect(ageText(world([], 'growth'))).toBe(
      'Farms, woodcutters and orchards make 30% more. In winter farms make half, not a quarter.',
    );
  });

  it('returns to the first days when nothing that leans is left', () => {
    expect(ageOf(world(['hut'], 'water'))).toBe('first');
  });

  it('has a name for every age', () => {
    expect(AGE_NAMES).toEqual({
      first: 'the First Days',
      water: 'the Age of Reeds',
      growth: 'the Age of Orchards',
      stone: 'the Age of Chisels',
    });
  });
});

// Review 15: each age has its own way through winter, so the age is a plan, not a label.
describe('the age in winter', () => {
  const winter = (s: State): State => ({ ...s, time: ((24 * 9 - 8) / 24) * DAY_SECONDS });
  it('keeps the catch in the Age of Reeds and half the harvest in the Age of Orchards', () => {
    expect(seasonFactor(winter(world([], 'first')), 'dock')).toBe(0.5);
    expect(seasonFactor(winter(world([], 'water')), 'dock')).toBe(1);
    expect(seasonFactor(winter(world([], 'water')), 'harbour')).toBe(1);
    expect(seasonFactor(winter(world([], 'water')), 'farm')).toBe(0.25);
    expect(seasonFactor(winter(world([], 'growth')), 'farm')).toBe(0.5);
    expect(seasonFactor(winter(world([], 'growth')), 'dock')).toBe(0.5);
    expect(seasonFactor(world([], 'growth'), 'farm')).toBe(1);
  });

  // Restated in Review 16: Chisels had the best bonus and the easiest winter. Its people now
  // eat as much as anyone, and its stone homes hold heat: half the firewood instead.
  it('burns half the firewood in the Age of Chisels, and everyone eats the same', () => {
    const homes = (age: string) => winter(world(['hut', 'hut'], age));
    for (const age of ['first', 'water', 'growth', 'stone'])
      expect(upkeep(homes(age)), age).toBeCloseTo(4 * 0.75 * 3);
    expect(fuel(homes('first'))).toBe(4 * FUEL_PER_MINUTE);
    expect(fuel(homes('water'))).toBe(4 * FUEL_PER_MINUTE);
    expect(fuel(homes('stone'))).toBe(4 * FUEL_PER_MINUTE * 0.5);
    expect(fuel(world(['hut', 'hut'], 'stone'))).toBe(0);
  });
});
