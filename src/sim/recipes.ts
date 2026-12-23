import {
  BENCH_NEAR,
  HINT_NEAR,
  LEVELS,
  MACHINES,
  RECIPE_NUMBERS,
  TOOLS,
  VEHICLES,
  VIEW,
  type VehicleId,
} from '../balance';
import { aName, BUILDINGS, canPlace, type BuildingId } from './buildings';
import { onHand, pay } from './bag';
import { FIND_NAMES, findAt, type FindId } from './finds';
import { hash2 } from './hash';
import { BARRIER, nearX } from './planet';
import { openSea } from './sea';
import { RESOURCES, type Resource, type State } from './state';
import { AROUND, disc, key, natural, revealed, shallowAt, type Land } from './world';
import { below, caveMouthAt, caveOf, depthOf } from './caves';

/** Recipe ids. They are written into saves and must never change meaning. */
export type RecipeId = keyof typeof RECIPE_NUMBERS;
/** Tool ids, carried in the pack. Written into saves. */
export type ToolId = keyof typeof TOOLS;

/**
 * Parts lie at finds (docs/PLANET.md section 6), one find each, chosen from the seed; `at` is
 * the kind of find a part would rather lie in. Ids are written into saves.
 */
export const PARTS = {
  'cracked-gear': { name: 'A cracked gear', said: 'Brass teeth, worn but true.', at: ['ruins'] },
  axle: {
    name: 'A wooden axle',
    said: 'Straight oak, its ends still dark with grease.',
    at: ['ruins'],
  },
  whetstone: { name: 'A whetstone', said: 'Grey and fine, hollowed by long use.', at: ['cairn'] },
  'bone-hook': {
    name: 'A bone hook',
    said: 'Carved thin, its barb still sharp.',
    at: ['cairn', 'cove'],
  },
  frame: {
    name: 'A bike frame',
    said: 'Bent ash, joined with iron at every corner.',
    at: ['ruins'],
  },
  wheels: {
    name: 'A pair of wheels',
    said: 'Spoked and rimmed, and they still spin true.',
    at: ['ruins', 'driftwood'],
  },
  chain: { name: 'A chain', said: 'Small iron links, stiff with old oil.', at: ['cairn', 'ruins'] },
  lintel: {
    name: 'A carved lintel',
    said: 'An oak beam with a row of leaves, made to sit over a door.',
    at: ['ruins'],
  },
  'glass-pane': {
    name: 'A pane of glass',
    said: 'Clear and only a little wavy, wrapped in straw.',
    at: ['ruins'],
  },
  hinge: { name: 'An iron hinge', said: 'Heavy and black, and it still swings.', at: ['cairn'] },
  'saw-blade': {
    name: 'A saw blade',
    said: 'Long and toothed, with only a little rust.',
    at: ['ruins', 'cairn'],
  },
  engine: {
    name: 'An engine',
    said: 'Iron cylinders and a crank, seized with rust but whole.',
    at: ['ruins'],
  },
  'steering-wheel': {
    name: 'A steering wheel',
    said: 'Bent wood bound in leather, worn smooth by old hands.',
    at: ['ruins', 'driftwood'],
  },
  gearbox: {
    name: 'A gearbox',
    said: 'A heavy iron case; turn the shaft and the gears inside still mesh.',
    at: ['ruins', 'cairn'],
  },
  'cargo-bed': {
    name: 'A cargo bed',
    said: 'Long planks on iron rails, made to carry a load.',
    at: ['ruins', 'driftwood'],
  },
  // Run 1, the seas. New parts go last: the stash places things in this order.
  'hull-planks': {
    name: 'Hull planks',
    said: 'Long curved boards, tarred black, still sweet with pine.',
    at: ['driftwood', 'cove'],
  },
  oars: {
    name: 'A pair of oars',
    said: 'Ash blades worn pale where the hands went.',
    at: ['cove', 'driftwood'],
  },
  rudder: {
    name: 'A rudder',
    said: 'A broad oak fin on iron pins, its tiller carved with waves.',
    at: ['cove', 'ruins'],
  },
  keel: {
    name: "A ship's keel",
    said: 'One long spine of oak, black with the sea and harder than iron.',
    at: ['wreck'],
  },
  sail: {
    name: 'A sail',
    said: 'Heavy canvas, patched and salt-stiff, still rolled on its spar.',
    at: ['wreck', 'reef'],
  },
  compass: {
    name: 'A compass',
    said: 'A brass case, and a needle that still swings to the north.',
    at: ['wreck'],
  },
  // Held only by the people across the sea (run 1, cycle 4): no find holds it.
  'spring-steel': {
    name: 'A strip of spring steel',
    said: 'It rings when you flick it, and bends back true.',
    at: [],
  },
  // Run 2, cycle 4: the watchtower's parts, last, so every earlier thing lies where it did.
  'lookout-platform': {
    name: 'A lookout platform',
    said: 'A square of split logs on four stout joists, a rail round three sides.',
    at: ['ruins', 'cairn'],
  },
  ladder: {
    name: 'A long ladder',
    said: 'Two straight ash poles and twenty rungs, pegged, not nailed.',
    at: ['ruins', 'driftwood'],
  },
  // Run 3, cycle 2: the safety lamp's parts lie only in old workings below.
  'wire-gauze': {
    name: 'Wire gauze',
    said: 'A cylinder of fine iron mesh, so close that a flame inside cannot pass through it.',
    at: [],
    below: true,
  },
  'oil-font': {
    name: 'An oil font',
    said: 'A heavy brass cup with a wick tube and a screw lid, made to burn and not spill.',
    at: [],
    below: true,
  },
} satisfies Record<string, { name: string; said: string; at: FindId[]; below?: true }>;
export type PartId = keyof typeof PARTS;

