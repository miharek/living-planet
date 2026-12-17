import { describe, expect, it } from 'vitest';
import { AWAY_REPORT_MIN_SECONDS, DAY_SECONDS, NIGHT, START_HOUR, WALK } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { cold, live, localHour, nearWarmth, worn } from '../../src/sim/night';
import { W } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { must, openSeed, rich, spot } from './helpers';

/** The world at game hour `hour` of day 1 (or day 2 for an hour before 8). */
const at = (state: State, hour: number): State => ({
  ...state,
  time: ((((hour - START_HOUR) % 24) + 24) % 24) * (DAY_SECONDS / 24),
});
const body = (state: State, warmth: number, fullness: number): State => ({
  ...state,
  body: { warmth, fullness },
});
const standOn = (state: State, x: number, y: number): State => ({
  ...state,
  me: { ...state.me, x, y },
});
/** Runs the explorer's clock for `seconds` in steps of half a second, as the app does. */
function run(state: State, seconds: number): State {
  let s = state;
  for (let t = 0; t < seconds; t += 0.5) s = live({ ...s, time: s.time + 0.5 }, 0.5);
  return s;
}
const open = (s: State) => spot(s, (_x, _y, t) => t === 'grass' || t === 'sand');

describe('the night', () => {
  it('starts a new world warm and full', () => {
    expect(newWorld(1).body).toEqual({ warmth: 1, fullness: 1 });
  });

  it('cools the explorer at night away from warmth, and not by day', () => {
    const night = run(at(body(rich(), 0.8, 1), 23), 10);
    expect(night.body.warmth).toBeCloseTo(0.8 - 10 * NIGHT.coldPerSecond, 5);
    const day = run(at(body(rich(), 0.8, 1), 12), 10);
    expect(day.body.warmth).toBeGreaterThan(0.8);
  });

  it('warms them near a campfire or a hut at night, and not past its reach', () => {
    for (const type of ['campfire', 'hut'] as const) {
      const s = at(body(rich(), 0.5, 1), 23);
      const cell = open(s);
      const lit = { ...s, buildings: [{ type, x: cell.x, y: cell.y }] };
      const near = standOn(lit, cell.x + 1, cell.y);
      expect(nearWarmth(near)).toBe(true);
      expect(run(near, 5).body.warmth).toBeGreaterThan(0.5);
      const far = standOn(lit, cell.x + NIGHT.warmBy[type]! + 1, cell.y);
      expect(nearWarmth(far)).toBe(false);
      expect(run(far, 5).body.warmth).toBeLessThan(0.5);
    }
  });

  it('follows the explorer’s local hour: half a world away it is day at home’s midnight', () => {
    const home = at(rich(), 0);
    expect(cold(home)).toBe(true);
    const away = standOn(home, W / 2 - 1, 0);
    expect(localHour(away)).toBeCloseTo(12, 0);
    expect(cold(away)).toBe(false);
  });

  it('empties fullness slowly, and eats from the town near warmth', () => {
    const s = at(body(rich(), 1, 1), 12);
    expect(run(s, 60).body.fullness).toBeCloseTo(1 - 60 * NIGHT.hungerPerSecond, 5);
    const cell = open(s);
    const home = standOn(
      { ...body(s, 1, NIGHT.eatBelow - 0.1), buildings: [{ type: 'campfire', ...cell }] },
      cell.x,
      cell.y + 1,
    );
    const fed = run(home, 0.5);
    expect(fed.body.fullness).toBeGreaterThan(NIGHT.eatBelow);
    expect(fed.resources.food).toBe(home.resources.food - NIGHT.meal.food);
    const bare = { ...home, resources: { ...home.resources, food: 0 } };
    expect(run(bare, 0.5).body.fullness).toBeLessThan(NIGHT.eatBelow);
  });

  it('eats a meal anywhere with the eat action, and not when full or with no food', () => {
    const s = body(rich(), 1, 0.3);
    const after = must(s, { type: 'eat' });
    expect(after.body.fullness).toBeCloseTo(0.3 + NIGHT.meal.fills, 5);
    expect(after.resources.food).toBe(s.resources.food - NIGHT.meal.food);
    expect(apply(body(rich(), 1, 1), { type: 'eat' }).ok).toBe(false);
    const empty = { ...s, resources: { ...s.resources, food: 0 } };
    expect(apply(empty, { type: 'eat' }).ok).toBe(false);
  });

  it('slows a worn-out explorer and takes nothing from them', () => {
    const s = rich(openSeed());
    const step = (state: State) => must(state, { type: 'walk', dx: 1, dy: 0, seconds: 0.5 });
    const whole = step(s);
    const tired = step(body(s, 0, 1));
    expect(worn(body(s, 1, 0))).toBe(true);
    expect(tired.me.x).toBeCloseTo(whole.me.x * NIGHT.wornPace, 5);
    expect(whole.me.x).toBeCloseTo(WALK.speed * 0.5, 5);
    const night = run(at(body(s, 0, 0), 23), 20);
    expect(night.resources).toEqual(s.resources);
    expect(night.buildings).toEqual(s.buildings);
    expect(night.pack).toEqual(s.pack);
    expect(night.body).toEqual({ warmth: 0, fullness: 0 });
  });

  it('wakes a worn-out explorer at dawn by the nearest campfire, or at home', () => {
    const s = at(body(rich(), 0, 0.5), 4.9);
    const cell = open(s);
    const far = { x: cell.x + 9, y: cell.y };
    const fires = {
      ...s,
      buildings: [
        { type: 'campfire' as const, x: cell.x, y: cell.y },
        { type: 'campfire' as const, x: cell.x + 30, y: cell.y },
      ],
    };
    const woke = run(standOn(fires, far.x, far.y), 6);
    expect([woke.me.x, woke.me.y]).toEqual([cell.x, cell.y]);
    expect(woke.body.warmth).toBeGreaterThanOrEqual(NIGHT.wake);
    expect(woke.body.fullness).toBeGreaterThanOrEqual(NIGHT.wake);
    const home = run(standOn(s, far.x, far.y), 6);
    expect([home.me.x, home.me.y]).toEqual([0, 0]);
    // A rider comes home on their bike (P3a); a bike left elsewhere stays where it was.
    const rider = { ...standOn(s, far.x, far.y), vehicles: { bike: far }, riding: 'bike' as const };
    expect(run(rider, 6).vehicles.bike).toEqual({ x: 0, y: 0 });
    const left = { ...rider, riding: null };
    expect(run(left, 6).vehicles.bike).toEqual(far);
    // One who is not worn out wakes where they stand.
    const fine = run(standOn(body(s, 0.5, 0.5), far.x, far.y), 6);
    expect([fine.me.x, fine.me.y]).toEqual([far.x, far.y]);
  });

  it('drains nothing while the player is away: the explorer rests and comes back whole', () => {
    const s = at(body(standOn(rich(), 5, 0), 0.2, 0.1), 23);
    const back = live({ ...s, time: s.time + AWAY_REPORT_MIN_SECONDS }, AWAY_REPORT_MIN_SECONDS);
    expect(back.body).toEqual({ warmth: 1, fullness: 1 });
    expect(back.me).toEqual(s.me);
    expect(back.resources).toEqual(s.resources);
  });
});
