import {
  BASE_CAP,
  BUILDING_NUMBERS,
  COST_GROWTH,
  PRODUCER_STORE_MINUTES,
  RAISE_GROWTH,
  SURROUNDINGS,
  UPGRADE,
} from '../balance';
import { RESOURCES, type Placed, type Resource, type State } from './state';
import { findHere } from './finds';
import { veinAt } from './ore';
import { depthOf, openBelow, seamAt } from './caves';
import { inTown } from './town';
import { covered, growsWide, nextCell } from './rooms';
import { unlocked } from './insights';
import { AROUND, key, revealed, terrain, type Terrain } from './world';

/** Building type ids. They are written into saves and must never change meaning. */
export type BuildingId = keyof typeof BUILDING_NUMBERS;

interface Rules {
  name: string;
  /** One plain sentence of what it does, said first on its sheet (REWORK R2). */
  does: string;
  placedOn: readonly Terrain[];
  /** What must be on one of the 8 tiles around, on explored land; land is anything but water. */
  needsNearby?: Terrain | 'land';
  /** A landmark: only one may stand in a world, and `news` is told when it is built. */
  unique?: true;
  news?: string;
  /** Made from the recipe book and set down by hand, never planned (step 2, crafting). */
  crafted?: true;
  /** Stands only on an ore vein (step 4, machines). */
  onVein?: true;
  /**
   * Laid flat in the ground, a road (P3b): set down underfoot first, drawn into the ground,
   * passed over by the one button.
   */
  laid?: true;
  /** A guard may be posted on it (run 2, cycle 4). */
  watch?: true;
  /** Stands below, only on a seam in a cave wall, and digs it (run 3, cycle 3). */
  onSeam?: true;
}

