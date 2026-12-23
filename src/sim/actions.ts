import {
  CAVES,
  CLEAR,
  VIEW,
  NIGHT,
  PEOPLE,
  PLANET,
  ROADS,
  TOWNS,
  UPGRADE,
  VEHICLES,
  WALK,
  WISH,
  type VehicleId,
} from '../balance';
import { covered, rooms, walls } from './rooms';
import { moved, placeOf, rehome } from './people';
import { BARRIER, chunksAround, nearX, stride } from './planet';
import {
  article,
  BUILDINGS,
  builtAt,
  canBuild,
  costOf,
  GROWN,
  level,
  nameOf,
  raiseCost,
  widen,
  type BuildingId,
} from './buildings';
import { deliver, planAt } from './plans';
import { addCapped, caps } from './economy';
import { callOff, cannotSend, scout, send, tripTo } from './scouts';
import { findAt, findGifts, findHere, placeAt } from './finds';
import { settle } from './progress';
import { cannotGather, gather, gatherable, kindAt } from './gather';
import { RESOURCES, type Resource, type State } from './state';
import {
  AROUND,
  disc,
  key,
  revealed,
  natural,
  shallowAt,
  terrain,
  type Reveal,
  type Terrain,
} from './world';
import { clock } from './time';
import { cannotStrike, collect, cutAt, strike } from './cut';
import { cannotDrop, crossed, dropStones } from './cross';
import { cannotStow, carry, stow } from './bag';
import { cannotSmelt, smelt } from './smelt';
import { studyable } from './research';
import { cannotCraft, craft, takeLoot, type Loot, type RecipeId } from './recipes';
import {
  amend,
  cannotAmend,
  cannotLearn,
  cannotTrade,
  intoTown,
  learn,
  meet,
  trade,
  wrongAt,
} from './neighbour';
import { cannotEat, eat, worn } from './night';
import { improve, workAt } from './works';
import { along, cannotInvite, fulfil, invite, moveCallings } from './wishes';
import { cannotHaul, haul, onRoad } from './roads';
import { landfallHere } from './sea';
import { cannotGuard, guard } from './watch';
import {
  below,
  besideOpen,
  cannotDig,
  caveMouthAt,
  cannotGoIn,
  cannotGoOut,
  depthOf,
  cannotGoDown,
  cannotGoUp,
  goDown,
  goUp,
  dig,
  goIn,
  goOut,
  openBelow,
  seeBelow,
  workingAt,
} from './caves';

export { raiseCost };

/** A player move. Every change the player makes to the world is one of these. */
export type Action =
  | { type: 'build'; building: BuildingId; x: number; y: number }
  | { type: 'remove'; x: number; y: number }
  | { type: 'gather'; x: number; y: number }
  /** One blow at the tree, rock or vein on (x, y) (cut.ts). */
  | { type: 'strike'; x: number; y: number }
  /** Drops stones into the shallow water on (x, y), to step on (cross.ts). */
  | { type: 'drop'; x: number; y: number }
  | { type: 'explore'; x: number; y: number }
  | { type: 'search'; x: number; y: number }
  | { type: 'clear'; x: number; y: number }
  | { type: 'rest'; x: number; y: number }
  | { type: 'raise'; x: number; y: number }
  | { type: 'first'; x: number; y: number }
  | { type: 'cancel'; x: number; y: number }
  /** Chooses what the schools' knowledge goes to (docs/EVOLVE.md, E2). */
  | { type: 'study'; project: string }
  /** Makes a recipe; a building is set down at (x, y) (step 2, crafting). */
  | { type: 'craft'; recipe: RecipeId; x?: number; y?: number }
  /** Eats a meal from the town's food, anywhere (step 3, the night). */
  | { type: 'eat' }
  /** Gets on the vehicle in reach, or off the one ridden, leaving it there (P3a). */
  | { type: 'ride' }
  /** Loads the van at the stores, or unloads it at a far plan (P3b). */
  | { type: 'haul' }
  /** Swaps stores for a part or recipe a neighbouring town offers: town 0 unless named (P3c). */
  | { type: 'trade'; loot: Loot; town?: number }
  /** A neighbouring town teaches its recipe: town 0 unless named (P3c). */
  | { type: 'learn'; town?: number }
  /** Gives a wronged town the gift it asks, to mend things: town 0 unless named (run 2). */
  | { type: 'amends'; town?: number }
  /** Posts a guard on the watchtower on (x, y), or calls them down (run 2, cycle 4). */
  | { type: 'guard'; x: number; y: number }
  /** Asks the person living at "x,y,k" to walk along, or sends whoever does home (wishes). */
  | { type: 'invite'; at: string }
  | { type: 'part' }
  /** Puts one thing, or all of them, down at camp, or takes up a stack from it (bag.ts). */
  | { type: 'stow'; res?: Resource }
  | { type: 'carry'; res: Resource }
  /** Pours a melt of metal at the furnace close by (smelt.ts). */
  | { type: 'smelt' }
  /** Goes down into the cave at a mouth in reach, or up out of it (run 3, caves). */
  | { type: 'go-in' }
  | { type: 'go-out' }
  /** Goes down the way to depth 2 with the safety lamp, or up it again (run 3, cycle 4). */
  | { type: 'go-down' }
  | { type: 'go-up' }
  /** Digs the solid cave cell (x, y) open, beside open ground, with a pickaxe (run 3). */
  | { type: 'dig'; x: number; y: number }
  /** Walks the character toward (dx, dy), a length of at most 1, for `seconds`. */
  | { type: 'walk'; dx: number; dy: number; seconds: number };

