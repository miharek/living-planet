import { DAY_SECONDS, NEIGHBOUR } from '../balance';
import { hash2 } from './hash';
import { namesAt, townName as nameOfTown } from './names';
import { nearX } from './planet';
import {
  carried,
  knows,
  LEVELLED,
  RECIPES,
  wayOf,
  type Loot,
  type PartId,
  type RecipeId,
} from './recipes';
import { RESOURCES, type Neighbour, type Resource, type State } from './state';
import { covered } from './rooms';
import { openAround, townAt } from './town';
import { type Land } from './world';

/**
 * The first neighbouring town (P3c, docs/PLANET.md sections 10 and 13): its name, people, level,
 * trade and teaching. Where it stands is in town.ts. Only its standing with the player, and
 * when the player reached each level, are kept in the state; the rest follows from the seed,
 * the clock and the player's progress.
 */

const LEAD_SALT = 0x2f8b6c1d;
const LAG_SALT = 0x5a17e3b9;
const LINE_SALT = 0x0b4c7e21;
const WORK_SALT = 0x3d9e5f07;
const OFFER_SALT = 0x6e1f2a93;

const pick = <T>(list: readonly T[], at: number) => list[Math.floor(at * list.length)]!;

/** The town's name: "Hazelwick". */
export const townName = (land: Land) => {
  const at = townAt(land);
  return nameOfTown(land.seed, at.x, at.y);
};

const LINES = [
  'Round houses under plum-coloured roofs, and smoke rising from a long hall.',
  'A ring of round houses with pointed roofs, their doors all facing the hall.',
  'Round stone houses and a hall, with washing on the lines and children at the well.',
];

/** The one sentence that tells of the town. */
export const townLine = (land: Land) => pick(LINES, hash2(land.seed ^ LINE_SALT, 0, 0));

/** What each of its people does, and says to the player. */
const WORK = [
  {
    work: 'Keeps the hall and its fire.',
    says: 'Sit by the fire a while. The road from your place is a long one.',
  },
  {
    work: 'Trades for the town.',
    says: 'Bring what you can spare, and I will find what you are missing.',
  },
  {
    work: 'Mends tools at the forge.',
    says: 'Every old part has a name. Show me one and I will tell you it.',
  },
  { work: 'Keeps the bees and the orchard.', says: 'The honey is late this year, but sweet.' },
  { work: 'Fishes the streams.', says: 'The trout come up the stream when the nights get cold.' },
  { work: 'Weaves cloth for the town.', says: 'Wool from the hills, dyed with berries. Feel it!' },
];

/** The level of the player (docs/PLANET.md section 6): 1, then what each vehicle made opens. */
export function playerLevel(state: State): number {
  const opened = Object.entries(NEIGHBOUR.opens)
    .filter(([id]) => state.pack.includes(id))
    .map(([, level]) => level!);
  return Math.max(1, ...opened);
}

/** Notes the time of each level the player has newly reached. */
export function reach(state: State): State {
  const due = playerLevel(state) - 1 - state.reached.length;
  if (due <= 0) return state;
  return { ...state, reached: [...state.reached, ...Array<number>(due).fill(state.time)] };
}

/** How far ahead of the player the town is, in levels, and how many days it lags a new one. */
const lead = (seed: number) => pick(NEIGHBOUR.leads, hash2(seed ^ LEAD_SALT, 0, 0));
const lag = (seed: number) => pick(NEIGHBOUR.lags, hash2(seed ^ LAG_SALT, 0, 0));

/** The town's level: the player's levels reached at least its lag ago, plus its lead. */
export function townLevel(state: State): number {
  const after = lag(state.seed) * DAY_SECONDS;
  return 1 + lead(state.seed) + state.reached.filter((t) => state.time >= t + after).length;
}

/**
 * The town's hall (its centre) and its homes, as many as its level has, on open ground. None
 * stands on a cell the player's buildings cover or plans hold: saves from before the town
 * could build where it now stands, and those stay theirs.
 */
