import { DAY_SECONDS, DAYS_PER_SEASON, PHASE_ENDS, START_HOUR } from '../balance';

export type Phase = (typeof PHASE_ENDS)[number]['phase'];

/** Phase of the day for a game hour; any hour wraps into 0 to 24. */
export function phaseAt(hour: number): Phase {
  const h = ((hour % 24) + 24) % 24;
  return PHASE_ENDS.find((p) => h < p.until)?.phase ?? 'night';
}

/** Nights that have passed: a night counts once its dawn has come. */
export function nights(state: { time: number }): number {
  const hours = START_HOUR + (state.time / DAY_SECONDS) * 24;
  return Math.max(0, Math.floor((hours - PHASE_ENDS[0].until) / 24));
}

/** Day and hour of the world clock: a new world starts at 08:00 on day 1 (SPEC section 9). */
export function clock(state: { time: number }): { day: number; hour: number } {
  const hours = START_HOUR + (state.time / DAY_SECONDS) * 24;
  return { day: Math.floor(hours / 24) + 1, hour: hours % 24 };
}

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** Hours since midnight before day 1. */
const hoursOf = (time: number) => START_HOUR + (time / DAY_SECONDS) * 24;
const SEASON_HOURS = DAYS_PER_SEASON * 24;

/** The year, 0 for the first: four seasons from the first spring. */
export function year(state: { time: number }): number {
  return Math.floor(hoursOf(state.time) / SEASON_HOURS / 4);
}

/** The season: day 1 starts spring, and each season lasts DAYS_PER_SEASON days. */
export function season(state: { time: number }): Season {
  return SEASONS[Math.floor(hoursOf(state.time) / SEASON_HOURS) % 4]!;
}

/** Seconds until the next season starts, never zero. */
export function untilNextSeason(state: { time: number }): number {
  const hours = hoursOf(state.time);
  const next = (Math.floor(hours / SEASON_HOURS) + 1) * SEASON_HOURS;
  return ((next - hours) / 24) * DAY_SECONDS;
}

/** Real seconds until the next dawn, when another night has passed; a full day at dawn itself. */
export function untilNextDawn(state: { time: number }): number {
  const hours = START_HOUR + (state.time / DAY_SECONDS) * 24;
  const dawn = PHASE_ENDS[0].until;
  const next = (Math.floor((hours - dawn) / 24) + 1) * 24 + dawn;
  return ((next - hours) / 24) * DAY_SECONDS;
}