export type Result = { ok: true; state: State } | { ok: false; reason: string };

const fail = (reason: string): Result => ({ ok: false, reason });

/**
 * Applies a player move, returning the new state or one clear reason it cannot be done.
 * Whatever the move brings in goes on to waiting plans at once.
 */
export function apply(state: State, action: Action): Result {
  // Walking brings nothing in: it skips the plans and scouts, as it comes many times a second.
  if (action.type === 'walk') {
    const walked = walk(state, action.dx, action.dy, action.seconds);
    return walked.ok ? { ok: true, state: fulfil(collect(walked.state)) } : walked;
  }
  const result = move(state, action);
  return result.ok ? { ok: true, state: settle(deliver(improve(scout(result.state)))) } : result;
}

/** Moves that need the explorer on the surface: what they reach for lies up there. */
const ABOVE: readonly Action['type'][] = ['gather', 'search', 'clear', 'ride', 'haul'];

function move(state: State, action: Action): Result {
  // Below, a seam is mined and an old working searched as up above (run 3, cycle 2).
  if (depthOf(state) > 0 && action.type === 'search') return searchBelow(state, action.x, action.y);
  if (
    depthOf(state) > 0 &&
    action.type === 'gather' &&
    gatherable(kindAt(state, action.x, action.y))
  ) {
    const why = cannotGather(state, action.x, action.y);
    return why ? fail(why) : { ok: true, state: gather(state, action.x, action.y) };
  }
  // A craft that sets something down below is refused by its placement: only a mine stands
  // there (run 3, cycle 3).
  const above = ABOVE.includes(action.type);
  if (above && depthOf(state) > 0) return fail('Go out first');
  switch (action.type) {
    case 'build':
      return build(state, action.building, action.x, action.y);
    case 'remove':
      return remove(state, action.x, action.y);
    case 'gather': {
      const why = cannotGather(state, action.x, action.y);
      if (why) return fail(why);
      const { x, y } = action;
      return { ok: true, state: wrongAt(gather(state, x, y), x, y, kindAt(state, x, y)) };
    }
    case 'strike': {
      const { x, y } = action;
      const why = cannotStrike(state, x, y);
      if (why) return fail(why);
      const after = strike(state, x, y);
      // The first piece down is the wrong done in a town's ground, not each one.
      const first = !cutAt(state, x, y).down && cutAt(after, x, y).down === 1;
      return { ok: true, state: first ? wrongAt(after, x, y, kindAt(state, x, y)) : after };
    }
    case 'drop': {
      const why = cannotDrop(state, action.x, action.y);
      return why ? fail(why) : { ok: true, state: dropStones(state, action.x, action.y) };
    }
    case 'search':
      return search(state, action.x, action.y);
    case 'clear':
      return clear(state, action.x, action.y);
    case 'rest':
      return rest(state, action.x, action.y);
    case 'raise':
      return raise(state, action.x, action.y);
    case 'first':
      return first(state, action.x, action.y);
    case 'cancel':
      return cancel(state, action.x, action.y);
    case 'study': {
      const why = studyable(state, action.project);
      return why ? fail(why) : { ok: true, state: { ...state, studying: action.project } };
    }
    case 'craft': {
      const why = cannotCraft(state, action.recipe, action.x, action.y);
      return why ? fail(why) : { ok: true, state: craft(state, action.recipe, action.x, action.y) };
    }
    case 'eat': {
      const why = cannotEat(state);
      return why ? fail(why) : { ok: true, state: eat(state) };
    }
    case 'ride': {
      const why = cannotRide(state);
      return why ? fail(why) : { ok: true, state: ride(state) };
    }
    case 'haul': {
      const why = cannotHaul(state);
      return why ? fail(why) : { ok: true, state: haul(state) };
    }
    case 'trade': {
      const t = town(action.town);
      const why = t === null ? 'There is no such town' : cannotTrade(state, action.loot, t);
      return why ? fail(why) : { ok: true, state: trade(state, action.loot, t!) };
    }
    case 'learn': {
      const t = town(action.town);
      const why = t === null ? 'There is no such town' : cannotLearn(state, t);
      return why ? fail(why) : { ok: true, state: learn(state, t!) };
    }
    case 'amends': {
      const t = town(action.town);
      const why = t === null ? 'There is no such town' : cannotAmend(state, t);
      return why ? fail(why) : { ok: true, state: amend(state, t!) };
    }
    case 'guard': {
      const why = cannotGuard(state, action.x, action.y);
      return why ? fail(why) : { ok: true, state: guard(state, action.x, action.y) };
    }
    case 'invite': {
      const why = cannotInvite(state, action.at);
      return why ? fail(why) : { ok: true, state: invite(state, action.at) };
    }
    case 'stow': {
      const why = cannotStow(state, action.res);
      return why ? fail(why) : { ok: true, state: stow(state, action.res) };
    }
    case 'carry': {
      const why = cannotStow(state, action.res, true);
      return why ? fail(why) : { ok: true, state: carry(state, action.res) };
    }
    case 'smelt': {
      const why = cannotSmelt(state);
      return why ? fail(why) : { ok: true, state: smelt(state) };
    }
    case 'part':
      return state.companion
        ? { ok: true, state: { ...state, companion: null } }
        : fail('Nobody is with you');
    case 'go-in': {
      const why = cannotGoIn(state);
      return why ? fail(why) : { ok: true, state: goIn(state) };
    }
    case 'go-out': {
      const why = cannotGoOut(state);
      return why ? fail(why) : { ok: true, state: goOut(state) };
    }
    case 'go-down': {
      const why = cannotGoDown(state);
      return why ? fail(why) : { ok: true, state: goDown(state) };
    }
    case 'go-up': {
      const why = cannotGoUp(state);
      return why ? fail(why) : { ok: true, state: goUp(state) };
    }
    case 'dig': {
      const why = cannotDig(state, action.x, action.y);
      return why ? fail(why) : { ok: true, state: dig(state, action.x, action.y) };
    }
    case 'walk':
      return walk(state, action.dx, action.dy, action.seconds);
    case 'explore': {
      const reason = cannotSend(state, action.x, action.y);
      return reason ? fail(reason) : { ok: true, state: send(state, action.x, action.y) };
    }
  }
}

