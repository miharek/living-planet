import { GATHER, REGROW, SPENT_MOST, VIEW } from '../balance';
import { planAt } from './plans';
import { toolFactor } from './recipes';
import { addCapped, caps } from './economy';
import { veinAt } from './ore';
import { covered } from './rooms';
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
};

const gatherable = (kind: string): kind is Gatherable => kind in GATHER;

/** What a cell gives by hand: its terrain, or ore for a vein when a pickaxe is carried. */
export function kindAt(state: State, x: number, y: number): string {
  const kind = terrain(state, x, y);
  return kind === 'rock' && state.pack.includes('pickaxe') && veinAt(state, x, y) ? 'ore' : kind;
}

/** Whether the cell was gathered and has not grown back yet. */
export function isSpent(state: State, x: number, y: number): boolean {
  const k = key(x, y);
  const entry = state.spent.find(([c]) => c === k);
  return !!entry && !grown(state, entry);
}

function grown(state: State, [k, at]: [string, number]): boolean {
  const [x, y] = k.split(',').map(Number) as [number, number];
  const kind = kindAt(state, x, y);
  return !gatherable(kind) || state.time - at >= REGROW[kind];
}

/** The spent cells still spent now, as "x,y", for drawing stumps. */
export const spentNow = (state: State): string[] =>
  state.spent.filter((e) => !grown(state, e)).map(([k]) => k);

/** Null if the explorer can gather (x, y) now, otherwise the one reason they cannot. */
export function cannotGather(state: State, x: number, y: number): string | null {
  const kind = kindAt(state, x, y);
  if (!gatherable(kind)) return 'Nothing to gather here';
  if (Math.hypot(x - state.me.x, y - state.me.y) > VIEW.reach) return 'Too far to reach';
  if (covered(state.seed, state.buildings, x, y)) return 'Something is built here';
  if (planAt(state, x, y) >= 0) return 'Something is planned here';
  if (isSpent(state, x, y)) return 'It grows back soon';
  const full = (Object.keys(GATHER[kind]) as Resource[]).find(
    (res) => state.resources[res] >= caps(state)[res],
  );
  return full ? `${full[0]!.toUpperCase()}${full.slice(1)} storage is full` : null;
}

/** What gathering (x, y) by hand gives, with the tools carried: { wood: 6 }. */
export function yieldOf(state: State, x: number, y: number): Partial<Record<Resource, number>> {
  const kind = kindAt(state, x, y) as Gatherable;
  const factor = toolFactor(state, kind);
  return Object.fromEntries(
    Object.entries(GATHER[kind]).map(([res, n]) => [res, Math.round(n * factor)]),
  );
}

/** Gathers (x, y) into the town's stores and leaves it spent; forgets what has grown back. */
export function gather(state: State, x: number, y: number): State {
  const after = addCapped(state, yieldOf(state, x, y));
  const kept = state.spent.filter((e) => !grown(state, e)).slice(-(SPENT_MOST - 1));
  return { ...after, spent: [...kept, [key(x, y), state.time]] };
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
