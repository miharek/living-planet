import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, NEIGHBOUR, PEOPLE, START_HOUR, WALK, WISH } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { staffed } from '../../src/sim/buildings';
import { advance, helpers } from '../../src/sim/economy';
import { live } from '../../src/sim/night';
import { offers } from '../../src/sim/neighbour';
import { stash } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import {
  companion,
  residents,
  saying,
  WISHES,
  type Resident,
  type WishId,
} from '../../src/sim/wishes';
import { must, place, rich } from './helpers';

/** A town with every wish in it: three huts and a woodcutter. */
const town = () =>
  ['hut', 'hut', 'hut', 'woodcutter'].reduce((s, b) => place(s, b as 'hut'), rich());
const who = (s: State, wish: WishId): Resident => residents(s).find((r) => r.wish === wish)!;
/** Asks the person with this wish along, from their own door. */
const ask = (s: State, wish: WishId): State => {
  const r = who(s, wish);
  return must({ ...s, me: { x: r.x, y: r.y, facing: 0 } }, { type: 'invite', at: r.at });
};
/** The state with this person's wish already come true, and them along. */
const called = (wish: WishId, s = town()): State => {
  const r = who(s, wish);
  const c = { name: r.name, wish, day: 1, place: 'here' };
  return ask({ ...s, callings: { [r.at]: c } }, wish);
};
/** The explorer set down on a place, and one step taken there. */
const goTo = (s: State, p: { x: number; y: number }): State =>
  must({ ...s, me: { ...p, facing: 0 } }, { type: 'walk', dx: 0.01, dy: 0, seconds: 0.1 });
const midnight = (s: State): State => ({ ...s, time: ((24 - START_HOUR) / 24) * DAY_SECONDS });

