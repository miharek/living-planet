/** Every tunable game number lives here (CLAUDE.md rule 6). */

/** Game hour a new world starts at (SPEC section 9). */
export const START_HOUR = 8;

/** Each phase lasts until its end hour; after the last one it is night again (SPEC section 9). */
export const PHASE_ENDS = [
  { until: 5, phase: 'night' },
  { until: 7.5, phase: 'dawn' },
  { until: 11, phase: 'morning' },
  { until: 14, phase: 'midday' },
  { until: 17, phase: 'afternoon' },
  { until: 19, phase: 'golden hour' },
  { until: 20.5, phase: 'dusk' },
] as const;

/** Noise octaves for elevation and moisture: weight, and size of one noise cell in tiles (SPEC section 8). */
export const OCTAVES = [
  { weight: 0.55, scale: 9 },
  { weight: 0.3, scale: 4 },
  { weight: 0.15, scale: 2 },
] as const;

/** Terrain thresholds, tuned so 100,000 tiles land near the SPEC section 8 target shares. */
export const TERRAIN = {
  waterBelow: 0.377,
  sandBelow: 0.4,
  rockAbove: 0.667,
  forestMoistureAbove: 0.538,
};

/**
 * The home planet (docs/PLANET.md section 4): a map of cells that wraps east to west, with ice
 * at both poles. Noise is sampled on a sphere of radius width / 2π, so a cell is one unit.
 */
export const PLANET = {
  width: 8192,
  height: 4096,
  /** Explored land is kept by chunks this many cells a side. */
  chunk: 16,
  /** Cells around the character that count as seen while walking. */
  sight: 20,
  /** Past this latitude, in degrees, lies ice that cannot be crossed. */
  iceFrom: 72,
  /** A new world starts between these latitudes, north or south. */
  startLatitudes: [30, 50],
  /** Continents: octaves of noise over thousands of cells, and the share of the sea. */
  continents: [
    { weight: 0.55, scale: 1100 },
    { weight: 0.3, scale: 420 },
    { weight: 0.15, scale: 140 },
  ],
  seaBelow: 0.5,
  /** Continent noise this far over the sea is beach. */
  coast: 0.008,
  /** Continent noise this far over the sea starts to raise mountains. */
  mountainsFrom: 0.16,
  /** Lakes stay within regions where this noise, over hundreds of cells, is low. */
  lakes: [{ weight: 1, scale: 90 }],
  lakesBelow: 0.48,
  /** Rivers follow the middle line of this noise, narrow and winding. */
  rivers: [
    { weight: 0.7, scale: 260 },
    { weight: 0.3, scale: 70 },
  ],
  riverWidth: 0.0045,
  /** Dry belts, by distance from the equator in degrees, turn open land to sand where dry. */
  dryLatitudes: [15, 35],
  dryBelow: 0.47,
  /** Sea within this much continent noise under the sea level is shallow: a boat floats there. */
  shallow: 0.008,
} as const;

/** The land drawn around the character: a disc this many cells across, moved in steps. */
export const VIEW = {
  radius: 32,
  step: 6,
  /** The nearest-thing button reaches this far from the character, in cells. */
  reach: 1.6,
  /** A way to a tapped place is looked for this far round the character, in cells. */
  way: 20,
  /** Walk actions are sent this often while the player asks to walk, in seconds. */
  tick: 0.1,
};

/** How the character moves (docs/PLANET.md section 5): about an hour to walk around the world. */
export const WALK = {
  /** Cells a second on foot. */
  speed: 2.2,
  /** The longest a single walk action may last, in seconds. */
  longest: 1,
  /** Land within this many cells of where the explorer walks becomes explored (P1b). */
  sees: 6,
  /** A new stretch is explored once the explored land reaches less than this past them. */
  revealGap: 3,
};

/** What a new world reveals and guarantees in sight of its start tile (SPEC section 8). */
export const START = {
  revealRadius: 3,
  nearRadius: 3,
  minForest: 3,
  minWater: 4,
  minRock: 1,
  /** Grass and sand cells in sight of the start: room for a town (docs/PLANET.md, P1a). */
  minOpen: 14,
  /** Of the cells within `wideRadius`, at least this share is land: room to explore on foot. */
  wideRadius: 10,
  minLandShare: 0.7,
};

/** Clearing a forest or rock tile to grass: what it costs and gives (SPEC section 11a). */
export const CLEAR = {
  forest: { cost: {}, gives: { wood: 10 } },
  rock: { cost: { wood: 30 }, gives: { stone: 20 } },
};

/**
 * While plans wait, time away runs in steps this long, with stock moved into plans after
 * each. Short enough that a store never fills up within one (REWORK R2).
 */
export const PLAN_STEP_SECONDS = 30;

/** Real seconds in one game day (SPEC section 9). */
export const DAY_SECONDS = 8 * 60;

/**
 * Resources a new world starts with (SPEC section 10). No wood and no stone: the first hut is
 * chopped for by hand (step 1, gather by hand).
 */
export const START_RESOURCES = {
  wood: 0,
  stone: 0,
  food: 30,
  supplies: 12,
  bricks: 0,
  ore: 0,
  metal: 0,
  tin: 0,
};

/** Each raise of a landmark costs this many times the one before, from its building cost. */
export const RAISE_GROWTH = 2;