const RULES: Record<BuildingId, Rules> = {
  hut: { name: 'Hut', does: 'A small home where your helpers live.', placedOn: ['grass', 'sand'] },
  woodcutter: {
    name: 'Woodcutter',
    does: 'Cuts wood in the forest beside it.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'forest',
  },
  quarry: {
    name: 'Quarry',
    does: 'Cuts stone from the rock beside it.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'rock',
  },
  dock: {
    name: 'Fishing dock',
    does: 'Fishes the water beside it.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'water',
  },
  farm: { name: 'Farm', does: 'Grows food in the fields around it.', placedOn: ['grass'] },
  camp: {
    name: 'Explorer camp',
    does: 'Packs the supplies explorers take with them.',
    placedOn: ['grass', 'sand'],
  },
  storehouse: {
    name: 'Storehouse',
    does: 'Keeps wood, stone and supplies dry.',
    placedOn: ['grass', 'sand'],
  },
  'stilt-house': {
    name: 'Stilt house',
    does: 'A home over the water where three helpers live.',
    placedOn: ['water'],
    needsNearby: 'land',
  },
  sawmill: {
    name: 'Sawmill',
    does: 'Saws wood from the forest beside it, faster than an axe.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'forest',
  },
  'stone-house': {
    name: 'Stone house',
    does: 'A sturdy home where four helpers live.',
    placedOn: ['grass', 'sand'],
  },
  mason: {
    name: "Mason's yard",
    does: 'Cuts stone into clean blocks from the rock beside it.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'rock',
  },
  orchard: {
    name: 'Orchard',
    does: 'Grows fruit at the forest edge, with a little wood from the pruning.',
    placedOn: ['grass'],
    needsNearby: 'forest',
  },
  lantern: { name: 'Lantern', does: 'A light that burns all night.', placedOn: ['grass', 'sand'] },
  smokehouse: {
    name: 'Smokehouse',
    does: 'Smokes fish so it keeps, even through winter.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'water',
  },
  granary: { name: 'Granary', does: 'Keeps grain dry and safe.', placedOn: ['grass', 'sand'] },
  harbour: {
    name: 'Harbour',
    does: 'Boats fish far out and bring back supplies.',
    placedOn: ['water'],
    needsNearby: 'land',
  },
  lighthouse: {
    name: 'Lighthouse',
    does: 'Its light guides boats home and explorers out.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'water',
    unique: true,
    news: 'The lighthouse is lit. Its light reaches far over the water.',
  },
  'long-hall': {
    name: 'Long hall',
    does: 'Eight helpers live here, and everyone gathers in the evenings.',
    placedOn: ['grass', 'sand'],
    unique: true,
    news: 'The long hall stands. Your people gather there in the evenings.',
  },
  tower: {
    name: 'Stone tower',
    does: 'Seen from far away, it keeps a great store at its foot.',
    placedOn: ['grass', 'sand'],
    unique: true,
    news: 'The stone tower stands. It can be seen from far away.',
  },
  school: {
    name: 'School',
    does: 'Children learn letters here, and what they learn becomes knowledge for study.',
    placedOn: ['grass', 'sand'],
  },
  kiln: {
    name: 'Kiln',
    does: "Digs clay at the water's edge and fires it into bricks.",
    placedOn: ['grass', 'sand'],
    needsNearby: 'water',
  },
  'brick-house': {
    name: 'Brick house',
    does: 'A warm brick home where five helpers live.',
    placedOn: ['grass', 'sand'],
  },
  workbench: {
    name: 'Workbench',
    does: 'A sturdy bench where tools and parts are put together.',
    placedOn: ['grass', 'sand'],
    crafted: true,
  },
  campfire: {
    name: 'Campfire',
    does: 'A ring of stones and a fire to sit by when the night comes.',
    placedOn: ['grass', 'sand'],
    crafted: true,
  },
  furnace: {
    name: 'Furnace',
    does: 'A stone furnace that smelts ore into metal, burning wood. It needs no helper.',
    placedOn: ['grass', 'sand'],
    crafted: true,
  },
  drill: {
    name: 'Drill',
    does: 'A timber drill set on a vein: it digs ore on its own, burning wood. It needs no helper.',
    placedOn: ['rock'],
    crafted: true,
    onVein: true,
  },
  belt: {
    name: 'Belt',
    does: 'Planks on rollers that carry what machines make on to the stores, cell by cell.',
    placedOn: ['grass', 'sand', 'rock'],
    crafted: true,
  },
  workshop: {
    name: 'Workshop',
    does: 'A roofed shed with a forge and a long bench, where things with wheels are put together.',
    placedOn: ['grass', 'sand'],
    crafted: true,
  },
  road: {
    name: 'Road',
    does: 'Packed stone laid flat: every vehicle goes faster on it, and a van takes goods along it.',
    placedOn: ['grass', 'sand'],
    crafted: true,
    laid: true,
  },
  garage: {
    name: 'Garage',
    does: 'A wide shed with a pit and a hoist, where cars and vans are put together.',
    placedOn: ['grass', 'sand'],
    crafted: true,
  },
  shipyard: {
    name: 'Shipyard',
    does: 'A slipway of logs running down into the water, where boats are built.',
    placedOn: ['grass', 'sand'],
    needsNearby: 'water',
    crafted: true,
  },
  watchtower: {
    name: 'Watchtower',
    does: 'A tall timber tower with a lookout on top. A guard posted there sees far, and keeps thieves off the stores.',
    placedOn: ['grass', 'sand'],
    crafted: true,
    watch: true,
  },
  mine: {
    name: 'Mine',
    does: 'Pit props, a windlass and a cart on a seam below: it digs the seam on its own, burning wood for props, and sends it up the mouth to the stores.',
    placedOn: [],
    crafted: true,
    onSeam: true,
  },
};