export function homesOf(state: State): { x: number; y: number; hall: boolean }[] {
  const at = townAt(state);
  const homes = NEIGHBOUR.homes[Math.min(townLevel(state), NEIGHBOUR.homes.length - 1)]!;
  const free = ({ x, y }: { x: number; y: number }) =>
    !covered(state.seed, state.buildings, x, y) && !state.plans.some((p) => p.x === x && p.y === y);
  // Nearest the hall first, so a town that grows keeps every home it had.
  return openAround(state, at)
    .filter(free)
    .slice(0, homes)
    .map((h) => ({ ...h, hall: false }))
    .concat(free(at) ? [{ ...at, hall: true }] : [])
    .reverse();
}

/** Whether a step from (x, y) to (nx, ny) goes into the town's hall or a home (walls). */
export function intoTown(state: State, x: number, y: number, nx: number, ny: number): boolean {
  const at = townAt(state);
  if (Math.hypot(nearX(at.x - x), at.y - y) > NEIGHBOUR.radius + 2) return false;
  return homesOf(state).some((h) => {
    const r = h.hall ? NEIGHBOUR.walls.hall : NEIGHBOUR.walls.home;
    const to = Math.hypot(nearX(nx - h.x), ny - h.y);
    // Anyone already inside may walk out.
    return to < r && to < Math.hypot(nearX(x - h.x), y - h.y);
  });
}

/** The people with a card: one at each of the first homes, by its door. */
export function townsfolk(state: State) {
  const at = townAt(state);
  const homes = homesOf(state).filter((h) => !h.hall);
  const names = namesAt(state.seed + 7, at.x, at.y, NEIGHBOUR.folk);
  const first = Math.floor(hash2(state.seed ^ WORK_SALT, 0, 0) * WORK.length);
  return names.map((name, i) => {
    const home = homes[i % Math.max(1, homes.length)] ?? { x: at.x, y: at.y };
    // By their door, which faces the hall.
    const [dx, dy] = [at.x - home.x, at.y - home.y];
    const d = Math.hypot(dx, dy) || 1;
    const [x, y] = [
      home.x + (NEIGHBOUR.door * dx) / d + NEIGHBOUR.aside,
      home.y + (NEIGHBOUR.door * dy) / d,
    ];
    return { name, ...WORK[(first + i) % WORK.length]!, x, y };
  });
}

/** Whether the player has made a recipe, so its parts are used up. */
function done(state: State, id: RecipeId): boolean {
  const m = RECIPES[id].makes;
  return 'tool' in m ? state.pack.includes(m.tool) : 'grow' in m ? id in state.made : false;
}

/** Whether the player still lacks a thing: a recipe not known, or a part not yet in hand. */
function lacks(state: State, loot: Loot): boolean {
  if ('recipe' in loot) return !knows(state, loot.recipe);
  const of = (Object.keys(RECIPES) as RecipeId[]).filter((id) =>
    (RECIPES[id].parts as PartId[]).includes(loot.part),
  );
  return of.some(
    (id) =>
      !done(state, id) &&
      carried(state, loot.part) < RECIPES[id].parts.filter((p) => p === loot.part).length,
  );
}

/** Things of the town's level or below the player lacks, in the town's order from the seed. */
function wanted(state: State) {
  const level = townLevel(state);
  return (
    LEVELLED.map((l, i) => ({ ...l, at: hash2(state.seed ^ OFFER_SALT, i, 0) }))
      // Only levels the town has a price for: a ship's parts lie at sea, never in a market.
      .filter((l) => l.level <= level && l.level in NEIGHBOUR.price && lacks(state, l.loot))
      .sort((a, b) => a.at - b.at)
  );
}

/** The one recipe the town would teach, or null once taught or if there is none. */
export function teaches(state: State): RecipeId | null {
  if (state.neighbour.taught) return null;
  const found = wanted(state).find((l) => 'recipe' in l.loot);
  return found && 'recipe' in found.loot ? found.loot.recipe : null;
}

