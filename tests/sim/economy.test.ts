import { describe, expect, it } from 'vitest';
import { apply, type Action } from '../../src/sim/actions';
import { advance, caps, rates } from '../../src/sim/economy';
import { newWorld, type State } from '../../src/sim/state';
import { clock } from '../../src/sim/time';
import { canBuild } from '../../src/sim/buildings';
import { AROUND } from '../../src/sim/world';
import { must, place, rich, spot } from './helpers';
import { grow } from './player';

/** A world with a staffed woodcutter and the given amount of wood. */
function cutting(wood: number): State {
  const state = place(place(rich(), 'hut'), 'woodcutter');
  return { ...state, resources: { ...state.resources, wood } };
}

describe('a new world', () => {
  it('starts with the resources of SPEC section 10, at 08:00 on day 1', () => {
    const state = newWorld(3);
    expect(state.resources).toEqual({ wood: 60, stone: 10, food: 30, supplies: 12, bricks: 0 });
    expect(state.produced).toEqual({ wood: 0, stone: 0, food: 0, supplies: 0, bricks: 0 });
    expect(state.buildings).toEqual([]);
    expect(clock(state)).toEqual({ day: 1, hour: 8 });
    expect(caps(state)).toEqual({ wood: 150, stone: 150, food: 150, supplies: 150, bricks: 150 });
  });
});

describe('storage', () => {
  // Food has its own stores, so a winter stockpile is built on purpose (Review 14).
  it('keeps food apart: a storehouse holds no food, a granary nothing else', () => {
    const base = cutting(300);
    const store = caps(place(base, 'storehouse'));
    expect(store.food).toBe(150);
    expect(store.stone - caps(base).stone).toBe(200);
    const grain = caps(place(place(base, 'storehouse'), 'granary'));
    expect(grain.food).toBe(550);
    expect(grain.wood).toBe(store.wood);
  });

  // Restated in Review 15: producers keep 2 hours, not 4, so storage is the setting for time
  // away. A storehouse adds 30 minutes of every producer's output, a tower 2 hours a level.
  it('lets each producer keep 2 hours of its own output, but no food', () => {
    const base = place(rich(), 'hut');
    expect(caps(place(base, 'woodcutter')).wood - caps(base).wood).toBe(8 * 120);
    expect(caps(place(base, 'dock')).food).toBe(caps(base).food);
  });

  it('lets a storehouse keep 30 minutes more of what every producer makes', () => {
    const base = place(place(place(rich(), 'hut'), 'woodcutter'), 'quarry');
    const store = caps(place(base, 'storehouse'));
    expect(store.wood - caps(base).wood).toBe(200 + 8 * 30);
    expect(store.stone - caps(base).stone).toBe(200 + 5 * 30);
    expect(store.supplies - caps(base).supplies).toBe(200);
    expect(store.food).toBe(caps(base).food);
  });

  it('stops each resource at its own cap', () => {
    const s = place(cutting(300), 'storehouse');
    const cap = caps(s);
    const full = { ...s, resources: { ...s.resources, wood: cap.wood - 10, food: 145 } };
    const later = advance(full, 600);
    expect(later.resources.wood).toBe(cap.wood);
    expect(later.resources.food).toBeLessThanOrEqual(150);
  });
});

describe('advance', () => {
  it('adds each rate per minute, counts what was produced, and moves the clock', () => {
    const state = cutting(40);
    expect(rates(state).wood).toBe(8);
    const later = advance(state, 60);
    expect(later.resources.wood).toBeCloseTo(48);
    expect(later.produced.wood).toBeCloseTo(8);
    expect(later.time).toBe(state.time + 60);
  });

  it('stops production at the cap', () => {
    const cap = caps(cutting(0)).wood;
    const later = advance(cutting(cap - 5), 600);
    expect(later.resources.wood).toBe(cap);
    expect(later.produced.wood).toBeCloseTo(5);
  });

  it('keeps what is above the cap after a storehouse goes, but produces nothing until under it', () => {
    let state = place(cutting(300), 'storehouse');
    const stored = caps(state).wood;
    state = { ...state, resources: { ...state.resources, wood: stored } };
    const store = state.buildings.at(-1)!;
    state = must(state, { type: 'remove', x: store.x, y: store.y });
    const cap = caps(state).wood;
    // Its 200, plus 30 minutes of the woodcutter's 8 a minute (Review 15).
    expect(stored - cap).toBe(200 + 8 * 30);
    const wood = state.resources.wood;
    expect(wood).toBeGreaterThan(cap);
    expect(advance(state, 600).resources.wood).toBe(wood);

    const spent: State = { ...state, resources: { ...state.resources, wood: cap - 50 } };
    expect(advance(spent, 600).resources.wood).toBe(cap);
  });

  it('gives the same result in one large step as in many small ones', () => {
    const grown = grow(1, ['hut', 'woodcutter', 'hut', 'quarry', 'dock', 'farm', 'camp']).state;
    // Near the wood cap, so the hour crosses it partway through.
    const state = { ...grown, resources: { ...grown.resources, wood: caps(grown).wood - 100 } };
    let small = state;
    for (let i = 0; i < 3600; i++) small = advance(small, 1);
    const large = advance(state, 3600);
    expect(large.resources.wood).toBe(caps(state).wood);
    expect(large.time).toBe(small.time);
    for (const res of ['wood', 'stone', 'food', 'supplies'] as const) {
      expect(large.resources[res], res).toBeCloseTo(small.resources[res], 6);
      expect(large.produced[res], res).toBeCloseTo(small.produced[res], 6);
    }
  });

  // A boost discovered at dawn (fish racks, after 12 nights) must count from dawn in one large
  // step too, not only from its end (Review 15 found large and small steps drifting apart).
  it('lets a boost found at dawn count from dawn in one large step', () => {
    let s: State = { ...place(place(rich(), 'hut'), 'dock'), insights: ['preserving'] };
    const dock = s.buildings.at(-1)!;
    const [dx, dy] = AROUND.find(
      ([x, y]) => canBuild(s, 'smokehouse', dock.x + x, dock.y + y) === null,
    )!;
    s = must(s, { type: 'build', building: 'smokehouse', x: dock.x + dx, y: dock.y + dy });
    const dawn = ((12 * 24 + 5 - 8) / 24) * 480;
    s = { ...s, time: dawn - 120, resources: { ...s.resources, food: 0 } };
    let small = s;
    for (let i = 0; i < 600; i++) small = advance(small, 1);
    const large = advance(s, 600);
    expect(large.insights).toContain('fish-racks');
    expect(large.resources.food).toBeCloseTo(small.resources.food, 1);
  });

  it('does not change the state it is given', () => {
    const state = cutting(40);
    const copy = structuredClone(state);
    advance(state, 60);
    expect(state).toEqual(copy);
  });

  it('runs the clock: one day lasts 8 real minutes', () => {
    const state = newWorld(3);
    expect(clock(advance(state, 8 * 60))).toEqual({ day: 2, hour: 8 });
    expect(clock(advance(state, 60)).hour).toBe(11);
  });
});

