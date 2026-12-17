import { DAY_SECONDS, PACES } from '../balance';
import { level, type BuildingId } from './buildings';
import { hash2 } from './hash';
import { RECIPES, type RecipeId } from './recipes';
import { RESOURCES, type Placed, type State } from './state';

/** How quick a helper is to change (docs/PLANET.md section 10). */
export type Pace = keyof typeof PACES;

const PACE_SALT = 0x165667b1;
const PACE_NAMES = Object.keys(PACES) as Pace[];

/** The pace of the helper of the building on (x, y), from the seed and the cell. */
export const paceOf = (seed: number, b: { x: number; y: number }): Pace =>
  PACE_NAMES[Math.floor(hash2(seed ^ PACE_SALT, b.x, b.y) * PACE_NAMES.length)]!;

/** Where a work stands in the list, or -1. */
export const workAt = (state: State, x: number, y: number) =>
  state.works.findIndex((w) => w.x === x && w.y === y);

/**
 * The level the helpers of this type of building bring theirs up to, from the improvements
 * made, and when the first of those was made; null if none.
 */
export function taught(state: State, type: BuildingId): { to: number; at: number } | null {
  const learned = Object.entries(state.made).flatMap(([id, at]) => {
    const m = RECIPES[id as RecipeId]?.makes;
    return m && 'grow' in m && m.grow === type ? [{ to: m.to, at }] : [];
  });
  if (!learned.length) return null;
  return {
    to: Math.max(...learned.map((l) => l.to)),
    at: Math.min(...learned.map((l) => l.at)),
  };
}

/** Whether the helper of `b` would start a work now, by their pace. */
function due(state: State, b: Placed): boolean {
  const t = taught(state, b.type);
  if (!t || b.asIs || level(b) >= t.to || workAt(state, b.x, b.y) >= 0) return false;
  return state.time >= t.at + PACES[paceOf(state.seed, b)] * DAY_SECONDS;
}

/**
 * Brings the helpers' works up to date (docs/PLANET.md section 10): each helper whose time has
 * come starts on their own building, one level at a time; a work whose building is gone, or
 * already at its level, is dropped and gives back what it held, even past the cap.
 */
export function improve(state: State): State {
  const stale = state.works.filter((w) => {
    const b = state.buildings.find((o) => o.x === w.x && o.y === w.y);
    return !b || level(b) >= w.to;
  });
  const fresh = state.buildings.filter((b) => due(state, b));
  if (!stale.length && !fresh.length) return state;
  const resources = { ...state.resources };
  for (const w of stale) for (const res of RESOURCES) resources[res] += w.delivered[res] ?? 0;
  return {
    ...state,
    resources,
    works: [
      ...state.works.filter((w) => !stale.includes(w)),
      ...fresh.map((b) => ({ x: b.x, y: b.y, to: level(b) + 1, since: state.time, delivered: {} })),
    ],
  };
}
