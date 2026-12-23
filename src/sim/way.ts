import { VIEW } from '../balance';
import { crossed } from './cross';
import { BARRIER } from './planet';
import { covered, walled } from './rooms';
import type { State } from './state';
import { disc, key, terrain } from './world';

type Spot = { x: number; y: number };

/**
 * The way on foot from the explorer to a tapped place (docs/DECISIONS.md, run 5): the corners to
 * walk by, round water and buildings, to the reachable cell nearest it. `short` is how far from
 * the place it ends, in cells. Only land within `VIEW.way` cells is looked at.
 */
export function wayTo(state: State, x: number, y: number): { path: Spot[]; short: number } {
  const { me } = state;
  const [sx, sy] = [Math.round(me.x), Math.round(me.y)];
  const near = new Set(disc(sx, sy, VIEW.way).map(([cx, cy]) => key(cx, cy)));
  // shortcut: a room is gone round, not through its door, and one stood in is left straight; plan by doors if walkers get stuck in them.
  const rooms = state.buildings.filter((b) => walled(b.type) && !covered(state.seed, [b], sx, sy));
  const known = new Map<string, boolean>();
  const open = (cx: number, cy: number): boolean => {
    const k = key(cx, cy);
    let is = known.get(k);
    if (is === undefined) {
      is =
        near.has(k) &&
        ((cx === sx && cy === sy) ||
          ((!BARRIER.includes(terrain(state, cx, cy)) || crossed(state, cx, cy)) &&
            !covered(state.seed, rooms, cx, cy)));
      known.set(k, is);
    }
    return is;
  };
  // Straight there is best where nothing is in the way.
  const clear = (a: Spot, b: Spot) => {
    const n = Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) * 4);
    for (let i = 1; i <= n; i++)
      if (!open(Math.round(a.x + ((b.x - a.x) * i) / n), Math.round(a.y + ((b.y - a.y) * i) / n)))
        return false;
    return true;
  };
  if (clear(me, { x, y })) return { path: [{ x, y }], short: 0 };
  const from = new Map<string, Spot | null>([[key(sx, sy), null]]);
  const queue: Spot[] = [{ x: sx, y: sy }];
  const left = (c: Spot) => Math.hypot(c.x - x, c.y - y);
  let best = queue[0]!;
  for (let i = 0; i < queue.length; i++) {
    const c = queue[i]!;
    if (left(c) < left(best)) best = c;
    if (left(best) < 0.5) break;
    for (const [dx, dy] of [
      [1, 0],
      [0, 1],
      [-1, 0],
      [0, -1],
    ] as const) {
      const next = { x: c.x + dx, y: c.y + dy };
      const k = key(next.x, next.y);
      if (from.has(k) || !open(next.x, next.y)) continue;
      from.set(k, c);
      queue.push(next);
    }
  }
  const cells: Spot[] = [];
  for (let c: Spot | null = best; c; c = from.get(key(c.x, c.y)) ?? null) cells.unshift(c);
  // Only the corners: from each, the farthest cell on the way that lies straight ahead.
  const path: Spot[] = [];
  let at: Spot = me;
  for (let i = 0; i < cells.length;) {
    let j = cells.length - 1;
    while (j > i && !clear(at, cells[j]!)) j--;
    path.push((at = cells[j]!));
    i = j + 1;
  }
  return { path, short: left(best) };
}
