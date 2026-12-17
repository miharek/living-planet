import { DELIVERY, VEHICLES, type VehicleId } from '../balance';
import { BUILDINGS, costOf, level, raiseCost, widen, type BuildingId } from './buildings';
import { effectiveRates } from './economy';
import { isStore } from './machines';
import { heldSupplies } from './scouts';
import { RESOURCES, type Resource, type Resources, type State } from './state';

/** Below this a need counts as met: stock arrives in fractions. */
const MET = 1e-6;

/** Where a plan stands in the list, or -1. */
export const planAt = (state: State, x: number, y: number) =>
  state.plans.findIndex((p) => p.x === x && p.y === y);

/**
 * What plan `i` costs: what the next of its kind would, counting the standing ones and the
 * plans of its kind ahead of it, which always finish first.
 */
export function planCost(state: State, i: number): Partial<Resources> {
  const { type } = state.plans[i]!;
  const ahead = state.plans.slice(0, i).filter((p) => p.type === type).length;
  return costOf(state, type, state.buildings.filter((b) => b.type === type).length + ahead);
}

/** What a new plan of this kind would cost, behind the standing ones and the plans of its kind. */
export const nextCost = (state: State, type: BuildingId) =>
  costOf(state, type, [...state.buildings, ...state.plans].filter((b) => b.type === type).length);

/** What plan `i` still waits for. */
export function needOf(state: State, i: number): Partial<Resources> {
  const given = state.plans[i]!.delivered;
  const need: Partial<Resources> = {};
  for (const [res, n] of Object.entries(planCost(state, i)) as [Resource, number][])
    if (n - (given[res] ?? 0) > MET) need[res] = n - (given[res] ?? 0);
  return need;
}

type At = { x: number; y: number };
const apart = (a: At, b: At) => Math.hypot(a.x - b.x, a.y - b.y);

/** Home and every store building: where stock is kept. */
export const stores = (state: State): At[] => [
  { x: 0, y: 0 },
  ...state.buildings.filter((b) => isStore(b.type)),
];

/** Whether (x, y) lies past `DELIVERY.far` of home and every store (P3b). */
export const farOff = (state: State, at: At) =>
  stores(state).every((e) => apart(e, at) > DELIVERY.far);

/** Whether a vehicle that carries goods has been made (P3b). */
export const hasVan = (state: State) =>
  (Object.keys(state.vehicles) as VehicleId[]).some((id) => VEHICLES[id].carries > 0);

/**
 * The road cells a van can be sent along from the stores: those within `DELIVERY.near` of a
 * store, and every road cell within `DELIVERY.step` of one of them, on and on.
 */
function roadsFromStores(state: State): At[] {
  const known = linkedBy.get(state.buildings);
  if (known) return known;
  const roads = state.buildings.filter((b) => BUILDINGS[b.type].laid);
  const ends = stores(state);
  const on = roads.filter((r) => ends.some((e) => apart(r, e) <= DELIVERY.near));
  const seen = new Set(on);
  for (let i = 0; i < on.length; i++)
    for (const r of roads) {
      if (seen.has(r) || apart(r, on[i]!) > DELIVERY.step) continue;
      seen.add(r);
      on.push(r);
    }
  linkedBy.set(state.buildings, on);
  return on;
}
/** Roads and stores are both buildings, so the same buildings link the same roads. */
const linkedBy = new WeakMap<State['buildings'], At[]>();

/**
 * Whether plan `i` waits for the van (P3b): it lies far from the stores, and no road from them
 * reaches it, or no van has been made to be sent along one.
 */
export function awaitsVan(state: State, i: number, linked?: At[]): boolean {
  const plan = state.plans[i]!;
  if (!farOff(state, plan)) return false;
  if (!hasVan(state)) return true;
  return !(linked ?? roadsFromStores(state)).some((r) => apart(r, plan) <= DELIVERY.near);
}

/**
 * Moves stock into plans, each resource to the first plan that still needs it, and turns
 * each plan that has all it needs into a building. Food and wood go a little at a time only
 * while more is made than eaten and burned; otherwise only all at once, when the store holds
 * all the plan still needs, as paying did before plans. So a plan never empties the food or
 * firewood people live on a little at a time. Supplies that scouts wait for stay theirs.
 */
