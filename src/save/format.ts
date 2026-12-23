import { PLANET, TOOLS, TOWNS, VEHICLES } from '../balance';
import { PARTS, RECIPES, stash } from '../sim/recipes';
import { BUILDINGS, widen } from '../sim/buildings';
import { chunksAround } from '../sim/planet';
import { findStart } from '../sim/world';
import { WISHES } from '../sim/wishes';
import { RESOURCES, type State } from '../sim/state';
import { CROSSINGS, type Crossing } from '../sim/cross';

/** The save format version. Raising it needs a migration below and a sample in tests/sim/saves. */
export const SAVE_VERSION = 24;

export type Save = State & { version: number; savedAt: number };

/** Turns `old` of version n into version n + 1. Never edit one once it has shipped. */
const MIGRATIONS: Record<number, (old: Record<string, unknown>) => Record<string, unknown>> = {
  // Version 2 puts the world on the planet (docs/PLANET.md, P1): the town keeps its cells
  // around a new start, and the character stands at home having seen what is around it.
  1: (old) => {
    const origin = findStart(old.seed as number);
    return {
      ...old,
      version: 2,
      origin,
      me: { x: 0, y: 0, facing: 0 },
      mapped: chunksAround(origin.x, origin.y, PLANET.sight),
    };
  },
  // Version 3 gathers by hand (step 1): cells stay spent for a while, not until the next day.
  // Yesterday's resting tiles are simply ready again.
  2: (old) => {
    const rest: Record<string, unknown> = { ...old, version: 3, spent: [] };
    delete rest.gathered;
    return rest;
  },
  // Version 4 crafts (step 2): the explorer carries nothing yet and has found no recipe.
  3: (old) => ({ ...old, version: 4, pack: [], recipes: [] }),
  // Version 5 has the night (step 3): the explorer comes in warm and full.
  4: (old) => ({ ...old, version: 5, body: { warmth: 1, fullness: 1 } }),
  // Version 6 has machines (step 4): ore and metal join the stores, empty.
  5: (old) => ({
    ...old,
    version: 6,
    resources: { ...(old.resources as object), ore: 0, metal: 0 },
    produced: { ...(old.produced as object), ore: 0, metal: 0 },
  }),
  // Version 7 has rooms (step 5): homes and the hall grown enough take the free cell beside
  // them, in build order. Every building keeps its own cell.
  6: (old) => {
    let s = { ...old, version: 7 } as unknown as State;
    // A save too broken to widen is left as it is, for the checks below to refuse.
    if (!Array.isArray(s.buildings) || !Array.isArray(s.plans))
      return s as unknown as Record<string, unknown>;
    for (let i = 0; i < s.buildings.length; i++) s = widen(s, i);
    return s as unknown as Record<string, unknown>;
  },
  // Version 8 places parts by the seed and has helpers improve their own buildings (P2): no
  // work begun and no improvement made. A find already searched where a thing now lies gives
  // it now, so no part is out of reach.
  7: (old) => giveFound({ ...old, version: 8, works: [], made: {} }),
  // Version 9 rides (P3a): a bike made before stands where the explorer stands, nobody on it.
  8: (old) => {
    const me = isObj(old.me) ? old.me : {};
    const made = Array.isArray(old.pack) && old.pack.includes('bike');
    const vehicles = made ? { bike: { x: me.x, y: me.y } } : {};
    return { ...old, version: 9, vehicles, riding: null };
  },
  // Version 10 has the van (P3b): it holds nothing yet. The car's and van's things now lie at
  // finds; one already searched gives its thing now.
  9: (old) =>
    giveFound({ ...old, version: 10, cargo: {} }, [
      ...RECIPES.car.parts,
      ...RECIPES.van.parts,
      'van',
    ]),
  // Version 11 has the first neighbouring town (P3c): not met yet, and friendly, as every
  // people starts. A bike made before means level 2 was reached by the time it was saved.
  10: (old) => ({
    ...old,
    version: 11,
    neighbour: { met: null, standing: 0.5, trades: 0, taught: false },
    reached: Array.isArray(old.pack) && old.pack.includes('bike') ? [old.time] : [],
  }),
  // Version 12 has the boat (run 1, the seas): its parts now lie at finds, and one already
  // searched gives its part now.
  11: (old) => giveFound({ ...old, version: 12 }, RECIPES.boat.parts),
  // Version 13 sails the ship (run 1, the seas): no land across the sea has been landed on.
  12: (old) => ({ ...old, version: 13, landfalls: [] }),
  // Version 14 has a second people across the sea (run 1, cycle 4): not met yet, and friendly.
  13: (old) => ({
    ...old,
    version: 14,
    towns: [{ met: null, standing: 0.5, trades: 0, taught: false }],
  }),
  // Version 15 keeps what raised or lowered each town's standing (run 2, cycle 1): nothing yet.
  14: (old) => {
    const fresh = (n: unknown) => (isObj(n) ? { ...n, acts: [] } : n);
    return {
      ...old,
      version: 15,
      neighbour: fresh(old.neighbour),
      towns: Array.isArray(old.towns) ? old.towns.map(fresh) : old.towns,
    };
  },
  // Version 16 says each step of trouble once (run 2, cycle 2): none said yet, so a town
  // already wronged enough says so on the first step after loading.
  15: (old) => {
    const fresh = (n: unknown) => (isObj(n) ? { ...n, told: 0 } : n);
    return {
      ...old,
      version: 16,
      neighbour: fresh(old.neighbour),
      towns: Array.isArray(old.towns) ? old.towns.map(fresh) : old.towns,
    };
  },
  // Version 17 keeps each helper's standing with the player (run 2, cycle 3): nobody's moved yet.
  16: (old) => ({ ...old, version: 17, people: {} }),
  // Version 18 has the watchtower (run 2, cycle 4): no guard posted, nothing taken, and home
  // since the save, so no town pilfers before a full day of play. A tower part now lying at a
  // find already searched is given now.
  17: (old) =>
    giveFound({ ...old, version: 18, guards: [], homeSince: old.time, pilfers: [] }, [
      ...RECIPES.watchtower.parts,
    ]),
  // Version 19 has caves (run 3, cycle 1): the explorer stands on the surface, where no depth
  // is kept, so nothing changes.
  18: (old) => ({ ...old, version: 19 }),
  // Version 20 digs (run 3, cycle 2): nothing dug yet, and tin joins the stores, empty.
  19: (old) => ({
    ...old,
    version: 20,
    dug: [],
    resources: { ...(old.resources as object), tin: 0 },
    produced: { ...(old.produced as object), tin: 0 },
  }),
  // Version 21 has mines (run 3, cycle 3): a building may stand below, at a depth; every one
  // built before stands on the surface, where no depth is kept, so nothing changes.
  20: (old) => ({ ...old, version: 21 }),
  // Version 22 has wishes: nobody walks along yet, and nobody's wish has come true.
  21: (old) => ({ ...old, version: 22, companion: null, callings: {} }),
  // Version 23 cuts by blows: nothing half cut, nothing on the ground or over the water.
  22: (old) => ({ ...old, version: 23, cut: {}, drops: [], crossings: {} }),
  // Version 24 has a bag: nothing is carried yet, and the stores are as they were.
  23: (old) => ({ ...old, version: 24, bag: {} }),
};