/** The place a recipe is made at: a workbench, workshop, garage or shipyard close by, or none. */
export type Place = 'workbench' | 'workshop' | 'garage' | 'shipyard';

interface Recipe {
  name: string;
  /** One plain sentence of what it does. */
  does: string;
  /** How it works in the real world, for a card under the recipe (run 1, the seas). */
  how?: string;
  /**
   * A tool carried, a building set down, or an improvement the helpers learn: each brings
   * their own building of that type up to level `to` (docs/PLANET.md section 10).
   */
  makes: { tool: ToolId } | { building: BuildingId } | { grow: BuildingId; to: number };
  /** Parts used up in the making. */
  parts: PartId[];
  /** The place it needs, or null: made by hand. */
  at: Place | null;
  /** Known from the start; the rest are found. */
  known: boolean;
  /** Where its parts, and the recipe if found, lie (balance.ts LEVELS). None if neither. */
  level?: 1 | 2 | 3 | 4;
  /** Not found on its own: it is learned when one of its parts is found (run 3, cycle 2). */
  foundWith?: true;
}

/** The recipe book (step 2, crafting). Materials are in balance.ts, RECIPE_NUMBERS. */
export const RECIPES: Record<RecipeId, Recipe> = {
  'stone-axe': {
    name: 'Stone axe',
    does: 'A sharp stone on a handle: every tree you chop gives twice the wood.',
    makes: { tool: 'stone-axe' },
    parts: [],
    at: null,
    known: true,
  },
  workbench: {
    name: 'Workbench',
    does: 'A sturdy bench, set down beside you. Better tools are made at it.',
    makes: { building: 'workbench' },
    parts: [],
    at: null,
    known: true,
  },
  campfire: {
    name: 'Campfire',
    does: 'A ring of stones and a fire, set down beside you, to sit by when night comes.',
    makes: { building: 'campfire' },
    parts: [],
    at: null,
    known: true,
  },
  pickaxe: {
    name: 'Pickaxe',
    does: 'A heavy pick: every rock you break gives twice the stone.',
    makes: { tool: 'pickaxe' },
    parts: [],
    at: 'workbench',
    known: true,
  },
  'fishing-rod': {
    name: 'Fishing rod',
    does: 'A line and a hook: every catch brings twice the fish.',
    makes: { tool: 'fishing-rod' },
    parts: ['bone-hook'],
    at: 'workbench',
    known: false,
    level: 1,
  },
  sickle: {
    name: 'Sickle',
    does: 'A curved blade kept keen: every handful you pick is twice as big.',
    makes: { tool: 'sickle' },
    parts: ['whetstone'],
    at: 'workbench',
    known: false,
    level: 1,
  },
  furnace: {
    name: 'Furnace',
    does: `Set down within ${MACHINES.reach} cells of home or a storehouse, it smelts ore into metal on its own, burning wood.`,
    makes: { building: 'furnace' },
    parts: [],
    at: null,
    known: true,
  },
  drill: {
    name: 'Drill',
    does: `Set down on a vein within ${MACHINES.reach} cells of home or a storehouse, or a belt that leads there, it digs ore on its own, burning wood.`,
    makes: { building: 'drill' },
    parts: [],
    at: null,
    known: true,
  },
  belt: {
    name: 'Belt',
    does: 'One cell of planks on rollers: lay them in a line to link a far machine to the stores.',
    makes: { building: 'belt' },
    parts: [],
    at: null,
    known: true,
  },
  handcart: {
    name: 'Handcart',
    does: 'Two wheels and a box: whatever you gather, you bring home half as much again.',
    makes: { tool: 'handcart' },
    parts: ['cracked-gear', 'axle'],
    at: 'workbench',
    known: false,
    level: 1,
  },
  workshop: {
    name: 'Workshop',
    does: 'A roofed shed with a forge, set down beside you. Things with wheels are made in it.',
    makes: { building: 'workshop' },
    parts: [],
    at: null,
    known: true,
  },
  bike: {
    name: 'Bike',
    does: 'A frame, two wheels and a chain: the first thing you make that goes farther than your feet.',
    makes: { tool: 'bike' },
    parts: ['frame', 'wheels', 'chain'],
    at: 'workshop',
    known: true,
    level: 1,
  },
  cottage: {
    name: 'Cottage',
    does: 'Your helpers learn to build cottages: each brings their own hut up to one, in their own time.',
    makes: { grow: 'hut', to: 2 },
    parts: ['lintel'],
    at: 'workbench',
    known: true,
    level: 1,
  },
  house: {
    name: 'House',
    does: 'Your helpers learn to build houses: each brings their own cottage up to one, in their own time.',
    makes: { grow: 'hut', to: 3 },
    parts: ['glass-pane', 'hinge'],
    at: 'workbench',
    known: false,
    level: 2,
  },
  'logging-camp': {
    name: 'Logging camp',
    does: 'Your woodcutters learn to run a logging camp: each brings their own woodcutter up to one, in their own time.',
    makes: { grow: 'woodcutter', to: 2 },
    parts: ['saw-blade'],
    at: 'workbench',
    known: true,
    level: 2,
  },
  // P3b. New recipes go last: the stash places things in this order, so old ones stay put.
  road: {
    name: 'Road',
    does: 'A cell of packed stone, laid where you stand: every vehicle goes faster on it, and a road to a far plan lets the van take goods there.',
    makes: { building: 'road' },
    parts: [],
    at: null,
    known: true,
  },
  garage: {
    name: 'Garage',
    does: 'A wide shed with a pit and a hoist, set down beside you. Cars and vans are made in it.',
    makes: { building: 'garage' },
    parts: [],
    at: null,
    known: true,
  },
  car: {
    name: 'Car',
    does: 'An engine on four wheels: four times as fast as walking, and faster still on roads.',
    makes: { tool: 'car' },
    parts: ['engine', 'steering-wheel'],
    at: 'garage',
    known: true,
    level: 2,
  },
  van: {
    name: 'Van',
    does: 'A slower car with a long bed behind: it carries goods from the stores to plans far away.',
    makes: { tool: 'van' },
    parts: ['gearbox', 'cargo-bed'],
    at: 'garage',
    known: false,
    level: 2,
  },
  // Run 1, the seas.
  shipyard: {
    name: 'Shipyard',
    does: 'A slipway of logs, set down beside you by the water. Boats are made in it.',
    makes: { building: 'shipyard' },
    parts: [],
    at: null,
    known: true,
  },
  boat: {
    name: 'Boat',
    does: 'Planks, oars and a rudder: row the pale shallows at twice walking pace, and step ashore wherever you touch land.',
    makes: { tool: 'boat' },
    parts: ['hull-planks', 'oars', 'rudder'],
    at: 'shipyard',
    known: true,
    level: 2,
  },
  ship: {
    name: 'Ship',
    does: 'A keel, a sail and a compass: sail any water at four times walking pace, out over the deep sea to lands no boat can reach.',
    how: 'Out of sight of land, the sea still tells where land lies. Clouds pile up and stand still over an island while the sky around them moves on. At dusk, terns and noddies fly home to land to sleep, and at dawn fly out from it. Waves bend round an island and roll back from it. Polynesian navigators crossed the Pacific by reading these signs, long before any chart.',
    makes: { tool: 'ship' },
    parts: ['keel', 'sail', 'compass'],
    at: 'shipyard',
    known: true,
    level: 3,
  },
  'bow-saw': {
    name: 'Bow saw',
    does: 'A thin steel blade in a sprung frame: every tree you fell gives twice the wood again.',
    makes: { tool: 'bow-saw' },
    parts: ['spring-steel'],
    at: 'workbench',
    known: false,
    level: 4,
  },
  // Run 2, cycle 4: the first defence.
  watchtower: {
    name: 'Watchtower',
    does: 'A platform up a long ladder, set down beside you. Post a guard there: they see far, and keep thieves off the stores, but make nothing.',
    how: 'A lookout high up sees over trees and hedges to where people come and go. Towns kept a watch on walls and towers through the night, and a thief who knows someone is looking will try somewhere else. The watch was a job like any other, taken in turns, and the hands it took were hands not in the fields.',
    makes: { building: 'watchtower' },
    parts: ['lookout-platform', 'ladder'],
    at: null,
    known: true,
    level: 1,
  },
  // Run 3, cycle 2: the first level 4 thing found below.
  'safety-lamp': {
    name: 'Safety lamp',
    does: 'A flame inside wire gauze: it burns safe in the firedamp of deep places, and opens the way a level down.',
    how: "Deep in mines the air can hold firedamp, a gas that explodes at a naked flame. Humphry Davy's lamp of 1815 wraps the flame in fine wire gauze. The gauze takes the heat away, so the gas burns inside the lamp and the fire cannot pass out to the gas around it. Miners read how tall the flame burned to know how much gas there was.",
    makes: { tool: 'safety-lamp' },
    parts: ['wire-gauze', 'oil-font'],
    at: 'workbench',
    known: false,
    level: 4,
    foundWith: true,
  },
  // Run 3, cycle 3: a producer, the first since the drill, known so a seam is worth finding.
  mine: {
    name: 'Mine',
    does: `Set on a seam below, it digs on its own, burning wood, and sends it up the mouth to the stores. Keep the way to the mouth open, and the mouth within ${MACHINES.reach} cells of home, a storehouse or a belt.`,
    how: 'Miners held up the roof with timber props and wound ore up the shaft in a bucket on a rope, round a windlass turned by hand. Above the shaft stood a headframe, a tall timber frame with a wheel on top, so the rope ran straight down. Pit props were cut from young trees, and a mine used up whole woods of them.',
    makes: { building: 'mine' },
    parts: [],
    at: null,
    known: true,
  },
  // Run 5: over the water by hand, long before a shipyard.
  raft: {
    name: 'Raft',
    does: 'Logs lashed side by side: slower than walking, but it floats. Make it at the edge of shallow water.',
    makes: { tool: 'raft' },
    parts: [],
    at: null,
    known: true,
  },
};

