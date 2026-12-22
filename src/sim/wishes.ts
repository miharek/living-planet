import { WISH } from '../balance';
import { BUILDINGS, level } from './buildings';
import { below, caveOf, depthOf, mouthNear, mouthsNear } from './caves';
import { findAt, sightAt } from './finds';
import { hash2 } from './hash';
import { personAt, placeName, townName } from './names';
import { moved, standingFor } from './people';
import { nearX, W } from './planet';
import { stash, wayOf } from './recipes';
import { homeLand, landmassOf } from './sea';
import type { State } from './state';
import { clock, phaseAt } from './time';
import { townAt, townHere } from './town';
import { disc, key, natural, type Land } from './world';

/**
 * Wishes and callings (docs/PLANET.md section 11). Everyone in a home wishes for one thing out
 * in the world. Asked along, they walk with the explorer instead of working; once they have
 * come to what they wished for they have a calling, which helps whenever they come along.
 */
export const WISHES = {
  old: {
    wish: 'to lay a hand on something older than anyone alive',
    calling: 'a reader of old marks',
    gift: 'Along with you, they tell which way the nearest thing for a recipe lies.',
    seek: 'Ruins, cairns and standing stones are old enough.',
  },
  far: {
    wish: 'to stand high up and see how far the land goes',
    calling: 'a pathfinder',
    gift: 'Along with you, much more land opens around you as you walk.',
    seek: 'A lookout stands high among the rocks.',
  },
  folk: {
    wish: 'to meet people who are not from here',
    calling: 'an envoy',
    gift: 'Along with you, every fair trade wins twice the goodwill.',
    seek: 'Smoke on the horizon means another town.',
  },
  deep: {
    wish: 'to go down into the dark and come back up',
    calling: 'a delver',
    gift: 'Along with you in a cave, they hear which way the old working lies.',
    seek: 'A dark arch in a grey hill leads down.',
  },
  stars: {
    wish: 'to spend a night under the stars, far from any roof',
    calling: 'a firekeeper',
    gift: 'Along with you, the cold of the night does not touch you.',
    seek: 'Be far from home when night falls.',
  },
} as const;
export type WishId = keyof typeof WISHES;
const IDS = Object.keys(WISHES) as WishId[];

const WISH_SALT = 0x36d1f0a7;
const OLD = ['ruins', 'cairn', 'stones'];

/** Someone who lives in a home: `at` is its cell and their place in it, "x,y,k". */
export interface Resident {
  at: string;
  x: number;
  y: number;
  name: string;
  wish: WishId;
  /** Whether they have come to what they wished for, and so have their calling. */
  called: boolean;
}

/** The person in place `k` of the home on (x, y). Housemates wish for different things. */
export function residentAt(state: State, x: number, y: number, k: number): Resident {
  const at = `${x},${y},${k}`;
  const c = state.callings[at];
  const first = Math.floor(hash2(state.seed ^ WISH_SALT, x, y) * IDS.length);
  return {
    at,
    x,
    y,
    name: c?.name ?? personAt(state.seed + 1 + k, x, y),
    wish: c?.wish ?? IDS[(first + k) % IDS.length]!,
    called: !!c,
  };
}

/** Everyone who lives in the player's town, in the order of its homes. */
export const residents = (state: State): Resident[] =>
  state.buildings.flatMap((b) =>
    Array.from({ length: BUILDINGS[b.type].homes * level(b) }, (_, k) =>
      residentAt(state, b.x, b.y, k),
    ),
  );

const byAt = (state: State, at: string) => residents(state).find((r) => r.at === at);

/** Who walks with the explorer, or null. */
export const companion = (state: State): Resident | null =>
  (state.companion && byAt(state, state.companion.at)) ?? null;

/** Whether someone with this calling walks with the explorer. */
export const along = (state: State, wish: WishId): boolean =>
  !!state.companion && state.callings[state.companion.at]?.wish === wish;

/** Null if the person `at` would come along now, otherwise the one reason not. */
export function cannotInvite(state: State, at: string): string | null {
  const r = byAt(state, at);
  if (!r) return 'Nobody lives there';
  if (state.companion?.at === at) return `${r.name} is with you already`;
  if (depthOf(state) > 0) return 'Go out first';
  const { word } = standingFor(state, [key(r.x, r.y)]);
  if (word === 'restless' || word === 'unhappy') return `${r.name} is too ${word} with you to come`;
  return Math.hypot(nearX(r.x - state.me.x), r.y - state.me.y) > WISH.ask
    ? `Walk to ${r.name}'s home to ask`
    : null;
}

/** They set out with the explorer; anyone along before goes home. */
export function invite(state: State, at: string): State {
  const r = byAt(state, at)!;
  return { ...state, companion: { at, goal: r.called ? null : goalOf(state, r) } };
}

/** The name of the place on (x, y) that answers a wish, or null if nothing there does. */
function answers(land: Land, wish: WishId, x: number, y: number): string | null {
  if (wish === 'old') {
    const find = findAt(land, x, y);
    return find && OLD.includes(find) ? placeName(land, find, x, y) : null;
  }
  if (wish === 'far' && sightAt(land, x, y) === 'lookout') return placeName(land, 'lookout', x, y);
  return null;
}

/** Whether a place is a walk from someone's home: a wish never comes true on the doorstep. */
const away = (r: Resident, x: number, y: number) =>
  Math.hypot(nearX(x - r.x), y - r.y) >= WISH.away;

