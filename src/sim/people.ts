import { NEIGHBOUR, PEOPLE } from '../balance';
import { BUILDINGS } from './buildings';
import { clock } from './time';
import type { Standing, State } from './state';

/**
 * Each helper's standing with the player (run 2, cycle 3; docs/PLANET.md sections 11 and 13).
 * A person has no identity of their own, so it is kept by the cell of the building they live
 * or work in. Only the player's acts move it; nothing moves it while they are away.
 */

/** The standing moved by `delta`, kept 0 to 1, and the cause kept, newest last. */
export const remember = <T extends Standing>(
  state: State,
  n: T,
  cause: string,
  delta: number,
): T => ({
  ...n,
  standing: Math.min(1, Math.max(0, Math.round((n.standing + delta) * 1e6) / 1e6)),
  acts: [...n.acts, { day: clock(state).day, cause, delta }].slice(-NEIGHBOUR.acts),
});

const fresh = (): Standing => ({ standing: PEOPLE.standing.start, acts: [] });

/** The state with the people of the building on (x, y) moved by `delta`, for `cause`. */
export function moved(state: State, x: number, y: number, cause: string, delta: number): State {
  const key = `${x},${y}`;
  const n = remember(state, state.people[key] ?? fresh(), cause, delta);
  return { ...state, people: { ...state.people, [key]: n } };
}

/** "home" for a building people live in, otherwise "workplace". */
export const placeOf = (state: State, x: number, y: number) => {
  const b = state.buildings.find((o) => o.x === x && o.y === y);
  return b && BUILDINGS[b.type].homes ? 'home' : 'workplace';
};

/**
 * After the home on (x, y) is pulled down: its people move into the first home in build order
 * that no one's standing is kept for yet, and their standing moves with them. With none free it
 * stays where the home stood, so they can come back (rule 4).
 */
export function rehome(state: State, x: number, y: number): State {
  const key = `${x},${y}`;
  const n = state.people[key];
  if (!n) return state;
  const free = state.buildings.find(
    (b) => BUILDINGS[b.type].homes && !state.people[`${b.x},${b.y}`],
  );
  if (!free) return state;
  const people = { ...state.people, [`${free.x},${free.y}`]: n };
  delete people[key];
  return { ...state, people };
}

/** The word for a standing, from the thresholds. */
export function wordOf(standing: number): 'warm' | 'content' | 'restless' | 'unhappy' {
  const at = PEOPLE.standing;
  return standing >= at.warm
    ? 'warm'
    : standing >= at.content
      ? 'content'
      : standing >= at.restless
        ? 'restless'
        : 'unhappy';
}

/**
 * How a person sees the player: the lowest standing kept for the buildings they live and work
 * in (cells "x,y"), its word and its newest cause, or "" if nothing has moved it.
 */
export function standingFor(state: State, keys: string[]) {
  const kept = keys.map((k) => state.people[k]).filter((n): n is Standing => !!n);
  const n = kept.sort((a, b) => a.standing - b.standing)[0] ?? fresh();
  return { standing: n.standing, word: wordOf(n.standing), why: n.acts.at(-1)?.cause ?? '' };
}
