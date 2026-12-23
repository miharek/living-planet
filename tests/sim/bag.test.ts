import { describe, expect, it } from 'vitest';
import { BAG, CROSS, GATHER } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { atCamp, onHand, places, room, stacks, takeIn } from '../../src/sim/bag';
import { fits } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { disc, terrain } from '../../src/sim/world';
import { must } from './helpers';

const base = newWorld(1);
const inland = (kind: string) =>
  disc(0, 0, 40)
    .filter(([x, y]) => Math.hypot(x, y) > BAG.near + 3 && terrain(base, x, y) === kind)
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
const away = (kind = 'grass', more: Partial<State> = {}): State => {
  const [x, y] = inland(kind);
  return { ...base, me: { x, y, facing: 0 }, ...more };
};

describe('the bag', () => {
  it('takes what is gathered away from camp, and the stores do not', () => {
    const s = away();
    expect(atCamp(s)).toBe(false);
    const after = must(s, { type: 'gather', x: s.me.x, y: s.me.y });
    expect(after.bag).toEqual({ food: GATHER.grass.food });
    expect(after.resources).toEqual(s.resources);
    expect(after.produced.food).toBe(GATHER.grass.food);
  });

  it('is left empty at camp, where what is gathered goes on the pile', () => {
    expect(atCamp(base)).toBe(true);
    const { state } = takeIn(base, { wood: 3 });
    expect([state.bag, state.resources.wood]).toEqual([{}, 3]);
  });

  it('holds a stack in each place, more with a handcart, and leaves the rest', () => {
    const s = away();
    const { state, left } = takeIn(s, { wood: BAG.places * BAG.stack + 5 });
    expect(stacks(state.bag)).toHaveLength(BAG.places);
    expect(left).toEqual({ wood: 5 });
    expect(room(state, 'stone')).toBe(0);
    expect(places({ ...s, pack: ['handcart'] })).toBe(BAG.places + BAG.cart);
    // What does not fit stays on the ground.
    const lying = { ...state, drops: [{ x: s.me.x, y: s.me.y, res: 'wood' as const, n: 2 }] };
    const on = must(lying, { type: 'walk', dx: 0.01, dy: 0, seconds: 0.01 });
    expect(on.drops).toHaveLength(1);
  });

  it('is put down and filled again at camp only, and nothing is lost', () => {
    const s = { ...base, bag: { wood: 12, stone: 3 } };
    const down = must(s, { type: 'stow' });
    expect([down.bag, down.resources.wood, down.resources.stone]).toEqual([{}, 12, 3]);
    const up = must(down, { type: 'carry', res: 'wood' });
    expect([up.bag, up.resources.wood]).toEqual([{ wood: BAG.stack }, 12 - BAG.stack]);
    const far = away('grass', { bag: { wood: 4 } });
    expect(apply(far, { type: 'stow' })).toMatchObject({ ok: false });
    expect(apply(far, { type: 'carry', res: 'food' })).toMatchObject({ ok: false });
    // A full pile refuses, and it stays in the bag.
    const full = { ...s, resources: { ...s.resources, wood: 149 } };
    expect(must(full, { type: 'stow', res: 'wood' }).bag.wood).toBe(11);
  });

  it('pays for what is made, first; the stores help only at camp', () => {
    const rich = { ...base.resources, wood: 50, stone: 50 };
    const far = away('grass', { resources: rich });
    expect(onHand(far, 'wood')).toBe(0);
    expect(apply(far, { type: 'craft', recipe: 'stone-axe' })).toMatchObject({ ok: false });
    const carried = must(
      { ...far, bag: { wood: 5, stone: 3 } },
      { type: 'craft', recipe: 'stone-axe' },
    );
    expect([carried.bag, carried.resources]).toEqual([{ wood: 1 }, rich]);
    const home = must(
      { ...base, resources: rich, bag: { wood: 1 } },
      {
        type: 'craft',
        recipe: 'stone-axe',
      },
    );
    expect([home.bag, home.resources.wood]).toEqual([{}, 47]);
    expect(CROSS.stones).toBeGreaterThan(0);
  });

  it('reaches the stores from a yard far from home, as a ship needs more than is carried', () => {
    const s = away('grass', { bag: { wood: 5 } });
    const yard = { type: 'shipyard' as const, x: s.me.x + 1, y: s.me.y };
    expect(atCamp({ ...s, buildings: [yard] })).toBe(true);
    expect(atCamp({ ...s, buildings: [{ ...yard, type: 'workbench' }] })).toBe(false);
  });

  it('feeds the explorer from the bag before the town', () => {
    const s = away('grass', { bag: { food: 10 }, body: { warmth: 1, fullness: 0.2 } });
    const after = must(s, { type: 'eat' });
    expect(after.bag.food ?? 0).toBeLessThan(10);
    expect(after.resources.food).toBe(s.resources.food);
  });
});

describe('putting things together', () => {
  it('shows what they make, and that more is needed', () => {
    const both = fits(base, ['wood', 'stone']);
    expect(both.makes).toContain('stone-axe');
    expect(both.makes).toContain('campfire');
    expect(both.makes).not.toContain('raft');
    expect(fits(base, ['wood']).makes).toContain('raft');
    expect(fits(base, ['stone', 'wood']).makes).toEqual(both.makes);
    // Wood and stone with metal: a drill or a garage; two of those alone is not yet it.
    expect(fits(base, ['wood', 'stone', 'metal']).makes).toContain('drill');
    expect(fits(base, ['stone', 'metal']).more).toBe(true);
    expect(fits(base, ['food', 'tin'])).toEqual({ makes: [], more: false });
    expect(fits(base, [])).toEqual({ makes: [], more: false });
  });

  it('counts a part as a thing like any other', () => {
    expect(fits(base, ['wood', 'frame', 'wheels', 'chain']).makes).toEqual(['bike']);
    expect(fits(base, ['frame', 'chain'])).toEqual({ makes: [], more: true });
  });
});