/** What a find may hold besides its stores: a part, or a recipe. */
export type Loot = { part: PartId } | { recipe: RecipeId };

const STASH_SALT = 0x4f1bbcdc;
const STASH_STEP = 0x9e3779b9;
/** Found recipes would rather lie in old ruins. */
const RECIPES_AT: FindId[] = ['ruins'];

/** Every part and found recipe that has a level, with its level, in table order. */
export const LEVELLED: { loot: Loot; level: 1 | 2 | 3 | 4 }[] = (Object.keys(RECIPES) as RecipeId[])
  .filter((id) => RECIPES[id].level)
  .flatMap((id) => {
    const r = RECIPES[id];
    const level = r.level!;
    return [
      ...(r.known || r.foundWith ? [] : [{ loot: { recipe: id } as Loot, level }]),
      ...r.parts.map((part) => ({ loot: { part } as Loot, level })),
    ];
  });

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Every cell reached from `starts` step by step along the axes, through cells `ok` lets in. */
function flood(starts: [number, number][], ok: (x: number, y: number) => boolean): Set<string> {
  const seen = new Set(starts.map(([x, y]) => key(x, y)));
  const queue = [...starts];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    for (const [dx, dy] of STEPS) {
      const k = key(x + dx, y + dy);
      if (seen.has(k) || !ok(x + dx, y + dy)) continue;
      seen.add(k);
      queue.push([x + dx, y + dy]);
    }
  }
  return seen;
}