export function deliver(state: State): State {
  let s = state;
  const held = heldSupplies(state);
  // Far plans the stores cannot reach wait for the van (P3b); roads are walked once.
  const linked = state.plans.some((p) => farOff(state, p)) ? roadsFromStores(state) : [];
  while (s.plans.length) {
    let net: Resources | undefined;
    const trickles = (res: Resource) =>
      (res !== 'food' && res !== 'wood') || (net ??= effectiveRates(s))[res] >= 0;
    const resources = { ...s.resources };
    const plans = s.plans.map((p, i) => {
      if (awaitsVan(s, i, linked)) return p;
      const delivered = { ...p.delivered };
      for (const [res, n] of Object.entries(needOf(s, i)) as [Resource, number][]) {
        const give = Math.min(resources[res] - (res === 'supplies' ? held : 0), n);
        if (give <= 0 || (give < n && !trickles(res))) continue;
        resources[res] -= give;
        delivered[res] = (delivered[res] ?? 0) + give;
      }
      return { ...p, delivered };
    });
    s = { ...s, resources, plans };
    const done = s.plans.findIndex((_, i) => Object.keys(needOf(s, i)).length === 0);
    if (done < 0) break;
    s = finish(s, done);
  }
  return fillWorks(s);
}

/**
 * Moves stock into the helpers' works, in the order they started, from only what no plan of
 * the player's still waits for, so a work never takes what the player is saving for
 * (docs/PLANET.md section 10). Food and wood go a little at a time on the same terms as for
 * plans. A work with all it needs raises its building one level, as raising does.
 */
function fillWorks(state: State): State {
  if (!state.works.length) return state;
  const spare = { ...state.resources };
  spare.supplies -= heldSupplies(state);
  state.plans.forEach((_, i) => {
    for (const [res, n] of Object.entries(needOf(state, i)) as [Resource, number][])
      spare[res] -= n;
  });
  let net: Resources | undefined;
  const trickles = (res: Resource) =>
    (res !== 'food' && res !== 'wood') || (net ??= effectiveRates(state))[res] >= 0;
  const resources = { ...state.resources };
  let buildings = state.buildings;
  const raised: number[] = [];
  const works = [];
  for (const w of state.works) {
    const i = buildings.findIndex((b) => b.x === w.x && b.y === w.y);
    const b = buildings[i];
    // Gone, or raised past it: improve() drops it and gives back what it held.
    if (!b || level(b) >= w.to) {
      works.push(w);
      continue;
    }
    const cost = raiseCost(b);
    const delivered = { ...w.delivered };
    for (const [res, n] of Object.entries(cost) as [Resource, number][]) {
      const want = n - (delivered[res] ?? 0);
      const give = Math.min(spare[res], want);
      if (want <= MET || give <= 0 || (give < want && !trickles(res))) continue;
      spare[res] -= give;
      resources[res] -= give;
      delivered[res] = (delivered[res] ?? 0) + give;
    }
    const done = (Object.entries(cost) as [Resource, number][]).every(
      ([res, n]) => n - (delivered[res] ?? 0) <= MET,
    );
    if (!done) {
      works.push({ ...w, delivered });
      continue;
    }
    buildings = buildings.map((o, j) => (j === i ? { ...o, level: level(o) + 1 } : o));
    raised.push(i);
  }
  return raised.reduce((s, i) => widen(s, i), { ...state, resources, buildings, works });
}

/** Plan `i` becomes a building, at the end of the build order; anything over its cost goes back. */
function finish(state: State, i: number): State {
  const plan = state.plans[i]!;
  const cost = planCost(state, i);
  const resources = { ...state.resources };
  for (const res of RESOURCES)
    resources[res] += Math.max(0, (plan.delivered[res] ?? 0) - (cost[res] ?? 0));
  const built = {
    ...state,
    resources,
    plans: state.plans.filter((_, j) => j !== i),
    buildings: [...state.buildings, { type: plan.type, x: plan.x, y: plan.y }],
  };
  return widen(built, built.buildings.length - 1);
}

/**
 * Seconds until the stores would hold `cost` at the current rates, after the first `ahead`
 * plans have taken what they still need; 0 if they hold it now, Infinity if nothing makes
 * a resource it needs.
 */
export function readyIn(
  state: State,
  cost: Partial<Resources>,
  ahead = state.plans.length,
): number {
  const net = effectiveRates(state);
  let worst = 0;
  for (const [res, n] of Object.entries(cost) as [Resource, number][]) {
    let want = n;
    for (let i = 0; i < ahead; i++) want += needOf(state, i)[res] ?? 0;
    const short = want - state.resources[res];
    if (short <= MET) continue;
    if (net[res] <= 0) return Infinity;
    worst = Math.max(worst, (short / net[res]) * 60);
  }
  return worst;
}

/** Seconds until plan `i` has all it needs, at the current rates. */
export const planReady = (state: State, i: number) => readyIn(state, needOf(state, i), i);

/**
 * The first resource of `cost` the stores lack, after the first `ahead` plans, that nothing
 * makes now; null if waiting is enough.
 */
export function blocked(
  state: State,
  cost: Partial<Resources>,
  ahead = state.plans.length,
): Resource | null {
  const net = effectiveRates(state);
  return (
    (Object.keys(cost) as Resource[]).find(
      (res) => net[res] <= 0 && readyIn(state, { [res]: cost[res] }, ahead) === Infinity,
    ) ?? null
  );
}