/**
 * Upgrading any other building in place (the owner, 17 December 2026): each level costs this
 * many times the last, starting from the building's price, up to `most` levels.
 */
export const UPGRADE = { growth: 3, most: 3 };

/** Storage cap of each resource before any storage is built (SPEC section 10). */
export const BASE_CAP = 150;

/**
 * Each producer keeps this many minutes of its own output, at its table rate, so time away
 * pays for longer as the island grows. Food is left out: its stores are built on purpose.
 * A building's `keeps` adds more minutes, so storage is how a player sets their time away.
 */
export const PRODUCER_STORE_MINUTES = 120;

/**
 * What each recipe is made of, from the town's stores (step 2, crafting). Names, parts and
 * places live in `sim/recipes.ts`. Ids are written into saves and must never change meaning.
 */
export const RECIPE_NUMBERS = {
  'stone-axe': { wood: 4, stone: 3 },
  pickaxe: { wood: 6, stone: 6 },
  workbench: { wood: 20, stone: 6 },
  campfire: { wood: 8, stone: 6 },
  'fishing-rod': { wood: 8 },
  sickle: { wood: 4, stone: 6 },
  handcart: { wood: 40, stone: 10 },
  // Machines (step 4): set down by hand like a campfire.
  furnace: { stone: 20, wood: 10 },
  drill: { wood: 20, stone: 10, metal: 6 },
  belt: { wood: 3, metal: 1 },
  // P2, recipes and parts. The bike's place is a workshop. An improvement takes only its parts:
  // each helper's work pays for their own building, as raising it would.
  workshop: { wood: 30, stone: 12 },
  bike: { wood: 12 },
  cottage: {},
  house: {},
  'logging-camp': {},
  // P3b: roads, a stone a cell or two; the garage and its vehicles need metal from the furnace.
  road: { stone: 2 },
  garage: { wood: 40, stone: 20, metal: 8 },
  car: { wood: 10, metal: 20 },
  van: { wood: 30, metal: 25 },
  // Run 1, the seas: a shipyard by the water, and a boat made in it.
  shipyard: { wood: 40, stone: 12 },
  boat: { wood: 24 },
  ship: { wood: 80, metal: 20 },
  // Run 5: the first way over water that floats, made by hand.
  raft: { wood: 12 },
  // Run 1, cycle 4: from the people across the sea.
  'bow-saw': { wood: 10, metal: 4 },
  // Run 2, cycle 4: the first defence.
  watchtower: { wood: 30, stone: 6 },
  // Run 3, cycle 2: its parts lie only in old workings below.
  'safety-lamp': { wood: 2, metal: 4 },
  // Run 3, cycle 3: pit props and a windlass, set on a seam below.
  mine: { wood: 30, stone: 10, metal: 6 },
};

/**
 * Where the parts and found recipes of each level lie, in cells from home (docs/PLANET.md
 * section 6): level 1 a short walk, level 2 across the home continent, level 3 a boat's row out.
 */
export const LEVELS = {
  1: { from: 5, to: 28 },
  2: { from: 40, to: 120 },
  // Level 3 lies out on the shallows, at wrecks and reefs a boat reaches (run 1, the seas).
  3: { from: 20, to: 160 },
  // Level 4 below lies in the old workings of caves whose mouths a bike reaches (run 3, cycle
  // 2); level 4 not below is held only in a market across the sea.
  4: { from: 40, to: 120 },
} as const;

/**
 * How many days after an improvement is made each kind of helper starts on their own building
 * (docs/PLANET.md section 10). Which kind a building's helper is comes from the seed.
 */
export const PACES = { eager: 0, steady: 1, slow: 3 } as const;

/** A hint says a thing lies close by when it is nearer than this, in cells. */
export const HINT_NEAR = 4;

/** How many times more a gather gives with each tool carried, by terrain; factors multiply. */
export const TOOLS = {
  'stone-axe': { forest: 2 },
  pickaxe: { rock: 2, ore: 2, tin: 2 },
  'fishing-rod': { water: 2 },
  sickle: { grass: 2 },
  handcart: { forest: 1.5, rock: 1.5, water: 1.5, grass: 1.5, ore: 1.5, tin: 1.5 },
  // Ridden, not used to gather: see VEHICLES.
  bike: {},
  car: {},
  van: {},
  boat: {},
  ship: {},
  raft: {},
  // Run 1, cycle 4: held only by the people across the sea.
  'bow-saw': { forest: 2 },
  // Run 3, cycle 2: carried for the deep air below; it gathers nothing.
  'safety-lamp': {},
};

/**
 * What the explorer rides (P3a, docs/PLANET.md section 7). `pace` is times walking; `barred`
 * is land it cannot cross besides water and ice; it is got on within `reach` cells; it holds
 * up to `carries` of goods (P3b). One `on` the shallows goes only over shallow water, one
 * `on` water over any water, and a step onto land sets the rider ashore (run 1, the seas).
 */
