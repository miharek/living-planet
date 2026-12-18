import { DAY_SECONDS, NEIGHBOUR, TOWNS } from '../balance';
import { hash2 } from './hash';
import { namesAt, placeName, townName as nameOfTown, woodName } from './names';
import { findAt } from './finds';
import { clock } from './time';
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
import { natural, type Land } from './world';

/**
 * The neighbouring towns (P3c, docs/PLANET.md sections 10 and 13; run 1, cycle 4): each one's
 * name, people, level, trade and teaching, by its index in TOWNS, 0 the first. Where each
 * stands is in town.ts. Only its standing with the player, and when the player reached each
 * level, are kept in the state; the rest follows from the seed, the clock and the player's
 * progress.
 */

const LEAD_SALT = 0x2f8b6c1d;
const LAG_SALT = 0x5a17e3b9;
const LINE_SALT = 0x0b4c7e21;
const WORK_SALT = 0x3d9e5f07;
const OFFER_SALT = 0x6e1f2a93;

const pick = <T>(list: readonly T[], at: number) => list[Math.floor(at * list.length)]!;

/** The seed as town `t` uses it: its own salt, none for the first, so its choices are its own. */
const seedOf = (land: Land, t: number) => land.seed ^ TOWNS[t]!.salt;

/** How town `t` stands with the player. */
export const bondOf = (state: State, t: number): Neighbour =>
  t ? state.towns[t - 1]! : state.neighbour;

/** The state with town `t`'s standing changed. */
const withBond = (state: State, t: number, n: Neighbour): State =>
  t
    ? { ...state, towns: state.towns.map((b, i) => (i === t - 1 ? n : b)) }
    : { ...state, neighbour: n };

/** The town's name: "Hazelwick". */
export const townName = (land: Land, t = 0) => {
  const at = townAt(land, t);
  return nameOfTown(land.seed, at.x, at.y);
};

/** The one sentence that tells of the town. */
export const townLine = (land: Land, t = 0) =>
  pick(TOWNS[t]!.lines, hash2(seedOf(land, t) ^ LINE_SALT, 0, 0));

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
const lead = (land: Land, t: number) =>
  pick(TOWNS[t]!.leads, hash2(seedOf(land, t) ^ LEAD_SALT, 0, 0));
const lag = (land: Land, t: number) =>
  pick(TOWNS[t]!.lags, hash2(seedOf(land, t) ^ LAG_SALT, 0, 0));

/** The town's level: the player's levels reached at least its lag ago, plus its lead. */
export function townLevel(state: State, t = 0): number {
  const after = lag(state, t) * DAY_SECONDS;
  return 1 + lead(state, t) + state.reached.filter((r) => state.time >= r + after).length;
}

/**
 * The town's hall (its centre) and its homes, as many as its level has, on open ground. None
 * stands on a cell the player's buildings cover or plans hold: saves from before the town
 * could build where it now stands, and those stay theirs.
 */