describe('wishes and callings', () => {
  it('gives housemates different wishes, the same on every visit', () => {
    const s = town();
    const all = residents(s);
    expect(all).toHaveLength(6);
    expect(residents(town())).toEqual(all);
    for (const r of all)
      expect(all.filter((o) => o.x === r.x && o.y === r.y && o.wish === r.wish)).toHaveLength(1);
  });

  it('takes a hand from work while someone walks along, and gives it back', () => {
    const s = place(place(rich(), 'hut'), 'woodcutter');
    const two = place(s, 'quarry');
    expect(staffed(two).filter(Boolean)).toHaveLength(3 - 0);
    const r = residents(two)[0]!;
    const out = must({ ...two, me: { x: r.x, y: r.y, facing: 0 } }, { type: 'invite', at: r.at });
    expect(staffed(out).filter(Boolean)).toHaveLength(2);
    expect(helpers(out)).toEqual({ total: 2, used: 2 });
    expect(staffed(must(out, { type: 'part' }))).toEqual(staffed(two));
  });

  it('asks only from near their home, and not someone put out with you', () => {
    const s = town();
    const r = residents(s)[0]!;
    const far = apply({ ...s, me: { x: 60, y: 0, facing: 0 } }, { type: 'invite', at: r.at });
    expect(far).toEqual({ ok: false, reason: `Walk to ${r.name}'s home to ask` });
    const cross = { ...s, people: { [`${r.x},${r.y}`]: { standing: 0.1, acts: [] } } };
    const no = apply({ ...cross, me: { x: r.x, y: r.y, facing: 0 } }, { type: 'invite', at: r.at });
    expect(no).toMatchObject({ ok: false });
    expect(apply(s, { type: 'invite', at: '99,99,0' })).toMatchObject({ ok: false });
    expect(apply(s, { type: 'part' })).toMatchObject({ ok: false });
  });

  it('points to a place that answers each wish, and going there makes it come true', () => {
    for (const wish of ['old', 'far', 'folk'] as const) {
      const s = ask(town(), wish);
      const goal = s.companion!.goal!;
      expect(goal, wish).not.toBeNull();
      expect(saying(s), wish).toContain('Try to the');
      const there = goTo(s, goal);
      const r = companion(there)!;
      expect(r.called, wish).toBe(true);
      expect(there.callings[r.at]).toMatchObject({ name: r.name, wish });
      const kept = there.people[`${r.x},${r.y}`]!;
      expect(kept.standing).toBeCloseTo(PEOPLE.standing.start + WISH.lift);
      expect(kept.acts.at(-1)!.cause).toBe(
        `You walked with ${r.name} to ${there.callings[r.at]!.place}.`,
      );
      // Once only: another step changes nothing more.
      expect(goTo(there, goal).people).toEqual(there.people);
    }
  });

  it('answers the dark in a cave, and the stars at night far from any home', () => {
    const deep = ask(town(), 'deep');
    const goal = deep.companion!.goal!;
    const below = must({ ...deep, me: { ...goal, facing: 0 } }, { type: 'go-in' });
    expect(companion(below)!.called).toBe(true);
    const stars = midnight(ask(town(), 'stars'));
    expect(companion(advance(stars, 1))!.called).toBe(false);
    const out = { ...stars, me: { x: 30, y: 0, facing: 0 } };
    expect(companion(advance(out, 1))!.called).toBe(true);
    expect(companion(advance({ ...out, time: 0 }, 1))!.called).toBe(false);
  });

  it('every wish has a place within reach on 40 seeds', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const at = '0,0,0';
      for (const wish of ['old', 'far', 'deep'] as const) {
        // The first home's people, each given this wish by trying every place in the house.
        const s = {
          ...newWorld(seed),
          buildings: [{ type: 'hut' as const, x: 0, y: 0, level: 3 }],
        };
        const r = residents(s).find((o) => o.wish === wish)!;
        expect(r, at).toBeDefined();
        const goal = must(s, { type: 'invite', at: r.at }).companion!.goal;
        expect(goal, `seed ${seed}, ${wish}`).not.toBeNull();
      }
    }
  });

  it('a pathfinder along opens more land', () => {
    const p = { x: 40, y: 0 };
    expect(goTo(town(), p).reveals.at(-1)![2]).toBe(WALK.sees);
    expect(goTo(called('far'), p).reveals.at(-1)![2]).toBe(WISH.sees);
  });

  it('a firekeeper along keeps the cold off', () => {
    const cold = (s: State) =>
      live({ ...midnight(s), me: { x: 40, y: 0, facing: 0 } }, 10).body.warmth;
    expect(cold(town())).toBeLessThan(1);
    expect(cold(called('stars'))).toBe(1);
  });

  it('an envoy along wins twice the goodwill', () => {
    const gain = (s: State) => {
      const at = {
        ...s,
        me: { ...townAt(s, 0), facing: 0 },
        neighbour: { ...s.neighbour, met: 0 },
      };
      const [offer] = offers(at);
      return (
        must(at, { type: 'trade', loot: offer!.loot }).neighbour.standing - at.neighbour.standing
      );
    };
    expect(gain(town())).toBeCloseTo(NEIGHBOUR.standing.trade);
    expect(gain(called('folk'))).toBeCloseTo(NEIGHBOUR.standing.trade * WISH.goodwill);
  });

  it('a reader and a delver along tell the way', () => {
    const s = called('old');
    expect(saying(s)).toMatch(/reads the old marks: .* to the /);
    expect(saying({ ...s, found: [...stash(s).keys()] })).toBeNull();
    const deep = called('deep');
    expect(saying(deep)).toBeNull();
  });

  it('keeps a calling when their home is pulled down', () => {
    const s = called('far');
    const r = companion(s)!;
    const after = must(s, { type: 'remove', x: r.x, y: r.y });
    expect(Object.values(after.callings)).toEqual(Object.values(s.callings));
    expect(companion(after)).toMatchObject({ name: r.name, wish: 'far', called: true });
    // The last home gone, the calling waits where it stood.
    const alone = residents(after)
      .filter((o, i, all) => all.findIndex((p) => p.x === o.x && p.y === o.y) === i)
      .reduce((w, o) => must(w, { type: 'remove', x: o.x, y: o.y }), after);
    expect(alone.companion).toBeNull();
    expect(Object.values(alone.callings)).toHaveLength(1);
  });

  it('has a sentence for every wish', () => {
    for (const w of Object.values(WISHES))
      for (const line of Object.values(w)) expect(line).toBeTruthy();
  });
});