/** Places a plan; with the stock in the stores it becomes the building at once (REWORK R2). */
function build(state: State, type: BuildingId, x: number, y: number): Result {
  const reason = canBuild(state, type, x, y);
  if (reason) return fail(reason);
  return { ok: true, state: { ...state, plans: [...state.plans, { type, x, y, delivered: {} }] } };
}

/**
 * Moves a plan to the front, so stock goes to it before any other; a helper's own work the
 * same, among the works, which raises their standing (run 2, cycle 3).
 */
function first(state: State, x: number, y: number): Result {
  const i = planAt(state, x, y);
  const w = workAt(state, x, y);
  if (i < 0 && w >= 0) {
    const works = [state.works[w]!, ...state.works.filter((_, j) => j !== w)];
    const P = PEOPLE.standing;
    return {
      ok: true,
      state: moved({ ...state, works }, x, y, 'You put their work first.', P.first),
    };
  }
  if (i < 0) return fail('Nothing is planned here');
  const plans = [state.plans[i]!, ...state.plans.filter((_, j) => j !== i)];
  return { ok: true, state: { ...state, plans } };
}

/** Drops a plan and gives back everything delivered to it, even past the cap. */
function cancel(state: State, x: number, y: number): Result {
  const i = planAt(state, x, y);
  // A trip that has not set out is called off the same way; one under way goes on.
  const trip = state.trips[tripTo(state, x, y)];
  if (i < 0 && trip) {
    if (trip.left !== undefined) return fail('The scout is already on the way');
    return { ok: true, state: callOff(state, x, y) };
  }
  // A helper's work is called off the same way, and they leave that building as it is.
  const w = workAt(state, x, y);
  if (i < 0 && w >= 0) {
    const cause = `You stopped the work on their ${placeOf(state, x, y)}.`;
    return { ok: true, state: moved(leaveAsIs(state, w), x, y, cause, -PEOPLE.standing.cancel) };
  }
  if (i < 0) return fail('Nothing is planned here');
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(state.plans[i]!.delivered) as [Resource, number][])
    resources[res] += n;
  return { ok: true, state: { ...state, resources, plans: state.plans.filter((_, j) => j !== i) } };
}

