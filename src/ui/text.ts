import { AGE } from '../balance';
import { FIND_NAMES, findAt, siteBoost } from '../sim/finds';
import { BUILDINGS, surroundings, type BuildingId } from '../sim/buildings';
import { placeBoosts, unlocked, type Effect } from '../sim/insights';
import { favoured, type Age } from '../sim/lean';
import { rates } from '../sim/economy';
import { RESOURCES, type Placed, type Resource, type State } from '../sim/state';
import type { Season } from '../sim/time';

export const capital = (s: string) => s[0]!.toUpperCase() + s.slice(1);

/** "10 wood, 5 stone" */
export const amounts = (list: Partial<Record<Resource, number | string>>) =>
  Object.entries(list)
    .map(([res, n]) => `${n} ${res}`)
    .join(', ');

/** "2 h 13 min", "45 min", "under a minute" */
export function duration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 1) return 'Under a minute';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (!h) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}

/** "wood", "wood and stone", "wood, stone and food" */
export function listOf(words: string[]): string {
  return words.length < 2
    ? (words[0] ?? '')
    : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;
}

/** A number with at most one decimal: 8, 7.5. */
export const num = (n: number) => String(Math.round(n * 10) / 10);

/** A whole amount that fits the resource bar: 950, then 1.2k, 12k. */
export const short = (n: number) =>
  n < 1000
    ? String(n)
    : n < 10000
      ? `${num(Math.floor(n / 100) / 10)}k`
      : `${Math.floor(n / 1000)}k`;

/** What makes each resource, said when a plan waits for one nothing makes yet. */
const MAKERS: Record<Resource, string> = {
  wood: 'Chop trees by hand, or a woodcutter cuts it.',
  stone: 'Break rocks by hand, or a quarry cuts it.',
  food: 'Fish or pick it by hand, or a fishing dock or a farm makes it.',
  supplies: 'An explorer camp makes them.',
  bricks: 'A kiln fires them.',
  ore: 'Mine a vein with a pickaxe, or set a drill on one.',
  metal: 'A furnace smelts it from ore.',
  tin: 'Mine a tin seam in a cave wall with a pickaxe.',
};

/**
 * When something waiting for stock would be ready, said calmly (REWORK R2): "Ready in about
 * 3 minutes". Null when it is ready now.
 */
export function readyText(seconds: number, waits: Resource | null): string | null {
  if (seconds <= 0) return null;
  if (seconds === Infinity)
    return waits ? `Ready once ${waits} comes in. ${MAKERS[waits]}` : 'Ready once more comes in.';
  const minutes = Math.round(seconds / 60);
  if (seconds < 45) return 'Ready in under a minute';
  if (minutes < 90) return `Ready in about ${Math.max(1, minutes)} minute${minutes > 1 ? 's' : ''}`;
  return `Ready in about ${Math.round(minutes / 60)} hours`;
}

/**
 * What a new season brings, said when it comes (SPEC section 13a). No numbers: these are
 * said on the main screen (CLAUDE.md screen rule 2).
 */
const SEASON_NEWS = {
  summer: 'Summer has come. Farms grow more.',
  autumn:
    'Autumn has come. In winter everyone eats from the store and burns firewood: if both last all winter, everyone works faster in spring.',
  winter:
    'Winter has come. Everyone eats from the store and burns firewood, and farms and docks make less.',
} as const;

/** Winter as each age meets it (AGE_WINTER). */
const WINTER_NEWS = {
  first: SEASON_NEWS.winter,
  water:
    'Winter has come. Everyone eats from the store and burns firewood, and farms make less, but in the Age of Reeds the catch does not slow.',
  growth:
    'Winter has come. Everyone eats from the store and burns firewood, and docks make less, but in the Age of Orchards farms still make half.',
  stone:
    'Winter has come. Everyone eats from the store and burns firewood, and farms and docks make less, but in the Age of Chisels stone homes need half the firewood.',
};

/** Said when a season comes. Spring only comes after a winter, so it says how that went. */
export function seasonNews(now: Season, fed: boolean, age: Age): string {
  if (now === 'winter') return WINTER_NEWS[age];
  if (now !== 'spring') return SEASON_NEWS[now];
  return fed
    ? 'Spring has come after a well-fed winter: everyone works faster until summer.'
    : 'Spring has come. Food or firewood ran out last winter. If both last through the next one, everyone works faster in spring.';
}

/** What a find or a clearing gives, said as a gain: "+30 stone, +8 supplies". */
export const gains = (list: Partial<Record<Resource, number>>) =>
  Object.entries(list)
    .map(([res, n]) => `+${n} ${res}`)
    .join(', ');

