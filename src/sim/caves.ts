import { CAVES, VEHICLES, VIEW } from '../balance';
import { sightAt } from './finds';
import { hash2 } from './hash';
import { valueNoise } from './noise';
import { BARRIER } from './planet';
import type { Entry, State } from './state';
import { clock } from './time';
import { AROUND, disc, key, natural, type Land } from './world';

/**
 * Caves (run 3, cycle 1). A cave sight that walkable ground reaches is a mouth; below it lies
 * a cave, from the seed alone. Nothing of it is stored but where the explorer stands.
 */

const MOUTH_SALT = 0x0b4f3a29;
const OPEN_SALT = 0x2f6c9e13;
const DEPTH_STEP = 0x19a3c5e7;

/** Whether a cave mouth opens on (x, y), from the seed alone. */
export function caveMouthAt(land: Land, x: number, y: number): boolean {
  if (sightAt(land, x, y) !== 'cave') return false;
  if (hash2(land.seed ^ MOUTH_SALT, x, y) >= CAVES.mouth) return false;
  return AROUND.some(([dx, dy]) => !BARRIER.includes(natural(land, x + dx, y + dy)));
}

/** Every mouth within `r` cells of (x, y), the nearest first. */
export function mouthsNear(land: Land, x: number, y: number, r: number) {
  const d = ([cx, cy]: [number, number]) => Math.hypot(cx - x, cy - y);
  return disc(Math.round(x), Math.round(y), Math.ceil(r))
    .filter((c) => d(c) <= r && caveMouthAt(land, c[0], c[1]))
    .sort((a, b) => d(a) - d(b))
    .map(([cx, cy]) => ({ x: cx, y: cy }));
}

/** The nearest mouth within `r` cells of (x, y), or null. */
export const mouthNear = (land: Land, x: number, y: number, r = CAVES.reach) =>
  mouthsNear(land, x, y, r)[0] ?? null;

/**
 * Whether the cave cell (x, y) at `depth` is open floor: near a mouth always, and farther out,
 * where the seed's noise opens it, less so toward the window's rim. Rock everywhere else.
 */
export function openAt(land: Land, depth: number, x: number, y: number): boolean {
  const mouth = mouthNear(land, x, y, CAVES.window);
  if (!mouth) return false;
  const d = Math.hypot(mouth.x - x, mouth.y - y);
  if (d <= CAVES.core) return true;
  const n = valueNoise(
    land.seed ^ OPEN_SALT ^ (depth * DEPTH_STEP),
    x / CAVES.scale,
    y / CAVES.scale,
  );
  return n - (CAVES.fade * d) / CAVES.window > CAVES.threshold;
}

/** How deep the explorer stands: 0 on the surface. */
export const depthOf = (state: State) => state.me.depth ?? 0;

/** Null if the explorer can go down here, otherwise the one reason they cannot. */
export function cannotGoIn(state: State): string | null {
  if (depthOf(state) > 0) return 'You are below already';
  if (!mouthNear(state, state.me.x, state.me.y)) return 'No way down here';
  if (state.riding && VEHICLES[state.riding].on) return 'Row to the shore first';
  return null;
}

/** Goes down at the mouth in reach; a vehicle ridden is left where it stands, as getting off. */
export function goIn(state: State): State {
  const mouth = mouthNear(state, state.me.x, state.me.y)!;
  const vehicles = state.riding
    ? { ...state.vehicles, [state.riding]: { x: state.me.x, y: state.me.y } }
    : state.vehicles;
  return { ...state, vehicles, riding: null, me: { ...state.me, ...mouth, depth: 1 } };
}

/** Null if the explorer can come up here, otherwise the one reason they cannot. */
export function cannotGoOut(state: State): string | null {
  if (depthOf(state) === 0) return 'You are on the surface';
  return mouthNear(state, state.me.x, state.me.y) ? null : 'The way out is at the cave mouth';
}

/** Comes up onto the mouth's own cell, on the surface. */
export function goOut(state: State): State {
  const mouth = mouthNear(state, state.me.x, state.me.y)!;
  return { ...state, me: { ...mouth, facing: state.me.facing } };
}

/* Run 3, cycle 2: what lies only below, and digging a cell at a time. */

const SEAM_SALT = 0x6c8e9cf5;
const SIGHT_SALT = 0x1f83d9ab;
const WORKING_SALT = 0x5be0cd19;

/** A cave cell's key in saves: "depth:x,y". */
export const below = (depth: number, x: number, y: number) => `${depth}:${key(x, y)}`;

/** Kinds of seam in a cave wall. Not saved: seams come from the seed. */
export type SeamId = keyof typeof CAVES.seams;

