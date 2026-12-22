import { AWAY_REPORT_MIN_SECONDS, TOWNS, WATCH } from '../balance';
import { BUILDINGS, level } from './buildings';
import { hash2 } from './hash';
import { grievance, townName, troubleOf } from './neighbour';
import { chunksAround } from './planet';
import { RESOURCES, type State } from './state';
import { clock, nights, phaseAt } from './time';
import { key } from './world';

/**
 * The watchtower and the guard (run 2, cycle 4; docs/PLANET.md sections 3 and 13). A guard is
 * a helper posted on a tower: they make nothing, see far, and while one is posted no wronged
 * town pilfers. Pilfering is the one hostile act, and only a town the player wronged does it.
 */

const ROLL_SALT = 0x51d7a3e9;
const STORE_SALT = 0x2b84c6f1;

/** Null if a guard can be posted on, or called down from, the tower on (x, y); else why not. */
export function cannotGuard(state: State, x: number, y: number): string | null {
  const b = state.buildings.find((o) => o.x === x && o.y === y);
  if (!b || !BUILDINGS[b.type].watch) return 'There is no tower here to keep watch from';
  if (state.guards.includes(key(x, y))) return null;
  const homes = state.buildings.reduce((n, o) => n + BUILDINGS[o.type].homes * level(o), 0);
  return homes - state.guards.length - (state.companion ? 1 : 0) < 1
    ? 'Nobody is free to keep watch: build a home'
    : null;
}

/** Posts a guard on the tower on (x, y), mapping around it, or calls theirs down. */
export function guard(state: State, x: number, y: number): State {
  const k = key(x, y);
  if (state.guards.includes(k)) return { ...state, guards: state.guards.filter((g) => g !== k) };
  const seen = new Set(state.mapped);
  const sight = chunksAround(state.origin.x + x, state.origin.y + y, WATCH.sight);
  return {
    ...state,
    guards: [...state.guards, k],
    mapped: [...state.mapped, ...sight.filter((c) => !seen.has(c))],
  };
}

/**
 * Run with the explorer's clock after each step of `seconds`. A step as long as an away report
 * is a return home: nothing is taken, and the day of grace starts again. Otherwise, a full day
 * after the last return, at night, at most once a night and only while no guard is posted, a
 * town whose market is closed may take a share of one store, said with its cause.
 */
export function pilfer(state: State, seconds: number): State {
  if (seconds >= AWAY_REPORT_MIN_SECONDS) return { ...state, homeSince: state.time };
  if (state.time - state.homeSince < WATCH.home || state.guards.length) return state;
  const { day, hour } = clock(state);
  if (phaseAt(hour) !== 'night') return state;
  const night = nights(state);
  if (state.pilfers.some((p) => p.night === night)) return state;
  for (let t = 0; t < TOWNS.length; t++) {
    if (troubleOf(state, t) !== 'closed') continue;
    if (hash2(state.seed ^ ROLL_SALT, night, t) >= WATCH.chance) continue;
    const stores = RESOURCES.filter((r) => Math.floor(state.resources[r] * WATCH.share) >= 1);
    if (!stores.length) continue;
    const res = stores[Math.floor(hash2(state.seed ^ STORE_SALT, night, t) * stores.length)]!;
    const n = Math.floor(state.resources[res] * WATCH.share);
    const line = `At night people from ${townName(state, t)} took ${n} ${res}. They have not forgiven you: ${grievance(state, t)}.`;
    return {
      ...state,
      resources: { ...state.resources, [res]: state.resources[res] - n },
      pilfers: [...state.pilfers, { night, day, line }].slice(-WATCH.kept),
    };
  }
  return state;
}