/** The nearest place that answers a wish, to point the way to, or null. */
function goalOf(state: State, r: Resident): { x: number; y: number } | null {
  const { wish } = r;
  const { x, y } = state.me;
  if (wish === 'stars') return null;
  if (wish === 'folk') return townAt(state, 0);
  const home = homeLand(state);
  // Rings that double, so a place close by is found without searching far.
  for (let far = WISH.search[0]; far <= WISH.search[1]; far *= 2) {
    const [cx, cy] = [Math.round(x), Math.round(y)];
    const spots =
      wish === 'deep'
        ? mouthsNear(state, cx, cy, far)
        : disc(cx, cy, far)
            .filter(([px, py]) => answers(state, wish, px, py))
            .map(([px, py]) => ({ x: px, y: py }));
    const [near] = spots
      .filter((p) => away(r, p.x, p.y) && landmassOf(state, p.x, p.y) === home)
      .sort((a, b) => Math.hypot(a.x - x, a.y - y) - Math.hypot(b.x - x, b.y - y));
    if (near) return near;
  }
  return null;
}

/** Where the explorer stands, if it answers the wish: "the Heron Stones", or null. */
function answered(state: State, r: Resident): string | null {
  const { wish } = r;
  const { x, y } = state.me;
  const [cx, cy] = [Math.round(x), Math.round(y)];
  const depth = depthOf(state);
  if (wish === 'deep') {
    if (!depth) return null;
    const mouth = mouthNear(state, x, y, WISH.search[0]);
    return mouth ? placeName(state, 'cave', mouth.x, mouth.y) : 'The dark below';
  }
  if (depth) return null;
  if (wish === 'folk') {
    const t = townHere(state, cx, cy);
    if (t === null) return null;
    const at = townAt(state, t);
    return townName(state.seed, at.x, at.y);
  }
  if (wish === 'stars') {
    // By the hour where they stand, as the sky above them is drawn.
    const hour = clock(state).hour + (x / W) * 24;
    if (phaseAt(hour) !== 'night' || Math.hypot(x, y) < WISH.roof) return null;
    const roof = state.buildings.some(
      (b) => BUILDINGS[b.type].homes && Math.hypot(nearX(b.x - x), b.y - y) < WISH.roof,
    );
    return roof || townHere(state, cx, cy) !== null ? null : 'The open sky';
  }
  for (const [px, py] of disc(cx, cy, WISH.near)) {
    const place = answers(state, wish, px, py);
    if (place && away(r, px, py)) return place;
  }
  return null;
}

/** Gives whoever walks along their calling, once they have come to what they wished for. */
export function fulfil(state: State): State {
  if (!state.companion || state.callings[state.companion.at]) return state;
  const r = byAt(state, state.companion.at);
  const place = r && answered(state, r);
  if (!r || !place) return state;
  const told = place.replace(/^The /, 'the ');
  const next: State = {
    ...state,
    companion: { ...state.companion, goal: null },
    callings: {
      ...state.callings,
      [r.at]: { name: r.name, wish: r.wish, day: clock(state).day, place: told },
    },
  };
  return moved(next, r.x, r.y, `You walked with ${r.name} to ${told}.`, WISH.lift);
}

/**
 * After the home on (x, y) is pulled down: those with a calling move into a place in another
 * home, and keep it. With none free it waits where the home stood, so nothing is lost (rule 4).
 */
export function moveCallings(state: State, x: number, y: number): State {
  const callings = { ...state.callings };
  let walks = state.companion;
  const free = residents(state).filter((r) => !r.called);
  for (const at of Object.keys(callings).filter((k) => k.startsWith(`${x},${y},`))) {
    const to = free.shift();
    if (!to) continue;
    callings[to.at] = callings[at]!;
    delete callings[at];
    if (walks?.at === at) walks = { ...walks, at: to.at };
    // Whoever had that place is only a name yet; they are not walking with anyone now.
    else if (walks?.at === to.at) walks = null;
  }
  const next = { ...state, callings, companion: walks };
  return companion(next) ? next : { ...next, companion: null };
}

const way = (state: State, p: { x: number; y: number }) =>
  wayOf(nearX(p.x - state.me.x), p.y - state.me.y);

/** What the one walking along says of the way on, for the title card, or null. */
export function saying(state: State): string | null {
  const r = companion(state);
  if (!r) return null;
  const goal = state.companion!.goal;
  if (!r.called)
    return `${r.name} wishes ${WISHES[r.wish].wish}. ${goal ? `Try to the ${way(state, goal)}.` : WISHES[r.wish].seek}`;
  const { x, y } = state.me;
  const depth = depthOf(state);
  if (r.wish === 'old' && !depth) {
    const [near] = [...stash(state).keys()]
      .filter((k) => !k.includes(':') && !state.found.includes(k))
      .map((k) => k.split(',').map(Number) as [number, number])
      .filter(([px, py]) => natural(state, px, py) !== 'water')
      .sort((a, b) => Math.hypot(a[0] - x, a[1] - y) - Math.hypot(b[0] - x, b[1] - y));
    return near
      ? `${r.name} reads the old marks: something for a recipe lies to the ${way(state, { x: near[0], y: near[1] })}.`
      : null;
  }
  if (r.wish === 'deep' && depth) {
    const mouth = mouthNear(state, x, y, WISH.search[0]);
    const working = mouth && caveOf(state, depth, mouth).working;
    return working && !state.found.includes(below(depth, working.x, working.y))
      ? `${r.name} knocks on the rock: it rings hollow to the ${way(state, working)}.`
      : null;
  }
  return null;
}
