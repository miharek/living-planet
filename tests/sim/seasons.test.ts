import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, FUEL_PER_MINUTE, START_HOUR } from '../../src/balance';
import { seasonNews } from '../../src/ui/text';
import {
  advance,
  effectiveRates,
  fuel,
  hunger,
  rates,
  upkeep,
  warmth,
  wellFed,
} from '../../src/sim/economy';
import type { State } from '../../src/sim/state';
import { season } from '../../src/sim/time';
import { fromSave, toSave } from '../../src/save/format';
import { place, rich } from './helpers';
import { noResources } from '../../src/sim/state';

/** Seconds from the start of a world to midnight before `day` (day 1 is the first). */
const dayStarts = (day: number) => ((24 * (day - 1) - START_HOUR) / 24) * DAY_SECONDS;

/** The same world at the start of `day`, with `food` in store. */
function on(state: State, day: number, food = state.resources.food): State {
  return { ...state, time: Math.max(0, dayStarts(day)), resources: { ...state.resources, food } };
}

describe('seasons', () => {
  it('turn every three days, from spring on day 1 to winter on days 10 to 12', () => {
    const s = rich();
    expect(season(s)).toBe('spring');
    expect(season(on(s, 3))).toBe('spring');
    expect(season(on(s, 4))).toBe('summer');
    expect(season(on(s, 7))).toBe('autumn');
    expect(season(on(s, 10))).toBe('winter');
    expect(season(on(s, 13))).toBe('spring');
    expect(season({ time: dayStarts(4) - 1 })).toBe('spring');
  });

  it('slow farms and docks in winter and help farms in summer', () => {
    const farm = place(place(rich(), 'hut'), 'farm');
    const dock = place(place(rich(), 'hut'), 'dock');
    expect(rates(on(farm, 1)).food).toBe(5);
    expect(rates(on(farm, 4)).food).toBe(6.25);
    expect(rates(on(farm, 10)).food).toBe(1.25);
    expect(rates(on(dock, 10)).food).toBe(3);
    expect(rates(on(dock, 4)).food).toBe(6);
  });

  it('halve the harbour in winter and leave the smokehouse alone', () => {
    const smoke = place(place(rich(), 'hut'), 'smokehouse');
    expect(rates(on(smoke, 10)).food).toBe(4);
    const harbour = place(place(place(rich(), 'hut'), 'hut'), 'harbour');
    expect(rates(on(harbour, 10)).food).toBe(5);
    expect(rates(on(harbour, 4)).food).toBe(10);
  });
});

describe('upkeep (SPEC section 13a)', () => {
  // Two huts, four people, and one of them works as a woodcutter.
  const town = () => place(place(place(rich(), 'hut'), 'hut'), 'woodcutter');

  it('feeds each working helper three quarters of a unit a minute', () => {
    expect(upkeep(town())).toBe(0.75);
    expect(effectiveRates(town()).food).toBe(-0.75);
    expect(upkeep(rich())).toBe(0);
  });

  it('lets helpers without work find their own food, except in winter', () => {
    const homes = place(place(rich(), 'hut'), 'hut');
    expect(upkeep(homes)).toBe(0);
    for (const day of [1, 4, 7]) expect(upkeep(on(town(), day)), `day ${day}`).toBe(0.75);
  });

  // Winter takes a real share of the store, so autumn is for laying food in (Review 13).
  it('feeds everyone three times as much in winter', () => {
    expect(upkeep(on(town(), 10))).toBe(4 * 0.75 * 3);
    expect(upkeep(on(place(place(rich(), 'hut'), 'hut'), 10))).toBe(9);
  });

  it('eats the store down to zero and never below', () => {
    const s = town();
    const later = advance({ ...s, resources: { ...s.resources, food: 10 } }, 60 * 60);
    expect(later.resources.food).toBe(0);
    expect(advance(s, 60).resources.food).toBeCloseTo(s.resources.food - 0.75);
  });
});

