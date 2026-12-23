import { GATHER, REGROW, SPENT_MOST, VIEW } from '../balance';
import { planAt } from './plans';
import { toolFactor } from './recipes';
import { atCamp, takeIn, takesIn } from './bag';
import { veinAt } from './ore';
import { below, depthOf, openBelow, seamAt, seamGives } from './caves';
import { covered } from './rooms';
import { builtAt } from './buildings';
import type { Resource, State } from './state';
import { disc, key, terrain } from './world';

/** A terrain the explorer gathers from by hand. */
export type Gatherable = keyof typeof GATHER;

/** The one button's word for gathering from each kind of cell (step 1, gather by hand). */
export const HAND: Record<Gatherable, string> = {
  forest: 'Chop',
  rock: 'Break',
  water: 'Fish',
  grass: 'Pick',
  ore: 'Mine',
  tin: 'Mine',
};

export const gatherable = (kind: string): kind is Gatherable => kind in GATHER;

/**
 * What a cell gives by hand: its terrain, or ore for a vein when a pickaxe is carried. Below,
 * only a seam in solid rock gives, and only to a pickaxe: tin, or ore (run 3, cycle 2).
 */
export function kindAt(state: State, x: number, y: number, depth = depthOf(state)): string {
  if (depth > 0) {
    if (!state.pack.includes('pickaxe') || openBelow(state, depth, x, y)) return 'nothing';
    const seam = seamAt(state, depth, x, y);
    return seam ? seamGives(seam) : 'nothing';
  }
  const kind = terrain(state, x, y);
  return kind === 'rock' && state.pack.includes('pickaxe') && veinAt(state, x, y) ? 'ore' : kind;
}

/** Whether the cell was gathered and has not grown back yet. */
export function isSpent(state: State, x: number, y: number): boolean {
  const k = spot(state, x, y);
  const entry = state.spent.find(([c]) => c === k);
  return !!entry && !grown(state, entry);
}

/** A spent cell's key: "x,y" on the surface, "depth:x,y" below. */
const spot = (state: State, x: number, y: number) =>
  depthOf(state) ? below(depthOf(state), x, y) : key(x, y);

function grown(state: State, [k, at]: [string, number]): boolean {
  const [d, cell] = k.includes(':') ? k.split(':') : ['0', k];
  const [x, y] = cell!.split(',').map(Number) as [number, number];
  const kind = kindAt(state, x, y, Number(d));
  return !gatherable(kind) || state.time - at >= REGROW[kind];
}

/** The spent cells on the surface still spent now, as "x,y", for drawing stumps. */
export const spentNow = (state: State): string[] =>
  state.spent.filter((e) => !e[0].includes(':') && !grown(state, e)).map(([k]) => k);

/** Null if the explorer can gather (x, y) now, otherwise the one reason they cannot. */
export function cannotGather(state: State, x: number, y: number): string | null {
  const kind = kindAt(state, x, y);
  if (!gatherable(kind)) return 'Nothing to gather here';
  if (Math.hypot(x - state.me.x, y - state.me.y) > VIEW.reach) return 'Too far to reach';
  // What stands on the surface does not reach down into a cave.
  if (!depthOf(state) && covered(state.seed, state.buildings, x, y))
    return 'Something is built here';
  // A mine's seam is its own to dig (run 3, cycle 3).
  if (depthOf(state) && builtAt(state, x, y) >= 0) return 'A mine digs here';
  if (!depthOf(state) && planAt(state, x, y) >= 0) return 'Something is planned here';
  if (isSpent(state, x, y)) return 'It grows back soon';
  const full = (Object.keys(GATHER[kind]) as Resource[]).find((res) => !takesIn(state, res));
  if (!full) return null;
  return atCamp(state)
    ? `${full[0]!.toUpperCase()}${full.slice(1)} storage is full`
    : 'Your hands are full';
}

/** What gathering (x, y) by hand gives, with the tools carried: { wood: 6 }. */
export function yieldOf(state: State, x: number, y: number): Partial<Record<Resource, number>> {
  const kind = kindAt(state, x, y) as Gatherable;
  const factor = toolFactor(state, kind);
  return Object.fromEntries(
    Object.entries(GATHER[kind]).map(([res, n]) => [res, Math.round(n * factor)]),
  );
}

/** Gathers (x, y) into the bag, or at camp the stores, and leaves it spent; forgets what has grown back. */
export const gather = (state: State, x: number, y: number): State =>
  spend(takeIn(state, yieldOf(state, x, y)).state, x, y);

/** Leaves (x, y) spent until it grows back; forgets what has grown back. */
export function spend(state: State, x: number, y: number): State {
  const kept = state.spent.filter((e) => !grown(state, e)).slice(-(SPENT_MOST - 1));
  return { ...state, spent: [...kept, [spot(state, x, y), state.time]] };
}

/**
 * The nearest cell the explorer can gather now and its kind, or null. Grass comes only when
 * nothing else is in reach, or the grass underfoot would always win.
 */
export function nearestGather(
  state: State,
  /** Only cells this allows, as the cells on screen. */
  allow: (x: number, y: number) => boolean = () => true,
): { x: number; y: number; kind: Gatherable } | null {
  const { x, y } = state.me;
  return (
    disc(Math.round(x), Math.round(y), Math.ceil(VIEW.reach))
      .filter(([cx, cy]) => allow(cx, cy) && cannotGather(state, cx, cy) === null)
      .map(([cx, cy]) => ({ x: cx, y: cy, kind: kindAt(state, cx, cy) as Gatherable }))
      .sort(
        (a, b) =>
          +(a.kind === 'grass') - +(b.kind === 'grass') ||
          Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y),
      )[0] ?? null
  );
}