export const VEHICLES = {
  bike: { pace: 3, barred: ['rock'] as const, reach: 1.5, carries: 0, on: null },
  car: { pace: 4, barred: ['rock'] as const, reach: 1.5, carries: 0, on: null },
  van: { pace: 3, barred: ['rock'] as const, reach: 1.5, carries: 120, on: null },
  boat: { pace: 2, barred: [] as const, reach: 1.5, carries: 0, on: 'shallow' as const },
  ship: { pace: 4, barred: [] as const, reach: 1.5, carries: 0, on: 'water' as const },
  raft: { pace: 0.8, barred: [] as const, reach: 1.5, carries: 0, on: 'shallow' as const },
};

/**
 * Sailing for land (run 1, the seas): the sign points at the chunk this many chunks along the
 * route over the sea, and the search gives up after this many chunks. Round a cape, and to
 * tell the open sea from a lagoon, the water within `near` cells is searched cell by cell.
 */
export const SEA = { ahead: 3, most: 60_000, near: 32 };

/** On a road every vehicle goes this many times faster (P3b). */
export const ROADS = { pace: 1.5 };

/**
 * Deliveries (P3b): a plan farther than `far` cells from home and every store building waits
 * for the van. The van loads and unloads within `near` cells, and a road links a far plan when
 * it runs from within `near` of the stores to within `near` of the plan, each road cell within
 * `step` of the next.
 */
export const DELIVERY = { far: 30, near: 3, step: 1.5 };
export type VehicleId = keyof typeof VEHICLES;

/** A workbench or workshop is close by when it stands this near the explorer, in cells. */
export const BENCH_NEAR = 2.5;

/**
 * The numbers of each building (SPEC section 11): cost, helpers housed, workers needed,
 * production per minute, and storage added to each resource's cap. Names and placement rules live
 * in `sim/buildings.ts`. Ids are written into saves and must never change meaning.
 */
export const BUILDING_NUMBERS = {
  hut: { cost: { wood: 15 }, homes: 2 },
  woodcutter: { cost: { wood: 10 }, workers: 1, produces: { wood: 8 } },
  quarry: { cost: { wood: 20 }, workers: 1, produces: { stone: 5 } },
  dock: { cost: { wood: 15 }, workers: 1, produces: { food: 6 } },
  farm: { cost: { wood: 10, stone: 5 }, workers: 1, produces: { food: 5 } },
  camp: { cost: { wood: 20, food: 20 }, workers: 1, produces: { supplies: 3 } },
  storehouse: {
    cost: { wood: 30, stone: 15 },
    storage: { wood: 200, stone: 200, supplies: 200 },
    keeps: 30,
  },
  'stilt-house': { cost: { wood: 30 }, homes: 3 },
  sawmill: { cost: { wood: 40, stone: 30 }, workers: 1, produces: { wood: 20 } },
  'stone-house': { cost: { stone: 50, wood: 20 }, homes: 4 },
  mason: { cost: { wood: 80, stone: 60 }, workers: 1, produces: { stone: 12 } },
  orchard: { cost: { wood: 60, stone: 30 }, workers: 1, produces: { food: 6, wood: 3 } },
  lantern: { cost: { wood: 5, stone: 5 } },
  smokehouse: {
    cost: { wood: 30, stone: 15 },
    workers: 1,
    produces: { food: 4 },
    storage: { food: 150 },
  },
  granary: { cost: { wood: 60, stone: 40 }, storage: { food: 400 } },
  harbour: { cost: { wood: 80, stone: 40 }, workers: 2, produces: { food: 10, supplies: 2 } },
  lighthouse: {
    cost: { wood: 400, stone: 400, supplies: 150 },
    workers: 1,
    produces: { supplies: 6 },
    raised: { supplies: 0.1 },
  },
  'long-hall': {
    cost: { wood: 600, stone: 300, food: 400 },
    homes: 8,
    raised: { wood: 0.05, stone: 0.05, food: 0.05, supplies: 0.05 },
  },
  tower: {
    cost: { stone: 700, wood: 300 },
    storage: { wood: 500, stone: 500, supplies: 500 },
    keeps: 120,
    raised: { stone: 0.1 },
  },
  // Knowledge a minute, for study (docs/EVOLVE.md, E2). Upgrades to a college and a university.
  school: { cost: { wood: 50, stone: 25 }, workers: 1, teaches: 3 },
  // Fire and craft (docs/LOOP.md, cycle 1): clay from the shore, fired into bricks.
  kiln: { cost: { wood: 40, stone: 20 }, workers: 1, produces: { bricks: 4 } },
  'brick-house': { cost: { bricks: 40, wood: 20 }, homes: 5 },
  // Crafted from the recipe book and set down by hand, not planned (step 2, crafting).
  workbench: { cost: RECIPE_NUMBERS.workbench },
  campfire: { cost: RECIPE_NUMBERS.campfire },
  // Machines (step 4): no helpers. What each burns and uses, and makes, a minute while linked
  // to the stores; `storage` is the hopper each adds to its output's cap.
  furnace: {
    cost: RECIPE_NUMBERS.furnace,
    storage: { metal: 50 },
    machine: { uses: { wood: 2, ore: 2 }, makes: { metal: 1 } },
  },
  drill: {
    cost: RECIPE_NUMBERS.drill,
    storage: { ore: 100 },
    machine: { uses: { wood: 1 }, makes: { ore: 4 } },
  },
  belt: { cost: RECIPE_NUMBERS.belt },
  workshop: { cost: RECIPE_NUMBERS.workshop },
  road: { cost: RECIPE_NUMBERS.road },
  garage: { cost: RECIPE_NUMBERS.garage },
  shipyard: { cost: RECIPE_NUMBERS.shipyard },
  watchtower: { cost: RECIPE_NUMBERS.watchtower },
  // Run 3, cycle 3: a mine on a seam below burns wood for pit props. `ore` stands for what its
  // seam gives: ore from copper or iron, tin from tin (sim/machines.ts, makesOf).
  mine: { cost: RECIPE_NUMBERS.mine, machine: { uses: { wood: 1 }, makes: { ore: 2 } } },
};

