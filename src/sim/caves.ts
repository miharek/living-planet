import { CAVES, VEHICLES } from '../balance';
import { sightAt } from './finds';
import { hash2 } from './hash';
import { valueNoise } from './noise';
import { BARRIER } from './planet';
import type { State } from './state';
import { AROUND, disc, natural, type Land } from './world';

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

/** The nearest mouth within `r` cells of (x, y), or null. */
export function mouthNear(land: Land, x: number, y: number, r = CAVES.reach) {
  const d = ([cx, cy]: [number, number]) => Math.hypot(cx - x, cy - y);
  const [cell] = disc(Math.round(x), Math.round(y), Math.ceil(r))
    .filter((c) => d(c) <= r && caveMouthAt(land, c[0], c[1]))
    .sort((a, b) => d(a) - d(b));
  return cell ? { x: cell[0], y: cell[1] } : null;
}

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