const cellOf = (k: string) => k.split(',').map(Number) as [number, number];

/**
 * The cells, as "x,y", the explorer can walk to from home before `LEVELS[2].to`: a flood over
 * land that is not water or ice, as the world was made, step by step along the axes.
 */
export const onFoot = (land: Land): Set<string> =>
  flood(
    [[0, 0]],
    (x, y) => Math.hypot(x, y) <= LEVELS[2].to && !BARRIER.includes(natural(land, x, y)),
  );

const boats = new Map<number, Set<string>>();

/**
 * The shallow water a boat rows from the home coast, out to `LEVELS[3].to` (run 1, the seas):
 * the nearest water by land the explorer walks to whose shallows hold a wreck or reef for every
 * level 3 thing. One water only, as one boat cannot be carried to another.
 */
export function onBoat(land: Land): Set<string> {
  const known = boats.get(land.seed);
  if (known) return known;
  const ok = (x: number, y: number) => Math.hypot(x, y) <= LEVELS[3].to && shallowAt(land, x, y);
  const shore = [...onFoot(land)]
    .map(cellOf)
    .flatMap(([x, y]) => STEPS.map(([dx, dy]): [number, number] => [x + dx, y + dy]))
    .filter(([x, y]) => ok(x, y))
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b) || a[1] - b[1] || a[0] - b[0]);
  const need = LEVELLED.filter((l) => l.level === 3).length;
  const seen = new Set<string>();
  let out = new Set<string>();
  for (const start of shore) {
    if (seen.has(key(...start))) continue;
    const water = flood([start], ok);
    water.forEach((k) => seen.add(k));
    if ([...water].filter((k) => findAt(land, ...cellOf(k))).length >= need) {
      out = water;
      break;
    }
  }
  boats.set(land.seed, out);
  return out;
}

