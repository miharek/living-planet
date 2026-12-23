import { pay } from './bag';
import {
  AWAY_REPORT_MIN_SECONDS,
  DAY_SECONDS,
  NIGHT,
  PHASE_ENDS,
  START_HOUR,
  VEHICLES,
} from '../balance';
import { W } from './planet';
import { inTown } from './town';
import type { State } from './state';
import { phaseAt } from './time';
import { pilfer } from './watch';
import { along } from './wishes';

/**
 * The explorer's night (step 3): warmth and fullness. Nothing attacks; the cold and an empty
 * belly only slow the explorer, who wakes rested at dawn by a fire or at home.
 */

/** Game hours since day 1 began, where the explorer stands: east of home is later. */
const hoursHere = (state: State, time = state.time) =>
  START_HOUR + (time / DAY_SECONDS) * 24 + (state.me.x / W) * 24;

/** The hour where the explorer stands on the planet, as the sky above them is drawn. */
export const localHour = (state: State) => ((hoursHere(state) % 24) + 24) % 24;

/** Whether the air where the explorer stands is cold now. */
export const cold = (state: State) => NIGHT.cold.includes(phaseAt(localHour(state)));

/**
 * Whether the explorer stands within the warmth of a fire, a home or another lit building, or
 * in the neighbouring town, whose hearths take a guest in (P3c).
 */
export const nearWarmth = (state: State) =>
  state.buildings.some(
    (b) => Math.hypot(b.x - state.me.x, b.y - state.me.y) <= (NIGHT.warmBy[b.type] ?? -1),
  ) || inTown(state, Math.round(state.me.x), Math.round(state.me.y));

/** Worn out: warmth or fullness has run out, and the explorer walks slower. */
export const worn = (state: State) => state.body.warmth <= 0 || state.body.fullness <= 0;

const clamp = (n: number) => Math.min(1, Math.max(0, n));

/** Null if the explorer can eat a meal now, otherwise the one reason they cannot. */
export function cannotEat(state: State): string | null {
  if (state.body.fullness > 1 - NIGHT.meal.fills) return 'Not hungry yet';
  if (Math.max(state.bag.food ?? 0, state.resources.food) < NIGHT.meal.food)
    return 'The town has no food to spare';
  return null;
}

/** Eats a meal from the town's food. */
export function eat(state: State): State {
  return {
    ...state,
    ...((state.bag.food ?? 0) >= NIGHT.meal.food
      ? { bag: pay(state, { food: NIGHT.meal.food }).bag }
      : {
          resources: { ...state.resources, food: state.resources.food - NIGHT.meal.food },
        }),
    body: { ...state.body, fullness: clamp(state.body.fullness + NIGHT.meal.fills) },
  };
}

/** Dawns passed where the explorer stands, counted from day 1. */
const dawns = (state: State, time: number) =>
  Math.floor((hoursHere(state, time) - PHASE_ENDS[0].until) / 24);

/** Whether dawn came where the explorer stands in the last `seconds` up to `state.time`. */
export const dawnCame = (state: State, seconds: number) =>
  dawns(state, state.time) > dawns(state, state.time - seconds);

/**
 * The explorer's own clock, run after the world has advanced `seconds` to `state.time`. A gap
 * as long as the away report's counts as resting at home: the explorer comes back whole.
 * Pilfering is checked here too, as it needs to know a return from a short step.
 */
export function live(world: State, seconds: number): State {
  // A wronged town may pilfer at night; a return from away starts a day of grace (run 2).
  const state = pilfer(world, seconds);
  if (seconds >= AWAY_REPORT_MIN_SECONDS) return { ...state, body: { warmth: 1, fullness: 1 } };
  const before = state.body;
  const warm = nearWarmth(state);
  const change = warm
    ? NIGHT.warmPerSecond
    : cold(state) && !along(state, 'stars')
      ? -NIGHT.coldPerSecond
      : NIGHT.dayWarmPerSecond;
  let s: State = {
    ...state,
    body: {
      warmth: clamp(before.warmth + change * seconds),
      fullness: clamp(before.fullness - NIGHT.hungerPerSecond * seconds),
    },
  };
  if (warm && s.body.fullness < NIGHT.eatBelow && !cannotEat(s)) s = eat(s);
  // A worn-out night ends at dawn by the nearest campfire, or at home: nothing is lost.
  const wornBefore = before.warmth <= 0 || before.fullness <= 0;
  if (wornBefore && dawnCame(s, seconds)) {
    const fire = s.buildings
      .filter((b) => b.type === 'campfire')
      .sort(
        (a, b) => Math.hypot(a.x - s.me.x, a.y - s.me.y) - Math.hypot(b.x - s.me.x, b.y - s.me.y),
      )[0];
    // Up from any cave, too (run 3, caves).
    const me = { x: fire?.x ?? 0, y: fire?.y ?? 0, facing: s.me.facing };
    // A rider comes home on their bike (P3a); a boat is left afloat where it was.
    const afloat = s.riding !== null && VEHICLES[s.riding].on !== null;
    s = {
      ...s,
      me,
      riding: afloat ? null : s.riding,
      vehicles:
        s.riding && !afloat ? { ...s.vehicles, [s.riding]: { x: me.x, y: me.y } } : s.vehicles,
      body: {
        warmth: Math.max(s.body.warmth, NIGHT.wake),
        fullness: Math.max(s.body.fullness, NIGHT.wake),
      },
    };
  }
  return s;
}