describe('hunger', () => {
  /** Sets the store after building, so building is never short of wood. */
  const stock = (s: State, food: number): State => ({
    ...s,
    resources: { ...s.resources, food, wood: 0 },
  });
  const cutters = (food: number, ...more: Parameters<typeof place>[1][]) =>
    stock(more.reduce(place, place(place(rich(), 'hut'), 'woodcutter')), food);

  it('only comes when the store is empty and people eat more than is made', () => {
    expect(hunger(cutters(5))).toBe(1);
    expect(hunger(cutters(0))).toBe(0.5);
    const fed = cutters(0, 'hut', 'dock');
    expect(hunger(fed)).toBe(1);
  });

  it('slows other work to the share of food people get, never below half', () => {
    expect(effectiveRates(cutters(0)).wood).toBe(4);
    expect(advance(cutters(0), 60).resources.wood).toBeCloseTo(4);
    // In winter four people eat 9 a minute; a farm and two docks make 1.25 + 3 + 3 of it.
    // With firewood in store, so only hunger slows work here.
    const cut = on(cutters(0, 'hut', 'farm', 'dock', 'dock'), 10, 0);
    const farmed = { ...cut, resources: { ...cut.resources, wood: 1000 } };
    expect(hunger(farmed)).toBeCloseTo(7.25 / 9);
    // Restated in Review 16: in winter the four also burn firewood, so wood gains less.
    expect(effectiveRates(farmed).wood).toBeCloseTo(8 * (7.25 / 9) - 4 * FUEL_PER_MINUTE);
    expect(effectiveRates(farmed).food).toBe(0);
  });

  it('starts the moment the food runs out, within one step', () => {
    // The woodcutter eats 0.75 a minute: 1 food lasts 80 seconds, then 40 seconds at half speed.
    const later = advance(cutters(1), 120);
    expect(later.resources.food).toBe(0);
    expect(later.resources.wood).toBeCloseTo(8 * (80 / 60) + 4 * (40 / 60));
  });

  it('never takes anything away: buildings stay and no resource drops below zero', () => {
    const s = cutters(0);
    const later = advance(
      { ...s, resources: { ...noResources(), wood: 0, stone: 0, food: 0, supplies: 0 } },
      8 * 3600,
    );
    expect(later.buildings).toEqual(s.buildings);
    for (const n of Object.values(later.resources)) expect(n).toBeGreaterThanOrEqual(0);
  });
});

it('one large step equals many small ones across seasons and hunger', () => {
  const s = place(place(place(place(rich(), 'hut'), 'farm'), 'woodcutter'), 'hut');
  // Winter: four people eat 4.5 a minute and the farm makes 1.25, so 5 food lasts 2 minutes.
  const start = on(
    { ...s, resources: { ...noResources(), wood: 0, stone: 0, food: 5, supplies: 0 } },
    10,
  );
  const seconds = 4 * DAY_SECONDS;
  let small = start;
  for (let i = 0; i < seconds / 2; i++) small = advance(small, 2);
  const large = advance(start, seconds);
  expect(large.time).toBeCloseTo(small.time, 6);
  for (const res of ['wood', 'stone', 'food', 'supplies'] as const) {
    expect(large.resources[res], res).toBeCloseTo(small.resources[res], 6);
    expect(large.produced[res], res).toBeCloseTo(small.produced[res], 6);
  }
  // It went hungry in winter and was fed again in spring.
  const winter = advance(start, 15 * 60);
  expect(winter.resources.food).toBe(0);
  expect(hunger(winter)).toBeLessThan(1);
  expect(season(large)).toBe('spring');
  expect(large.resources.food).toBeGreaterThan(0);
});

it('keeps every count a save can hold: nothing made never counts below zero', () => {
  // Rounding in eat-less-made once left food made at -1e-17, and the save was refused.
  let s = place(place(rich(), 'hut'), 'woodcutter');
  for (let i = 0; i < 2000; i++) {
    s = advance(s, 0.37 + (i % 7) * 0.11);
    for (const res of ['wood', 'stone', 'food', 'supplies'] as const) {
      expect(s.produced[res]).toBeGreaterThanOrEqual(0);
      expect(s.resources[res]).toBeGreaterThanOrEqual(0);
    }
  }
  expect(fromSave(JSON.parse(JSON.stringify(toSave(s, 1)))).state).toEqual(s);
});

// Review 15: going hungry in winter cost too little to notice. A winter the food lasts through
// makes everyone work faster the next spring.
describe('a well-fed winter', () => {
  const cutter = place(place(rich(), 'hut'), 'woodcutter');
  const fedWith = (food: number, day: number) => on(cutter, day, food);

  it('makes everyone work 25% faster the next spring, and only then', () => {
    expect(rates(fedWith(50, 1)).wood).toBe(8);
    expect(wellFed(fedWith(50, 1))).toBe(false);
    expect(rates(fedWith(50, 13)).wood).toBe(10);
    expect(wellFed(fedWith(50, 13))).toBe(true);
    expect(rates(fedWith(50, 16)).wood).toBe(8);
  });

  it('is lost when the food ran out that winter, and can be earned again the next', () => {
    expect(rates({ ...fedWith(50, 13), hungryWinter: 0 }).wood).toBe(8);
    expect(rates({ ...fedWith(50, 25), hungryWinter: 0 }).wood).toBe(10);
  });

  it('remembers a winter the food ran out in, also within one long step', () => {
    const hungry = advance(fedWith(1, 10), 4 * DAY_SECONDS);
    expect(season(hungry)).toBe('spring');
    expect(hungry.hungryWinter).toBe(0);
    expect(wellFed(hungry)).toBe(false);
    const fed = advance(fedWith(1000, 10), 4 * DAY_SECONDS);
    expect(fed.hungryWinter).toBeUndefined();
    expect(wellFed(fed)).toBe(true);
  });

  it('does not count hunger in other seasons', () => {
    expect(advance(fedWith(0, 4), 600).hungryWinter).toBeUndefined();
  });

  it('is kept in a save, and an older save without it loads', () => {
    const s = { ...fedWith(50, 13), hungryWinter: 0 };
    expect(fromSave(toSave(s, 1)).state.hungryWinter).toBe(0);
    expect(fromSave(toSave(fedWith(50, 13), 1)).state.hungryWinter).toBeUndefined();
    for (const bad of [-1, 0.5, '0'])
      expect(() => fromSave({ ...toSave(s, 1), hungryWinter: bad }), String(bad)).toThrow();
  });
});