export function homesOf(state: State, t = 0): { x: number; y: number; hall: boolean }[] {
  const at = townAt(state, t);
  const homes = NEIGHBOUR.homes[Math.min(townLevel(state, t), NEIGHBOUR.homes.length - 1)]!;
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

/** Whether a step from (x, y) to (nx, ny) goes into a town's hall or a home (walls). */
export function intoTown(state: State, x: number, y: number, nx: number, ny: number): boolean {
  const t = TOWNS.findIndex((_, i) => {
    const at = townAt(state, i);
    return Math.hypot(nearX(at.x - x), at.y - y) <= NEIGHBOUR.radius + 2;
  });
  if (t < 0) return false;
  return homesOf(state, t).some((h) => {
    const r = h.hall ? NEIGHBOUR.walls.hall : NEIGHBOUR.walls.home;
    const to = Math.hypot(nearX(nx - h.x), ny - h.y);
    // Anyone already inside may walk out.
    return to < r && to < Math.hypot(nearX(x - h.x), y - h.y);
  });
}

/** The people with a card: one at each of the first homes, by its door. */
export function townsfolk(state: State, t = 0) {
  const at = townAt(state, t);
  const homes = homesOf(state, t).filter((h) => !h.hall);
  const names = namesAt(state.seed + 7, at.x, at.y, NEIGHBOUR.folk);
  const WORK = TOWNS[t]!.work;
  const first = Math.floor(hash2(seedOf(state, t) ^ WORK_SALT, 0, 0) * WORK.length);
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
function wanted(state: State, t: number) {
  const level = townLevel(state, t);
  const { price } = TOWNS[t]!;
  return (
    LEVELLED.map((l, i) => ({ ...l, at: hash2(seedOf(state, t) ^ OFFER_SALT, i, 0) }))
      // Only levels the town has a price for: the first holds no ship's parts.
      .filter((l) => l.level <= level && l.level in price && lacks(state, l.loot))
      .sort((a, b) => a.at - b.at)
  );
}

/** The one recipe the town would teach, or null once taught or if there is none. */
export function teaches(state: State, t = 0): RecipeId | null {
  if (bondOf(state, t).taught) return null;
  const found = wanted(state, t).find((l) => 'recipe' in l.loot);
  return found && 'recipe' in found.loot ? found.loot.recipe : null;
}

/** What the town offers now, each with its fair price in stores (docs/PLANET.md section 10). */
export function offers(
  state: State,
  t = 0,
): { loot: Loot; price: Partial<Record<Resource, number>> }[] {
  const taught = teaches(state, t);
  return wanted(state, t)
    .filter((l) => !('recipe' in l.loot) || l.loot.recipe !== taught)
    .slice(0, NEIGHBOUR.holds)
    .map((l) => ({ loot: l.loot, price: dearer(state, t, TOWNS[t]!.price[l.level]!) }));
}

/** A price as town `t` asks it now: dearer while it complains (run 2, cycle 2). */
function dearer(state: State, t: number, price: Partial<Record<Resource, number>>) {
  if (troubleOf(state, t) !== 'complaint') return price;
  return Object.fromEntries(
    Object.entries(price).map(([res, n]) => [res, Math.ceil(n * NEIGHBOUR.complaintPrice)]),
  ) as Partial<Record<Resource, number>>;
}

const TROUBLE = ['none', 'complaint', 'closed'] as const;
export type Trouble = (typeof TROUBLE)[number];

/** How far trouble with town `t` has gone: 0 none, 1 a complaint, 2 closed. */
function stepOf(state: State, t: number): number {
  const { standing } = bondOf(state, t);
  const at = NEIGHBOUR.standing;
  return standing < at.cold ? 2 : standing < at.wary ? 1 : 0;
}

/** Whether town `t` complains of the player or has closed its market to them, from standing. */
export const troubleOf = (state: State, t = 0): Trouble => TROUBLE[stepOf(state, t)]!;

/** The latest wrong done to town `t`, as it says it: "you felled trees in the Alder Wood". */
function grievance(state: State, t: number): string {
  const cause = bondOf(state, t).acts.findLast((a) => a.delta < 0)?.cause ?? 'You wronged them.';
  return `${cause[0]!.toLowerCase()}${cause.slice(1)}`.replace(/\.$/, '');
}

/** The reason town `t` will not trade or teach while its market is closed. */
const closedWhy = (state: State, t: number) =>
  `${townName(state, t)}'s market is closed to you: ${grievance(state, t)}`;

/** What town `t` says of the trouble it is in with the player, or null if none. */
export function troubleLine(state: State, t = 0): string | null {
  const step = troubleOf(state, t);
  if (step === 'none') return null;
  return step === 'closed'
    ? `${closedWhy(state, t)}.`
    : `${townName(state, t)} complains: ${grievance(state, t)}.`;
}

/**
 * Each town's step of trouble said once, as it is reached: kept as one of its acts, so the
 * toast, the journal and the away report all have it. A step back down is noted silently.
 */
export function tell(state: State): State {
  let s = state;
  TOWNS.forEach((_, t) => {
    const n = bondOf(s, t);
    const step = stepOf(s, t);
    if (step === n.told) return;
    const said = step > n.told ? remember(s, n, troubleLine(s, t)!, 0) : n;
    s = withBond(s, t, { ...said, told: step });
  });
  return s;
}

/** The stores asked for, or the first one still short: "Still to get: 20 more wood". */
function stillToGet(state: State, price: Partial<Record<Resource, number>>): string | null {
  const short = RESOURCES.find((res) => state.resources[res] < (price[res] ?? 0));
  return short ? `Still to get: ${price[short]! - state.resources[short]} more ${short}` : null;
}

const AMENDS = 'Amends made.';

/** The amends town `t` asks: stores per point of standing lost to wrongs since the last. */
export function amendsOf(state: State, t = 0): Partial<Record<Resource, number>> {
  const { acts } = bondOf(state, t);
  const since = acts.slice(acts.findLastIndex((a) => a.cause === AMENDS) + 1);
  const harm = since.reduce((sum, a) => sum + Math.max(0, -a.delta), 0);
  return Object.fromEntries(
    Object.entries(NEIGHBOUR.amends).map(([res, per]) => [
      res,
      // Rounded first, so 9 wrongs of 0.05 ask 90, not 91.
      Math.ceil(Math.round(harm * per * 1e6) / 1e6),
    ]),
  ) as Partial<Record<Resource, number>>;
}

/** Null if the player can make amends to town `t` now, otherwise the one reason not. */
export function cannotAmend(state: State, t = 0): string | null {
  if (!atTown(state, t)) return `Go to ${townName(state, t)} to make amends`;
  if (troubleOf(state, t) === 'none') return 'They hold nothing against you';
  return stillToGet(state, amendsOf(state, t));
}

/** Gives the gift town `t` asked: its standing back to friendly, and the amends kept. */
export function amend(state: State, t = 0): State {
  const price = amendsOf(state, t);
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(price) as [Resource, number][]) resources[res] -= n;
  const n = bondOf(state, t);
  const up = Math.max(0, NEIGHBOUR.standing.friendly - n.standing);
  return withBond({ ...state, resources }, t, { ...remember(state, n, AMENDS, up), told: 0 });
}

/** How far the explorer is from the town's centre, in cells. */
export const fromTown = (state: State, t = 0) => {
  const at = townAt(state, t);
  return Math.hypot(nearX(at.x - state.me.x), at.y - state.me.y);
};

/** Whether the explorer is in the town, near enough to trade. */
export const atTown = (state: State, t = 0) => fromTown(state, t) <= NEIGHBOUR.near;

/** The town the explorer is in, met and near enough to trade, or null. */
export function visiting(state: State): number | null {
  const t = TOWNS.findIndex((_, i) => bondOf(state, i).met !== null && atTown(state, i));
  return t < 0 ? null : t;
}

/** Each town met, if the explorer stands near enough to it for the first time. */
export function meet(state: State): Pick<State, 'neighbour' | 'towns'> {
  let s = state;
  TOWNS.forEach((_, t) => {
    if (bondOf(s, t).met === null && fromTown(s, t) <= NEIGHBOUR.meet)
      s = withBond(s, t, { ...bondOf(s, t), met: s.time });
  });
  return { neighbour: s.neighbour, towns: s.towns };
}

const same = (a: Loot, b: Loot) => JSON.stringify(a) === JSON.stringify(b);

/** Null if the town will trade `loot` now, otherwise the one reason it will not. */
export function cannotTrade(state: State, loot: Loot, t = 0): string | null {
  if (!atTown(state, t)) return `Go to ${townName(state, t)} to trade`;
  if (troubleOf(state, t) === 'closed') return closedWhy(state, t);
  const offer = offers(state, t).find((o) => same(o.loot, loot));
  if (!offer) return 'They have nothing like that to trade';
  return stillToGet(state, offer.price);
}

/** The bond with its standing moved by `delta` and the cause kept, newest last. */
const remember = (state: State, n: Neighbour, cause: string, delta: number): Neighbour => ({
  ...n,
  standing: Math.min(1, Math.max(0, Math.round((n.standing + delta) * 1e6) / 1e6)),
  acts: [...n.acts, { day: clock(state).day, cause, delta }].slice(-NEIGHBOUR.acts),
});

const raise = (state: State, n: Neighbour): Neighbour => ({
  ...remember(state, n, 'A fair trade.', NEIGHBOUR.standing.trade),
  trades: n.trades + 1,
});

/** Swaps stores for a thing; a fair trade raises the town's standing with the player. */
export function trade(state: State, loot: Loot, t = 0): State {
  const { price } = offers(state, t).find((o) => same(o.loot, loot))!;
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(price) as [Resource, number][]) resources[res] -= n;
  const got =
    'part' in loot
      ? { pack: [...state.pack, loot.part] }
      : { recipes: [...state.recipes, loot.recipe] };
  return withBond({ ...state, ...got, resources }, t, raise(state, bondOf(state, t)));
}

