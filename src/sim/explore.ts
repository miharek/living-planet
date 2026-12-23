import { EXPLORE } from '../balance';
import type { State } from './state';

/** Supplies it costs to explore at (x, y) (SPEC section 14). */
export function exploreCost(x: number, y: number): number {
  return EXPLORE.base + EXPLORE.step * Math.floor(Math.hypot(x, y) / EXPLORE.every);
}

/** How many trips scouts have made to their place (REWORK R3). */
export const explorations = (state: State) => state.explored;
