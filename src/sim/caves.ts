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
 * Whether the cave cell (x, y) at `depth` is open floor: near a mouth always (at depth 2, near
 * a way down), and farther out, where the seed's noise opens it, less so toward the window's
 * rim. Rock everywhere else.
 */
export function openAt(land: Land, depth: number, x: number, y: number): boolean {
  const mouths = mouthsNear(land, x, y, CAVES.window);
  const mouth = mouths[0];
  if (!mouth) return false;
  const d = Math.hypot(mouth.x - x, mouth.y - y);
  const core = (a: { x: number; y: number } | null) =>
    !!a && Math.hypot(a.x - x, a.y - y) <= CAVES.core;
  if (depth === 1 ? core(mouth) : mouths.some((m) => core(caveOf(land, 1, m).down))) return true;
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
  if (depthOf(state) > 1) return 'The way up is where you came down';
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
const DOWN_SALT = 0x3c6ef372;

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
  // Deeper, richer (run 3, cycle 4).
  let r =
    hash2(land.seed ^ SEAM_SALT ^ (depth * DEPTH_STEP), x, y) / (depth > 1 ? CAVES.richer : 1);
  for (const [id, share] of Object.entries(CAVES.seams) as [SeamId, number][]) {
    if (r < share) return openAt(land, depth, x, y) ? null : id;
    r -= share;
  }
  return null;
}

/** The sights below, one a cave, each with a name and a sentence (screen rule 3), by depth. */
export const SIGHTS_BELOW = {
  'drip-hall': {
    name: 'The Drip Hall',
    said: 'Stone icicles a thousand years in the growing, each from one drop at a time.',
    depth: 1,
  },
  'organ-pipes': {
    name: 'The Organ Pipes',
    said: 'Stone columns stand in a row, and each rings its own note when you tap it.',
    depth: 1,
  },
  'frost-throat': {
    name: 'The Frost Throat',
    said: 'White crystals bristle from the rock like frost on a window, and never melt.',
    depth: 1,
  },
  // Run 3, cycle 4: the sight of depth 2, after the gypsum beams of Naica.
  'crystal-hall': {
    name: 'The Crystal Hall',
    said: 'White beams of gypsum longer than a man, grown in hot water over half a million years.',
    depth: 2,
  },
};
export type SightBelowId = keyof typeof SIGHTS_BELOW;

/** An old working: every find has a name and a sentence (screen rule 3). */
export const WORKING = {
  name: 'An old working',
  said: 'A dead-end passage cut by an older people, its roof still held on blackened props.',
};

/**
 * A cave: its mouth, the open floor joined to it (at depth 2, joined to the way down), its old
 * working, its sight, and at depth 1 its way down (run 3, cycle 4).
 */