// Review 16: a town that skipped winter lost little, and wood piled up with no use. In winter
// everyone in a home burns firewood; when it runs out, work slows as it does without food.
describe('firewood', () => {
  const homes = (wood: number, day: number, ...more: Parameters<typeof place>[1][]) => {
    const s = more.reduce(place, place(place(rich(), 'hut'), 'hut'));
    return on({ ...s, resources: { ...s.resources, wood, stone: 0, food: 1000 } }, day);
  };

  it('is burned only in winter, by everyone living in a home', () => {
    expect(fuel(homes(100, 10))).toBe(4 * FUEL_PER_MINUTE);
    expect(fuel(homes(100, 7))).toBe(0);
    expect(effectiveRates(homes(100, 10)).wood).toBe(-4 * FUEL_PER_MINUTE);
  });

  it('slows other work when it runs out, never below half, and takes nothing', () => {
    const cold = homes(0, 10, 'quarry');
    expect(warmth(cold)).toBe(0.5);
    expect(hunger(cold)).toBe(1);
    expect(effectiveRates(cold).stone).toBe(5 * 0.5);
    expect(effectiveRates(cold).wood).toBe(0);
    const later = advance(cold, 600);
    expect(later.resources.wood).toBe(0);
    expect(later.buildings).toEqual(cold.buildings);
  });

  it('is kept going by woodcutters, which never slow for the cold', () => {
    const cut = homes(0, 10, 'woodcutter');
    // Four people burn 4 * FUEL_PER_MINUTE a minute; the woodcutter's 8 is enough.
    expect(warmth(cut)).toBe(1);
    expect(effectiveRates(cut).wood).toBe(8 - 4 * FUEL_PER_MINUTE);
  });

  it('runs out partway through a step, at the moment the store is empty', () => {
    // Four people burn 4 * FUEL_PER_MINUTE a minute: 10 wood lasts `warm` minutes of the
    // five, then the rest at half speed.
    const s = homes(10, 10, 'quarry');
    const later = advance(s, 300);
    const warm = 10 / (4 * FUEL_PER_MINUTE);
    expect(later.resources.wood).toBe(0);
    expect(later.resources.stone - s.resources.stone).toBeCloseTo(5 * warm + 2.5 * (5 - warm));
  });

  it('costs the well-fed spring when it runs out in winter', () => {
    const later = advance(homes(0, 10), 4 * DAY_SECONDS);
    expect(later.hungryWinter).toBe(0);
    expect(wellFed(later)).toBe(false);
  });

  it('one large step equals many small ones as food and wood run out', () => {
    const s = place(place(place(place(rich(), 'hut'), 'farm'), 'quarry'), 'hut');
    const start = on(
      { ...s, resources: { ...noResources(), wood: 30, stone: 0, food: 8, supplies: 0 } },
      10,
    );
    let small = start;
    for (let i = 0; i < 1200; i++) small = advance(small, 2);
    const large = advance(start, 2400);
    for (const res of ['wood', 'stone', 'food', 'supplies'] as const) {
      expect(large.resources[res], res).toBeCloseTo(small.resources[res], 6);
      expect(large.produced[res], res).toBeCloseTo(small.produced[res], 6);
    }
    // Both ran out in winter; in spring the farm refills the food.
    const winter = advance(start, 900);
    expect(winter.resources.wood).toBe(0);
    expect(winter.resources.food).toBe(0);
    expect(large.resources.food).toBeGreaterThan(0);
  });
});

describe('the spring news', () => {
  it('says whether the winter was well fed, and what earns it when not', () => {
    expect(seasonNews('spring', true, 'first')).toBe(
      // No number: season news is a toast on the main screen (screen rule 2).
      'Spring has come after a well-fed winter: everyone works faster until summer.',
    );
    expect(seasonNews('spring', false, 'first')).toBe(
      'Spring has come. Food or firewood ran out last winter. If both last through the next one, everyone works faster in spring.',
    );
  });
});
