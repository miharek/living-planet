import { MACHINES } from '../balance';
import { BUILDINGS, caps } from './buildings';
import { mouthsFrom, seamAt, seamGives } from './caves';
import { addCapped } from './economy';
import type { Placed, Resource, State } from './state';
export { veinAt, VEINS } from './ore';

/** A building that keeps stock: what machines, belts and roads lead to. */
export const isStore = (type: keyof typeof BUILDINGS) =>
  !BUILDINGS[type].machine && Object.keys(BUILDINGS[type].storage).length > 0;

/** What a machine makes a minute: a mine its own seam's ore or tin (run 3, cycle 3). */
export function makesOf(state: State, b: Placed): Partial<Record<Resource, number>> {
  const m = BUILDINGS[b.type].machine!;
  const seam = BUILDINGS[b.type].onSeam && seamAt(state, b.depth ?? 0, b.x, b.y);
  return seam ? { [seamGives(seam)]: m.makes.ore } : m.makes;
}

/** The mouths a mine's open way leads to, the nearest first; none if rock cuts it off. */
export const mouthsOf = (state: State, b: Placed) =>
  BUILDINGS[b.type].onSeam ? mouthsFrom(state, b.depth ?? 0, b.x, b.y) : [];

/**
 * The belts linked to the stores, and whether a point on the surface lies within reach of
 * home, a store, or one of those belts.
 */
function reacher(state: State) {
  const ends = [{ x: 0, y: 0 }, ...state.buildings.filter((b) => isStore(b.type))];
  const near = (a: { x: number; y: number }, b: { x: number; y: number }, d: number) =>
    Math.hypot(a.x - b.x, a.y - b.y) <= d;
  const belts = state.buildings.filter((b) => b.type === 'belt');
  const on = belts.filter((b) => ends.some((e) => near(b, e, MACHINES.reach)));
  for (let i = 0; i < on.length; i++)
    for (const b of belts) if (!on.includes(b) && near(b, on[i]!, MACHINES.belt)) on.push(b);
  const reaches = (p: { x: number; y: number }) =>
    [...ends, ...on].some((e) => e !== p && near(p, e, MACHINES.reach));
  return { on, reaches };
}

/**
 * The mouth a mine sends up through: the nearest its way leads to that reaches the stores, or
 * null (run 3, cycle 3).
 */
export const outletOf = (state: State, b: Placed) =>
  mouthsOf(state, b).find(reacher(state).reaches) ?? null;

/**
 * For each building, whether it reaches the stores: a machine within `MACHINES.reach` of home
 * or a store building, or of a belt that does; a belt that does. Anything else: false. Belts
 * pass it on to belts within `MACHINES.belt`. A mine below reaches them through a mouth: the
 * way to it open, and the mouth within reach as a machine would be (run 3, cycle 3).
 */
export function linked(state: State): boolean[] {
  const { on, reaches } = reacher(state);
  return state.buildings.map((b) => {
    if (b.type === 'belt') return on.includes(b);
    if (!BUILDINGS[b.type].onSeam) return !!BUILDINGS[b.type].machine && reaches(b);
    return mouthsOf(state, b).some(reaches);
  });
}

/** The share of a minute's work each machine can do now, 0 to 1, and what limits it. */
function share(state: State, i: number, minutes: number): { share: number; short?: Resource } {
  const b = state.buildings[i]!;
  const m = { ...BUILDINGS[b.type].machine!, makes: makesOf(state, b) };
  const cap = caps(state);
  let best: { share: number; short?: Resource } = { share: 1 };
  for (const [res, n] of Object.entries(m.uses) as [Resource, number][]) {
    const s = state.resources[res] / (n * minutes);
    if (s < best.share) best = { share: s, short: res };
  }
  for (const [res, n] of Object.entries(m.makes) as [Resource, number][]) {
    const s = Math.max(0, cap[res] - state.resources[res]) / (n * minutes);
    if (s < best.share) best = { share: s, short: res };
  }
  return best;
}

/** Null if the machine at index `i` runs now, otherwise what it waits for, in a sentence. */
export function machineWhy(state: State, i: number): string | null {
  const b = state.buildings[i]!;
  const m = BUILDINGS[b.type].machine;
  if (!m) return null;
  if (!linked(state)[i] && BUILDINGS[b.type].onSeam)
    return mouthsOf(state, b).length
      ? 'The mouth is too far from your stores: set a store or a belt near it.'
      : 'Solid rock lies between it and the cave mouth: dig a way through.';
  if (!linked(state)[i])
    return `Out of reach of the stores: it works within ${MACHINES.reach} cells of home or a storehouse, or of a belt that leads there`;
  const { share: s, short } = share(state, i, 1 / 60);
  if (s > 0 || !short) return null;
  return short in makesOf(state, b) ? `The ${short} store is full` : `Waiting for ${short}`;
}

/** Runs every linked machine for `seconds`, in build order, as far as stores and fuel go. */
export function runMachines(state: State, seconds: number): State {
  const on = linked(state);
  let s = state;
  state.buildings.forEach((b, i) => {
    const m = BUILDINGS[b.type].machine;
    if (!m || !on[i]) return;
    const minutes = seconds / 60;
    const f = Math.min(1, share(s, i, minutes).share);
    if (f <= 0) return;
    const resources = { ...s.resources };
    for (const [res, n] of Object.entries(m.uses) as [Resource, number][])
      resources[res] = Math.max(0, resources[res] - n * minutes * f);
    s = addCapped(
      { ...s, resources },
      Object.fromEntries(Object.entries(makesOf(s, b)).map(([res, n]) => [res, n * minutes * f])),
    );
  });
  return s;
}

/** Whether any machine stands, so time runs in short steps. */
export const anyMachine = (state: State) => state.buildings.some((b) => BUILDINGS[b.type].machine);
