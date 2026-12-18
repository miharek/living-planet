import { describe, expect, it } from 'vitest';
import { apply, cannotRaise, raiseCost } from '../../src/sim/actions';
import { BUILDINGS, nameOf, staffed, workersOf } from '../../src/sim/buildings';
import { caps, helpers, raisedBonus, rates } from '../../src/sim/economy';
import { discover } from '../../src/sim/insights';
import { ageBoost } from '../../src/sim/lean';
import type { State } from '../../src/sim/state';
import { roomHint } from '../../src/ui/text';
import { must, place, rich } from './helpers';
import { noResources } from '../../src/sim/state';

// Review 14: late stores overflow with nothing worth spending on. A landmark can be raised,
// each level costing twice the last and adding its own effect once more.
const plenty = (s: State): State => ({
  ...s,
  resources: { ...noResources(), wood: 1e6, stone: 1e6, food: 1e6, supplies: 1e6 },
});
const landmark = (type: 'tower' | 'long-hall' | 'lighthouse') => {
  const s = plenty(place(place(rich(), 'hut'), type));
  return { s, at: s.buildings.at(-1)! };
};
const stores = (n: number) =>
  Array.from({ length: n }, (_, i) => ({ type: 'storehouse' as const, x: 50 + i, y: 50 }));
const raise = (s: State, at: { x: number; y: number }) =>
  must(plenty(s), { type: 'raise', x: at.x, y: at.y });

describe('raising a landmark', () => {
  it('costs twice its price at level 2, four times at level 3', () => {
    const { s, at } = landmark('tower');
    expect(raiseCost(s.buildings.at(-1)!)).toEqual({ stone: 1400, wood: 600 });
    const two = raise(s, at);
    expect(two.buildings.at(-1)!.level).toBe(2);
    expect(two.resources.stone).toBe(1e6 - 1400);
    expect(raiseCost(two.buildings.at(-1)!)).toEqual({ stone: 2800, wood: 1200 });
  });

  it('adds its own effect once more with each level', () => {
    const tower = landmark('tower');
    expect(caps(raise(tower.s, tower.at)).wood - caps(tower.s).wood).toBe(500);
    const hall = landmark('long-hall');
    expect(helpers(raise(hall.s, hall.at)).total - helpers(hall.s).total).toBe(8);
    const light = landmark('lighthouse');
    const up = raise(light.s, light.at);
    // Its own output, apart from the age and the island-wide boost of its levels.
    const made = (s: State) =>
      rates(s).supplies / ageBoost(s, 'lighthouse') / (1 + raisedBonus(s).supplies);
    expect(made(up) - made(light.s)).toBeCloseTo(BUILDINGS.lighthouse.produces.supplies!);
  });

  // Review 15: a raise only repeated the landmark's own effect, which was worth little late.
  // Each level above the first now also makes the whole island make more.
  it('makes the whole island make more with each level above the first', () => {
    const tower = landmark('tower');
    const quarried = place(tower.s, 'quarry');
    const at = tower.at;
    expect(raisedBonus(quarried)).toEqual({
      wood: 0,
      stone: 0,
      food: 0,
      supplies: 0,
      bricks: 0,
      ore: 0,
      metal: 0,
      tin: 0,
    });
    const twice = raise(raise(quarried, at), at);
    expect(raisedBonus(twice).stone).toBeCloseTo(0.2);
    expect(rates(twice).stone / rates(quarried).stone).toBeCloseTo(1.2);
    const hall = landmark('long-hall');
    expect(raisedBonus(raise(hall.s, hall.at))).toEqual({
      wood: 0.05,
      stone: 0.05,
      food: 0.05,
      supplies: 0.05,
      bricks: 0,
      ore: 0,
      metal: 0,
      tin: 0,
    });
    const light = landmark('lighthouse');
    expect(raisedBonus(raise(light.s, light.at)).supplies).toBeCloseTo(0.1);
  });

  it('says what is short', () => {
    const s = place(rich(), 'lantern');
    const lantern = s.buildings[0]!;
    // A lantern has no upgrade; other buildings do (see below).
    expect(cannotRaise(s, lantern.x, lantern.y)).toBe('A lantern stays as it is');
    expect(cannotRaise(s, 40, 40)).toBe('Nothing is built here');
    const { s: poor, at } = landmark('tower');
    // This world's stores hold 650 stone, short of the 1,400 a raise costs: room comes first.
    const broke = { ...poor, resources: { ...poor.resources, stone: 10 } };
    expect(apply(broke, { type: 'raise', x: at.x, y: at.y })).toEqual({
      ok: false,
      reason: 'Needs room for 1400 stone',
    });
    const roomy = { ...broke, buildings: [...broke.buildings, ...stores(4)] };
    expect(cannotRaise(roomy, at.x, at.y)).toBe('Waiting for stone');
  });

  it('does not count as another building for insights', () => {
    const { s, at } = landmark('tower');
    let up = s;
    for (let i = 0; i < 5; i++) up = raise(up, at);
    expect(discover(up).insights).toEqual(discover(s).insights);
  });
});