/** Drops work `w`, giving back what it held, and marks its building to be left as it is. */
function leaveAsIs(state: State, w: number): State {
  const work = state.works[w]!;
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(work.delivered) as [Resource, number][])
    resources[res] += n;
  const buildings = state.buildings.map((b) =>
    b.x === work.x && b.y === work.y ? { ...b, asIs: true as const } : b,
  );
  return { ...state, resources, buildings, works: state.works.filter((_, j) => j !== w) };
}

/**
 * Removes a building and refunds half of what the last of its kind cost, rounded down, even
 * past the cap.
 */
function remove(state: State, x: number, y: number): Result {
  const index = builtAt(state, x, y);
  if (index < 0) return fail('Nothing is built here');
  const resources = { ...state.resources };
  const type = state.buildings[index]!.type;
  const cost = costOf(state, type, state.buildings.filter((b) => b.type === type).length - 1);
  for (const [res, n] of Object.entries(cost)) resources[res as Resource] += Math.floor(n / 2);
  const buildings = state.buildings.filter((_, i) => i !== index);
  // A tower pulled down calls its guard down (run 2, cycle 4).
  const guards = state.guards.filter((g) => g !== key(x, y));
  // Its people take it hard, and move into the next free home (run 2, cycle 3).
  const cause = `You pulled down their ${placeOf(state, x, y)}.`;
  const after = moved(
    { ...state, resources, buildings, guards },
    x,
    y,
    cause,
    -PEOPLE.standing.remove,
  );
  return {
    ok: true,
    state: BUILDINGS[type].homes ? moveCallings(rehome(after, x, y), x, y) : after,
  };
}

/** Rests a building, freeing its helpers, or sends it back to work (SPEC section 12). */
function rest(state: State, x: number, y: number): Result {
  const index = builtAt(state, x, y);
  if (index < 0) return fail('Nothing is built here');
  const { resting, ...b } = state.buildings[index]!;
  if (!BUILDINGS[b.type].workers) return fail('Nobody works here');
  const buildings = state.buildings.map((old, i) =>
    i === index ? (resting ? b : { ...b, resting: true as const }) : old,
  );
  return { ok: true, state: { ...state, buildings } };
}

