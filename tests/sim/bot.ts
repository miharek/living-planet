import { DAY_SECONDS, GATHER } from '../../src/balance';
import { isSpent } from '../../src/sim/gather';
import { beside } from './player';
import { apply, cannotRaise, type Action } from '../../src/sim/actions';
import { BUILDINGS, canBuild, costOf, type BuildingId } from '../../src/sim/buildings';
import { advance, caps, helpers } from '../../src/sim/economy';
import { exploreCost } from '../../src/sim/explore';
import { findHere } from '../../src/sim/finds';
import { unlocked } from '../../src/sim/insights';
import { PROJECTS, studyable } from '../../src/sim/research';
import { cannotSend } from '../../src/sim/scouts';
import { newWorld, type Resource, type State } from '../../src/sim/state';
import { AROUND, frontier, key, revealed, terrain } from '../../src/sim/world';

/** Seconds of play between two moves. */
export const MOVE_SECONDS = 2;
/** The bot stops exploring after this many trips. */
const EXPLORE_LIMIT = 13;

/** What the bot builds, in order, once it can; it adds homes and storage as it goes. */
const PLAN: BuildingId[] = [
  'woodcutter',
  'dock',
  'quarry',
  'camp',
  'dock',
  'farm',
  'woodcutter',
  'farm',
  'farm',
  // Letters come with the eighth building, well before this point (docs/EVOLVE.md, E2).
  'school',
  'quarry',
  'camp',
  'sawmill',
  'stilt-house',
  'lantern',
  'stone-house',
  'sawmill',
  'smokehouse',
  'quarry',
  'granary',
  'quarry',
  'harbour',
  'school',
  // Bricks (docs/LOOP.md, cycle 1): a third dock finds the clay, a mason's yard the kilns.
  'dock',
  'kiln',
  'brick-house',
  'mason',
  'lighthouse',
  'long-hall',
  'tower',
];

/** Unsearched finds on explored land, worked out again only when land or finds change. */
let findCache = { key: '', finds: [] as [number, number][] };
function findsOf(state: State, tiles: [number, number][]) {
  const id = `${state.seed}:${state.reveals.length}:${state.found.length}`;
  if (findCache.key !== id)
    findCache = { key: id, finds: tiles.filter(([x, y]) => findHere(state, x, y)) };
  return findCache.finds;
}

function tilesOf(state: State) {
  const land = revealed(state);
  return {
    land,
    tiles: [...land].map((k) => k.split(',').map(Number) as [number, number]),
  };
}

/** The moves that would make progress now. An empty list means the player is stuck. */
export function usefulMoves(state: State, wants: BuildingId[]): Action[] {
  const { land, tiles } = tilesOf(state);
  const cap = caps(state);
  const moves: Action[] = [];
  const taken = new Set(state.buildings.map((b) => key(b.x, b.y)));
  for (const building of wants) {
    if (!unlocked(state, building)) continue;
    const plain = BUILDINGS[building].needsNearby ? 0 : 1;
    const special = (x: number, y: number) =>
      AROUND.filter(([dx, dy]) => terrain(state, x + dx, y + dy) !== 'grass').length * plain;
    // The bot builds only what the stores can pay for now, so no plan ever waits: its
    // timings measure the economy, as they did before plans (REWORK R2).
    const cost = costOf(state, building);
    if ((Object.keys(cost) as Resource[]).some((res) => state.resources[res] < cost[res]!))
      continue;
    const free = tiles
      .filter(([x, y]) => canBuild(state, building, x, y, land) === null)
      .sort((a, b) => special(...a) - special(...b) || Math.hypot(...a) - Math.hypot(...b))[0];
    if (free) moves.push({ type: 'build', building, x: free[0], y: free[1] });
  }
  // A simple player explores now and then, not everywhere.
  // One scout at a time, and only with the supplies in, as exploring was before scouts.
  const edge = (state.explored >= EXPLORE_LIMIT || state.trips.length ? [] : frontier(state, land))
    .filter(
      ([x, y]) => cannotSend(state, x, y) === null && state.resources.supplies >= exploreCost(x, y),
    )
    .sort(
      (a, b) => exploreCost(...a) - exploreCost(...b) || Math.hypot(...a) - Math.hypot(...b),
    )[0];
  if (edge) moves.push({ type: 'explore', x: edge[0], y: edge[1] });
  // Any find in reach is worth a tap.
  for (const [x, y] of findsOf(state, tiles)) moves.push({ type: 'search', x, y });
  // Once every landmark stands, raising one is where the late surplus goes.
  const landmarks = (Object.keys(BUILDINGS) as BuildingId[]).filter((id) => BUILDINGS[id].unique);
  if (landmarks.every((id) => state.buildings.some((b) => b.type === id)))
    for (const b of state.buildings)
      if (cannotRaise(state, b.x, b.y) === null) moves.push({ type: 'raise', x: b.x, y: b.y });
  for (const [x, y] of tiles) {
    const gives = GATHER[terrain(state, x, y) as keyof typeof GATHER] as
      Partial<Record<Resource, number>> | undefined;
    if (!gives || taken.has(key(x, y)) || isSpent(state, x, y)) continue;
    if (Object.keys(gives).some((res) => state.resources[res as Resource] < cap[res as Resource]))
      moves.push({ type: 'gather', x, y });
  }
  return moves;
}