/** What an insight does, said after its news: "New to build: stone house." */
export function effectText(effect: Effect): string {
  if ('unlock' in effect)
    return `New to build: ${listOf([effect.unlock].flat().map((id) => BUILDINGS[id].name.toLowerCase()))}.`;
  if ('beside' in effect)
    return `${capital(plural(BUILDINGS[effect.boost].name))} ${besideText(effect)} make ${num((effect.factor - 1) * 100)}% more.`;
  if ('boost' in effect)
    return `${BUILDINGS[effect.boost].name}s near ${effect.near} make ${num((effect.factor - 1) * 100)}% more.`;
  return `Exploring now shows land ${effect.exploreRadius} tiles around.`;
}

/** "quarries", "fishing docks" */
export const plural = (name: string) => name.toLowerCase().replace(/([^aeiou])y$/, '$1ie') + 's';

/**
 * What the world's age gives, naming only buildings already discovered: "" in the first days.
 * `plain` leaves out the numbers, for the toast on the main screen.
 */
export function ageText(state: State, plain = false): string {
  const names = favoured(state.age as Age)
    // Landmarks too lean, but there is only one of each: the age is about the many.
    .filter(
      (id) =>
        Object.keys(BUILDINGS[id].produces).length && !BUILDINGS[id].unique && unlocked(state, id),
    )
    .map((id) => plural(BUILDINGS[id].name));
  const age = state.age as Age;
  const more = plain ? 'do better' : `make ${Math.round(AGE.bonus * 100)}% more`;
  return names.length
    ? `${capital(listOf(names))} ${more}. ${AGE_WINTER_TEXT[age as Exclude<Age, 'first'>]}`
    : '';
}

/** What each age changes in winter (AGE_WINTER), said with the age. */
const AGE_WINTER_TEXT = {
  water: 'In winter the catch does not slow.',
  growth: 'In winter farms make half, not a quarter.',
  stone: 'In winter stone homes need half the firewood.',
};

/** "beside a fishing dock", "near a woodcutter" */
const besideText = (e: { beside: BuildingId; radius: number }) =>
  `${e.radius > 1 ? 'near' : 'beside'} a ${BUILDINGS[e.beside].name.toLowerCase()}`;

/**
 * Why a building makes more where it stands, one reason each, so the player sees what moving
 * it would cost: "75% more for the water around it", "50% more beside a fishing dock".
 */
export function placeReasons(state: State, b: Placed, land: Set<string>): string[] {
  const pct = (f: number) => `${num((f - 1) * 100)}% more`;
  const around = surroundings(state, b.type, b.x, b.y, land);
  // Shared tiles count less (Review 16): said, so the player sees why and that spreading out helps.
  const shared = surroundings({ ...state, buildings: [b] }, b.type, b.x, b.y, land) > around;
  const terrain = `the ${BUILDINGS[b.type].needsNearby} ${shared ? 'it shares' : 'around it'}`;
  const out =
    around > 1 || shared ? [`${around > 1 ? pct(around) : 'nothing more'} for ${terrain}`] : [];
  for (const e of placeBoosts(state, b, () => land))
    out.push(`${pct(e.factor)} ${'beside' in e ? besideText(e) : `near ${e.near}`}`);
  const site = siteBoost(state, b);
  const kind = findAt(state, b.x, b.y);
  if (site > 1 && kind) out.push(`${pct(site)} on ${FIND_NAMES[kind].toLowerCase()}`);
  return out;
}

/**
 * What the buildings already standing would make less a minute with `b` beside them, sharing
 * their terrain (Review 16). `b` stands resting, so its own output is not counted.
 */
export function crowding(state: State, b: Placed): Partial<Record<Resource, number>> {
  const before = rates(state);
  const after = rates({ ...state, buildings: [...state.buildings, { ...b, resting: true }] });
  const out: Partial<Record<Resource, number>> = {};
  for (const res of RESOURCES) {
    const lost = Math.round((before[res] - after[res]) * 100) / 100;
    if (lost > 0) out[res] = lost;
  }
  return out;
}

/** For "Needs room for 1600 food": the discovered buildings that hold more of it, or null. */
export function roomHint(state: State, why: string | null): string | null {
  const res = why?.match(/^Needs room for \d+ (\w+)$/)?.[1] as Resource | undefined;
  if (!res) return null;
  const holders = (Object.keys(BUILDINGS) as BuildingId[]).filter(
    (id) => (BUILDINGS[id].storage[res] ?? 0) > 0 && !BUILDINGS[id].unique && unlocked(state, id),
  );
  return holders.length
    ? `${capital(listOf(holders.map((id) => plural(BUILDINGS[id].name))))} hold more ${res}.`
    : null;
}