/** The finds on these cells, nearest home first. */
const findsOn = (land: Land, cells: Set<string>) =>
  [...cells]
    .map(cellOf)
    .map(([x, y]) => ({ x, y, d: Math.hypot(x, y), kind: findAt(land, x, y) }))
    .filter((f): f is { x: number; y: number; d: number; kind: FindId } => f.kind !== null)
    .sort((a, b) => a.d - b.d || a.y - b.y || a.x - b.x);

const stashes = new Map<number, Map<string, Loot>>();

/**
 * Where every part and found recipe lies on this seed, by cell (P2): each at one find the
 * explorer can walk to, within its level's band from home, of a kind it would rather lie in if
 * one is free there. A band with no free find lends the next nearest find outside it, so no
 * thing is ever left unplaced. The same seed always gives the same places.
 */
export function stash(land: Land): Map<string, Loot> {
  const known = stashes.get(land.seed);
  if (known) return known;
  const finds = findsOn(land, onFoot(land));
  // Level 3 comes last in the table, so placing it at sea moves nothing placed before.
  const sea = LEVELLED.some((l) => l.level === 3) ? findsOn(land, onBoat(land)) : [];
  const out = new Map<string, Loot>();
  const deep = workings(land, LEVELLED.filter((l) => isBelow(l.loot)).length);
  LEVELLED.forEach(({ loot, level }, i) => {
    // Level 4 below lies in an old working, one each (run 3, cycle 2); the rest of level 4 at
    // no find: only a market across the sea holds it (run 1, cycle 4).
    if (level === 4) {
      const w = isBelow(loot) && deep.shift();
      if (w) out.set(below(1, w.x, w.y), loot);
      return;
    }
    const band = LEVELS[level as keyof typeof LEVELS];
    const free = (level === 3 ? sea : finds).filter((f) => !out.has(key(f.x, f.y)));
    const inBand = free.filter((f) => f.d >= band.from && f.d <= band.to);
    const kinds = 'part' in loot ? (PARTS[loot.part].at as FindId[]) : RECIPES_AT;
    const liked = inBand.filter((f) => kinds.includes(f.kind));
    const pool = liked.length ? liked : inBand;
    const salt = land.seed ^ STASH_SALT ^ Math.imul(i + 1, STASH_STEP);
    const pick = pool.length
      ? pool.reduce((a, b) => (hash2(salt, b.x, b.y) < hash2(salt, a.x, a.y) ? b : a))
      : free.sort((a, b) => Math.abs(a.d - band.to) - Math.abs(b.d - band.to))[0];
    if (pick) out.set(key(pick.x, pick.y), loot);
  });
  stashes.set(land.seed, out);
  return out;
}