export interface BuildingDef extends Rules {
  cost: Partial<Record<Resource, number>>;
  /** Helpers who live here. */
  homes: number;
  /** Helpers needed to work here. */
  workers: number;
  /** Production per minute while working. */
  produces: Partial<Record<Resource, number>>;
  /** Added to the cap of each resource named. Food keeps apart from the rest (Review 14). */
  storage: Partial<Record<Resource, number>>;
  /** Minutes more of every producer's own output the stores keep. */
  keeps: number;
  /** For a landmark: how much more the whole island makes of each, per level above the first. */
  raised: Partial<Record<Resource, number>>;
  /** Knowledge a minute while working, for study (docs/EVOLVE.md, E2). */
  teaches: number;
  /** A machine: what it burns and uses, and makes, a minute without helpers (step 4). */
  machine?: { uses: Partial<Record<Resource, number>>; makes: Partial<Record<Resource, number>> };
}

/** The buildings table: rules from here, numbers from balance.ts (SPEC section 11). */
export const BUILDINGS = Object.fromEntries(
  (Object.keys(RULES) as BuildingId[]).map((id) => [
    id,
    {
      homes: 0,
      workers: 0,
      produces: {},
      storage: {},
      keeps: 0,
      raised: {},
      teaches: 0,
      ...BUILDING_NUMBERS[id],
      ...RULES[id],
    },
  ]),
) as Record<BuildingId, BuildingDef>;

/** The index of the building on (x, y) at the explorer's depth, or -1 (run 3, cycle 3). */
export const builtAt = (state: State, x: number, y: number) =>
  state.buildings.findIndex((b) => b.x === x && b.y === y && (b.depth ?? 0) === depthOf(state));

/** "A farm", "An orchard": a building named in a sentence. */
export const aName = (type: BuildingId) =>
  `${/^[AEIOU]/.test(BUILDINGS[type].name) ? 'An' : 'A'} ${BUILDINGS[type].name.toLowerCase()}`;

/**
 * Null if `type` can be planned at (x, y), otherwise the one reason it cannot. Cost is never
 * a reason: a plan waits for its materials (REWORK R2).
 */
export function canBuild(
  state: State,
  type: BuildingId,
  x: number,
  y: number,
  land = revealed(state),
): string | null {
  if (BUILDINGS[type].crafted) return 'Made from the recipe book';
  return canPlace(state, type, x, y, land);
}

/** Null if `type` may stand at (x, y) by the rules of the land, otherwise the one reason. */
export function canPlace(
  state: State,
  type: BuildingId,
  x: number,
  y: number,
  land = revealed(state),
): string | null {
  const def = BUILDINGS[type];
  if (!unlocked(state, type)) return 'Not discovered yet';
  // Below, only a mine is set down, and only on a seam no mine stands on (run 3, cycle 3).
  // Plans are made for the surface wherever the explorer stands.
  const depth = depthOf(state);
  if (def.onSeam || (depth && def.crafted)) {
    if (!def.onSeam) return 'Set it down up on the surface';
    const free = !state.buildings.some((b) => b.x === x && b.y === y && b.depth === depth);
    return depth && free && seamAt(state, depth, x, y) && !openBelow(state, depth, x, y)
      ? null
      : `${aName(type)} goes on a seam in a cave wall`;
  }
  if (def.unique && [...state.buildings, ...state.plans].some((b) => b.type === type))
    return 'Only one can be built';
  if (!land.has(key(x, y))) return 'Explore this land first';
  // Other peoples build their own towns (docs/PLANET.md section 10).
  if (inTown(state, x, y)) return "Another people's town stands here: only they build in it";
  if (covered(state.seed, state.buildings, x, y)) return 'Something is already built here';
  if (state.plans.some((p) => p.x === x && p.y === y)) return 'Something is already planned here';
  if (findHere(state, x, y)) return 'Search here first';
  const here = terrain(state, x, y);
  if (!def.placedOn.includes(here)) return `${aName(type)} goes on ${def.placedOn.join(' or ')}`;
  if (def.onVein && !veinAt(state, x, y)) return `${aName(type)} goes on a copper or iron vein`;
  const needs = def.needsNearby;
  if (
    needs &&
    !AROUND.some(([dx, dy]) => {
      if (!land.has(key(x + dx, y + dy))) return false;
      const t = terrain(state, x + dx, y + dy);
      return needs === 'land' ? t !== 'water' : t === needs;
    })
  ) {
    return `${aName(type)} needs ${needs} beside it`;
  }
  return null;
}

