import { BAG } from '../balance';
import { depthOf } from './caves';
import { BUILDINGS, caps } from './buildings';
import { nearX } from './planet';
import { RESOURCES, type Resource, type Resources, type State } from './state';

/**
 * What the explorer carries (docs/DECISIONS.md, run 5): a few places, each holding a stack of one
 * thing. The stores stay where they are: only at camp can they be reached.
 */
export const places = (state: State) =>
  BAG.places + (state.pack.includes('handcart') ? BAG.cart : 0);

/**
 * Whether the explorer is at a camp: by home, a store building, or a yard where big things are
 * made, or a ship on a far coast could never be: its wood is more than anyone carries.
 */
export const atCamp = (state: State) => {
  const near = (x: number, y: number) =>
    Math.hypot(nearX(x - state.me.x), y - state.me.y) <= BAG.near;
  const keeps = (type: keyof typeof BUILDINGS) =>
    (BAG.yards as readonly string[]).includes(type) ||
    (!BUILDINGS[type].machine && Object.keys(BUILDINGS[type].storage).length > 0);
  return (
    !depthOf(state) && (near(0, 0) || state.buildings.some((b) => near(b.x, b.y) && keeps(b.type)))
  );
};

/** What is carried, as stacks of at most BAG.stack, in the bar's order. */
export const stacks = (bag: Partial<Resources>): { res: Resource; n: number }[] =>
  RESOURCES.flatMap((res) => {
    const n = bag[res] ?? 0;
    return Array.from({ length: Math.ceil(n / BAG.stack) }, (_, i) => ({
      res,
      n: Math.min(BAG.stack, n - i * BAG.stack),
    }));
  });

/** How many more of a thing can be carried. */
export function room(state: State, res: Resource): number {
  const others = stacks({ ...state.bag, [res]: 0 }).length;
  return Math.max(0, (places(state) - others) * BAG.stack - (state.bag[res] ?? 0));
}

const put = (bag: Partial<Resources>, res: Resource, n: number): Partial<Resources> => {
  const next = { ...bag, [res]: (bag[res] ?? 0) + n };
  if (next[res]! < 1e-9) delete next[res];
  return next;
};

/** Whether anything more of `res` can be taken in where the explorer stands. */
export const takesIn = (state: State, res: Resource) =>
  room(state, res) >= 1 || (atCamp(state) && state.resources[res] < caps(state)[res]);

/**
 * Takes in what was gathered: at camp onto the piles, elsewhere, or past a full pile, into the
 * bag. Gives back what fits in neither.
 */
export function takeIn(
  from: State,
  gains: Partial<Resources>,
): { state: State; left: Partial<Resources> } {
  let state = from;
  const left: Partial<Resources> = {};
  for (const [res, n] of Object.entries(gains) as [Resource, number][]) {
    let rest = n;
    const have = state.resources[res];
    const piled = atCamp(state) ? Math.min(rest, Math.max(0, caps(state)[res] - have)) : 0;
    rest -= piled;
    const fits = Math.min(rest, room(state, res));
    rest -= fits;
    state = {
      ...state,
      resources: { ...state.resources, [res]: have + piled },
      bag: put(state.bag, res, fits),
      produced: { ...state.produced, [res]: state.produced[res] + piled + fits },
    };
    if (rest > 1e-9) left[res] = rest;
  }
  return { state, left };
}

/** What can be used here: what is carried, and at camp what is kept there too. */
export const onHand = (state: State, res: Resource) =>
  (state.bag[res] ?? 0) + (atCamp(state) ? state.resources[res] : 0);

/** Uses up `cost`, from the bag first and then the stores. Check onHand before. */
export function pay(state: State, cost: Partial<Resources>): State {
  let bag = state.bag;
  const resources = { ...state.resources };
  for (const [res, n] of Object.entries(cost) as [Resource, number][]) {
    const carried = Math.min(n, bag[res] ?? 0);
    bag = put(bag, res, -carried);
    resources[res] -= n - carried;
  }
  return { ...state, bag, resources };
}

/** Null if things can be moved between the bag and the camp now, otherwise the reason not. */
export function cannotStow(state: State, res?: Resource, take = false): string | null {
  if (!atCamp(state)) return 'Your camp is not close by';
  if (res !== undefined && !RESOURCES.includes(res)) return 'There is no such thing';
  if (take) {
    if (res === undefined || state.resources[res] < 1) return 'There is none here to take';
    return room(state, res) >= 1 ? null : 'Your hands are full';
  }
  const has = res === undefined ? stacks(state.bag).length > 0 : (state.bag[res] ?? 0) > 0;
  return has ? null : 'You carry none';
}

/** Puts one thing, or all of them, down at camp. A full pile leaves the rest in the bag. */
export function stow(state: State, res?: Resource): State {
  const cap = caps(state);
  const resources = { ...state.resources };
  let bag = state.bag;
  for (const r of res === undefined ? RESOURCES : [res]) {
    const n = Math.min(bag[r] ?? 0, Math.max(0, cap[r] - resources[r]));
    if (n <= 0) continue;
    resources[r] += n;
    bag = put(bag, r, -n);
  }
  return { ...state, bag, resources };
}

/** Takes up to a stack of a thing from the camp. */
export function carry(state: State, res: Resource): State {
  const n = Math.min(BAG.stack, Math.floor(state.resources[res]), room(state, res));
  return {
    ...state,
    bag: put(state.bag, res, n),
    resources: { ...state.resources, [res]: state.resources[res] - n },
  };
}