/** Null if the building on (x, y) can be raised now, otherwise the one reason it cannot. */
export function cannotRaise(state: State, x: number, y: number): string | null {
  const b = state.buildings[builtAt(state, x, y)];
  if (!b) return 'Nothing is built here';
  if (!BUILDINGS[b.type].unique) {
    if (!GROWN[b.type]) return `${article(nameOf(b))} stays as it is`;
    if (level(b) >= UPGRADE.most) return `${article(nameOf(b))} is as grown as it gets`;
  }
  const price = raiseCost(b);
  const cap = caps(state);
  const short = RESOURCES.filter((res) => state.resources[res] < (price[res] ?? 0));
  // A price the stores can never hold comes first: waiting won't fix it.
  const big = short.find((res) => price[res]! > cap[res]);
  if (big) return `Needs room for ${price[big]} ${big}`;
  return short.length ? `Waiting for ${short[0]}` : null;
}

/** Raises a landmark one level, for its price (Review 14: a use for the late surplus). */
function raise(state: State, x: number, y: number): Result {
  const reason = cannotRaise(state, x, y);
  if (reason) return fail(reason);
  const index = builtAt(state, x, y);
  const b = state.buildings[index]!;
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(raiseCost(b)) as [Resource, number][]) resources[res] -= n;
  const buildings = state.buildings.map((old, i) =>
    i === index ? { ...b, level: level(b) + 1 } : old,
  );
  const into = article(nameOf(buildings[index]!)).toLowerCase();
  const cause = `You raised their ${placeOf(state, x, y)} to ${into}.`;
  const raised = widen({ ...state, resources, buildings }, index);
  return { ok: true, state: moved(raised, x, y, cause, PEOPLE.standing.raise) };
}

/** Searches a find once, for what it holds (SPEC section 14a). */
function search(state: State, x: number, y: number): Result {
  const reason = cannotSearch(state, x, y);
  if (reason) return fail(reason);
  const after = takeLoot(addCapped(state, findGifts(findAt(state, x, y)!, x, y)), x, y);
  return {
    ok: true,
    state: wrongAt({ ...after, found: [...state.found, key(x, y)] }, x, y, 'search'),
  };
}

/** Null if the old working on (x, y) below can be searched now, or the one reason not. */
export function cannotSearchBelow(state: State, x: number, y: number): string | null {
  const depth = depthOf(state);
  if (!workingAt(state, depth, x, y)) return 'Nothing to find here';
  if (state.found.includes(below(depth, x, y))) return 'Already searched';
  if (!besideOpen(state, depth, x, y)) return 'Dig through to it first';
  return Math.hypot(x - state.me.x, y - state.me.y) > VIEW.reach ? 'Too far to reach' : null;
}

/** Searches an old working once: a little stone and ore, and the part it holds (run 3). */
function searchBelow(state: State, x: number, y: number): Result {
  const reason = cannotSearchBelow(state, x, y);
  if (reason) return fail(reason);
  const after = takeLoot(addCapped(state, CAVES.workingGives), x, y);
  return { ok: true, state: { ...after, found: [...state.found, below(depthOf(state), x, y)] } };
}

/** Null if (x, y) can be searched now, otherwise the one reason it cannot. */
export function cannotSearch(state: State, x: number, y: number): string | null {
  if (!revealed(state).has(key(x, y))) return 'Explore this land first';
  const find = findAt(state, x, y);
  if (!find) return 'Nothing to find here';
  if (state.found.includes(key(x, y))) return 'Already searched';
  // A wreck or a reef lies out on the water: only a boat reaches it (run 1, the seas).
  if (natural(state, x, y) === 'water') {
    const boat = state.riding && VEHICLES[state.riding].on ? VEHICLES[state.riding] : null;
    if (!boat) return 'Row out to it in a boat';
    if (Math.hypot(x - state.me.x, y - state.me.y) > boat.reach) return 'Row closer to it';
  }
  // Never blocked by a full store: what does not fit is left behind, and the sheet says so first.
  return null;
}