/**
 * What the next building of this kind costs: its table cost, 15% more for each one of the
 * kind already standing, rounded (SPEC section 11). `standing` is for the refund on removal.
 * A crafted one costs its recipe however many stand (P3b: many roads must not grow the refund).
 */
export function costOf(
  state: State,
  type: BuildingId,
  standing = state.buildings.filter((b) => b.type === type).length,
): Partial<Record<Resource, number>> {
  return Object.fromEntries(
    Object.entries(BUILDINGS[type].cost).map(([res, n]) => [
      res,
      Math.round(n * (BUILDINGS[type].crafted ? 1 : COST_GROWTH ** standing)),
    ]),
  );
}

/**
 * How much faster a building at (x, y) works for the terrain around it: 1, plus a step for
 * each explored tile of the terrain it needs beyond the first (SPEC section 12). A tile beside
 * several buildings that need it is shared: it counts 1/n for each (Review 16). A building not
 * yet standing at (x, y) counts as if it stood there, so the build card shows what it would get.
 */
export function surroundings(
  state: State,
  type: BuildingId,
  x: number,
  y: number,
  land: Set<string>,
): number {
  const needs = BUILDINGS[type].needsNearby;
  if (!needs || needs === 'land') return 1;
  const users = usersOf(state.buildings);
  let count = 0;
  for (const [dx, dy] of AROUND) {
    const tx = x + dx;
    const ty = y + dy;
    if (!land.has(key(tx, ty)) || terrain(state, tx, ty) !== needs) continue;
    // Others beside this tile that need the same terrain, and this building itself.
    let n = 1;
    for (const [ex, ey] of AROUND) {
      const other = users.get(key(tx + ex, ty + ey));
      if (other === needs && !(tx + ex === x && ty + ey === y)) n++;
    }
    count += 1 / n;
  }
  return 1 + SURROUNDINGS.step * Math.min(SURROUNDINGS.extra, Math.max(0, count - 1));
}

/** Where each standing building is, with the terrain it needs; kept per buildings list. */
const byPlace = new WeakMap<readonly Placed[], Map<string, Terrain | 'land' | undefined>>();
function usersOf(buildings: readonly Placed[]): Map<string, Terrain | 'land' | undefined> {
  let map = byPlace.get(buildings);
  if (!map) {
    map = new Map(buildings.map((b) => [key(b.x, b.y), BUILDINGS[b.type].needsNearby]));
    byPlace.set(buildings, map);
  }
  return map;
}

/** A landmark raised to level n does its table effect n times (homes, output, storage). */
export const level = (b: Placed) => b.level ?? 1;

/**
 * What a building grows into at levels 2 and 3 when upgraded. Each level does the table effect
 * once more and needs its helpers once more. A building not named here, a lantern, stays as it
 * is; a landmark is raised instead, its helpers the same at every level.
 */
export const GROWN: Partial<Record<BuildingId, [string, string]>> = {
  hut: ['Cottage', 'House'],
  woodcutter: ['Logging camp', 'Lumber yard'],
  quarry: ['Stone pit', 'Deep quarry'],
  dock: ['Jetty', 'Fishing pier'],
  farm: ['Homestead', 'Manor farm'],
  camp: ['Outfitters', 'Expedition lodge'],
  storehouse: ['Warehouse', 'Depot'],
  'stilt-house': ['Stilt cottage', 'Stilt hall'],
  sawmill: ['Water mill', 'Timber works'],
  'stone-house': ['Stone cottage', 'Manor house'],
  mason: ['Stoneworks', "Masons' guild"],
  orchard: ['Grove', 'Old orchard'],
  smokehouse: ['Curing house', 'Larder'],
  granary: ['Barn', 'Great barn'],
  harbour: ['Port', 'Great port'],
  school: ['College', 'University'],
  kiln: ['Double kiln', 'Brickworks'],
  'brick-house': ['Brick terrace', 'Townhouse'],
};