/** Whether a thing lies only below, in an old working (run 3, cycle 2). */
export const isBelow = (loot: Loot) => 'part' in loot && 'below' in PARTS[loot.part];

/**
 * The old workings of `n` caves whose mouths the explorer walks to in the level 4 band, in
 * the seed's order: one thing each (run 3, cycle 2).
 */
function workings(land: Land, n: number): { x: number; y: number }[] {
  if (!n) return [];
  const { from, to } = LEVELS[4];
  const salt = land.seed ^ STASH_SALT ^ 0x2a;
  const mouths = [...onFoot(land)]
    .map(cellOf)
    .filter(([x, y]) => Math.hypot(x, y) >= from && Math.hypot(x, y) <= to)
    .filter(([x, y]) => caveMouthAt(land, x, y))
    .sort((a, b) => hash2(salt, ...a) - hash2(salt, ...b));
  const out: { x: number; y: number }[] = [];
  for (const [x, y] of mouths) {
    const w = caveOf(land, 1, { x, y }).working;
    if (w && !out.some((o) => o.x === w.x && o.y === w.y)) out.push(w);
    if (out.length === n) break;
  }
  return out;
}

/** The cell a thing lies at on this seed, with its depth if below, or null. */
export function whereIs(land: Land, loot: Loot): { x: number; y: number; depth?: number } | null {
  const want = JSON.stringify(loot);
  for (const [k, l] of stash(land))
    if (JSON.stringify(l) === want) {
      const [d, cell] = k.includes(':') ? k.split(':') : [null, k];
      const [x, y] = cell!.split(',').map(Number) as [number, number];
      return d ? { x, y, depth: Number(d) } : { x, y };
    }
  return null;
}

const WAYS = [
  'north',
  'north-east',
  'east',
  'south-east',
  'south',
  'south-west',
  'west',
  'north-west',
];

/** The way (dx, dy) points, said as a compass way: "north-east". North is toward smaller y. */
export const wayOf = (dx: number, dy: number) =>
  WAYS[(Math.round(Math.atan2(dx, -dy) / (Math.PI / 4)) + 8) % 8]!;

/**
 * Where a thing may be, said from where the explorer stands: the kind of place and the way,
 * never the cell. "At old ruins, a short walk to the north-east."
 */
export function hint(state: State, loot: Loot): string {
  const at = whereIs(state, loot);
  if (!at) return 'in a market across the sea';
  if (at.depth) return 'in an old working, under a hill';
  const place = FIND_NAMES[findAt(state, at.x, at.y)!].toLowerCase();
  const [dx, dy] = [nearX(at.x - state.me.x), at.y - state.me.y];
  const d = Math.hypot(dx, dy);
  if (d < HINT_NEAR) return `at ${place} close by`;
  const way = wayOf(dx, dy);
  const far =
    natural(state, at.x, at.y) === 'water' ? 'far out' : d <= LEVELS[1].to ? 'a short walk' : 'far';
  return `at ${place}, ${far} to the ${way}`;
}

export const knows = (state: State, id: RecipeId) =>
  RECIPES[id].known || state.recipes.includes(id);

/** What searching the find on (x, y) adds to the pack or the book, or null. Fixed by the seed. */
export function lootAt(state: State, x: number, y: number): Loot | null {
  const d = depthOf(state);
  const item = stash(state).get(d ? below(d, x, y) : key(x, y));
  if (!item || ('recipe' in item && knows(state, item.recipe))) return null;
  return item;
}

/** A find's loot in a sentence: "A cracked gear: brass teeth, worn but true." */
export function lootLine(loot: Loot): string {
  const lower = (t: string) => t[0]!.toLowerCase() + t.slice(1);
  if ('part' in loot) return `${PARTS[loot.part].name}: ${lower(PARTS[loot.part].said)}`;
  const r = RECIPES[loot.recipe];
  return `A recipe for a ${r.name.toLowerCase()}. ${r.does}`;
}