/**
 * Gives what now lies at finds a save searched before it was placed there, so no part is out
 * of reach: everything, or only the things named in `only`. Things already carried or known
 * are not given twice.
 */
function giveFound(old: Record<string, unknown>, only?: string[]): Record<string, unknown> {
  if (!isInt(old.seed) || !isObj(old.origin) || !Array.isArray(old.found)) return old;
  const pack = Array.isArray(old.pack) ? [...(old.pack as string[])] : [];
  const recipes = Array.isArray(old.recipes) ? [...(old.recipes as string[])] : [];
  for (const [cell, loot] of stash(old as unknown as State)) {
    if (!old.found.includes(cell)) continue;
    if (only && !only.includes('part' in loot ? loot.part : loot.recipe)) continue;
    if ('part' in loot && !pack.includes(loot.part)) pack.push(loot.part);
    if ('recipe' in loot && !recipes.includes(loot.recipe)) recipes.push(loot.recipe);
  }
  return { ...old, pack, recipes };
}

export function toSave(state: State, savedAt: number): Save {
  return { version: SAVE_VERSION, ...structuredClone(state), savedAt };
}

const UNREADABLE = 'This save could not be read';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const isInt = (v: unknown) => Number.isInteger(v);
const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null;
/** A standing, 0 to 1, with its causes, as saved. */
const standing = (n: unknown): n is Record<string, unknown> =>
  isObj(n) &&
  isNum(n.standing) &&
  n.standing >= 0 &&
  n.standing <= 1 &&
  Array.isArray(n.acts) &&
  n.acts.every((a) => isObj(a) && isInt(a.day) && typeof a.cause === 'string' && isNum(a.delta));
