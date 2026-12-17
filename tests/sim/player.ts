import { GATHER } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { BUILDINGS, canBuild, type BuildingId } from '../../src/sim/buildings';
import { advance } from '../../src/sim/economy';
import { needOf } from '../../src/sim/plans';
import { newWorld, type Resource, type State } from '../../src/sim/state';
import { AROUND, disc, key, revealed, terrain } from '../../src/sim/world';

/**
 * The explorer stepped onto (x, y) to gather it: the scripted players measure the economy, not
 * the walking (step 1, gather by hand).
 */
export const beside = (state: State, x: number, y: number): State => ({
  ...state,
  me: { ...state.me, x, y },
});

/** The longest the player waits for one wish before it gives up on it: one game day. */
const WAIT_LIMIT = 480;

/**
 * A simple scripted player on explored land only. It plans each wish on its list, then taps
 * tiles to gather what the plan still needs, waiting when every tile is spent,
 * until the plan stands. It skips a wish no tile can take, and cancels one it has waited a
 * whole day for. Tiles in `keep` stay empty.
 */
export function grow(seed: number, wishes: BuildingId[], keep: string[] = []) {
  let state: State = newWorld(seed);
  const moves: Action[] = [];
  const land = revealed(state);
  const tiles = disc(0, 0, 40).filter(([x, y]) => land.has(key(x, y)) && !keep.includes(key(x, y)));
  const move = (action: Action) => {
    const result = apply(state, action);
    if (!result.ok) throw new Error(`${action.type}: ${result.reason}`);
    state = result.state;
    moves.push(action);
  };
  // A tile that gives `res` and is not spent.
  const source = (res: Resource) =>
    tiles.find(
      ([x, y]) =>
        (GATHER as Record<string, object>)[terrain(state, x, y)] &&
        res in GATHER[terrain(state, x, y) as keyof typeof GATHER] &&
        apply(beside(state, x, y), { type: 'gather', x, y }).ok,
    );

  const special = (x: number, y: number) =>
    AROUND.filter(([dx, dy]) =>
      ['forest', 'water', 'rock'].includes(terrain(state, x + dx, y + dy)),
    ).length;
  let waitedFrom: number;
  for (const building of wishes) {
    waitedFrom = state.time;
    const plain = BUILDINGS[building].needsNearby ? 0 : 1;
    // Keep tiles beside forest, water and rock for the buildings that need them.
    const free = tiles
      .filter(([x, y]) => canBuild(state, building, x, y, land) === null)
      .sort((a, b) => special(...a) * plain - special(...b) * plain)[0];
    if (!free) continue;
    move({ type: 'build', building, x: free[0], y: free[1] });
    while (state.plans.length) {
      const short = Object.keys(needOf(state, 0))[0] as Resource;
      const at = source(short);
      // Every tile is spent: wait for buildings to make it, at most a day.
      if (!at) {
        if (state.time - waitedFrom > WAIT_LIMIT) {
          move({ type: 'cancel', x: free[0], y: free[1] });
          break;
        }
        state = advance(state, 30);
        continue;
      }
      waitedFrom = state.time;
      state = beside(state, at[0], at[1]);
      move({ type: 'gather', x: at[0], y: at[1] });
    }
  }
  // Home again at the end, so the town is in view of a test that opens this world.
  return { state: { ...state, me: { x: 0, y: 0, facing: 0 } }, moves };
}