/**
 * Buildings you walk into (step 5). A room is square, `half` a cell from its centre to each
 * wall; one that covers two cells is a cell longer. The door is `door` from the middle of the
 * front wall each way. `walled` lists the buildings with a room and the level from which each
 * covers two cells.
 */
export const ROOMS = {
  half: 0.38,
  door: 0.1,
  walled: { hut: 2, 'stone-house': 1, 'brick-house': 1, 'long-hall': 1 } as Partial<
    Record<keyof typeof BUILDING_NUMBERS, number>
  >,
};

/**
 * How machines reach the stores (step 4): a machine or belt within `reach` cells of home or a
 * store building is linked; belts link to each other within `belt` cells. While any machine
 * stands, time runs in steps of at most `step` seconds, so time away runs them as play does.
 */
export const MACHINES = { reach: 3, belt: 1.5, step: 30 };

/**
 * Ore veins on rock (step 4), from the seed: each kind's share of rock cells. Both smelt to
 * metal for now; kept apart so later recipes can tell them apart.
 */
export const ORE = { copper: 0.12, iron: 0.1 };

/**
 * What each study costs in knowledge, and what it gives (docs/EVOLVE.md, E2). A school
 * teaches 3 a minute, so the first studies take 10 to 20 minutes and the last over an hour.
 */
export const RESEARCH = {
  apprentices: { cost: 30, radius: 1, factor: 1.5 },
  cropRotation: { cost: 45, radius: 1, factor: 1.25 },
  cartography: { cost: 45, radius: 3 },
  carpentry: { cost: 60 },
  stonework: { cost: 60 },
  seafaring: { cost: 120 },
  husbandry: { cost: 120 },
  forestry: { cost: 120, radius: 2, factor: 1.25 },
  engineering: { cost: 240 },
  pottery: { cost: 60 },
};

/** The numbers in each insight's condition and effect (SPEC section 15). */
export const INSIGHT_NUMBERS = {
  stilts: { docks: 2 },
  sawBlades: { wood: 300 },
  masonry: { stone: 120 },
  irrigation: { farms: 3, radius: 2, factor: 1.5 },
  lanterns: { nights: 1 },
  mapMaking: { explorations: 6, radius: 3 },
  preserving: { nights: 6 },
  oldStories: { finds: 3, radius: 4 },
  granaries: { food: 1500 },
  shipwrights: { explorations: 12 },
  greatWorks: { buildings: 25 },
  fishRacks: { nights: 12, radius: 1, factor: 1.5 },
  timberYards: { buildings: 28, radius: 2, factor: 1.25 },
  starPaths: { radius: 5 },
  stonecutters: { stone: 5000 },
  grafting: { food: 5500 },
  // Any buildings, not huts: a player who builds stone houses must reach schools too.
  letters: { buildings: 8 },
  clay: { docks: 3 },
  kilns: { masons: 1 },
};

/**
 * When the age changes (SPEC section 16): a lean needs `start` to end the first days, and must
 * lead the current age's lean by `lead` to take its place. The buildings of the age's lean
 * make `bonus` more.
 */
export const AGE = { start: 3, lead: 3, bonus: 0.3 };

/**
 * A building that needs a terrain nearby works faster with more of it around (SPEC section
 * 12): `step` for each tile of it beyond the first, for at most `extra` tiles.
 */
export const SURROUNDINGS = { step: 0.25, extra: 3 };

/** What each building adds to the three leans that name the age (SPEC section 16). */
export const LEAN = {
  water: { dock: 1, smokehouse: 1, harbour: 2, lighthouse: 3 },
  growth: { farm: 1, woodcutter: 0.5, granary: 1, orchard: 2, 'long-hall': 3 },
  stone: { quarry: 1, sawmill: 2, mason: 2, tower: 3 },
};

/** What the explorer gathers by hand from a cell in reach, by its terrain (SPEC section 13). */
export const GATHER = {
  forest: { wood: 3 },
  rock: { stone: 2 },
  water: { food: 2 },
  grass: { food: 1 },
  // A vein on rock, mined with a pickaxe (step 4). Not a terrain: see sim/gather.ts, kindAt.
  ore: { ore: 2 },
  // A tin seam in a cave wall (run 3, cycle 2): tin is found only below.
  tin: { tin: 2 },
};

/**
 * Cutting by hand (sim/cut.ts): a cell holds `pieces`, trees or lumps, each of which gives what
 * GATHER says, in `bits` that lie on the ground. A piece takes `byHand` blows, or `blows` with
 * one of `tools`.
 */