/** How a town stands with the player, as saved. */
const bond = (n: unknown) =>
  standing(n) &&
  (n.met === null || isNum(n.met)) &&
  isInt(n.trades) &&
  (n.trades as number) >= 0 &&
  typeof n.taught === 'boolean' &&
  (n.told === 0 || n.told === 1 || n.told === 2);

/** Reads a save of any version so far, or throws an error that can be shown to the player. */
export function fromSave(raw: unknown): { state: State; savedAt: number } {
  if (!isObj(raw) || !isInt(raw.version) || (raw.version as number) < 1)
    throw new Error(UNREADABLE);
  if ((raw.version as number) > SAVE_VERSION)
    throw new Error('This save is from a newer version of the game');
  let save = raw;
  for (let v = raw.version as number; v < SAVE_VERSION; v++) save = MIGRATIONS[v]!(save);

  const s = save;
  const resources = (r: unknown) =>
    isObj(r) && RESOURCES.every((res) => isNum(r[res]) && (r[res] as number) >= 0);
  const some = (r: unknown) =>
    isObj(r) &&
    Object.entries(r).every(
      ([res, n]) => (RESOURCES as readonly string[]).includes(res) && isNum(n) && n >= 0,
    );
  const point = (p: unknown) => isObj(p) && isInt(p.x) && isInt(p.y);
  const cell = (c: unknown) => Array.isArray(c) && c.length === 2 && c.every(isInt);
  // A trip under way has all of these; one waiting has none.
  const trip = (t: unknown) =>
    point(t) &&
    isObj(t) &&
    cell(t.home) &&
    (t.left === undefined
      ? t.path === undefined && t.sees === undefined && t.walked === undefined
      : isNum(t.left) &&
        Array.isArray(t.path) &&
        t.path.length > 0 &&
        t.path.every(cell) &&
        isInt(t.sees) &&
        isInt(t.walked) &&
        (t.walked as number) >= 0 &&
        (t.walked as number) <= t.path.length);
  const ok =
    isInt(s.seed) &&
    point(s.origin) &&
    Array.isArray(s.reveals) &&
    s.reveals.length > 0 &&
    s.reveals.every((r) => Array.isArray(r) && r.length === 3 && r.every(isInt)) &&
    isNum(s.time) &&
    (s.time as number) >= 0 &&
    resources(s.resources) &&
    resources(s.produced) &&
    Array.isArray(s.buildings) &&
    s.buildings.every(
      (b) =>
        point(b) &&
        isObj(b) &&
        Object.hasOwn(BUILDINGS, b.type as string) &&
        (b.resting === undefined || b.resting === true) &&
        (b.level === undefined || (Number.isInteger(b.level) && (b.level as number) >= 2)) &&
        (b.wide === undefined || b.wide === true) &&
        (b.asIs === undefined || b.asIs === true) &&
        (b.depth === undefined || (isInt(b.depth) && (b.depth as number) >= 1)),
    ) &&
    Array.isArray(s.plans) &&
    s.plans.every(
      (p) =>
        point(p) && isObj(p) && Object.hasOwn(BUILDINGS, p.type as string) && some(p.delivered),
    ) &&
    Array.isArray(s.trips) &&
    s.trips.every(trip) &&
    isInt(s.explored) &&
    (s.explored as number) >= 0 &&
    Array.isArray(s.journal) &&
    s.journal.every(
      (e) =>
        point(e) &&
        isObj(e) &&
        isInt(e.day) &&
        typeof e.by === 'string' &&
        (e.depth === undefined || (isInt(e.depth) && (e.depth as number) >= 1)),
    ) &&
    Array.isArray(s.insights) &&
    s.insights.every((i) => typeof i === 'string') &&
    typeof s.age === 'string' &&
    Array.isArray(s.found) &&
    s.found.every((k) => typeof k === 'string') &&
    Array.isArray(s.dug) &&
    s.dug.every((k) => typeof k === 'string' && /^[1-9]\d*:-?\d+,-?\d+$/.test(k)) &&
    Array.isArray(s.cleared) &&
    s.cleared.every((k) => typeof k === 'string') &&
    Array.isArray(s.spent) &&
    s.spent.every(
      (e) => Array.isArray(e) && e.length === 2 && typeof e[0] === 'string' && isNum(e[1]),
    ) &&
    isObj(s.bag) &&
    some(s.bag) &&
    isObj(s.cut) &&
    Object.values(s.cut).every(
      (c) => isObj(c) && [c.down, c.blows].every((n) => isInt(n) && (n as number) >= 0),
    ) &&
    Array.isArray(s.drops) &&
    s.drops.every(
      (d) =>
        isObj(d) &&
        isNum(d.x) &&
        isNum(d.y) &&
        some({ [d.res as string]: d.n }) &&
        (d.depth === undefined || (isInt(d.depth) && (d.depth as number) >= 1)),
    ) &&
    isObj(s.crossings) &&
    Object.values(s.crossings).every((c) => CROSSINGS.includes(c as Crossing)) &&
    (s.hungryWinter === undefined || (isInt(s.hungryWinter) && (s.hungryWinter as number) >= 0)) &&
    isNum(s.knowledge) &&
    (s.knowledge as number) >= 0 &&
    (s.studying === null || typeof s.studying === 'string') &&
    isObj(s.progress) &&
    Object.values(s.progress).every((n) => isNum(n) && n >= 0) &&
    isObj(s.me) &&
    isNum(s.me.x) &&
    isNum(s.me.y) &&
    isNum(s.me.facing) &&
    (s.me.depth === undefined || (isInt(s.me.depth) && (s.me.depth as number) >= 1)) &&
    Array.isArray(s.mapped) &&
    s.mapped.every((c) => isInt(c) && (c as number) >= 0) &&
    Array.isArray(s.pack) &&
    s.pack.every(
      (id) => Object.hasOwn(PARTS, id as string) || Object.hasOwn(TOOLS, id as string),
    ) &&
    Array.isArray(s.recipes) &&
    s.recipes.every((id) => Object.hasOwn(RECIPES, id as string)) &&
    Array.isArray(s.works) &&
    s.works.every(
      (w) => point(w) && isObj(w) && isInt(w.to) && isNum(w.since) && some(w.delivered),
    ) &&
    isObj(s.made) &&
    Object.entries(s.made).every(([id, t]) => Object.hasOwn(RECIPES, id) && isNum(t)) &&
    isObj(s.vehicles) &&
    Object.entries(s.vehicles).every(
      ([id, v]) => Object.hasOwn(VEHICLES, id) && isObj(v) && isNum(v.x) && isNum(v.y),
    ) &&
    (s.riding === null || (typeof s.riding === 'string' && Object.hasOwn(s.vehicles, s.riding))) &&
    some(s.cargo) &&
    Array.isArray(s.reached) &&
    s.reached.every(isNum) &&
    bond(s.neighbour) &&
    Array.isArray(s.towns) &&
    s.towns.length === TOWNS.length - 1 &&
    s.towns.every(bond) &&
    isObj(s.people) &&
    Object.values(s.people).every(standing) &&
    Array.isArray(s.landfalls) &&
    s.landfalls.every((l) => point(l) && isObj(l) && isInt(l.day) && (l.day as number) >= 1) &&
    (s.companion === null ||
      (isObj(s.companion) &&
        typeof s.companion.at === 'string' &&
        (s.companion.goal === null || point(s.companion.goal)))) &&
    isObj(s.callings) &&
    Object.values(s.callings).every(
      (c) =>
        isObj(c) &&
        typeof c.name === 'string' &&
        Object.hasOwn(WISHES, c.wish as string) &&
        isInt(c.day) &&
        typeof c.place === 'string',
    ) &&
    Array.isArray(s.guards) &&
    s.guards.every((g) => typeof g === 'string') &&
    isNum(s.homeSince) &&
    Array.isArray(s.pilfers) &&
    s.pilfers.every(
      (p) => isObj(p) && isInt(p.night) && isInt(p.day) && typeof p.line === 'string',
    ) &&
    isObj(s.body) &&
    [s.body.warmth, s.body.fullness].every((n) => isNum(n) && n >= 0 && n <= 1) &&
    isNum(s.savedAt);
  if (!ok) throw new Error(UNREADABLE);
  const state = structuredClone(s) as unknown as Partial<Save>;
  const savedAt = state.savedAt!;
  delete state.version;
  delete state.savedAt;
  return { state: state as State, savedAt };
}