/**
 * What raising a building one level costs: its price, doubled for each level of a landmark,
 * three times over for each upgrade of anything else.
 */
export function raiseCost(b: Placed): Partial<Record<Resource, number>> {
  const growth = BUILDINGS[b.type].unique ? RAISE_GROWTH : UPGRADE.growth;
  return Object.fromEntries(
    Object.entries(BUILDINGS[b.type].cost).map(([res, n]) => [res, n * growth ** level(b)]),
  );
}

/** A building's name as it stands: "Cottage" for a hut upgraded once. */
export const nameOf = (b: Placed) =>
  (!BUILDINGS[b.type].unique && GROWN[b.type]?.[level(b) - 2]) || BUILDINGS[b.type].name;

/** "A house", "An old orchard": a name in a sentence. */
export const article = (name: string) =>
  `${/^[AEIOU]/.test(name) ? 'An' : 'A'} ${name.toLowerCase()}`;

/** Helpers a building needs: its table's, once more for each upgrade; a landmark's never grow. */
export const workersOf = (b: Placed) =>
  BUILDINGS[b.type].workers * (BUILDINGS[b.type].unique ? 1 : level(b));

/** The most of each resource the stores hold: the base cap plus every building's storage. */
export function caps(state: State): Record<Resource, number> {
  const cap = Object.fromEntries(RESOURCES.map((res) => [res, BASE_CAP])) as Record<
    Resource,
    number
  >;
  const minutes = state.buildings.reduce(
    (m, b) => m + BUILDINGS[b.type].keeps * level(b),
    PRODUCER_STORE_MINUTES,
  );
  for (const b of state.buildings) {
    const def = BUILDINGS[b.type];
    for (const [res, n] of Object.entries(def.storage) as [Resource, number][])
      cap[res] += n * level(b);
    for (const [res, n] of Object.entries(def.produces) as [Resource, number][])
      if (res !== 'food') cap[res] += n * level(b) * minutes;
  }
  return cap;
}

/**
 * For each building in build order, whether it has the helpers it needs (SPEC section 12).
 * A resting building takes none, so they go to the next in line.
 */
export function staffed(state: State): boolean[] {
  // Each guard posted is one hand less at work (run 2, cycle 4).
  let free =
    state.buildings.reduce((n, b) => n + BUILDINGS[b.type].homes * level(b), 0) -
    state.guards.length -
    // So is whoever walks with the explorer.
    (state.companion ? 1 : 0);
  return state.buildings.map((b) => {
    const need = workersOf(b);
    if (b.resting || need > free) return false;
    free -= need;
    return true;
  });
}

/** For each building, whether it needs a helper and has none. Resting is chosen, not idle. */
export function idle(state: State): boolean[] {
  const working = staffed(state);
  return state.buildings.map((b, i) => workersOf(b) > 0 && !b.resting && !working[i]);
}

/**
 * A home or hall grown enough takes the next cell along its length, if that cell is free ground
 * it may stand on (step 5, rooms). Once taken it is kept, so nothing ever shrinks.
 */
export function widen(state: State, i: number): State {
  const b = state.buildings[i];
  if (!b || b.wide || !growsWide(b)) return state;
  const [x, y] = nextCell(state.seed, b);
  if (
    covered(state.seed, state.buildings, x, y) ||
    state.plans.some((p) => p.x === x && p.y === y) ||
    findHere(state, x, y) ||
    !BUILDINGS[b.type].placedOn.includes(terrain(state, x, y))
  )
    return state;
  const buildings = state.buildings.map((o, j) => (j === i ? { ...b, wide: true as const } : o));
  return { ...state, buildings };
}