/** Adds what a find holds to the pack or the book. */
export function takeLoot(state: State, x: number, y: number): State {
  const loot = lootAt(state, x, y);
  if (!loot) return state;
  if ('recipe' in loot) return { ...state, recipes: [...state.recipes, loot.recipe] };
  // A recipe learned with its parts comes with the first of them (run 3, cycle 2).
  const learned = (Object.keys(RECIPES) as RecipeId[]).filter(
    (id) => RECIPES[id].foundWith && RECIPES[id].parts.includes(loot.part) && !knows(state, id),
  );
  return { ...state, pack: [...state.pack, loot.part], recipes: [...state.recipes, ...learned] };
}

/** How many of a thing the pack holds. */
export const carried = (state: State, id: string) => state.pack.filter((p) => p === id).length;

/** How many times more a gather on `kind` gives, for every tool carried. */
export function toolFactor(state: State, kind: string): number {
  return (Object.keys(TOOLS) as ToolId[]).reduce(
    (f, tool) =>
      state.pack.includes(tool) ? f * ((TOOLS[tool] as Record<string, number>)[kind] ?? 1) : f,
    1,
  );
}

/**
 * The shallow cell beside a `place` close to the explorer nearest to them, or null; for a ship,
 * one out on the open sea, not a lake or a river (run 1, the seas).
 * shortcut: none would leave a boat on land beside you; a shipyard always has water by it.
 */
function afloatBy(state: State, place: Place | null, sea = false): { x: number; y: number } | null {
  // Made by hand, a raft goes on any shallow water in reach.
  const by = place
    ? state.buildings
        .filter(
          (b) => b.type === place && Math.hypot(b.x - state.me.x, b.y - state.me.y) <= BENCH_NEAR,
        )
        .flatMap((b) => AROUND.map(([dx, dy]) => ({ x: b.x + dx, y: b.y + dy })))
    : disc(Math.round(state.me.x), Math.round(state.me.y), Math.ceil(VIEW.reach))
        .map(([x, y]) => ({ x, y }))
        .filter((c) => Math.hypot(c.x - state.me.x, c.y - state.me.y) <= VIEW.reach);
  const cells = by.filter((c) => shallowAt(state, c.x, c.y) && (!sea || openSea(state, c.x, c.y)));
  const d = (c: { x: number; y: number }) => Math.hypot(c.x - state.me.x, c.y - state.me.y);
  return cells.sort((a, b) => d(a) - d(b))[0] ?? null;
}

/** Whether a recipe makes a vehicle that sails any water: it is launched on the open sea. */
const seagoing = (id: RecipeId) => {
  const m = RECIPES[id].makes;
  return 'tool' in m && m.tool in VEHICLES && VEHICLES[m.tool as VehicleId].on === 'water';
};

/** Whether a workbench or workshop stands close to the explorer. */
const near = (state: State, place: Place) =>
  state.buildings.some(
    (b) => b.type === place && Math.hypot(b.x - state.me.x, b.y - state.me.y) <= BENCH_NEAR,
  );

/** The land a building may be set on: what is explored, and what the explorer stands beside. */
function landNear(state: State): Set<string> {
  const land = new Set(revealed(state));
  const [mx, my] = [Math.round(state.me.x), Math.round(state.me.y)];
  for (const [x, y] of disc(mx, my, Math.ceil(VIEW.reach))) land.add(key(x, y));
  return land;
}

/** The nearest cell within reach where a crafted building can be set down, or null. */
export function craftSpot(state: State, type: BuildingId): { x: number; y: number } | null {
  const { x, y } = state.me;
  const land = landNear(state);
  const here = key(Math.round(x), Math.round(y));
  return (
    disc(Math.round(x), Math.round(y), Math.ceil(VIEW.reach))
      .filter(([cx, cy]) => Math.hypot(cx - x, cy - y) <= VIEW.reach)
      .filter(([cx, cy]) => canPlace(state, type, cx, cy, land) === null)
      .map(([cx, cy]) => ({ x: cx, y: cy }))
      // Not on the cell the explorer stands on, unless there is nowhere else; a road there first.
      .sort(
        (a, b) =>
          (BUILDINGS[type].laid ? -1 : 1) *
            (+(key(a.x, a.y) === here) - +(key(b.x, b.y) === here)) ||
          Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0] ?? null
  );
}

/**
 * What a known recipe still lacks, each said as a thing to get: "4 more wood", "A bone hook,
 * under stone cairns", "A workbench close by". Empty when it can be made now.
 */
