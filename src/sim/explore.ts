import { BUILDINGS, caps, idle, type BuildingId } from './buildings';
import { effectiveRates, hunger, rates, warmth, wellFed } from './economy';
import { EXPLORE, TOWNS } from '../balance';
import { bondOf } from './neighbour';
import { linked, makesOf, outletOf } from './machines';
import { placeName } from './names';
import {
  noResources,
  RESOURCES,
  type Entry,
  type Resource,
  type Resources,
  type State,
} from './state';
import { nights, season, untilNextSeason, type Season } from './time';

/** Supplies it costs to explore at (x, y) (SPEC section 14). */
export function exploreCost(x: number, y: number): number {
  return EXPLORE.base + EXPLORE.step * Math.floor(Math.hypot(x, y) / EXPLORE.every);
}

/** How many trips scouts have made to their place (REWORK R3). */
export const explorations = (state: State) => state.explored;

export interface AwayReport {
  seconds: number;
  gained: Resources;
  nights: number;
  /** Insights discovered in the meantime. */
  learned: string[];
  /** Food eaten from the store and from what was made. */
  eaten: number;
  /** Firewood burned from the store and from what was cut. */
  burned: number;
  /** Whether people are hungry now: no food left, and less made than they eat. */
  hungry: boolean;
  /** Whether people are cold now: no firewood left, and less cut than they burn. */
  cold: boolean;
  /** The season now, if it is not the one the player left in. */
  season: Season | null;
  /** How many winters began in the meantime. */
  winters: number;
  /** Whether it is now a spring after a winter the food lasted through. */
  fed: boolean;
  /** Resources that reached their cap, so the store stopped what was made. */
  full: Resource[];
  /**
   * About how many seconds after leaving the last of the full stores filled, from the rates
   * at leaving; 0 if they were full already, null if none filled.
   */
  filledAfter: number | null;
  /** Kinds of building standing idle for want of a helper, once each, in build order. */
  idle: BuildingId[];
  /** Plans that became buildings in the meantime, in the order they were finished. */
  finished: BuildingId[];
  /** What wronged towns said in the meantime: complaints and markets closed (run 2, cycle 2). */
  complaints: string[];
  /** Places scouts came upon in the meantime, in the order they were found. */
  discovered: Entry[];
  /** What machines made in the meantime: only they make these while the explorer is away. */
  machined: Partial<Resources>;
  /** Ore the furnaces smelted in the meantime. */
  smelted: number;
  /** What each cave's mines sent up in the meantime, by the cave's name (run 3, cycle 3). */
  mined: { cave: string; res: Resource; n: number }[];
}

function wintersBetween(from: number, to: number): number {
  let count = 0;
  for (let t = from + untilNextSeason({ time: from }); t <= to; t += untilNextSeason({ time: t }))
    if (season({ time: t }) === 'winter') count++;
  return count;
}

const same = (a: object, b: object) => JSON.stringify(a) === JSON.stringify(b);

/** What happened between two states of the same world (SPEC section 13). */
export function awayReport(before: State, after: State): AwayReport {
  const gained = noResources();
  const standing = idle(after);
  const seconds = after.time - before.time;
  const net = effectiveRates(before);
  // Every store at its cap that something is made for, full before leaving or not.
  const full = RESOURCES.filter(
    (res) => rates(after)[res] > 0 && after.resources[res] >= caps(after)[res],
  );
  for (const res of RESOURCES) gained[res] = after.produced[res] - before.produced[res];
  return {
    seconds,
    gained,
    nights: nights(after) - nights(before),
    learned: after.insights.filter((id) => !before.insights.includes(id)),
    eaten: Math.max(0, before.resources.food + gained.food - after.resources.food),
    burned: Math.max(0, before.resources.wood + gained.wood - after.resources.wood),
    hungry: hunger(after) < 1,
    cold: warmth(after) < 1,
    season: season(after) === season(before) ? null : season(after),
    winters: wintersBetween(before.time, after.time),
    fed: wellFed(after),
    full,
    filledAfter: full.length
      ? Math.max(
          ...full.map((res) => {
            const room = caps(before)[res] - before.resources[res];
            const perSecond = net[res] / 60;
            if (room <= 0) return 0;
            return perSecond > 0 ? Math.min(seconds, room / perSecond) : seconds;
          }),
        )
      : null,
    idle: [...new Set(after.buildings.filter((_, i) => standing[i]).map((b) => b.type))],
    finished: after.buildings
      .filter((b) => before.plans.some((p) => p.x === b.x && p.y === b.y && p.type === b.type))
      .map((b) => b.type),
    discovered: after.journal.slice(before.journal.length),
    complaints: TOWNS.flatMap((_, t) =>
      bondOf(after, t)
        .acts.filter((a) => a.delta === 0 && !bondOf(before, t).acts.some((b) => same(a, b)))
        .map((a) => a.cause),
    ),
    smelted: Math.max(0, before.resources.ore + gained.ore - after.resources.ore),
    mined: minedBy(after, gained),
    // Mines are said by their cave instead.
    machined: Object.fromEntries(
      [
        ...new Set(
          after.buildings
            .filter((b) => BUILDINGS[b.type].machine && !BUILDINGS[b.type].onSeam)
            .flatMap((b) => Object.keys(makesOf(after, b))),
        ),
      ]
        .filter((res) => gained[res as Resource] >= 1)
        .map((res) => [res, gained[res as Resource]]),
    ),
  };
}

/**
 * What the mines of each cave sent up: of all that linked machines made of a thing, the
 * share their rates make. Linked is as of coming back.
 */
function minedBy(after: State, gained: Resources): AwayReport['mined'] {
  const on = linked(after);
  const rate = noResources();
  const caves = new Map<string, { cave: string; res: Resource; rate: number }>();
  after.buildings.forEach((b, i) => {
    if (!on[i]) return;
    for (const [res, n] of Object.entries(makesOf(after, b)) as [Resource, number][]) {
      rate[res] += n;
      const mouth = outletOf(after, b);
      if (!mouth) continue;
      const cave = placeName(after, 'cave', mouth.x, mouth.y);
      const k = `${cave} ${res}`;
      caves.set(k, { cave, res, rate: (caves.get(k)?.rate ?? 0) + n });
    }
  });
  return [...caves.values()]
    .map(({ cave, res, rate: r }) => ({ cave, res, n: (gained[res] * r) / rate[res] }))
    .filter((m) => m.n >= 1);
}