/** Every seam has a name and a sentence (screen rule 3). */
export const SEAMS: Record<SeamId, { name: string; said: string }> = {
  copper: { name: 'A copper seam', said: 'Green crust and a red glint, running through the wall.' },
  iron: { name: 'An iron seam', said: 'Rust-brown bands in the rock, heavy in the hand.' },
  tin: {
    name: 'A tin seam',
    said: 'Dull black crystals, heavy as lead: tin, found only below, and with copper it makes bronze.',
  },
};

/** The seam in the solid cave cell (x, y) at `depth`, from the seed alone, or null. */
export function seamAt(land: Land, depth: number, x: number, y: number): SeamId | null {
  let r = hash2(land.seed ^ SEAM_SALT ^ (depth * DEPTH_STEP), x, y);
  for (const [id, share] of Object.entries(CAVES.seams) as [SeamId, number][]) {
    if (r < share) return openAt(land, depth, x, y) ? null : id;
    r -= share;
  }
  return null;
}

/** The sights below, one a cave, each with a name and a sentence (screen rule 3). */
export const SIGHTS_BELOW = {
  'drip-hall': {
    name: 'The Drip Hall',
    said: 'Stone icicles a thousand years in the growing, each from one drop at a time.',
  },
  'organ-pipes': {
    name: 'The Organ Pipes',
    said: 'Stone columns stand in a row, and each rings its own note when you tap it.',
  },
  'frost-throat': {
    name: 'The Frost Throat',
    said: 'White crystals bristle from the rock like frost on a window, and never melt.',
  },
};
export type SightBelowId = keyof typeof SIGHTS_BELOW;

/** An old working: every find has a name and a sentence (screen rule 3). */
export const WORKING = {
  name: 'An old working',
  said: 'A dead-end passage cut by an older people, its roof still held on blackened props.',
};

/** A cave: its mouth, the open floor joined to it, its old working and its sight. */
export interface Cave {
  mouth: { x: number; y: number };
  open: Set<string>;
  working: { x: number; y: number } | null;
  sight: { x: number; y: number; id: SightBelowId } | null;
}

const STEPS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const cellOf = (k: string) => k.split(',').map(Number) as [number, number];
const caves = new Map<string, Cave>();

