import { describe, expect, it } from 'vitest';
import { NEIGHBOUR, TOWNS } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import {
  amendsOf,
  cannotLearn,
  cannotTrade,
  groundOf,
  groundName,
  offers,
  townName,
  troubleOf,
} from '../../src/sim/neighbour';
import { nearX } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { disc, natural } from '../../src/sim/world';

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

const base = newWorld(1);
const g = groundOf(base, 0);
const [fx, fy] = disc(g.x, g.y, g.r).find(
  ([x, y]) => Math.hypot(nearX(x - g.x), y - g.y) <= g.r - 1 && natural(base, x, y) === 'forest',
)!;
const name = townName(base, 0);
const wood = groundName(base, 0).replace(/ of .*/, '');
const cause = `you felled trees in ${wood}`;

/** The first town met, the explorer at a forest cell in its ground, with stores to spare. */
const start: State = {
  ...base,
  reveals: [...base.reveals, [g.x, g.y, g.r + 3]],
  resources: { ...base.resources, wood: 60, stone: 60, food: 60 },
  me: { x: fx, y: fy, facing: 0 },
  neighbour: { ...base.neighbour, met: 0 },
  time: 3 * 86_400,
};

/** Fells the same trees `n` times, the stores kept low so they never fill. */
function chop(s: State, n: number): State {
  let w = s;
  for (let i = 0; i < n; i++)
    w = move(
      { ...w, spent: [], time: w.time + 1, resources: { ...w.resources, wood: 10 } },
      { type: 'gather', x: fx, y: fy },
    );
  return w;
}

/** The state with the explorer at the town's hall and plenty in store. */
const atHall = (s: State, plenty = 500): State => {
  const hall = townAt(s, 0);
  return {
    ...s,
    me: { x: hall.x, y: hall.y, facing: 0 },
    resources: { ...s.resources, wood: plenty, stone: plenty, food: plenty },
  };
};

const at = NEIGHBOUR.standing;
/** Wrongs needed to fall below a threshold from the start. */
const below = (to: number) => Math.floor((at.start - to) / at.wrong + 1e-9) + 1;

