import {
  MACHINES,
  PLAN_STEP_SECONDS,
  AGE_WINTER,
  EAT_PER_MINUTE,
  FUEL_PER_MINUTE,
  HUNGER_FLOOR,
  SEASON_FACTORS,
  WELL_FED,
  WINTER_EAT,
} from '../balance';
import {
  BUILDINGS,
  caps,
  level,
  staffed,
  surroundings,
  workersOf,
  type BuildingId,
} from './buildings';
import { findBonus, siteBoost } from './finds';
import { boost } from './insights';
import { ageBoost, type Age } from './lean';
import { deliver } from './plans';
import { anyMachine, runMachines } from './machines';
import { settle } from './progress';
import { learn, teaching } from './research';
import { scout } from './scouts';
import { improve } from './works';
import { revealed } from './world';
import { noResources, RESOURCES, type Resources, type State } from './state';
import { season, untilNextDawn, untilNextSeason, year } from './time';

/** The storage cap every resource shares (SPEC section 10). */
export { caps };

/** Helpers living in homes, and how many of them have a job (SPEC section 12). */
export function helpers(state: State): { total: number; used: number } {
  const working = staffed(state);
  return state.buildings.reduce(
    (h, b, i) => {
      const def = BUILDINGS[b.type];
      const homes = def.homes * level(b);
      return { total: h.total + homes, used: h.used + (working[i] ? workersOf(b) : 0) };
    },
    // A guard has a job too, though they make nothing (run 2, cycle 4), and so has a companion.
    { total: 0, used: state.guards.length + (state.companion ? 1 : 0) },
  );
}

/** Production per minute of every resource, from working buildings (SPEC section 13). */
export function rates(state: State): Resources {
  const working = staffed(state);
  const rate = noResources();
  const fed = wellFed(state) ? WELL_FED : 1;
  let known: Set<string> | undefined;
  const land = () => (known ??= revealed(state));
  state.buildings.forEach((b, i) => {
    if (!working[i]) return;
    const factor =
      boost(state, b, land) *
      surroundings(state, b.type, b.x, b.y, land()) *
      ageBoost(state, b.type) *
      siteBoost(state, b) *
      level(b) *
      fed *
      seasonFactor(state, b.type);
    for (const [res, n] of Object.entries(BUILDINGS[b.type].produces))
      rate[res as keyof Resources] += n * factor;
  });
  for (const [res, n] of Object.entries(findBonus(state))) rate[res as keyof Resources] *= 1 + n;
  for (const [res, n] of Object.entries(raisedBonus(state))) rate[res as keyof Resources] *= 1 + n;
  return rate;
}

/** How much more the whole island makes of each resource from its raised landmarks. */
export function raisedBonus(state: State): Resources {
  const bonus = noResources();
  for (const b of state.buildings)
    for (const [res, n] of Object.entries(BUILDINGS[b.type].raised))
      bonus[res as keyof Resources] += n * (level(b) - 1);
  return bonus;
}

/** How the season changes a building's output, with the age's own way through winter. */
export function seasonFactor(state: State, type: BuildingId): number {
  const now = season(state);
  const age = state.age as Age;
  const perk: Partial<Record<BuildingId, number>> | undefined =
    now === 'winter' && age !== 'first' ? AGE_WINTER[age].factors : undefined;
  return perk?.[type] ?? (SEASON_FACTORS[now] as Partial<Record<BuildingId, number>>)[type] ?? 1;
}

/** Spring after a winter the food lasted through: everyone works WELL_FED times as fast. */
export function wellFed(state: State): boolean {
  const y = year(state);
  return season(state) === 'spring' && y > 0 && state.hungryWinter !== y - 1;
}

/**
 * Food eaten a minute (SPEC section 13a): each working helper eats; helpers without work find
 * their own, except in winter, when everyone eats from the store and half as much again.
 */
export function upkeep(state: State): number {
  const { total, used } = helpers(state);
  return season(state) === 'winter' ? total * EAT_PER_MINUTE * WINTER_EAT : used * EAT_PER_MINUTE;
}

/**
 * How fast work other than food goes: 1 while there is food, and when the store is empty and
 * people eat more than is made, the share of food they get, never below HUNGER_FLOOR.
 */
export function hunger(state: State, made = rates(state).food, eat = upkeep(state)): number {
  if (state.resources.food > 0 || made >= eat) return 1;
  return Math.max(HUNGER_FLOOR, made / eat);
}

/** Firewood burned a minute (Review 16): in winter, by everyone living in a home. */
export function fuel(state: State): number {
  if (season(state) !== 'winter') return 0;
  const age = state.age as Age;
  return helpers(state).total * FUEL_PER_MINUTE * (age === 'first' ? 1 : AGE_WINTER[age].fuel);
}

/**
 * How fast work other than food and wood goes for want of firewood: 1 while there is wood,
 * and when the store is empty and less is cut than burned, the share of firewood people get,
 * never below HUNGER_FLOOR. Woodcutters never slow for the cold, only for hunger.
 */
export function warmth(
  state: State,
  made = rates(state),
  burn = fuel(state),
  fed = hunger(state, made.food),
): number {
  const cut = made.wood * fed;
  if (state.resources.wood > 0 || cut >= burn) return 1;
  return Math.max(HUNGER_FLOOR, cut / burn);
}

/** How fast work other than food goes: the lower of the food and firewood shares. */
export function workShare(state: State): number {
  const made = rates(state);
  const fed = hunger(state, made.food);
  return Math.min(fed, warmth(state, made, fuel(state), fed));
}

