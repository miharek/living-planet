import { BENCH_NEAR, MACHINES, RECIPE_NUMBERS, TOOLS, VIEW } from '../balance';
import { aName, BUILDINGS, canPlace, type BuildingId } from './buildings';
import { findAt, type FindId } from './finds';
import { hash2 } from './hash';
import { RESOURCES, type Resource, type State } from './state';
import { disc, key, revealed } from './world';

/** Recipe ids. They are written into saves and must never change meaning. */
export type RecipeId = keyof typeof RECIPE_NUMBERS;
/** Tool ids, carried in the pack. Written into saves. */
export type ToolId = keyof typeof TOOLS;

/** Parts lie at finds (docs/PLANET.md section 6). Ids are written into saves. */
export const PARTS = {
  'cracked-gear': {
    name: 'A cracked gear',
    said: 'Brass teeth, worn but true.',
    where: 'in old ruins',
  },
  axle: {
    name: 'A wooden axle',
    said: 'Straight oak, its ends still dark with grease.',
    where: 'in old ruins',
  },
  whetstone: {
    name: 'A whetstone',
    said: 'Grey and fine, hollowed by long use.',
    where: 'under stone cairns',
  },
  'bone-hook': {
    name: 'A bone hook',
    said: 'Carved thin, its barb still sharp.',
    where: 'under stone cairns, or in a sheltered cove',
  },
};
export type PartId = keyof typeof PARTS;

interface Recipe {
  name: string;
  /** One plain sentence of what it does. */
  does: string;
  makes: { tool: ToolId } | { building: BuildingId };
  /** Parts used up in the making. */
  parts: PartId[];
  /** The place it needs: a workbench close by, or none, made by hand. */
  at: 'workbench' | null;
  /** Known from the start; the rest are found. */
  known: boolean;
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
  },
  sickle: {
    name: 'Sickle',
    does: 'A curved blade kept keen: every handful you pick is twice as big.',
    makes: { tool: 'sickle' },
    parts: ['whetstone'],
    at: 'workbench',
    known: false,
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
  },
};

/** What a find may hold besides its stores: a part, or a recipe. */
export type Loot = { part: PartId } | { recipe: RecipeId };

/** What each kind of find may hold, one item per find, chosen from the seed. */
export const LOOT: Partial<Record<FindId, Loot[]>> = {
  ruins: [
    { recipe: 'handcart' },
    { part: 'cracked-gear' },
    { part: 'axle' },
    { recipe: 'fishing-rod' },
  ],
  cairn: [{ recipe: 'sickle' }, { part: 'whetstone' }, { part: 'bone-hook' }],
  cove: [{ part: 'bone-hook' }, { recipe: 'fishing-rod' }],
};

const LOOT_SALT = 0x4f1bbcdc;

export const knows = (state: State, id: RecipeId) =>
  RECIPES[id].known || state.recipes.includes(id);

/**
 * What searching the find on (x, y) adds to the pack or the book, or null. Fixed by the seed
 * and the cell, except that a recipe already known gives way to the next item in the list.
 */
export function lootAt(state: State, x: number, y: number): Loot | null {
  const find = findAt(state, x, y);
  const list = find ? LOOT[find] : undefined;
  if (!list) return null;
  const start = Math.floor(hash2(state.seed ^ LOOT_SALT, x, y) * list.length);
  for (let i = 0; i < list.length; i++) {
    const item = list[(start + i) % list.length]!;
    if (!('recipe' in item) || !knows(state, item.recipe)) return item;
  }
  return null;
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
  return 'part' in loot
    ? { ...state, pack: [...state.pack, loot.part] }
    : { ...state, recipes: [...state.recipes, loot.recipe] };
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

/** Whether a workbench stands close to the explorer. */
const benchNear = (state: State) =>
  state.buildings.some(
    (b) => b.type === 'workbench' && Math.hypot(b.x - state.me.x, b.y - state.me.y) <= BENCH_NEAR,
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
      // Not on the cell the explorer stands on, unless there is nowhere else.
      .sort(
        (a, b) =>
          +(key(a.x, a.y) === here) - +(key(b.x, b.y) === here) ||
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
    const short = Math.ceil((need[res] ?? 0) - state.resources[res]);
    if (short > 0) out.push(`${short} more ${res}`);
  }
  const counts = new Map<PartId, number>();
  for (const p of r.parts) counts.set(p, (counts.get(p) ?? 0) + 1);
  for (const [p, n] of counts)
    if (carried(state, p) < n) out.push(`${PARTS[p].name}, ${PARTS[p].where}`);
  if (r.at === 'workbench' && !benchNear(state)) out.push('A workbench close by');
  if ('building' in r.makes && !craftSpot(state, r.makes.building))
    out.push(
      BUILDINGS[r.makes.building].onVein
        ? 'A copper or iron vein within reach'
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
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(RECIPE_NUMBERS[id]) as [Resource, number][])
    resources[res] -= n;
  const pack = [...state.pack];
  for (const p of r.parts) pack.splice(pack.indexOf(p), 1);
  if ('tool' in r.makes) return { ...state, resources, pack: [...pack, r.makes.tool] };
  const buildings = [...state.buildings, { type: r.makes.building, x, y }];
  return { ...state, resources, pack, buildings };
}