/** Null if the town will teach its recipe now, otherwise the one reason it will not. */
export function cannotLearn(state: State, t = 0): string | null {
  if (!atTown(state, t)) return `Go to ${townName(state, t)} to learn from them`;
  if (troubleOf(state, t) === 'closed') return closedWhy(state, t);
  if (bondOf(state, t).taught) return 'They have taught you already';
  if (!teaches(state, t)) return 'They know nothing you do not';
  if (bondOf(state, t).standing < TOWNS[t]!.teach)
    return 'They will teach you when they know you better: trade with them fairly';
  return null;
}

/** The town teaches its one recipe, free, once. */
export const learn = (state: State, t = 0): State =>
  withBond({ ...state, recipes: [...state.recipes, teaches(state, t)!] }, t, {
    ...bondOf(state, t),
    taught: true,
  });

/** How the town sees the player, in a word, and why (docs/PLANET.md section 13). */
export function standingOf(state: State, t = 0): { word: string; why: string } {
  const { standing, acts } = bondOf(state, t);
  const at = NEIGHBOUR.standing;
  const word =
    standing >= at.close
      ? 'close friends'
      : standing >= TOWNS[t]!.teach
        ? 'warm'
        : standing >= at.friendly
          ? 'friendly'
          : standing >= at.wary
            ? 'wary'
            : 'cold';
  return { word, why: acts.at(-1)?.cause ?? 'Every people starts out friendly.' };
}

