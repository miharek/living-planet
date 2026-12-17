import { discover } from './insights';
import { ageOf } from './lean';
import type { State } from './state';

/** Brings insights and the age up to date after any change. */
export function settle(state: State): State {
  const next = discover(state);
  const age = ageOf(next);
  return age === next.age ? next : { ...next, age };
}
