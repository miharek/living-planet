import { DELIVERY, VEHICLES, type VehicleId } from '../balance';
import { BUILDINGS } from './buildings';
import { nearX } from './planet';
import { awaitsVan, needOf, stores } from './plans';
import { heldSupplies } from './scouts';
import type { Resource, Resources, State } from './state';

/** Whether a road is laid on the cell under (x, y) (P3b). */
export const onRoad = (state: State, x: number, y: number) =>
  state.buildings.some(
    (b) => BUILDINGS[b.type].laid && b.x === Math.round(x) && b.y === Math.round(y),
  );

/** The vehicle that carries goods; shortcut: one van, and `cargo` is its load. */
const vanId = (state: State) =>
  (Object.keys(state.vehicles) as VehicleId[]).find((v) => VEHICLES[v].carries > 0);

/** Where the van is, if the explorer drives it or stands beside it. */
function van(state: State): { x: number; y: number } | null {
  const id = vanId(state);
  if (!id) return null;
  if (state.riding === id) return state.me;
  const at = state.vehicles[id]!;
  const d = Math.hypot(nearX(at.x - state.me.x), at.y - state.me.y);
  return d <= VEHICLES[id].reach ? at : null;
}

const near = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(nearX(a.x - b.x), a.y - b.y) <= DELIVERY.near;

const room = (state: State) =>
  VEHICLES[vanId(state)!].carries - Object.values(state.cargo).reduce((a, n) => a + (n ?? 0), 0);

/** What the van would load at the stores: what far plans still need, in plan order. */
function loadable(state: State): Partial<Resources> {
  let left = room(state);
  const out: Partial<Resources> = {};
  const have = { ...state.cargo };
  state.plans.forEach((_, i) => {
    if (!awaitsVan(state, i)) return;
    for (const [res, n] of Object.entries(needOf(state, i)) as [Resource, number][]) {
      // What the van already holds goes to the first plan that needs it.
      const want = n - (have[res] ?? 0);
      have[res] = Math.max(0, (have[res] ?? 0) - n);
      const stock =
        state.resources[res] - (out[res] ?? 0) - (res === 'supplies' ? heldSupplies(state) : 0);
      const take = Math.floor(Math.min(want, stock, left));
      if (take <= 0) continue;
      out[res] = (out[res] ?? 0) + take;
      left -= take;
    }
  });
  return out;
}

/** The far plan in reach of the van that needs something it holds, or -1. */
function dropAt(state: State, at: { x: number; y: number }): number {
  return state.plans.findIndex(
    (p, i) =>
      near(p, at) &&
      awaitsVan(state, i) &&
      Object.keys(needOf(state, i)).some((res) => (state.cargo[res as Resource] ?? 0) > 0),
  );
}

const atStores = (state: State, at: { x: number; y: number }) =>
  stores(state).some((e) => near(e, at));
const empty = (state: State) => !Object.values(state.cargo).some((n) => (n ?? 0) > 0);

/**
 * What the haul button does now (P3b): Unload beside a far plan the cargo is for, or at the
 * stores with nothing to load; Load the van at the stores; null otherwise.
 */
export function haulVerb(state: State): 'Load the van' | 'Unload' | null {
  const at = van(state);
  if (!at) return null;
  if (!empty(state) && dropAt(state, at) >= 0) return 'Unload';
  if (!atStores(state, at)) return null;
  if (Object.keys(loadable(state)).length) return 'Load the van';
  return empty(state) ? null : 'Unload';
}

/** Null if the van can load or unload here, otherwise the one reason it cannot. */
export function cannotHaul(state: State): string | null {
  if (haulVerb(state)) return null;
  if (!van(state)) return 'No van close by';
  return empty(state)
    ? 'Nothing far away waits for a delivery'
    : 'Drive the van to the plan it carries for';
}

/** Loads the van at the stores, or unloads it into a far plan or back into the stores. */
export function haul(state: State): State {
  const at = van(state)!;
  const cargo = { ...state.cargo };
  const resources = { ...state.resources };
  const i = empty(state) ? -1 : dropAt(state, at);
  if (i >= 0) {
    const plan = state.plans[i]!;
    const delivered = { ...plan.delivered };
    for (const [res, n] of Object.entries(needOf(state, i)) as [Resource, number][]) {
      const give = Math.min(cargo[res] ?? 0, n);
      if (give <= 0) continue;
      delivered[res] = (delivered[res] ?? 0) + give;
      cargo[res] = cargo[res]! - give;
    }
    const plans = state.plans.map((p, j) => (j === i ? { ...p, delivered } : p));
    return { ...state, plans, cargo: tidy(cargo) };
  }
  const load = loadable(state);
  if (Object.keys(load).length) {
    for (const [res, n] of Object.entries(load) as [Resource, number][]) {
      resources[res] -= n;
      cargo[res] = (cargo[res] ?? 0) + n;
    }
    return { ...state, resources, cargo };
  }
  // Back into the stores, even past the cap: nothing in the van is lost.
  for (const [res, n] of Object.entries(cargo) as [Resource, number][]) resources[res] += n;
  return { ...state, resources, cargo: {} };
}

const tidy = (cargo: Partial<Resources>) =>
  Object.fromEntries(Object.entries(cargo).filter(([, n]) => (n ?? 0) > 1e-9));
