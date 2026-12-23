import { BUILDING_NUMBERS, NEIGHBOUR, START, START_RESOURCES, type VehicleId } from '../balance';
import type { BuildingId } from './buildings';
import { PLANET } from '../balance';
import { chunksAround } from './planet';
import { findStart, type Land } from './world';
import type { WishId } from './wishes';
import type { Crossing } from './cross';

/**
 * Every resource, in the order the bar shows them. A material is added here alone: empty
 * stocks, caps and saves are built from this list (docs/LOOP.md, the ladder).
 */
export const RESOURCES = [
  'wood',
  'stone',
  'food',
  'supplies',
  'bricks',
  'ore',
  'metal',
  'tin',
] as const;
export type Resource = (typeof RESOURCES)[number];
export type Resources = Record<Resource, number>;
/** The four every world has from the start; materials join them as the world climbs. */
export const BASICS: readonly Resource[] = ['wood', 'stone', 'food', 'supplies'];

/** A building on the map. Its type id is written into saves and never changes meaning. */
export interface Placed {
  type: BuildingId;
  x: number;
  y: number;
  /** Set by the player: it takes no helpers and makes nothing. Absent means working. */
  resting?: true;
  /** A raised landmark's level, 2 or more. Absent means 1. */
  level?: number;
  /** It has grown into the next cell along its length (step 5, rooms). Absent means one cell. */
  wide?: true;
  /** Its helper was told to leave it as it is: they never improve it (P2). Absent means they may. */
  asIs?: true;
  /** How deep it stands: a mine below (run 3, cycle 3). Absent means on the surface. */
  depth?: number;
}

/**
 * A helper's own improvement of the building they live or work in (docs/PLANET.md section 10):
 * it brings the building on (x, y) up to level `to`. It fills only from what no plan of the
 * player's waits for.
 */
export interface Work {
  x: number;
  y: number;
  to: number;
  /** When the helper started, in game seconds. */
  since: number;
  /** What the stores have moved into it so far. */
  delivered: Partial<Resources>;
}

/**
 * A building waiting for its materials (REWORK R2). It holds its cell and counts as no
 * building for any other rule until what it was given meets its cost.
 */
export interface Plan {
  type: BuildingId;
  x: number;
  y: number;
  /** What the stores have moved into it so far. */
  delivered: Partial<Resources>;
}

/**
 * A scout's trip into the mist (REWORK R3), in the order the player sent them. It waits in
 * its scout's queue until the scout is home and the supplies are in, then sets out.
 */
export interface Trip {
  /** The mist cell the player sent the scout to. */
  x: number;
  y: number;
  /** Where the scout lives: an explorer camp, or the start cell while no camp stands. */
  home: [number, number];
  /** Once under way: when the scout set out, in game seconds. */
  left?: number;
  /** Once under way: the cells walked to the place, from home; back the same way. */
  path?: [number, number][];
  /** Once under way: how far around them the scout sees as they walk. */
  sees?: number;
  /** Once under way: how many cells of the path the scout has reached. */
  walked?: number;
}

/** A place a scout came upon, for the journal (REWORK R3). */
export interface Entry {
  x: number;
  y: number;
  /** The day it was found. */
  day: number;
  /** Who found it. */
  by: string;
  /** How deep it lies, for a sight below (run 3, cycle 2); absent on the surface. */
  depth?: number;
}

/**
 * The player's character (docs/PLANET.md section 5): where they stand in game cells, which
 * may lie between cells, and which way they face, in radians from +y toward +x. It changes
 * only through actions; the drawing smooths between them.
 */
export interface Me {
  x: number;
  y: number;
  facing: number;
  /** How far below the surface they stand, in levels: absent on the surface (run 3, caves). */
  depth?: number;
}

