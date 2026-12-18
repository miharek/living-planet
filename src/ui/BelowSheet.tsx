import { cannotSearchBelow, type Action } from '../sim/actions';
import {
  below,
  cannotDig,
  cannotGoOut,
  caveMouthAt,
  cavesNear,
  mouthNear,
  openBelow,
  seamAt,
  SEAMS,
  SIGHTS_BELOW,
  workingAt,
  WORKING,
} from '../sim/caves';
import { cannotGather, yieldOf } from '../sim/gather';
import type { State } from '../sim/state';
import { CAVES } from '../balance';
import { listOf } from './text';

type Tile = { x: number; y: number };

type Cell = { name: string; said: string; button?: string; act?: Action; why?: string | null };

/** What a tapped cell below is, with a name and a sentence (screen rule 3), and its one move. */
function cellBelow(s: State, depth: number, t: Tile): Cell {
  const { x, y } = t;
  if (depth === 1 && caveMouthAt(s, x, y)) {
    const here = mouthNear(s, s.me.x, s.me.y);
    const ok = !cannotGoOut(s) && here?.x === x && here.y === y;
    return {
      name: 'The way out',
      said: 'Daylight falls in here from the mouth above.',
      button: 'Go out',
      act: { type: 'go-out' },
      why: ok ? null : 'Walk to it to go out',
    };
  }
  const sight = cavesNear(s, depth, x, y, CAVES.window).find(
    (c) => c.sight?.x === x && c.sight.y === y,
  )?.sight;
  if (sight) return { ...SIGHTS_BELOW[sight.id] };
  if (workingAt(s, depth, x, y)) {
    const done = s.found.includes(below(depth, x, y));
    return {
      ...WORKING,
      said: done ? `${WORKING.said} You have searched it.` : WORKING.said,
      button: done ? undefined : 'Look closer',
      act: { type: 'search', x, y },
      why: cannotSearchBelow(s, x, y),
    };
  }
  if (openBelow(s, depth, x, y))
    return { name: 'Cave floor', said: 'Bare rock underfoot, worn smooth by water long gone.' };
  const seam = seamAt(s, depth, x, y);
  if (seam)
    return {
      ...SEAMS[seam],
      button: `Mine for ${listOf(Object.keys(yieldOf(s, x, y)))}`,
      act: { type: 'gather', x, y },
      why: cannotGather(s, x, y),
    };
  return {
    name: 'Rock',
    said: 'Solid rock. A pickaxe digs through it a cell at a time, next to open floor.',
    button: 'Dig here',
    act: { type: 'dig', x, y },
    why: cannotDig(s, x, y),
  };
}

/** The title of a cell below, for the sheet's header. */
export const belowTitle = (s: State, depth: number, t: Tile) => cellBelow(s, depth, t).name;

/** The body of the sheet for a cell below (end-of-run fix, run 3). */
export function BelowSheet(props: {
  s: State;
  depth: number;
  t: Tile;
  act: (action: Action) => void;
}) {
  const c = cellBelow(props.s, props.depth, props.t);
  return (
    <>
      <p class="status">{c.said}</p>
      {c.button && c.act && (
        <button class="primary" disabled={c.why != null} onClick={() => props.act(c.act!)}>
          {c.button}
        </button>
      )}
      {c.button && c.why && <p class="why">{c.why}.</p>}
    </>
  );
}
