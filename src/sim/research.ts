import { BUILDINGS, level, staffed } from './buildings';
import { boost, INSIGHTS, type Insight } from './insights';
import type { Placed, State } from './state';

/** Studies, in the order the research tab lists them (docs/EVOLVE.md, E2). */
export const PROJECTS = INSIGHTS.filter((i) => 'study' in i.when) as (Insight & {
  when: { study: number; after: string[] };
})[];

const nameOf = (id: string) => PROJECTS.find((p) => p.id === id)?.name.toLowerCase() ?? id;

/** Knowledge a minute one school teaches while working, before hunger and cold. */
export const teachesAt = (state: State, b: Placed) =>
  BUILDINGS[b.type].teaches ? BUILDINGS[b.type].teaches * level(b) * boost(state, b) : 0;

/** Knowledge a minute from every school with its helpers, before hunger and cold. */
export function teaching(state: State): number {
  const working = staffed(state);
  return state.buildings.reduce((n, b, i) => (working[i] ? n + teachesAt(state, b) : n), 0);
}

/** Why a study cannot be chosen now, or null if it can. */
export function studyable(state: State, id: string): string | null {
  const p = PROJECTS.find((q) => q.id === id);
  if (!p) return 'There is no such study';
  if (state.insights.includes(id)) return `${p.name} is learned`;
  const before = p.when.after.filter((a) => !state.insights.includes(a));
  if (before.length) return `Study ${before.map(nameOf).join(' and ')} first`;
  return null;
}

/** Puts the knowledge taught so far into the study chosen, up to what it still needs. */
export function learn(state: State): State {
  const id = state.studying;
  const p = id ? PROJECTS.find((q) => q.id === id) : undefined;
  if (!p || state.knowledge <= 0) return state;
  const have = state.progress[p.id] ?? 0;
  const give = Math.min(state.knowledge, p.when.study - have);
  if (give <= 0) return state;
  return {
    ...state,
    knowledge: state.knowledge - give,
    progress: { ...state.progress, [p.id]: have + give },
  };
}