export const CUT = {
  forest: { pieces: 3, bits: 3, byHand: 5, blows: 3, tools: ['stone-axe', 'bow-saw'] },
  rock: { pieces: 3, bits: 2, byHand: 6, blows: 3, tools: ['pickaxe'] },
  ore: { pieces: 3, bits: 2, byHand: 6, blows: 4, tools: ['pickaxe'] },
  tin: { pieces: 3, bits: 2, byHand: 6, blows: 4, tools: ['pickaxe'] },
};
export const CUTTING = {
  /** Seconds between blows while the button is held. */
  every: 0.42,
  /** What comes away lies this share of the way to the explorer, give or take `spread` cells. */
  toward: 0.35,
  spread: 0.7,
  /** It is picked up from this near, in cells. */
  pick: 0.6,
};

/**
 * Smelting by hand (sim/smelt.ts): a melt's materials, the `seconds` it takes in the `gold` band
 * of heat (0 to 1), what a press of the bellows adds, and what the heat loses a second.
 */
export const SMELT = {
  uses: { ore: 2, wood: 1 },
  makes: { metal: 1 },
  seconds: 3,
  gold: [0.55, 0.82],
  pump: 0.13,
  cools: 0.2,
} as const;

/**
 * What the explorer carries (sim/bag.ts): `places`, each a stack of one thing, and `cart` more
 * with a handcart. The stores are reached within `near` cells of home, a store building or one of `yards`.
 */
export const BAG = {
  places: 6,
  cart: 4,
  stack: 10,
  near: 4,
  yards: ['workshop', 'garage', 'shipyard'],
} as const;

/**
 * Crossing water by hand (sim/cross.ts): a felled tree reaches over `log` cells, and `stones` fill
 * a shallow one, `ahead` cells in front of the explorer. A tree nearer than `close` cells falls
 * the way the explorer faces; one is ahead when this much of the way to it is `facing`.
 */
export const CROSS = { log: 3, stones: 4, ahead: 1, close: 0.5, facing: 0.7 };

/** Game seconds a gathered cell stays spent before it grows back, by its terrain. */
export const REGROW = { forest: 180, rock: 300, water: 60, grass: 90, ore: 240, tin: 240 };

/** The most spent cells kept; past this the oldest grows back early. */
export const SPENT_MOST = 64;

/** Exploring (SPEC section 14): supplies cost `base + step * floor(distance / every)`. */
export const EXPLORE = { base: 4, step: 2, every: 4, radius: 2 };

/** How often the world is saved while it runs. */
export const AUTOSAVE_SECONDS = 5;
/** A longer gap than this between two steps was not played: the world stood still. */
export const PLAY_GAP_SECONDS = 5;
/** The shortest absence the explorer comes back rested from. */
export const AWAY_SECONDS = 60;

/** Game days in each season; a year is four seasons (SPEC section 13a). */
export const DAYS_PER_SEASON = 3;

/** How much a building makes in a season, where it is not 1. */
export const SEASON_FACTORS = {
  spring: {},
  summer: { farm: 1.25 },
  autumn: { orchard: 1.5 },
  winter: { farm: 0.25, orchard: 0.25, dock: 0.5, harbour: 0.5 },
} as const satisfies Record<string, Partial<Record<keyof typeof BUILDING_NUMBERS, number>>>;

/** Firewood each helper living in a home burns a minute in winter (Review 16). */
export const FUEL_PER_MINUTE = 2;

/** How much faster everyone works in a spring after a winter the food lasted through. */
export const WELL_FED = 1.25;

/** Food each working helper eats a minute; in winter everyone in a home eats (SPEC 13a). */
export const EAT_PER_MINUTE = 0.75;

/** How much more everyone eats in winter, when there is nothing to forage. */
export const WINTER_EAT = 3;

/**
 * Each age's own way through winter (Review 15): season factors it replaces, and how much of
 * the usual firewood it burns (Review 16: Chisels ate a third less, on top of the best bonus).
 */
export const AGE_WINTER = {
  water: { factors: { dock: 1, harbour: 1 }, fuel: 1 },
  growth: { factors: { farm: 0.5 }, fuel: 1 },
  stone: { factors: {}, fuel: 0.5 },
} as const satisfies Record<
  string,
  { factors: Partial<Record<keyof typeof BUILDING_NUMBERS, number>>; fuel: number }
>;

/** Each building of a kind already standing makes the next one cost this much more. */
export const COST_GROWTH = 1.15;

/** The slowest other work gets when the food runs out: half speed. Nothing else is lost. */
export const HUNGER_FLOOR = 0.5;

/**
 * Finds on explored land (SPEC section 14a): the terrain each lies on and what searching it
 * gives, before the bonus for distance.
 */
export const FINDS = {
  ruins: { on: ['grass'], gives: { stone: 30, supplies: 4 } },
  berries: { on: ['forest'], gives: { food: 40 } },
  driftwood: { on: ['sand'], gives: { wood: 40 } },
  cairn: { on: ['rock'], gives: { supplies: 8 } },
  // The rare far find: some of everything, so it makes every resource faster for good.
  stones: {
    on: ['grass', 'sand', 'forest', 'rock'],
    gives: { wood: 60, stone: 60, food: 60, supplies: 10 },
  },
  spring: { on: ['grass'], gives: { food: 60 } },
  seam: { on: ['grass', 'sand'], gives: { stone: 60 } },
  cove: { on: ['sand'], gives: { food: 40, wood: 20 } },
  // Out on shallow water only, placed apart from the land's finds (SEA_FIND_CHANCE).
  wreck: { on: ['water'], gives: { wood: 40, supplies: 6 } },
  reef: { on: ['water'], gives: { food: 50 } },
} as const;

