import { CROSS, VIEW } from '../balance';
import { onHand, pay } from './bag';
import { depthOf } from './caves';
import { cannotGather, kindAt } from './gather';
import { nearX } from './planet';
import type { State } from './state';
import { disc, key, natural, shallowAt, type Land } from './world';

/**
 * Crossing water by hand (docs/DECISIONS.md, run 5): a tree falls away from whoever cuts it, so
 * one felled at the water's edge lies across it; stones dropped in the shallows stand above them.
 * Either way the cell is walked over from then on. Boats pass as before.
 */
export type Crossing = 'log-x' | 'log-y' | 'stones';
export const CROSSINGS: readonly Crossing[] = ['log-x', 'log-y', 'stones'];

export const crossed = (state: Pick<State, 'crossings'>, x: number, y: number) =>
  key(x, y) in state.crossings;

/**
 * The water cells a tree felled at (x, y) from where the explorer stands would lie across. None
 * if it would not reach dry ground, or stones, on the far side: then it gives its wood.
 */
export function fallsOver(state: State, x: number, y: number): [number, number][] {
  if (depthOf(state)) return [];
  const [ox, oy] = [nearX(x - state.me.x), y - state.me.y];
  // Standing among the trees, it falls the way the explorer faces.
  const close = Math.hypot(ox, oy) < CROSS.close;
  const [ux, uy] = close ? [Math.sin(state.me.facing), Math.cos(state.me.facing)] : [ox, oy];
  const [dx, dy] = Math.abs(ux) > Math.abs(uy) ? [Math.sign(ux), 0] : [0, Math.sign(uy)];
  const cells: [number, number][] = [];
  for (let i = 1; i <= CROSS.log + 1; i++) {
    const [cx, cy] = [x + dx * i, y + dy * i];
    const kind = natural(state as Land, cx, cy);
    if (kind === 'ice') return [];
    // Where one can already walk is the far side.
    if (kind !== 'water' || crossed(state, cx, cy)) return cells;
    cells.push([cx, cy]);
  }
  return [];
}

/** Lays a felled tree over `cells`, all in one line from (x, y). */
export function layLog(state: State, x: number, cells: [number, number][]): State {
  const kind: Crossing = cells[0]![0] === x ? 'log-y' : 'log-x';
  const laid = Object.fromEntries(cells.map(([cx, cy]) => [key(cx, cy), kind]));
  // What was there first stays: stones under a trunk are still stones.
  return { ...state, crossings: { ...laid, ...state.crossings } };
}

/** Null if stones can be dropped into (x, y) now, otherwise the one reason not. */
export function cannotDrop(state: State, x: number, y: number): string | null {
  if (depthOf(state)) return 'Go out first';
  if (natural(state, x, y) !== 'water') return 'There is no water here';
  if (crossed(state, x, y)) return 'You can already walk here';
  if (!shallowAt(state, x, y)) return 'Too deep: the stones would sink out of sight';
  if (Math.hypot(nearX(x - state.me.x), y - state.me.y) > VIEW.reach) return 'Too far to reach';
  const short = CROSS.stones - Math.floor(onHand(state, 'stone'));
  return short > 0 ? `${short} more stone fills it` : null;
}

/** Drops stones into the shallow cell (x, y), to step on. */
export const dropStones = (state: State, x: number, y: number): State => ({
  ...pay(state, { stone: CROSS.stones }),
  crossings: { ...state.crossings, [key(x, y)]: 'stones' },
});

/** The water right ahead of the explorer that stones could fill now, or null. */
export function stepAhead(state: State): { x: number; y: number } | null {
  const { x, y, facing } = state.me;
  const at = {
    x: Math.round(x + Math.sin(facing) * CROSS.ahead),
    y: Math.round(y + Math.cos(facing) * CROSS.ahead),
  };
  return !state.riding && cannotDrop(state, at.x, at.y) === null ? at : null;
}

/**
 * The tree in reach, roughly ahead of the explorer, that would fall over the water, or null: the
 * button offers it before a nearer one, or a bridge would be hard to find.
 */
export function bridgeAhead(state: State): { x: number; y: number } | null {
  const { x, y, facing } = state.me;
  const trees = disc(Math.round(x), Math.round(y), Math.ceil(VIEW.reach))
    .filter(([cx, cy]) => {
      const [ox, oy] = [cx - x, cy - y];
      const d = Math.hypot(ox, oy);
      const ahead = ox * Math.sin(facing) + oy * Math.cos(facing);
      return d < CROSS.close || ahead / d > CROSS.facing;
    })
    .filter(
      ([cx, cy]) =>
        kindAt(state, cx, cy) === 'forest' &&
        // Full hands do not stop a bridge: it gives nothing to carry.
        (cannotGather(state, cx, cy)?.endsWith('full') ?? true) &&
        fallsOver(state, cx, cy).length > 0,
    )
    .sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
  return trees[0] ? { x: trees[0][0], y: trees[0][1] } : null;
}