/** What a find on (x, y) gives that a full store would leave behind, so the sheet can warn. */
export function leftBehind(state: State, x: number, y: number): Resource[] {
  const find = findAt(state, x, y);
  if (!find) return [];
  return (Object.keys(findGifts(find, x, y)) as Resource[]).filter(
    (res) => state.resources[res] >= caps(state)[res],
  );
}

/** Turns a forest or rock tile into grass, for its cost, giving what it held (SPEC 11a). */
function clear(state: State, x: number, y: number): Result {
  const reason = cannotClear(state, x, y);
  if (reason) return fail(reason);
  const { cost, gives } = CLEAR[terrain(state, x, y) as keyof typeof CLEAR];
  const paid = { ...state.resources };
  for (const [res, n] of Object.entries(cost) as [Resource, number][]) paid[res] -= n;
  const after = addCapped({ ...state, resources: paid }, gives);
  return {
    ok: true,
    state: wrongAt({ ...after, cleared: [...state.cleared, key(x, y)] }, x, y, 'clear'),
  };
}

/** Null if (x, y) can be cleared now, otherwise the one reason it cannot. */
export function cannotClear(state: State, x: number, y: number): string | null {
  const land = revealed(state);
  if (!land.has(key(x, y))) return 'Explore this land first';
  const kind = terrain(state, x, y);
  if (kind !== 'forest' && kind !== 'rock') return 'Only forest and rock can be cleared';
  if (findHere(state, x, y)) return 'Search here first';
  // A cave mouth stays open: clearing would bury it (end-of-run fix, run 3).
  if (caveMouthAt(state, x, y)) return 'A cave opens here';
  // A drill or a belt may stand on rock: what stands there keeps it.
  if (covered(state.seed, state.buildings, x, y)) return 'Something is built here';
  if (planAt(state, x, y) >= 0) return 'Something is planned here';
  // A building, or a plan, keeps the last tile of the kind it was placed beside.
  const needy = [...state.buildings, ...state.plans].find((b) => {
    if (BUILDINGS[b.type].needsNearby !== kind) return false;
    if (Math.max(Math.abs(b.x - x), Math.abs(b.y - y)) !== 1) return false;
    return !AROUND.some(([dx, dy]) => {
      const [nx, ny] = [b.x + dx, b.y + dy];
      return (nx !== x || ny !== y) && land.has(key(nx, ny)) && terrain(state, nx, ny) === kind;
    });
  });
  if (needy) return `The ${BUILDINGS[needy.type].name.toLowerCase()} next to it needs this ${kind}`;
  const short = (Object.entries(CLEAR[kind].cost) as [Resource, number][]).find(
    ([res, n]) => state.resources[res] < n,
  );
  return short ? `Waiting for ${short[0]}` : null;
}

/** The vehicle within reach of the explorer to get on, the nearest first, or null. */
export function vehicleNear(state: State): VehicleId | null {
  const near = (Object.keys(state.vehicles) as VehicleId[])
    .map((id) => {
      const v = state.vehicles[id]!;
      return { id, d: Math.hypot(nearX(v.x - state.me.x), v.y - state.me.y) };
    })
    .filter(({ id, d }) => d <= VEHICLES[id].reach)
    .sort((a, b) => a.d - b.d);
  return near[0]?.id ?? null;
}

/** Null if the explorer can get on or off now, otherwise the one reason they cannot. */
export function cannotRide(state: State): string | null {
  if (state.riding)
    return VEHICLES[state.riding].on && !shoreNear(state) ? 'Row to the shore to get off' : null;
  if (!Object.keys(state.vehicles).length) return 'Nothing to ride yet';
  return vehicleNear(state) ? null : 'Nothing to ride close by';
}

/** The land cell within reach of a boat's rider nearest to them, or null (run 1, the seas). */
function shoreNear(state: State): { x: number; y: number } | null {
  const { x, y } = state.me;
  const reach = VEHICLES[state.riding ?? 'boat'].reach;
  const d = ([cx, cy]: [number, number]) => Math.hypot(cx - x, cy - y);
  const [cell] = disc(Math.round(x), Math.round(y), Math.ceil(reach))
    .filter((c) => d(c) <= reach && !BARRIER.includes(terrain(state, c[0], c[1])))
    .sort((a, b) => d(a) - d(b));
  return cell ? { x: cell[0], y: cell[1] } : null;
}