/** The share of shallow water cells, with water all around, that hold a wreck or a reef. */
export const SEA_FIND_CHANCE = 0.03;

/**
 * Standing stones lie only this far out, on this share of the land tiles that hold no other
 * find. Never in place of another find, so no searched find changes kind.
 */
export const RARE_FIND = { kind: 'stones', distance: 15, chance: 0.008 } as const;

/**
 * Far sites (Reviews 14 and 15): each lies `distance` or more out, on `on` beside `near`, on
 * `chance` of the tiles left after common finds, standing stones and the sites before it, so
 * no find already there changes kind. Once searched, its building makes `factor` times as much
 * on that very tile. Add new sites at the end only.
 */
export const SITES = [
  { kind: 'spring', distance: 25, chance: 0.006, on: ['grass'], building: 'farm', factor: 2 },
  {
    kind: 'seam',
    distance: 40,
    chance: 0.03,
    on: ['grass', 'sand'],
    near: 'rock',
    building: 'mason',
    factor: 2,
  },
  {
    kind: 'cove',
    distance: 60,
    chance: 0.03,
    on: ['sand'],
    near: 'water',
    building: 'dock',
    factor: 2,
  },
] as const;

/**
 * The first find searched makes each resource it gives this much faster to make, for good.
 * Each later one adds a little less, so the total levels off at FIND_BOOST_MAX.
 */
export const FIND_BOOST = 0.03;
export const FIND_BOOST_MAX = 1;

/** The share of land tiles that hold a find. */
export const FIND_CHANCE = 0.05;

/** No finds closer than this to the start, so the first ones reward exploring. */
export const FIND_MIN_DISTANCE = 5;

/** Each tile of distance from the start adds this share to what a find gives. */
export const FIND_GROWTH = 0.1;

/** Finds stop growing this far out (4.5 times what they hold), so going ever farther no
 * longer pays for itself many times over (Review 15). */
export const FIND_GROWTH_UNTIL = 40;

/** When the food will run out within this many minutes, the player gets one nudge a season. */
export const LOW_FOOD_MINUTES = 3;

/**
 * Scouts (REWORK R3): walking speed in cells a second, trips each scout holds in its queue,
 * how far around a harbour scouts may cross water, how much farther a lookout rock lets them
 * see, and how far past the places scouts look for a way on foot.
 */
export const SCOUT = { speed: 1, queue: 3, harbourReach: 6, lookout: 2, roam: 8 };

/**
 * Sights (REWORK R3): places worth seeing that give nothing. Each lies `distance` or more out,
 * on `on`, with at least `atLeast` of the 8 cells around it `near` (or, with `across`, land on
 * two opposite sides). They take only cells that hold no find, so no find changes kind.
 * Add new sights at the end only.
 */
export const SIGHTS = {
  tree: { on: ['forest'], distance: 10 },
  // Rock and water almost never touch (sand lies between), so the fall comes off the rock
  // into a pool of its own in the grove below.
  falls: { on: ['grass', 'forest'], distance: 5, near: 'rock', atLeast: 3 },
  meadow: { on: ['grass'], distance: 5, near: 'forest', atLeast: 5 },
  herons: { on: ['sand'], distance: 5, near: 'water', atLeast: 2 },
  bridge: { on: ['water'], distance: 5, across: true },
  lookout: { on: ['rock'], distance: 5, near: 'rock', atLeast: 8 },
  hotspring: { on: ['rock'], distance: 20 },
  cave: { on: ['rock'], distance: 30 },
} as const;

/** The share of cells with no find that hold a sight, where one fits. */
export const SIGHT_CHANCE = 0.07;

/**
 * Sights this far out show as a faint shape in the mist, `within` cells of its edge. Only the
 * mist band itself: past it no land is drawn, and a sight there floated in the sky (the
 * owner's screenshot, 17 December 2026).
 */
export const SIGHT_GLIMPSE = { from: 15, within: 0 };

/**
 * The explorer's night (step 3): warmth and fullness run from 0 (out) to 1 (whole), and are
 * changed by the explorer's own clock (sim/night.ts) each second of play.
 */
export const NIGHT = {
  /** Phases of the explorer's local hour in which the air is cold. */
  cold: ['dusk', 'night'] as readonly string[],
  /** Warmth lost a second in the cold away from warmth: out in under a night. */
  coldPerSecond: 1 / 110,
  /** Warmth gained a second near warmth, at any hour. */
  warmPerSecond: 1 / 15,
  /** Warmth gained a second by day anywhere. */
  dayWarmPerSecond: 1 / 60,
  /** Fullness lost a second: empty in about two game days. */
  hungerPerSecond: 1 / (2 * 8 * 60),
  /** Near warmth the explorer eats from the town's food when fullness falls below this. */
  /** At this fullness or less, eating is offered on the main screen. */
  askBelow: 0.5,
  eatBelow: 0.6,
  /** A meal: food it takes from the town's stores, and fullness it gives. */
  meal: { food: 4, fills: 0.4 },
  /** A worn-out explorer (warmth or fullness at 0) walks this share of their pace. */
  wornPace: 0.5,
  /** Warmth and fullness a worn-out explorer wakes with at dawn. */
  wake: 0.5,
  /** Buildings that give warmth, lit at night, and how far it reaches, in cells. */
  warmBy: {
    campfire: 3,
    camp: 2.5,
    hut: 2,
    'stilt-house': 2,
    'stone-house': 2,
    'brick-house': 2,
    'long-hall': 3,
    lantern: 1.5,
    kiln: 1.5,
    furnace: 1.5,
  } as Partial<Record<string, number>>,
};