describe('room hints', () => {
  it('name the discovered buildings that hold more of what is short', () => {
    const s = rich();
    expect(roomHint(s, 'Needs room for 1600 food')).toBe(
      'Smokehouses and granaries hold more food.',
    );
    expect(roomHint(s, 'Needs room for 1400 stone')).toBe('Storehouses hold more stone.');
    expect(roomHint({ ...s, insights: [] }, 'Needs room for 1600 food')).toBeNull();
    expect(roomHint(s, 'Waiting for stone')).toBeNull();
    expect(roomHint(s, null)).toBeNull();
  });
});

// The owner, 17 December 2026: "no upgrading nothing". Every building but a lantern and the
// landmarks can be upgraded twice in place: a new name, its effect once more, a helper more.
describe('upgrading a building', () => {
  const up = (s: State, b: { x: number; y: number }) =>
    must(plenty(s), { type: 'raise', x: b.x, y: b.y });

  it('turns a hut into a cottage and a house, each home to two more', () => {
    const s = place(rich(), 'hut');
    const hut = s.buildings[0]!;
    expect(raiseCost(hut)).toEqual({ wood: 45 });
    const cottage = up(s, hut);
    expect(nameOf(cottage.buildings[0]!)).toBe('Cottage');
    expect(helpers(cottage).total).toBe(4);
    expect(raiseCost(cottage.buildings[0]!)).toEqual({ wood: 135 });
    const house = up(cottage, hut);
    expect(nameOf(house.buildings[0]!)).toBe('House');
    expect(helpers(house).total).toBe(6);
    expect(cannotRaise(plenty(house), hut.x, hut.y)).toBe('A house is as grown as it gets');
  });

  it('doubles what a workplace makes, and it needs a helper more', () => {
    const s = place(place(place(rich(), 'hut'), 'hut'), 'woodcutter');
    const cutter = s.buildings.at(-1)!;
    const grown = up(s, cutter);
    expect(nameOf(grown.buildings.at(-1)!)).toBe('Logging camp');
    expect(workersOf(grown.buildings.at(-1)!)).toBe(2);
    expect(rates(grown).wood).toBeCloseTo(2 * rates(s).wood);
    // One hut houses two: a lumber yard, needing three, waits for its third helper.
    const lone = place(place(rich(), 'hut'), 'woodcutter');
    const at = lone.buildings.at(-1)!;
    const yard = up(up(lone, at), at);
    expect(nameOf(yard.buildings.at(-1)!)).toBe('Lumber yard');
    expect(staffed(yard).at(-1)).toBe(false);
  });

  it('leaves landmarks as they were: twice the price a level, the same helpers', () => {
    const { s, at } = landmark('lighthouse');
    expect(workersOf(raise(s, at).buildings.at(-1)!)).toBe(BUILDINGS.lighthouse.workers);
  });
});