/**
 * Gets off, leaving the vehicle where the explorer stands, or on the one in reach. A boat is
 * left afloat and its rider steps onto the shore; boarding one, they step into it.
 */
function ride(state: State): State {
  const { x, y } = state.me;
  if (state.riding) {
    const vehicles = { ...state.vehicles, [state.riding]: { x, y } };
    if (!VEHICLES[state.riding].on) return { ...state, riding: null, vehicles };
    const me = { ...state.me, ...shoreNear(state)! };
    return { ...state, riding: null, vehicles, me, landfalls: landfall({ ...state, me }) };
  }
  const id = vehicleNear(state)!;
  const me = VEHICLES[id].on ? { ...state.me, ...state.vehicles[id]! } : state.me;
  return { ...state, riding: id, me };
}

/** The landfalls, with one more if the explorer now stands on a land across the sea. */
function landfall(state: State): State['landfalls'] {
  if (landfallHere(state) === null) return state.landfalls;
  const at = { x: Math.round(state.me.x), y: Math.round(state.me.y), day: clock(state).day };
  return [...state.landfalls, at];
}

/** A walker's steps are this long at most, so they cannot step over a cell of water. */
const STEP = 0.25;

/**
 * Moves the character (docs/PLANET.md section 5). Water and ice stop them; along a shore they
 * slide. East and west wrap around the planet; the place is kept within half a world of home.
 */
function walk(state: State, dx: number, dy: number, seconds: number): Result {
  if (![dx, dy, seconds].every(Number.isFinite)) return fail('That is not a way to walk.');
  const len = Math.hypot(dx, dy);
  if (len === 0) return { ok: true, state };
  const [ux, uy] = len > 1 ? [dx / len, dy / len] : [dx, dy];
  if (depthOf(state) > 0) return { ok: true, state: walkBelow(state, ux, uy, len, seconds) };
  // On a vehicle they go faster, and more land stops them (P3a).
  const vehicle = state.riding ? VEHICLES[state.riding] : null;
  const barred: readonly Terrain[] = vehicle ? [...BARRIER, ...vehicle.barred] : BARRIER;
  // A road makes any vehicle faster (P3b).
  const paved = vehicle && onRoad(state, state.me.x, state.me.y) ? ROADS.pace : 1;
  const far = stride(seconds) * (vehicle?.pace ?? 1) * paved;
  // Walls stop them too, but for the doors (step 5, rooms).
  const near = rooms(state.seed, state.buildings).filter(
    (r) => r && Math.hypot(r.x - state.me.x, r.y - state.me.y) < far + 2,
  );
  let { x, y } = state.me;
  // A boat floats only on the shallows, a ship on any water; land either touches sets its
  // rider ashore (run 1, the seas).
  const afloat = vehicle?.on ?? null;
  const floats = (cx: number, cy: number) =>
    afloat === 'shallow' ? shallowAt(state, cx, cy) : natural(state, cx, cy) === 'water';
  const free = (nx: number, ny: number) =>
    !walls(near, x, y, nx, ny) && !intoTown(state, x, y, nx, ny);
  const open = (nx: number, ny: number) =>
    (afloat
      ? floats(Math.round(nx), Math.round(ny))
      : !barred.includes(terrain(state, Math.round(nx), Math.round(ny))) ||
        // A trunk or stones carry a walker, not wheels.
        (!vehicle && crossed(state, Math.round(nx), Math.round(ny)))) && free(nx, ny);
  const landing = (nx: number, ny: number) =>
    afloat && !BARRIER.includes(terrain(state, Math.round(nx), Math.round(ny))) && free(nx, ny);
  let moored: { x: number; y: number } | null = null;
  let left = far * Math.min(len, 1) * (worn(state) ? NIGHT.wornPace : 1);
  while (left > 1e-9) {
    const d = Math.min(STEP, left) / Math.min(len, 1);
    left -= Math.min(STEP, left);
    if (open(x + ux * d, y + uy * d)) [x, y] = [x + ux * d, y + uy * d];
    else if (landing(x + ux * d, y + uy * d)) {
      moored = { x: nearX(x), y };
      [x, y] = [Math.round(x + ux * d), Math.round(y + uy * d)];
      break;
    } else if (ux && open(x + ux * d, y)) x += ux * d;
    else if (uy && open(x, y + uy * d)) y += uy * d;
    else break;
  }
  const place = { x: nearX(x), y };
  const seen = chunksAround(
    state.origin.x + Math.round(place.x),
    state.origin.y + Math.round(place.y),
    PLANET.sight,
  ).filter((c) => !state.mapped.includes(c));
  const me = { ...place, facing: Math.atan2(ux, uy) };
  return {
    ok: true,
    state: {
      ...state,
      ...seeOnFoot(state, place.x, place.y),
      // Stepping ashore on a land across the sea for the first time is a landfall (run 1).
      landfalls: moored ? landfall({ ...state, me }) : state.landfalls,
      me,
      // The first time they come to a neighbouring town, it is met (P3c).
      ...meet({ ...state, me }),
      vehicles: state.riding
        ? { ...state.vehicles, [state.riding]: moored ?? place }
        : state.vehicles,
      riding: moored ? null : state.riding,
      mapped: seen.length ? [...state.mapped, ...seen] : state.mapped,
    },
  };
}