/** What the town offers now, each with its fair price in stores (docs/PLANET.md section 10). */
export function offers(state: State): { loot: Loot; price: Partial<Record<Resource, number>> }[] {
  const taught = teaches(state);
  return wanted(state)
    .filter((l) => !('recipe' in l.loot) || l.loot.recipe !== taught)
    .slice(0, NEIGHBOUR.holds)
    .map((l) => ({ loot: l.loot, price: NEIGHBOUR.price[l.level as 1 | 2] }));
}

/** How far the explorer is from the town's centre, in cells. */
export const fromTown = (state: State) => {
  const at = townAt(state);
  return Math.hypot(nearX(at.x - state.me.x), at.y - state.me.y);
};

/** Whether the explorer is in the town, near enough to trade. */
export const atTown = (state: State) => fromTown(state) <= NEIGHBOUR.near;

/** The town met, if the explorer stands near enough to it for the first time. */
export function meet(state: State): Neighbour {
  if (state.neighbour.met !== null || fromTown(state) > NEIGHBOUR.meet) return state.neighbour;
  return { ...state.neighbour, met: state.time };
}

const same = (a: Loot, b: Loot) => JSON.stringify(a) === JSON.stringify(b);

/** Null if the town will trade `loot` now, otherwise the one reason it will not. */
export function cannotTrade(state: State, loot: Loot): string | null {
  if (!atTown(state)) return `Go to ${townName(state)} to trade`;
  const offer = offers(state).find((o) => same(o.loot, loot));
  if (!offer) return 'They have nothing like that to trade';
  const short = RESOURCES.find((res) => state.resources[res] < (offer.price[res] ?? 0));
  return short
    ? `Still to get: ${offer.price[short]! - state.resources[short]} more ${short}`
    : null;
}

const raise = (n: Neighbour): Neighbour => ({
  ...n,
  standing: Math.min(1, Math.round((n.standing + NEIGHBOUR.standing.trade) * 1e6) / 1e6),
  trades: n.trades + 1,
});

/** Swaps stores for a thing; a fair trade raises the town's standing with the player. */
export function trade(state: State, loot: Loot): State {
  const { price } = offers(state).find((o) => same(o.loot, loot))!;
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(price) as [Resource, number][]) resources[res] -= n;
  const got =
    'part' in loot
      ? { pack: [...state.pack, loot.part] }
      : { recipes: [...state.recipes, loot.recipe] };
  return { ...state, ...got, resources, neighbour: raise(state.neighbour) };
}

/** Null if the town will teach its recipe now, otherwise the one reason it will not. */
export function cannotLearn(state: State): string | null {
  if (!atTown(state)) return `Go to ${townName(state)} to learn from them`;
  if (state.neighbour.taught) return 'They have taught you already';
  if (!teaches(state)) return 'They know nothing you do not';
  if (state.neighbour.standing < NEIGHBOUR.standing.teach)
    return 'They will teach you when they know you better: trade with them fairly';
  return null;
}

/** The town teaches its one recipe, free, once. */
export const learn = (state: State): State => ({
  ...state,
  recipes: [...state.recipes, teaches(state)!],
  neighbour: { ...state.neighbour, taught: true },
});

const TIMES = ['', 'once', 'twice'];

/** How the town sees the player, in a word, and why (docs/PLANET.md section 13). */
export function standingOf(state: State): { word: string; why: string } {
  const { standing, trades } = state.neighbour;
  const at = NEIGHBOUR.standing;
  const word =
    standing >= at.close
      ? 'close friends'
      : standing >= at.teach
        ? 'warm'
        : standing >= at.friendly
          ? 'friendly'
          : standing >= at.wary
            ? 'wary'
            : 'cold';
  const why = trades
    ? `You have traded fairly with them ${TIMES[trades] ?? `${trades} times`}.`
    : 'You have not traded with them yet. Every people starts out friendly.';
  return { word, why };
}

/** Where the town lies from the explorer, said plainly: "far to the north-east". */
export function townWay(state: State): string {
  const at = townAt(state);
  return wayOf(nearX(at.x - state.me.x), at.y - state.me.y);
}