/** The cave below a mouth at `depth`, from the seed alone, worked out once. */
export function caveOf(land: Land, depth: number, mouth: { x: number; y: number }): Cave {
  const id = `${land.seed} ${below(depth, mouth.x, mouth.y)}`;
  const known = caves.get(id);
  if (known) return known;
  const near = (x: number, y: number, r: number) => Math.hypot(x - mouth.x, y - mouth.y) <= r;
  const isOpen = (x: number, y: number) => openAt(land, depth, x, y);
  // The open floor joined to the mouth.
  const open = new Set([key(mouth.x, mouth.y)]);
  const queue: [number, number][] = [[mouth.x, mouth.y]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    for (const [dx, dy] of STEPS) {
      const [nx, ny] = [x + dx, y + dy];
      if (open.has(key(nx, ny)) || !near(nx, ny, CAVES.window) || !isOpen(nx, ny)) continue;
      open.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  // Steps through rock from that floor: the working lies `workingFrom` to `workingTo` steps
  // out, sealed, with no open cell beside it.
  const steps = new Map<string, number>([...open].map((k) => [k, 0]));
  const rock = [...open].map(cellOf);
  for (let i = 0; i < rock.length; i++) {
    const [x, y] = rock[i]!;
    const n = steps.get(key(x, y))!;
    if (n >= CAVES.workingTo) continue;
    for (const [dx, dy] of STEPS) {
      const [nx, ny] = [x + dx, y + dy];
      if (steps.has(key(nx, ny)) || !near(nx, ny, CAVES.workingWithin) || isOpen(nx, ny)) continue;
      steps.set(key(nx, ny), n + 1);
      rock.push([nx, ny]);
    }
  }
  const salt = land.seed ^ WORKING_SALT ^ (depth * DEPTH_STEP);
  const pick = (cells: [number, number][], s: number) =>
    cells.reduce<[number, number] | null>(
      (a, b) => (a && hash2(s, a[0], a[1]) <= hash2(s, b[0], b[1]) ? a : b),
      null,
    );
  const sealed = [...steps]
    .filter(([, n]) => n >= CAVES.workingFrom)
    .map(([k]) => cellOf(k))
    .filter(([x, y]) => STEPS.every(([dx, dy]) => !isOpen(x + dx, y + dy)));
  const w = pick(sealed, salt);
  // The sight stands on the floor away from the mouth.
  const floor = [...open].map(cellOf).filter(([x, y]) => !near(x, y, CAVES.sightFrom));
  const at = pick(floor, salt ^ SIGHT_SALT);
  const kinds = Object.keys(SIGHTS_BELOW) as SightBelowId[];
  // Of a kind its own cell picks, so mouths that share a cave name it alike.
  const kind = at && kinds[Math.floor(hash2(salt ^ SIGHT_SALT, at[1], at[0]) * kinds.length)]!;
  const cave: Cave = {
    mouth,
    open,
    working: w && { x: w[0], y: w[1] },
    sight: at && { x: at[0], y: at[1], id: kind! },
  };
  caves.set(id, cave);
  return cave;
}

/** The caves whose mouths lie within `r` cells of (x, y). */
export const cavesNear = (land: Land, depth: number, x: number, y: number, r: number) =>
  mouthsNear(land, x, y, r).map((m) => caveOf(land, depth, m));

/** Whether (x, y) at `depth` is an old working. */
export const workingAt = (land: Land, depth: number, x: number, y: number) =>
  cavesNear(land, depth, x, y, CAVES.workingWithin).some(
    (c) => c.working?.x === x && c.working.y === y,
  );

/** Whether the cave cell (x, y) is open: by the seed, dug by the explorer, or a working. */
export function openBelow(state: State, depth: number, x: number, y: number): boolean {
  return (
    openAt(state, depth, x, y) ||
    state.dug.includes(below(depth, x, y)) ||
    workingAt(state, depth, x, y)
  );
}

/** Whether a cell beside (x, y), along the axes, is open floor or dug: the way is through. */
export const besideOpen = (state: State, depth: number, x: number, y: number) =>
  STEPS.some(
    ([dx, dy]) =>
      openAt(state, depth, x + dx, y + dy) || state.dug.includes(below(depth, x + dx, y + dy)),
  );

/** Null if the explorer can dig (x, y) now, otherwise the one reason they cannot. */
export function cannotDig(state: State, x: number, y: number): string | null {
  const depth = depthOf(state);
  if (depth === 0) return 'Dig only below';
  if (!state.pack.includes('pickaxe')) return 'Make a pickaxe to dig';
  if (openBelow(state, depth, x, y)) return 'It is open already';
  if (!besideOpen(state, depth, x, y)) return 'Dig next to open ground';
  return Math.hypot(x - state.me.x, y - state.me.y) > VIEW.reach ? 'Too far to reach' : null;
}

/** Opens the solid cave cell (x, y) for good. */
export const dig = (state: State, x: number, y: number): State => ({
  ...state,
  dug: [...state.dug, below(depthOf(state), x, y)],
});

/** The journal, with the sight of a cave the explorer stands near noted once. */
export function seeBelow(state: State): Entry[] {
  const depth = depthOf(state);
  const { x, y } = state.me;
  // Mouths that share a cave share its sight: each is noted once.
  const sights = new Map(
    cavesNear(state, depth, x, y, CAVES.window).map((c) => [
      c.sight && key(c.sight.x, c.sight.y),
      c.sight,
    ]),
  );
  const seen = [...sights.values()].filter(
    (s): s is NonNullable<Cave['sight']> =>
      s !== null &&
      Math.hypot(s.x - x, s.y - y) <= CAVES.sees &&
      !state.journal.some((e) => e.depth === depth && e.x === s.x && e.y === s.y),
  );
  if (!seen.length) return state.journal;
  const day = clock(state).day;
  return [...state.journal, ...seen.map((s) => ({ x: s.x, y: s.y, day, by: 'You', depth }))];
}

/** The sight below on (x, y) at `depth`, with its name and sentence, or null. */
export function sightBelowAt(land: Land, depth: number, x: number, y: number) {
  const cave = cavesNear(land, depth, x, y, CAVES.window).find(
    (c) => c.sight?.x === x && c.sight.y === y,
  );
  return cave ? SIGHTS_BELOW[cave.sight!.id] : null;
}

/* Run 3, cycle 3: the mine. */

/** What a seam gives, by hand or to a mine: tin, or ore from copper or iron. */
export const seamGives = (seam: SeamId) => (seam === 'tin' ? 'tin' : 'ore');

const ways = new Map<string, { x: number; y: number }[]>();

/**
 * The mouths that open or dug floor leads to from the cave cell (x, y) at `depth`, the nearest
 * by the way first; none if solid rock cuts it off. Worked out once for each cell and dug
 * count: the dug list only grows.
 */
export function mouthsFrom(state: State, depth: number, x: number, y: number) {
  const id = `${state.seed} ${below(depth, x, y)} ${state.dug.length}`;
  const known = ways.get(id);
  if (known) return known;
  const seen = new Set([key(x, y)]);
  const queue: [number, number][] = [[x, y]];
  const out: { x: number; y: number }[] = [];
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i]!;
    for (const [dx, dy] of STEPS) {
      const [nx, ny] = [cx + dx, cy + dy];
      // Open floor lies within a cave's window of its mouth, so the way does too.
      if (seen.has(key(nx, ny)) || Math.hypot(nx - x, ny - y) > 2 * CAVES.window) continue;
      if (!openBelow(state, depth, nx, ny)) continue;
      if (caveMouthAt(state, nx, ny)) out.push({ x: nx, y: ny });
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  ways.set(id, out);
  return out;
}