/** What the store actually gains a minute: food after eating, wood after burning, the rest. */
export function effectiveRates(state: State): Resources {
  const made = rates(state);
  const eat = upkeep(state);
  const burn = fuel(state);
  const fed = hunger(state, made.food, eat);
  const warm = warmth(state, made, burn, fed);
  const out = noResources();
  for (const res of RESOURCES) out[res] = made[res] * Math.min(fed, warm);
  out.food = fed < 1 ? 0 : made.food - eat;
  out.wood = warm < 1 ? 0 : made.wood * fed - burn;
  return out;
}

/**
 * Adds `gains` without passing the cap. A resource already at or over the cap gains nothing,
 * and nothing above the cap is ever taken away. Counts what was added as produced.
 */
export function addCapped(state: State, gains: Partial<Resources>): State {
  const cap = caps(state);
  const resources = { ...state.resources };
  const produced = { ...state.produced };
  for (const res of RESOURCES) {
    const have = resources[res];
    const gain = gains[res] ?? 0;
    if (gain <= 0 || have >= cap[res]) continue;
    resources[res] = Math.min(cap[res], have + gain);
    produced[res] += resources[res] - have;
  }
  return { ...state, resources, produced };
}

/** Runs the world for `seconds`: production, eating, seasons and the clock (SPEC section 13). */
export function advance(state: State, seconds: number): State {
  let s = state;
  let left = seconds;
  // Rates hold still within a season, and insights that count nights fire at dawn, so run
  // each part up to the next season or dawn on its own and settle after it, as small steps do.
  // While plans wait, stock goes to them every few seconds, as it would in play.
  while (left > 0) {
    const step = Math.min(
      left,
      untilNextSeason(s),
      untilNextDawn(s),
      s.plans.length || s.trips.length || s.works.length ? PLAN_STEP_SECONDS : Infinity,
      anyMachine(s) ? MACHINES.step : Infinity,
    );
    s = settle(learn(deliver(improve(scout(runMachines(run(s, step), step))))));
    left -= step;
  }
  return settle(s);
}

/**
 * Runs `seconds` within one season. Rates hold still until the food or the firewood runs out,
 * so each part runs on its own and the next starts the moment a store is empty.
 */
function run(state: State, seconds: number): State {
  let s = state;
  let left = seconds;
  while (left > 0) {
    const made = rates(s);
    const eat = upkeep(s);
    const burn = fuel(s);
    const fed = hunger(s, made.food, eat);
    const warm = warmth(s, made, burn, fed);
    const foodNet = (made.food - eat) / 60;
    const woodNet = (made.wood * fed - burn) / 60;
    const foodLeft = fed === 1 && foodNet < 0 ? s.resources.food / -foodNet : Infinity;
    const woodLeft = warm === 1 && woodNet < 0 ? s.resources.wood / -woodNet : Infinity;
    const step = Math.min(left, foodLeft, woodLeft);
    s = grow(s, step, made, eat, burn, fed, warm);
    const resources = { ...s.resources };
    if (step === foodLeft) resources.food = 0;
    if (step === woodLeft) resources.wood = 0;
    s = { ...s, resources };
    // A winter the food or firewood ran out in, even for a moment, is not a well-fed one.
    const short = fed < 1 || warm < 1 || step === foodLeft || step === woodLeft;
    if (short && season(s) === 'winter') s = { ...s, hungryWinter: year(s) };
    left -= step;
  }
  return s;
}

/**
 * `seconds` at a steady rate: food made less food eaten, wood cut less wood burned, the rest
 * at the speed hunger and cold allow. Food and wood made count as produced, eaten or not.
 */
function grow(
  state: State,
  seconds: number,
  made: Resources,
  eat: number,
  burn: number,
  fed: number,
  warm: number,
): State {
  const work = Math.min(fed, warm);
  const gains = Object.fromEntries(
    RESOURCES.filter((r) => r !== 'food' && r !== 'wood').map((r) => [
      r,
      (made[r] * work * seconds) / 60,
    ]),
  );
  const next = addCapped(state, gains);
  const cap = caps(state);
  const food = kept(state.resources.food, cap.food, made.food, eat, fed < 1, seconds);
  const wood = kept(state.resources.wood, cap.wood, made.wood * fed, burn, warm < 1, seconds);
  return {
    ...next,
    time: state.time + seconds,
    // Schools teach as fast as their helpers are fed and warm; knowledge has no cap.
    knowledge: state.knowledge + (teaching(state) * work * seconds) / 60,
    resources: { ...next.resources, food: food.after, wood: wood.after },
    produced: {
      ...next.produced,
      food: next.produced.food + food.made,
      wood: next.produced.wood + wood.made,
    },
  };
}

/**
 * A store that is used as well as filled: what is left after `seconds`, and what was made.
 * When it has run out, everything made is used at once and it stays empty. Made is what the
 * store gained plus what was used; what is wasted at the cap is not counted. Never below zero.
 */
function kept(
  have: number,
  cap: number,
  make: number,
  use: number,
  out: boolean,
  seconds: number,
): { after: number; made: number } {
  const net = ((make - use) * seconds) / 60;
  let after = have;
  if (out) after = 0;
  else if (net < 0) after = Math.max(0, have + net);
  else if (have < cap) after = Math.min(cap, have + net);
  const used = out ? (make * seconds) / 60 : (use * seconds) / 60;
  return { after, made: Math.max(0, after - have + used) };
}
