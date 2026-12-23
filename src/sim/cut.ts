import { CUT, CUTTING, SPENT_MOST } from '../balance';
import { below, depthOf } from './caves';
import { takeIn } from './bag';
import { cannotGather, kindAt, spend, yieldOf } from './gather';
import { fallsOver, layLog } from './cross';
import { hash2 } from './hash';
import { nearX } from './planet';
import type { Drop, Resource, State } from './state';
import { key } from './world';

/**
 * Cutting by hand (docs/DECISIONS.md, run 5): trees, rocks and veins take blows. After enough of
 * them a piece comes away, a tree falls or a rock splits, and what it was made of lies on the
 * ground until the explorer walks over it. A cell holds CUT[kind].pieces pieces.
 */
export type Cuttable = keyof typeof CUT;

export const cuttable = (kind: string): kind is Cuttable => kind in CUT;

/** A cell's key where the explorer stands: "x,y" on the surface, "depth:x,y" below. */
const spot = (state: State, x: number, y: number) =>
  depthOf(state) ? below(depthOf(state), x, y) : key(x, y);

/** Blows a piece of this kind takes: fewer with the tool made for it. */
export const blowsFor = (state: State, kind: Cuttable): number =>
  CUT[kind].tools.some((t) => state.pack.includes(t)) ? CUT[kind].blows : CUT[kind].byHand;

/** How far the cell (x, y) is cut: pieces already down, and blows struck at the next. */
export const cutAt = (state: State, x: number, y: number): { down: number; blows: number } =>
  state.cut[spot(state, x, y)] ?? { down: 0, blows: 0 };

/** Null if a blow can be struck at (x, y), otherwise the one reason not. */
export function cannotStrike(state: State, x: number, y: number): string | null {
  if (!cuttable(kindAt(state, x, y))) return 'There is nothing to cut here';
  const why = cannotGather(state, x, y);
  // A bridge gives nothing to carry, so full hands do not stop it.
  return why?.endsWith('full') && kindAt(state, x, y) === 'forest' && fallsOver(state, x, y).length
    ? null
    : why;
}

/** Strikes one blow at (x, y); the last one of a piece brings it down. */
export function strike(from: State, x: number, y: number): State {
  const facing = Math.atan2(nearX(x - from.me.x), y - from.me.y);
  const state = { ...from, me: { ...from.me, facing } };
  const kind = kindAt(state, x, y) as Cuttable;
  const k = spot(state, x, y);
  const { down, blows } = cutAt(state, x, y);
  const others = Object.fromEntries(Object.entries(state.cut).filter(([c]) => c !== k));
  if (blows + 1 < blowsFor(state, kind))
    return { ...state, cut: trim({ ...others, [k]: { down, blows: blows + 1 } }) };
  // Felled at the water's edge, a tree lies over it and is the bridge, not wood (cross.ts).
  const over = kind === 'forest' ? fallsOver(from, x, y) : [];
  const fell = over.length
    ? layLog(state, x, over)
    : { ...state, drops: drop(state, x, y, kind, down) };
  const done = down + 1 >= CUT[kind].pieces;
  return collect(
    done
      ? { ...spend(fell, x, y), cut: others }
      : { ...fell, cut: trim({ ...others, [k]: { down: down + 1, blows: 0 } }) },
  );
}

/** Only so many half-cut cells are kept; the oldest stand whole again. */
const trim = (cut: State['cut']): State['cut'] =>
  Object.fromEntries(Object.entries(cut).slice(-SPENT_MOST));

/** The drops with what a piece gives added, between its cell and the explorer. */
function drop(state: State, x: number, y: number, kind: Cuttable, piece: number): Drop[] {
  const depth = depthOf(state);
  const { me } = state;
  const fresh = (Object.entries(yieldOf(state, x, y)) as [Resource, number][]).flatMap(
    ([res, n]) => {
      const count = Math.min(n, CUT[kind].bits);
      return Array.from({ length: count }, (_, i): Drop => {
        const share = Math.floor(n / count) + (i < n % count ? 1 : 0);
        // A seam is solid rock, so what it gives falls at the explorer's feet.
        if (depth) return { x: me.x, y: me.y, res, n: share, depth };
        const off = (salt: number) =>
          (hash2(state.seed + piece * 17 + i * 5 + salt, x, y) - 0.5) * CUTTING.spread;
        return {
          x: x + nearX(me.x - x) * CUTTING.toward + off(1),
          y: y + (me.y - y) * CUTTING.toward + off(2),
          res,
          n: share,
        };
      });
    },
  );
  return [...state.drops, ...fresh].slice(-SPENT_MOST);
}

/** Picks up what lies within reach of the explorer's feet; what no longer fits stays. */
export function collect(state: State): State {
  if (!state.drops.length) return state;
  const depth = depthOf(state);
  let s = state;
  const drops = state.drops.flatMap((d) => {
    const near = Math.hypot(nearX(d.x - s.me.x), d.y - s.me.y) <= CUTTING.pick;
    if (!near || (d.depth ?? 0) !== depth) return [d];
    const taken = takeIn(s, { [d.res]: d.n });
    const left = taken.left[d.res] ?? 0;
    if (left === d.n) return [d];
    s = taken.state;
    return left ? [{ ...d, n: left }] : [];
  });
  return s === state ? state : { ...s, drops };
}