/** The whole game state: one plain, serializable object. */
export interface State extends Land {
  /** Real seconds the world has run since it began. */
  time: number;
  resources: Resources;
  /** What the explorer carries; the stores above stay at camp (bag.ts). */
  bag: Partial<Resources>;
  /** Lifetime totals produced, by buildings and by gathering. */
  produced: Resources;
  /** Buildings in the order they were built; helpers are handed out in this order. */
  buildings: Placed[];
  /** Plans in the order stock goes to them. */
  plans: Plan[];
  /** Insight ids in the order they were discovered. */
  insights: string[];
  /** Scouts' trips, waiting and under way, in the order they were sent. */
  trips: Trip[];
  /** How many trips have reached their place: what insights count as explorations. */
  explored: number;
  /** Places scouts came upon, in the order they were found. */
  journal: Entry[];
  /** The age the world is in; ties between leans keep it (SPEC section 16). */
  age: string;
  /** Tiles whose find has been searched, as "x,y"; an old working below as "depth:x,y". */
  found: string[];
  /** Cave cells the explorer dug open, as "depth:x,y" (run 3, cycle 2). */
  dug: string[];
  /** Forest and rock tiles cleared to grass, as "x,y" (SPEC section 11a). */
  cleared: string[];
  /** Cells gathered by hand, as "x,y", and the game time each was spent, oldest first. */
  spent: [cell: string, at: number][];
  /**
   * Cells cut by hand part of the way (cut.ts), as "x,y", or "depth:x,y" below: pieces down, and
   * blows struck at the next. Oldest first.
   */
  cut: Record<string, { down: number; blows: number }>;
  /** What was cut and still lies on the ground, oldest first. */
  drops: Drop[];
  /** Water the explorer can walk over, by cell "x,y": what lies there (cross.ts). */
  crossings: Record<string, Crossing>;
  /** The year (0 is the first) of the latest winter the food ran out in; absent if never. */
  hungryWinter?: number;
  /** Knowledge taught and not yet put into a study (docs/EVOLVE.md, E2). */
  knowledge: number;
  /** The study knowledge goes to, or null. */
  studying: string | null;
  /** Knowledge put into each study so far; kept when another is chosen. */
  progress: Record<string, number>;
  /** The character. */
  me: Me;
  /** Chunks of the planet the player has seen, in the order seen (planet.ts, chunkOf). */
  mapped: number[];
  /** Tools and parts the explorer carries, as ids; a part may be carried more than once. */
  pack: string[];
  /** Recipes found, in the order found; those known from the start are not listed. */
  recipes: string[];
  /** Helpers' improvements of their own buildings, in the order they started (P2). */
  works: Work[];
  /** Improvement recipes made, each with the game time it was made (P2). */
  made: Record<string, number>;
  /** Each vehicle made and where it stands; the one ridden goes with the explorer (P3a). */
  vehicles: Partial<Record<VehicleId, { x: number; y: number }>>;
  /** The vehicle the explorer is on, or null (P3a). */
  riding: VehicleId | null;
  /** The goods the van holds, on their way to a far plan (P3b). */
  cargo: Partial<Resources>;
  /** The explorer's warmth and fullness, each 0 (run out) to 1 (whole) (step 3, the night). */
  body: { warmth: number; fullness: number };
  /** The game time the player reached each level from 2 up, in order (P3c). */
  reached: number[];
  /** The first neighbouring town and how it stands with the player (P3c). */
  neighbour: Neighbour;
  /** How each town after the first stands with the player: town 1, across the sea, first. */
  towns: Neighbour[];
  /** The first step on each land across the sea, where and on which day (run 1, the seas). */
  landfalls: { x: number; y: number; day: number }[];
  /**
   * Each helper's standing with the player, by the cell "x,y" of the building they live or
   * work in; only those the player has moved (run 2, cycle 3).
   */
  people: Record<string, Standing>;
  /**
   * Who walks with the explorer, by their home and place in it, "x,y,k", and the nearest place
   * that answers their wish; or null (wishes.ts).
   */
  companion: { at: string; goal: { x: number; y: number } | null } | null;
  /** Everyone whose wish came true, by "x,y,k": their calling, and where and when. */
  callings: Record<string, Calling>;
  /** Watchtowers with a guard posted, as "x,y" (run 2, cycle 4). */
  guards: string[];
  /** The game time the player last came back from away: pilfering waits a day after it. */
  homeSince: number;
  /** Stores taken at night by a wronged town, newest last, at most WATCH.kept. */
  pilfers: Pilfer[];
}