/** Walks in a cave (run 3, caves): only open floor carries them; nothing above is seen. */
function walkBelow(state: State, ux: number, uy: number, len: number, seconds: number): State {
  const depth = depthOf(state);
  const open = (nx: number, ny: number) => openBelow(state, depth, Math.round(nx), Math.round(ny));
  let { x, y } = state.me;
  let left = stride(seconds) * Math.min(len, 1) * (worn(state) ? NIGHT.wornPace : 1);
  while (left > 1e-9) {
    const d = Math.min(STEP, left) / Math.min(len, 1);
    left -= Math.min(STEP, left);
    if (open(x + ux * d, y + uy * d)) [x, y] = [x + ux * d, y + uy * d];
    else if (ux && open(x + ux * d, y)) x += ux * d;
    else if (uy && open(x, y + uy * d)) y += uy * d;
    else break;
  }
  const after = { ...state, me: { ...state.me, x, y, facing: Math.atan2(ux, uy) } };
  // A cave's sight, come near, goes into the journal once (run 3, cycle 2).
  return { ...after, journal: seeBelow(after) };
}

/**
 * Land the explorer walks to becomes explored, as a scout's does (P1b): where no reveal reaches
 * `WALK.revealGap` cells past them, a reveal of `WALK.sees` cells, and the places it shows
 * first go into the journal as found by you.
 */
function seeOnFoot(state: State, x: number, y: number): Pick<State, 'reveals' | 'journal'> {
  const [cx, cy] = [Math.round(x), Math.round(y)];
  // A pathfinder along sees farther.
  const sees = along(state, 'far') ? WISH.sees : WALK.sees;
  const far = ([rx, ry]: Reveal) => Math.hypot(nearX(rx - cx), ry - cy);
  if (state.reveals.some((r) => far(r) + WALK.revealGap <= r[2])) return state;
  const near = state.reveals.filter((r) => far(r) <= r[2] + sees + 1);
  const seen = (tx: number, ty: number) =>
    near.some(([rx, ry, r]) => nearX(tx - rx) ** 2 + (ty - ry) ** 2 <= r * r + r);
  const day = clock(state).day;
  const places = disc(cx, cy, sees)
    .filter(([tx, ty]) => !seen(tx, ty) && placeAt(state, tx, ty))
    .map(([tx, ty]) => ({ x: tx, y: ty, day, by: 'You' }));
  return {
    reveals: [...state.reveals, [cx, cy, sees]],
    journal: places.length ? [...state.journal, ...places] : state.journal,
  };
}

/** A town index from an action, 0 if none is named, or null if there is no such town. */
const town = (t: number | undefined) =>
  t === undefined ? 0 : Number.isInteger(t) && t >= 0 && t < TOWNS.length ? t : null;
