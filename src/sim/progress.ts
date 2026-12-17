import { discover } from './insights';
import { ageOf } from './lean';
import { reach } from './neighbour';
import type { State } from './state';

/** Brings insights, the age and the player's level up to date after any change. */
export function settle(state: State): State {
  const next = reach(discover(state));
  const age = ageOf(next);
  return age === next.age ? next : { ...next, age };
}