/** Something cut that lies on the ground until the explorer walks over it. */
export interface Drop {
  x: number;
  y: number;
  res: Resource;
  n: number;
  /** How deep it lies; absent on the surface. */
  depth?: number;
}

/** A wish that came true: whose, which (wishes.ts, WISHES), on which day and where. */
export interface Calling {
  name: string;
  wish: WishId;
  day: number;
  place: string;
}

/** One night's pilfering: which night (nights passed), its day, and the line said. */
export interface Pilfer {
  night: number;
  day: number;
  line: string;
}

/** Something the player did that raised or lowered a standing, and on which day. */
export interface Act {
  day: number;
  cause: string;
  delta: number;
}

/** A standing, 0 to 1, and what moved it, newest last, at most NEIGHBOUR.acts. */
export interface Standing {
  standing: number;
  acts: Act[];
}

/** How the first neighbouring town stands with the player (P3c, docs/PLANET.md section 13). */
export interface Neighbour extends Standing {
  /** The game time the explorer first came to it, or null. */
  met: number | null;
  /** Fair trades made with it. */
  trades: number;
  /** Whether it has taught the player its recipe. */
  taught: boolean;
  /** The step of trouble last said: 0 none, 1 a complaint, 2 closed (run 2, cycle 2). */
  told: number;
}

export const noResources = (): Resources =>
  Object.fromEntries(RESOURCES.map((res) => [res, 0])) as Resources;

/** Whether the player knows a resource: a basic, or a material they have or something makes. */
export function known(state: State, res: Resource): boolean {
  return (
    BASICS.includes(res) ||
    state.resources[res] > 0 ||
    state.produced[res] > 0 ||
    state.buildings.some((b) => {
      const n = BUILDING_NUMBERS[b.type] as { produces?: object; machine?: { makes: object } };
      return res in (n.produces ?? {}) || res in (n.machine?.makes ?? {});
    })
  );
}

/** A new world: start tile found, start area revealed, starting resources. */
export function newWorld(seed: number): State {
  const origin = findStart(seed);
  return {
    seed,
    origin,
    reveals: [[0, 0, START.revealRadius]],
    time: 0,
    resources: { ...START_RESOURCES },
    bag: {},
    produced: noResources(),
    buildings: [],
    plans: [],
    insights: [],
    trips: [],
    explored: 0,
    journal: [],
    age: 'first',
    found: [],
    cleared: [],
    dug: [],
    spent: [],
    cut: {},
    drops: [],
    crossings: {},
    knowledge: 0,
    studying: null,
    progress: {},
    me: { x: 0, y: 0, facing: 0 },
    mapped: chunksAround(origin.x, origin.y, PLANET.sight),
    pack: [],
    recipes: [],
    body: { warmth: 1, fullness: 1 },
    works: [],
    made: {},
    vehicles: {},
    riding: null,
    cargo: {},
    reached: [],
    neighbour: {
      met: null,
      standing: NEIGHBOUR.standing.start,
      trades: 0,
      taught: false,
      acts: [],
      told: 0,
    },
    towns: [
      {
        met: null,
        standing: NEIGHBOUR.standing.start,
        trades: 0,
        taught: false,
        acts: [],
        told: 0,
      },
    ],
    landfalls: [],
    people: {},
    companion: null,
    callings: {},
    guards: [],
    homeSince: 0,
    pilfers: [],
  };
}