export interface Cave {
  mouth: { x: number; y: number };
  down: { x: number; y: number } | null;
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
  // At depth 2 the cave opens round the way down from depth 1 (run 3, cycle 4).
  const from = depth === 1 ? mouth : caveOf(land, 1, mouth).down;
  if (!from) return { mouth, down: null, open: new Set(), working: null, sight: null };
  const near = (x: number, y: number, r: number) => Math.hypot(x - from.x, y - from.y) <= r;
  const isOpen = (x: number, y: number) => openAt(land, depth, x, y);
  // The open floor joined to the mouth.
  const open = new Set([key(from.x, from.y)]);
  const queue: [number, number][] = [[from.x, from.y]];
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
  const kinds = (Object.keys(SIGHTS_BELOW) as SightBelowId[]).filter(
    (k) => SIGHTS_BELOW[k].depth === depth,
  );
  // Of a kind its own cell picks, so mouths that share a cave name it alike.
  const kind = at && kinds[Math.floor(hash2(salt ^ SIGHT_SALT, at[1], at[0]) * kinds.length)]!;
  // The way down: a floor cell a little in from the mouth, not a mouth or the sight.
  const ways = [...open]
    .map(cellOf)
    .filter(([x, y]) => near(x, y, CAVES.downTo) && !near(x, y, CAVES.downFrom - 0.01))
    .filter(([x, y]) => !caveMouthAt(land, x, y) && !(at && at[0] === x && at[1] === y));
  const down = depth === 1 ? pick(ways, salt ^ DOWN_SALT) : null;
  const cave: Cave = {
    mouth,
    down: down && { x: down[0], y: down[1] },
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

/**
 * The sight below on (x, y) at `depth`, with its name and sentence, or null. A way down is
 * noted as the firedamp that turned the explorer back there (run 3, cycle 4).
 */
export function sightBelowAt(land: Land, depth: number, x: number, y: number) {
  const cave = cavesNear(land, depth, x, y, CAVES.window).find(
    (c) => c.sight?.x === x && c.sight.y === y,
  );
  if (cave) return SIGHTS_BELOW[cave.sight!.id];
  return depth === 1 && isDown(land, x, y) ? FIREDAMP : null;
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
      // At depth 2 the way leads up the way down, and on from there (run 3, cycle 4).
      if (depth === 1 && caveMouthAt(state, nx, ny)) out.push({ x: nx, y: ny });
      if (depth > 1 && isDown(state, nx, ny))
        for (const m of mouthsFrom(state, depth - 1, nx, ny))
          if (!out.some((o) => o.x === m.x && o.y === m.y)) out.push(m);
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  ways.set(id, out);
  return out;
}

/* Run 3, cycle 4: the safety lamp and the level below. */

/** What turns the explorer back at a way down without the lamp (screen rule 3). */
export const FIREDAMP = {
  name: 'Firedamp',
  said: 'The lantern flame leaps tall and blue: firedamp, a gas that burns. You turn back.',
};

/** The way down from the depth 1 cave under `mouth`, from the seed alone, or null. */
export const downAt = (land: Land, mouth: { x: number; y: number }) => caveOf(land, 1, mouth).down;

/** The way down within `r` of (x, y), or null. */
export const downNear = (land: Land, x: number, y: number, r = CAVES.downReach) =>
  mouthsNear(land, x, y, CAVES.downTo + r)
    .map((m) => downAt(land, m))
    .find((d) => d && Math.hypot(d.x - x, d.y - y) <= r) ?? null;

/** Whether (x, y) at depth 1 is a way down. */
const isDown = (land: Land, x: number, y: number) => {
  const d = downNear(land, x, y, 0);
  return !!d && d.x === x && d.y === y;
};

/** Whether the explorer has been turned back at the way down `d`. */
const turnedBack = (state: State, d: { x: number; y: number }) =>
  state.journal.some((e) => e.depth === 1 && e.x === d.x && e.y === d.y);

/** Null if the explorer can try the way down here, otherwise the one reason they cannot. */
export function cannotGoDown(state: State): string | null {
  if (depthOf(state) !== 1) return 'No way down here';
  const d = downNear(state, state.me.x, state.me.y);
  if (!d) return 'No way down here';
  return !state.pack.includes('safety-lamp') && turnedBack(state, d) ? FIREDAMP.said : null;
}

/**
 * Goes down the way in reach with the safety lamp; without it, the firedamp turns the
 * explorer back, noted in the journal the first time.
 */
export function goDown(state: State): State {
  const d = downNear(state, state.me.x, state.me.y)!;
  if (state.pack.includes('safety-lamp')) return { ...state, me: { ...state.me, ...d, depth: 2 } };
  const entry = { ...d, day: clock(state).day, by: 'You', depth: 1 };
  return { ...state, journal: [...state.journal, entry] };
}

/** Null if the explorer can climb up here, otherwise the one reason they cannot. */
export function cannotGoUp(state: State): string | null {
  if (depthOf(state) < 2) return 'No way up here';
  return downNear(state, state.me.x, state.me.y) ? null : 'The way up is where you came down';
}

/** Climbs up onto the way down's own cell, at depth 1. */
export function goUp(state: State): State {
  const d = downNear(state, state.me.x, state.me.y)!;
  return { ...state, me: { ...state.me, ...d, depth: 1 } };
}