describe('gather', () => {
  const tileOf = (state: State, kind: string) => spot(state, (_x, _y, t) => t === kind);

  it.each([
    ['forest', 'wood', 2],
    ['rock', 'stone', 1],
    ['water', 'food', 2],
    ['grass', 'food', 1],
  ] as const)('a tap on %s gives %s %i', (kind, res, amount) => {
    const state = rich(1, 100);
    const after = must(state, { type: 'gather', ...tileOf(state, kind) });
    expect(after.resources[res] - state.resources[res]).toBe(amount);
    expect(after.produced[res]).toBe(amount);
  });

  it('gives nothing on sand', () => {
    const state = rich(1, 100);
    expect(apply(state, { type: 'gather', ...tileOf(state, 'sand') })).toEqual({
      ok: false,
      reason: 'Nothing to gather here',
    });
  });

  it('stops at the cap', () => {
    const state = rich(1, 150);
    expect(apply(state, { type: 'gather', ...tileOf(state, 'forest') })).toEqual({
      ok: false,
      reason: 'Wood storage is full',
    });
  });

  it('rests a tile until the next day once it is gathered', () => {
    const state = rich(1, 100);
    const at = tileOf(state, 'forest');
    const once = must(state, { type: 'gather', ...at });
    expect(apply(once, { type: 'gather', ...at })).toEqual({
      ok: false,
      reason: 'Already gathered today',
    });
    // Another tile is still fine, and the first grows back the next day.
    const other = spot(once, (x, y, t) => t === 'forest' && (x !== at.x || y !== at.y));
    expect(apply(once, { type: 'gather', ...other }).ok).toBe(true);
    const midnight = ((24 - 8) / 24) * 480;
    expect(apply(advance(once, midnight - 5), { type: 'gather', ...at }).ok).toBe(false);
    expect(apply(advance(once, midnight + 5), { type: 'gather', ...at }).ok).toBe(true);
  });

  it('needs explored land', () => {
    expect(apply(newWorld(1), { type: 'gather', x: 40, y: 40 })).toEqual({
      ok: false,
      reason: 'Explore this land first',
    });
  });
});

describe('apply', () => {
  it('never changes the state it is given', () => {
    const state = rich();
    const copy = structuredClone(state);
    const at = spot(state, (_x, _y, t) => t === 'grass');
    const moves: Action[] = [
      { type: 'build', building: 'hut', ...at },
      { type: 'gather', ...at },
      { type: 'remove', ...at },
    ];
    for (const move of moves) apply(state, move);
    expect(state).toEqual(copy);
  });
});

describe('a player', () => {
  it('grows from the starting resources to ten buildings in half an hour, by gathering and waiting', () => {
    const wishes = [
      'hut',
      'woodcutter',
      'hut',
      'quarry',
      'dock',
      'farm',
      'storehouse',
      'camp',
      'hut',
      'woodcutter',
    ] as const;
    for (let seed = 1; seed <= 30; seed++) {
      const { state, moves } = grow(seed, [...wishes]);
      expect(
        state.buildings.map((b) => b.type),
        `seed ${seed}`,
      ).toEqual(wishes);
      expect(moves.length, `seed ${seed}`).toBeLessThan(100);
      expect(state.time, `seed ${seed}`).toBeLessThan(30 * 60);
    }
  });
});
