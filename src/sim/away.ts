import { AWAY_SECONDS, PLAY_GAP_SECONDS } from '../balance';
import { advance } from './economy';
import { live } from './night';
import type { State } from './state';

/**
 * The world `gap` real seconds after it last ran. Played on, it moves by them. Left alone it
 * stood still: nothing was made, eaten or lost, and no time passed (docs/PLANET.md section 5).
 * After a real absence the explorer is rested and the day of grace starts again.
 */
export function resume(world: State, gap: number): State {
  if (gap <= PLAY_GAP_SECONDS) return live(advance(world, Math.max(0, gap)), Math.max(0, gap));
  return gap >= AWAY_SECONDS ? live(world, gap) : world;
}