/**
 * The first neighbouring town (P3c, docs/PLANET.md sections 10 and 13). It stands `from` to
 * `to` cells from home; nobody else builds within `radius` of its centre. It is met within
 * `meet` cells and traded with within `near`. Its level is the player's, plus a lead from
 * `leads`, after a lag from `lags` days; at each level it has `homes[level]` homes (the last
 * entry for any higher), and `folk` of them have a named person with a card. It offers up to
 * `holds` things at a time, priced by the thing's level. Standing runs 0 to 1: it starts at
 * `start`, each fair trade adds `trade`, and from `teach` they teach a recipe.
 */
export const NEIGHBOUR = {
  from: 45,
  to: 70,
  radius: 4,
  meet: 6,
  near: 6,
  leads: [0, 1],
  lags: [1, 2, 3],
  homes: [0, 4, 7, 10],
  folk: 4,
  /** Each person stands `door` cells from their home toward the hall, `aside` to one side. */
  door: 0.42,
  aside: 0.1,
  /** How far from its middle the hall and each home stop the explorer, in cells. */
  walls: { hall: 0.45, home: 0.3 },
  holds: 3,
  price: {
    1: { wood: 40, food: 20 },
    2: { wood: 60, stone: 40, food: 30 },
  } as Record<1 | 2, Partial<Record<'wood' | 'stone' | 'food' | 'metal', number>>>,
  /** From `close` they are close friends, from `teach` warm, then friendly, wary, cold. */
  standing: {
    start: 0.5,
    trade: 0.1,
    /** What each wrong in a town's ground takes off (run 2, cycle 1). */
    wrong: 0.05,
    teach: 0.7,
    close: 0.85,
    friendly: 0.4,
    /** Below `wary` a town complains; below `cold` its market closes (run 2, cycle 2). */
    wary: 0.2,
    cold: 0.1,
  },
  /** What a complaining town's prices are multiplied by (run 2, cycle 2). */
  complaintPrice: 1.5,
  /** Amends: these stores per whole point of standing lost to wrongs since the last amends. */
  amends: { wood: 200, food: 100 } as Partial<Record<'wood' | 'stone' | 'food' | 'metal', number>>,
  /** How far from its hall a town's own ground reaches, in cells (run 2, cycle 1). */
  ground: 9,
  /** Boundary stones round the ground's edge, at most, on land. */
  stones: 16,
  /** The causes of its standing each town keeps, newest last: enough to price amends. */
  acts: 24,
  /** The player's level each vehicle opens, when it is made (docs/PLANET.md section 6). */
  opens: { bike: 2 } as Partial<Record<string, number>>,
};

/**
 * Each helper's standing with the player (run 2, cycle 3; docs/PLANET.md sections 11 and 13),
 * kept by the building they live or work in. It runs 0 to 1 from `start`; each act moves it
 * by its own amount. From `warm` they are warm, from `content` content, from `restless`
 * restless, and below that unhappy. Their causes are kept as many as a town's, NEIGHBOUR.acts.
 */
export const PEOPLE = {
  standing: {
    start: 0.5,
    /** "Do this first" on their own work. */
    first: 0.05,
    /** Raising their home or workplace. */
    raise: 0.15,
    /** Stopping their own work on it. */
    cancel: 0.15,
    /** Pulling it down. */
    remove: 0.3,
    warm: 0.6,
    content: 0.4,
    restless: 0.2,
  },
};

/**
 * Wishes and callings (docs/PLANET.md section 11): the explorer asks someone along within `ask`
 * cells of their home, a place answers a wish within `near` cells, and a night counts `roof`
 * cells or more from any home. `search` is how far the nearest such place is looked for, from
 * and to. `lift` is what a wish come true does for standing.
 */
export const WISH = {
  ask: 6,
  near: 2,
  /** A place answers a wish only this far or more from the wisher's home, in cells. */
  away: 10,
  roof: 12,
  search: [16, 128] as const,
  lift: 0.2,
  /** A pathfinder along: land explored around the explorer, in cells, instead of WALK.sees. */
  sees: 10,
  /** An envoy along: how many times the goodwill a fair trade wins. */
  goodwill: 2,
};

type Price = Partial<Record<'wood' | 'stone' | 'food' | 'metal', number>>;

