import { discover } from './insights';
import { ageOf } from './lean';
import { reach, tell } from './neighbour';
import type { State } from './state';
import { fulfil } from './wishes';

/**
 * Brings insights, the age, the player's level and each town's word of trouble up to date
 * after any change.
 */
export function settle(state: State): State {
  const next = tell(reach(discover(fulfil(state))));
  const age = ageOf(next);
  return age === next.age ? next : { ...next, age };
}