/** What the bot wants to build next: a home when helpers run out, storage when full, the plan. */
function wants(state: State): BuildingId[] {
  const count = (id: BuildingId) => state.buildings.filter((b) => b.type === id).length;
  const next = PLAN.find(
    (id, i) => PLAN.slice(0, i + 1).filter((p) => p === id).length > count(id),
  );
  const list: BuildingId[] = [];
  const crew = helpers(state);
  if (next && BUILDINGS[next].workers > crew.total - crew.used)
    list.push(unlocked(state, 'stone-house') ? 'stone-house' : 'hut');
  // Each store fills on its own: food needs granaries, the rest storehouses.
  const cap = caps(state);
  const full = (res: Resource) => state.resources[res] >= cap[res] - 10;
  if (full('food') && unlocked(state, 'granary') && count('granary') < 3) list.push('granary');
  if (['wood', 'stone', 'supplies'].some((r) => full(r as Resource)) && count('storehouse') < 3)
    list.push('storehouse');
  if (next) list.push(next);
  return list;
}

/**
 * Plays a world for `minutes` of active play, one move every 2 seconds, and reports when each
 * insight came and whether the player was ever stuck.
 */
/**
 * Plays `minutes` on world `seed`; `watch`, if given, sees the world after every step and may
 * return a changed one, for measuring what-ifs such as a fixed age.
 */
export function play(seed: number, minutes: number, watch?: (state: State) => State | void) {
  let state = newWorld(seed);
  const found: Record<string, number> = {};
  let stuckAt: number | null = null;
  let idleSince: number | null = null;
  for (let step = 0; step * MOVE_SECONDS < minutes * 60; step++) {
    // A simple player studies the first study open, in the order the research tab lists them.
    const study = state.studying ? null : PROJECTS.find((p) => studyable(state, p.id) === null);
    if (study) state = { ...state, studying: study.id };
    const want = wants(state);
    const moves = usefulMoves(state, want);
    if (!moves.length) {
      // Nothing it wants is possible now. Waiting for production or for gathered tiles to
      // grow back is fine; stuck means no useful move at all for a whole game day. Looking
      // every 30 seconds of play is enough and keeps the bot fast.
      if (step % 15 === 0) {
        if (usefulMoves(state, Object.keys(BUILDINGS) as BuildingId[]).length) idleSince = null;
        else if ((idleSince ??= step * MOVE_SECONDS) <= step * MOVE_SECONDS - DAY_SECONDS)
          stuckAt ??= idleSince;
      }
      state = advance(state, MOVE_SECONDS);
      state = watch?.(state) ?? state;
      continue;
    }
    idleSince = null;
    const build = moves.find((m) => m.type === 'build' && want.includes(m.building));
    const explore = moves.find((m) => m.type === 'explore');
    const cost = want.length ? costOf(state, want[0]!) : {};
    const short = (Object.keys(cost) as Resource[]).find(
      (res) => state.resources[res] < (cost[res] ?? 0),
    );
    const gather =
      moves.find(
        (m) =>
          m.type === 'gather' &&
          short &&
          short in (GATHER[terrain(state, m.x, m.y) as keyof typeof GATHER] ?? {}),
      ) ?? moves.find((m) => m.type === 'gather');
    const raise = moves.find((m) => m.type === 'raise');
    // A find before a gather: cells now grow back within minutes, so a gather is nearly always
    // there, and finds left last were never searched.
    const search = moves.find((m) => m.type === 'search');
    const move = build ?? explore ?? raise ?? search ?? gather ?? moves[0]!;
    const result = apply(move.type === 'gather' ? beside(state, move.x, move.y) : state, move);
    if (result.ok) state = result.state;
    state = advance(state, MOVE_SECONDS);
    state = watch?.(state) ?? state;
    for (const id of state.insights) found[id] ??= (step + 1) * MOVE_SECONDS;
  }
  // Home again at the end, so the town is in view of a test that opens this world.
  return { state: { ...state, me: { x: 0, y: 0, facing: 0 } }, found, stuckAt };
}