export function missing(state: State, id: RecipeId): string[] {
  const r = RECIPES[id];
  const out: string[] = [];
  const need = RECIPE_NUMBERS[id] as Partial<Record<Resource, number>>;
  for (const res of RESOURCES) {
    const short = Math.ceil((need[res] ?? 0) - onHand(state, res));
    if (short > 0) out.push(`${short} more ${res}`);
  }
  const counts = new Map<PartId, number>();
  for (const p of r.parts) counts.set(p, (counts.get(p) ?? 0) + 1);
  for (const [p, n] of counts)
    if (carried(state, p) < n) out.push(`${PARTS[p].name}, ${hint(state, { part: p })}`);
  if (r.at && !near(state, r.at)) out.push(`A ${r.at} close by`);
  else if (r.at && seagoing(id) && !afloatBy(state, r.at, true))
    out.push(`A ${r.at} on the open sea close by`);
  else if (!r.at && 'tool' in r.makes && r.makes.tool in VEHICLES && !afloatBy(state, null))
    out.push('Shallow water within reach');
  if ('building' in r.makes && !craftSpot(state, r.makes.building))
    out.push(
      BUILDINGS[r.makes.building].onVein
        ? 'A copper or iron vein within reach'
        : BUILDINGS[r.makes.building].onSeam
          ? 'A seam in a cave wall within reach'
          : `Open ground within reach for ${aName(r.makes.building).toLowerCase()}`,
    );
  return out;
}

/** Null if the recipe can be made now (at x, y for a building), otherwise the one reason. */
export function cannotCraft(state: State, id: RecipeId, x?: number, y?: number): string | null {
  const r = RECIPES[id];
  if (!r) return 'There is no such recipe';
  if (!knows(state, id)) return 'Not known yet';
  if ('tool' in r.makes && state.pack.includes(r.makes.tool)) return 'You carry one already';
  if (id in state.made) return 'Your helpers know it already';
  const left = missing(state, id);
  if (left.length) return `Still to get: ${left.join('; ')}`;
  if ('building' in r.makes) {
    if (x === undefined || y === undefined) return 'Choose where to set it down';
    if (Math.hypot(x - state.me.x, y - state.me.y) > VIEW.reach) return 'Too far to reach';
    return canPlace(state, r.makes.building, x, y, landNear(state));
  }
  return null;
}

/** Makes a recipe: takes its materials and parts, and adds the tool or sets the building down. */
export function craft(state: State, id: RecipeId, x = 0, y = 0): State {
  const r = RECIPES[id];
  const { bag, resources } = pay(state, RECIPE_NUMBERS[id]);
  const pack = [...state.pack];
  for (const p of r.parts) pack.splice(pack.indexOf(p), 1);
  if ('tool' in r.makes) {
    const made = { ...state, bag, resources, pack: [...pack, r.makes.tool] };
    // A vehicle stands where it is made (P3a); a boat on the water beside its shipyard.
    if (!(r.makes.tool in VEHICLES)) return made;
    const me = { x: state.me.x, y: state.me.y };
    const at = VEHICLES[r.makes.tool as VehicleId].on
      ? (afloatBy(state, r.at, seagoing(id)) ?? me)
      : me;
    return { ...made, vehicles: { ...state.vehicles, [r.makes.tool]: at } };
  }
  if ('grow' in r.makes)
    return { ...state, bag, resources, pack, made: { ...state.made, [id]: state.time } };
  const depth = depthOf(state);
  const buildings = [...state.buildings, { type: r.makes.building, x, y, ...(depth && { depth }) }];
  return { ...state, bag, resources, pack, buildings };
}

/** A thing on the blanket: a material or a part. */
export type Thing = Resource | PartId;

/** Everything a recipe is made of, each kind once. */
export const madeOf = (id: RecipeId): Thing[] => [
  ...(Object.keys(RECIPE_NUMBERS[id]) as Resource[]),
  ...new Set(RECIPES[id].parts),
];

/**
 * What things put together make (docs/DECISIONS.md, run 5): the known recipes made of exactly
 * these kinds, and whether something more would make one.
 */
export function fits(state: State, things: Thing[]): { makes: RecipeId[]; more: boolean } {
  if (!things.length) return { makes: [], more: false };
  const near = (Object.keys(RECIPES) as RecipeId[]).filter(
    (id) => knows(state, id) && things.every((t) => madeOf(id).includes(t)),
  );
  const makes = near.filter((id) => madeOf(id).length === things.length);
  return { makes, more: near.length > makes.length };
}
