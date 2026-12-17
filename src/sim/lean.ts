import { AGE, LEAN } from '../balance';
import type { BuildingId } from './buildings';
import type { State } from './state';

export const AGE_NAMES = {
  first: 'the First Days',
  water: 'the Age of Reeds',
  growth: 'the Age of Orchards',
  stone: 'the Age of Chisels',
};
export type Age = keyof typeof AGE_NAMES;
type Lean = keyof typeof LEAN;

/** The three scores that describe what the player has built (SPEC section 16). */
export function lean(state: State): Record<Lean, number> {
  const score = { water: 0, growth: 0, stone: 0 };
  for (const b of state.buildings)
    for (const kind of Object.keys(LEAN) as Lean[])
      score[kind] += (LEAN[kind] as Record<string, number>)[b.type] ?? 0;
  return score;
}

/**
 * The age the highest lean names, once it is high enough. The age holds until another lean
 * leads it clearly, so one building does not flip it back and forth.
 */
export function ageOf(state: State): Age {
  const score = lean(state);
  const top = Math.max(...Object.values(score));
  if (top === 0) return 'first';
  const leaders = (Object.keys(score) as Lean[]).filter((k) => score[k] === top);
  const now = state.age as Age;
  if (leaders.length > 1 || leaders[0] === now) return now;
  const leader = leaders[0]!;
  if (now === 'first') return top >= AGE.start ? leader : 'first';
  return top >= score[now as Lean] + AGE.lead ? leader : now;
}

/** What the age gives a building: more if it is one of the age's lean, else nothing. */
export function ageBoost(state: State, type: BuildingId): number {
  const age = state.age as Age;
  return age !== 'first' && (LEAN[age] as Record<string, number>)[type] ? 1 + AGE.bonus : 1;
}

/** The buildings an age favours that make something, for saying what the age gives. */
export function favoured(age: Age): BuildingId[] {
  return age === 'first' ? [] : (Object.keys(LEAN[age]) as BuildingId[]);
}