/** Where the town lies from the explorer, said plainly: "far to the north-east". */
export function townWay(state: State, t = 0): string {
  const at = townAt(state, t);
  return wayOf(nearX(at.x - state.me.x), at.y - state.me.y);
}

/** Town `t`'s own ground (run 2, cycle 1): within `r` cells of its hall. */
export function groundOf(land: Land, t = 0): { x: number; y: number; r: number } {
  return { ...townAt(land, t), r: NEIGHBOUR.ground };
}

/** The name of town `t`'s ground: "the Alder Wood of Hazelwick". */
export function groundName(land: Land, t = 0): string {
  const at = townAt(land, t);
  return `${woodName(land.seed, at.x, at.y)} of ${townName(land, t)}`;
}

/** The town whose ground (x, y) lies in, or null. */
export function groundAt(land: Land, x: number, y: number): number | null {
  const t = TOWNS.findIndex((_, i) => {
    const g = groundOf(land, i);
    return Math.hypot(nearX(x - g.x), y - g.y) <= g.r;
  });
  return t < 0 ? null : t;
}

/** Each wrong done in a town's ground: what the player did, and what the town would not like. */
const WRONGS: Record<string, { did: string; done: string }> = {
  forest: { did: 'felled trees in', done: 'felled' },
  rock: { did: 'broke stone in', done: 'broken' },
  ore: { did: 'mined ore in', done: 'mined' },
  water: { did: 'fished in', done: 'fished' },
  grass: { did: 'picked food in', done: 'picked' },
  clear: { did: 'cleared land in', done: 'cleared' },
  search: { did: 'searched', done: 'searched' },
};

/** A town's ground with the wrong `cause` done at (x, y) (a terrain gathered, clear or search). */
export function wrongAt(state: State, x: number, y: number, cause: string): State {
  const t = groundAt(state, x, y);
  const wrong = WRONGS[cause];
  if (t === null || !wrong) return state;
  const at = townAt(state, t);
  const wood = woodName(state.seed, at.x, at.y);
  const find = findAt(state, x, y);
  const did =
    cause === 'search' && find
      ? `searched ${placeName(state, find, x, y).replace(/^The /, 'the ')} in`
      : wrong.did;
  const n = remember(state, bondOf(state, t), `You ${did} ${wood}.`, -NEIGHBOUR.standing.wrong);
  return withBond(state, t, n);
}

/** What the tile sheet says before a wrong is done at (x, y), or null outside any ground. */
export function groundNote(state: State, x: number, y: number, cause: string): string | null {
  const t = groundAt(state, x, y);
  const wrong = WRONGS[cause];
  if (t === null || !wrong) return null;
  const name = groundName(state, t);
  return `This is ${name}. They will not like it ${wrong.done}.`;
}

const STONE_SALT = 0x2c71e5a3;

/** Boundary stones round town `t`'s ground, on land, each a little off the ring. */
export function stonesOf(land: Land, t = 0): { x: number; y: number }[] {
  const { x, y, r } = groundOf(land, t);
  const n = NEIGHBOUR.stones;
  return Array.from({ length: n }, (_, i) => {
    const a = ((i + hash2(land.seed ^ STONE_SALT, i, t) * 0.5) / n) * 2 * Math.PI;
    const d = r + 0.2 + hash2(land.seed ^ STONE_SALT, t, i) * 0.4;
    return { x: x + Math.cos(a) * d, y: y + Math.sin(a) * d };
  }).filter((p) => natural(land, Math.round(p.x), Math.round(p.y)) !== 'water');
}