describe('trouble with a town, and amends (run 2, cycle 2)', () => {
  it('moves through none, complaint and closed, each step said once with the cause', () => {
    expect(troubleOf(start, 0)).toBe('none');
    const wary = chop(start, below(at.wary) - 1);
    expect(troubleOf(wary, 0)).toBe('none');
    const complaint = chop(wary, 1);
    expect(troubleOf(complaint, 0)).toBe('complaint');
    expect(complaint.neighbour.told).toBe(1);
    const said = `${name} complains: ${cause}.`;
    expect(complaint.neighbour.acts.at(-1)).toMatchObject({ cause: said, delta: 0 });
    // Another wrong short of closing says nothing new.
    const more = chop(complaint, 1);
    expect(more.neighbour.acts.filter((a) => a.cause === said).length).toBe(1);
    const closed = chop(start, below(at.cold));
    expect(troubleOf(closed, 0)).toBe('closed');
    expect(closed.neighbour.told).toBe(2);
    const shut = `${name}'s market is closed to you: ${cause}.`;
    expect(closed.neighbour.acts.filter((a) => a.cause === shut).length).toBe(1);
    expect(chop(closed, 2).neighbour.acts.filter((a) => a.cause === shut).length).toBe(1);
  });

  it('prices higher under a complaint', () => {
    const fair = offers(atHall(start), 0);
    const dear = offers(atHall(chop(start, below(at.wary))), 0);
    expect(dear.length).toBeGreaterThan(0);
    dear.forEach((o, i) => {
      for (const [res, n] of Object.entries(fair[i]!.price))
        expect(o.price[res as 'wood']).toBe(Math.ceil(n * NEIGHBOUR.complaintPrice));
    });
  });

  it('refuses to trade or teach when closed, naming the cause', () => {
    const closed = atHall(chop(start, below(at.cold)));
    const why = `${name}'s market is closed to you: ${cause}`;
    expect(cannotTrade(closed, offers(closed, 0)[0]!.loot, 0)).toBe(why);
    const teachable = { ...closed, neighbour: { ...closed.neighbour, standing: 0.05 } };
    expect(cannotLearn(teachable, 0)).toBe(why);
    expect(apply(closed, { type: 'trade', loot: offers(closed, 0)[0]!.loot })).toEqual({
      ok: false,
      reason: why,
    });
  });

  it('prices amends by the wrongs; paying them reopens the market and is kept', () => {
    const few = chop(start, below(at.wary));
    const many = chop(start, below(at.cold));
    const harm = (n: number) => n * at.wrong;
    for (const [res, per] of Object.entries(NEIGHBOUR.amends))
      expect(amendsOf(many, 0)[res as 'wood']).toBe(Math.ceil(harm(below(at.cold)) * per));
    expect(amendsOf(many, 0).wood!).toBeGreaterThan(amendsOf(few, 0).wood!);

    const s = atHall(many);
    const price = amendsOf(s, 0);
    const after = move(s, { type: 'amends' });
    expect(troubleOf(after, 0)).toBe('none');
    expect(after.neighbour.standing).toBeGreaterThanOrEqual(at.friendly);
    expect(after.neighbour.acts.at(-1)!.cause).toBe('Amends made.');
    expect(after.resources.wood).toBe(s.resources.wood - price.wood!);
    expect(after.resources.food).toBe(s.resources.food - price.food!);
    expect(cannotTrade(after, offers(after, 0)[0]!.loot, 0)).toBeNull();
    // Nothing is said of the step down.
    expect(after.neighbour.told).toBe(0);
  });

  it('asks for what is still to get, never that it cannot be afforded', () => {
    const s = atHall(chop(start, below(at.cold)), 0);
    const r = apply(s, { type: 'amends' });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.reason).toMatch(/^Still to get: \d+ more \w+$/);
    // Stores grow by fractions; the shortfall is said in whole units.
    const odd = { ...s, resources: { ...s.resources, wood: 0.3, food: 0.3 } };
    const r2 = apply(odd, { type: 'amends' });
    expect(!r2.ok && r2.reason).toMatch(/^Still to get: \d+ more \w+$/);
    expect(apply(atHall(start), { type: 'amends' })).toEqual({
      ok: false,
      reason: 'They hold nothing against you',
    });
    expect(apply(chop(start, below(at.cold)), { type: 'amends' })).toEqual({
      ok: false,
      reason: `Go to ${name} to make amends`,
    });
  });

  it('prices new wrongs from zero after amends', () => {
    const made = move(atHall(chop(start, below(at.cold))), { type: 'amends' });
    const again = chop({ ...made, me: start.me }, 1);
    for (const [res, per] of Object.entries(NEIGHBOUR.amends))
      expect(amendsOf(again, 0)[res as 'wood']).toBe(Math.ceil(at.wrong * per));
  });

  it('leaves the other town untouched', () => {
    const closed = chop(start, below(at.cold));
    expect(closed.towns).toEqual(start.towns);
    TOWNS.slice(1).forEach((_, i) => expect(troubleOf(closed, i + 1)).toBe('none'));
  });

  it('says a complaint an older save had not told, once, and nothing more happens', () => {
    const wronged = chop(start, below(at.wary));
    // As an older save would hold it: the standing low, nothing said yet.
    const before: State = {
      ...wronged,
      neighbour: {
        ...wronged.neighbour,
        told: 0,
        acts: wronged.neighbour.acts.filter((a) => a.delta < 0),
      },
    };
    const after = advance(before, 600);
    const said = (s: State) => s.neighbour.acts.filter((a) => a.delta === 0).map((a) => a.cause);
    expect(said(after)).toEqual([`${name} complains: ${cause}.`]);
    expect(after.neighbour.standing).toBe(before.neighbour.standing);
    expect(said(advance(after, 600))).toEqual(said(after));
  });
});