/**
 * Every neighbouring town, by index (run 1, cycle 4): 0 the first, a bike ride from home, 1 a
 * second people across the sea. `place` is where it stands: `band` is NEIGHBOUR.from to .to
 * cells from home over land a bike crosses; `across` is grass on the landmass nearest home
 * over the sea, within `coast` steps on foot of water joined to the open sea. Its level is
 * the player's plus a lead from `leads`, after a lag from `lags` days. It trades the levels
 * `price` names, at those prices, and teaches once its standing reaches `teach`. `lines` tell
 * of its look, `work` of its people, `temper` of its ways. `salt` keeps its choices its own.
 * Add towns at the end only: the index is written into saves.
 */
export const TOWNS: {
  place: 'band' | 'across';
  coast: number;
  leads: readonly number[];
  lags: readonly number[];
  price: Partial<Record<number, Price>>;
  teach: number;
  salt: number;
  temper: string;
  /** The gift it names for amends (run 2, cycle 2). */
  gift: string;
  lines: readonly string[];
  work: readonly { work: string; says: string }[];
}[] = [
  {
    place: 'band',
    coast: 0,
    leads: NEIGHBOUR.leads,
    lags: NEIGHBOUR.lags,
    price: NEIGHBOUR.price,
    teach: NEIGHBOUR.standing.teach,
    salt: 0,
    temper: 'They take their time, and teach a friend.',
    gift: 'A cart of firewood for the hall and bread for its table.',
    lines: [
      'Round houses under plum-coloured roofs, and smoke rising from a long hall.',
      'A ring of round houses with pointed roofs, their doors all facing the hall.',
      'Round stone houses and a hall, with washing on the lines and children at the well.',
    ],
    work: [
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
      {
        work: 'Fishes the streams.',
        says: 'The trout come up the stream when the nights get cold.',
      },
      {
        work: 'Weaves cloth for the town.',
        says: 'Wool from the hills, dyed with berries. Feel it!',
      },
    ],
  },
  {
    place: 'across',
    coast: 10,
    leads: [3],
    lags: [1, 2],
    price: {
      3: { wood: 90, stone: 60, metal: 20 },
      4: { wood: 80, stone: 40, metal: 40 },
    },
    teach: 0.6,
    salt: 0x1d2c3b4a,
    temper: 'They bargain hard, but share what they know after one fair trade.',
    gift: 'Timber for the market stalls and smoked fish for the square.',
    lines: [
      'Square white houses with flat roofs, and a market under striped awnings.',
      'Flat-roofed houses round a market square, its stalls shaded by awnings.',
      'White square houses climbing from the shore to a busy market under awnings.',
    ],
    work: [
      {
        work: 'Keeps a stall in the market.',
        says: 'Everything has its price. Mine is fair, if not low.',
      },
      {
        work: 'Weighs the goods at the scales.',
        says: 'A pound is a pound here, whoever brings it.',
      },
      {
        work: 'Draws steel at the forge by the shore.',
        says: 'Our steel springs back. Yours bends and stays bent.',
      },
      {
        work: 'Sails the coast for salt.',
        says: 'You came over the deep sea? Then you know the terns too.',
      },
      {
        work: 'Dyes the awnings.',
        says: 'Red from the root, blue from the leaf. Stand in the shade.',
      },
    ],
  },
];

/**
 * The watchtower and the guard (run 2, cycle 4). A guard maps chunks within `sight` cells of
 * the tower. A town whose market is closed may, after the player has been home `home` seconds,
 * on a night whose roll falls under `chance`, take `share` of one store; the last `kept` are
 * remembered for the journal.
 */
export const WATCH = {
  sight: 44,
  home: DAY_SECONDS,
  chance: 0.6,
  share: 0.1,
  kept: 12,
};

/**
 * Caves (run 3, cycle 1). A cave sight with walkable ground beside it is a mouth if its roll
 * falls under `mouth`; the rest stay sights. The explorer goes in or out within `reach` cells
 * of one. Below, cells within `core` of a mouth are open, and out to `window` a cell is open
 * where noise of `scale` cells, less `fade` at the window's rim, is over `threshold`. The open
 * area round a mouth is at least `minOpen` cells. The cave is drawn `view` cells round the
 * explorer.
 */
export const CAVES = {
  mouth: 1,
  reach: 1.6,
  core: 2.5,
  window: 10,
  scale: 3.5,
  threshold: 0.36,
  fade: 0.3,
  minOpen: 20,
  view: 11,
  /**
   * Run 3, cycle 2: each solid cell is a seam by these shares; a dig takes `digTime` real
   * seconds; a cave's old working lies `workingFrom` to `workingTo` steps through rock from its
   * open floor (so 1 to 3 solid cells between), within `workingWithin` of its mouth, and gives
   * `workingGives` with what it holds; its sight lies at least `sightFrom` from the mouth and
   * is seen from `sees` cells.
   */
  seams: { copper: 0.06, iron: 0.05, tin: 0.05 },
  digTime: 1.2,
  workingFrom: 2,
  workingTo: 4,
  workingWithin: 8,
  workingGives: { stone: 4, ore: 2 },
  sightFrom: 3,
  sees: 3,
  /**
   * Run 3, cycle 4: each depth 1 cave has one way down, a floor cell `downFrom` to `downTo`
   * from its mouth, taken from within `downReach` of it (standing on it, so the dig button
   * stays on the cells round it); at depth 2 seams are `richer` times as common.
   */
  downFrom: 2,
  downReach: 0.75,
  downTo: 6,
  richer: 1.6,
};
