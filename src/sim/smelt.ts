import { BENCH_NEAR, SMELT } from '../balance';
import { onHand, pay, takeIn, takesIn } from './bag';
import { nearX } from './planet';
import type { Resource, State } from './state';

/**
 * Smelting by hand (docs/DECISIONS.md, run 5): beside a furnace, linked to the stores or not, the
 * explorer pumps the bellows and holds the heat. The game asks for the skill (ui/Furnace.tsx);
 * here a melt that came off turns ore and wood into metal.
 */
export const byFurnace = (state: State) =>
  state.buildings.some(
    (b) =>
      b.type === 'furnace' &&
      !b.depth &&
      !state.me.depth &&
      Math.hypot(nearX(b.x - state.me.x), b.y - state.me.y) <= BENCH_NEAR,
  );

/** Null if a melt can be made now, otherwise the one reason not. */
export function cannotSmelt(state: State): string | null {
  if (!byFurnace(state)) return 'There is no furnace close by';
  const short = (Object.entries(SMELT.uses) as [Resource, number][]).find(
    ([res, n]) => onHand(state, res) < n,
  );
  if (short) return `${Math.ceil(short[1] - onHand(state, short[0]))} more ${short[0]} for a melt`;
  return (Object.keys(SMELT.makes) as Resource[]).every((res) => takesIn(state, res))
    ? null
    : 'Your hands are full';
}

export const smelt = (state: State): State => takeIn(pay(state, SMELT.uses), SMELT.makes).state;

/** The heat `dt` seconds on, 0 cold to 1 white hot, and how much of the melt is done, 0 to 1. */
export function melt(
  heat: number,
  done: number,
  dt: number,
): { heat: number; done: number; right: boolean } {
  const [low, high] = SMELT.gold;
  const right = heat >= low && heat <= high;
  return {
    heat: Math.max(0, heat - SMELT.cools * dt),
    done: right ? Math.min(1, done + dt / SMELT.seconds) : done,
    right,
  };
}
