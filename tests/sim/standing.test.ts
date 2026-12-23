import { describe, expect, it } from 'vitest';
import { NEIGHBOUR, TOWNS } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { findAt } from '../../src/sim/finds';
import {
  groundName,
  groundOf,
  homesOf,
  offers,
  standingOf,
  stonesOf,
} from '../../src/sim/neighbour';
import { nearX } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { clock } from '../../src/sim/time';
import { townAt } from '../../src/sim/town';
import { disc, natural } from '../../src/sim/world';

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

/** A world with plenty in store, everything around town `t` seen, the explorer at (x, y). */
function at(x: number, y: number, seed = 1, t = 0): State {
  const town = townAt(newWorld(seed), t);
  const s = newWorld(seed);
  return {
    ...s,
    reveals: [...s.reveals, [town.x, town.y, NEIGHBOUR.ground + 3]],
    resources: { ...s.resources, wood: 60, stone: 60, food: 60 },
    me: { x, y, facing: 0 },
    time: 3 * 86_400,
  };
}

/** A forest cell in town `t`'s ground, and one just outside it. */
function forests(seed = 1, t = 0) {
  const s = newWorld(seed);
  const { x, y, r } = groundOf(s, t);
  const forest = disc(x, y, r + 4).filter(([cx, cy]) => natural(s, cx, cy) === 'forest');
  const d = ([cx, cy]: [number, number]) => Math.hypot(nearX(cx - x), cy - y);
  return {
    inside: forest.find((c) => d(c) <= r - 1),
    outside: forest.find((c) => d(c) > r + 1),
  };
}

describe("each town's own ground (run 2, cycle 1)", () => {
  it('has a name, holds no start cell and holds the homes the town will ever have', () => {
    for (let seed = 1; seed <= 20; seed++) {
      const s = newWorld(seed);
      TOWNS.forEach((_, t) => {
        const { x, y, r } = groundOf(s, t);
        expect(r).toBe(NEIGHBOUR.ground);
        expect(Math.hypot(nearX(x - s.me.x), y - s.me.y), `seed ${seed}`).toBeGreaterThan(r);
        expect(groundName(s, t)).toMatch(/^the [A-Z][a-z]+ Wood of [A-Z][a-z]+$/);
        // A grown town, its every home inside its ground.
        const grown = { ...s, reached: [0, 0, 0], time: 1e9 };
        for (const h of homesOf(grown, t))
          expect(Math.hypot(nearX(h.x - x), h.y - y)).toBeLessThanOrEqual(r);
        const stones = stonesOf(s, t);
        expect(stones.length).toBeGreaterThan(0);
        expect(stones.length).toBeLessThanOrEqual(NEIGHBOUR.stones);
        for (const st of stones) {
          expect(Math.hypot(nearX(st.x - x), st.y - y)).toBeGreaterThan(r - 1);
          expect(natural(s, Math.round(st.x), Math.round(st.y))).not.toBe('water');
        }
      });
    }
  }, 60_000);

  it("lowers only that town's standing for felling its trees, and names the cause and day", () => {
    const { inside } = forests();
    expect(inside).toBeDefined();
    const [x, y] = inside!;
    const s = at(x, y);
    const after = move(s, { type: 'gather', x, y });
    expect(after.neighbour.standing).toBeCloseTo(s.neighbour.standing - NEIGHBOUR.standing.wrong);
    expect(after.towns).toEqual(s.towns);
    const wood = groundName(s, 0).replace(/ of .*/, '');
    expect(after.neighbour.acts).toEqual([
      {
        day: clock(s).day,
        cause: `You felled trees in ${wood}.`,
        delta: -NEIGHBOUR.standing.wrong,
      },
    ]);
    expect(standingOf(after, 0).why).toBe(`You felled trees in ${wood}.`);
  });

  it('changes nothing for felling trees outside it', () => {
    const [x, y] = forests().outside!;
    const s = at(x, y);
    const after = move(s, { type: 'gather', x, y });
    expect(after.neighbour).toEqual(s.neighbour);
    expect(after.towns).toEqual(s.towns);
  });

  it('records a wrong for clearing land in it', () => {
    const [x, y] = forests().inside!;
    const after = move(at(x, y), { type: 'clear', x, y });
    expect(after.neighbour.acts.at(-1)!.cause).toMatch(/^You cleared land in the \w+ Wood\.$/);
  });

  it('records a wrong for searching a find in it', () => {
    // The first seed with a find in a town's ground.
    let hit: { seed: number; t: number; x: number; y: number } | null = null;
    for (let seed = 1; seed <= 40 && !hit; seed++) {
      const s = newWorld(seed);
      TOWNS.forEach((_, t) => {
        const g = groundOf(s, t);
        const c = disc(g.x, g.y, g.r).find(
          ([cx, cy]) =>
            Math.hypot(nearX(cx - g.x), cy - g.y) <= g.r &&
            findAt(s, cx, cy) &&
            natural(s, cx, cy) !== 'water',
        );
        if (c && !hit) hit = { seed, t, x: c[0], y: c[1] };
      });
    }
    expect(hit).not.toBeNull();
    const { seed, t, x, y } = hit!;
    const s = at(x, y, seed, t);
    const after = move(s, { type: 'search', x, y });
    const bond = t ? after.towns[t - 1]! : after.neighbour;
    expect(bond.acts.at(-1)!.cause).toMatch(
      /^You searched the [A-Z]\w+ [A-Z]\w+ in the \w+ Wood\.$/,
    );
    expect(bond.acts.at(-1)!.delta).toBe(-NEIGHBOUR.standing.wrong);
  });

  it('records a fair trade, and keeps only the newest causes', () => {
    const hall = townAt(newWorld(1), 0);
    const s = { ...at(hall.x, hall.y), neighbour: { ...newWorld(1).neighbour, met: 0 } };
    const traded = move(s, { type: 'trade', loot: offers(s)[0]!.loot });
    expect(traded.neighbour.acts).toEqual([
      { day: clock(s).day, cause: 'A fair trade.', delta: NEIGHBOUR.standing.trade },
    ]);
    expect(standingOf(traded, 0).why).toBe('A fair trade.');
    const [x, y] = forests().inside!;
    let w = at(x, y);
    for (let i = 0; i < NEIGHBOUR.acts + 3; i++)
      w = move({ ...w, bag: {}, spent: [], time: w.time + i }, { type: 'gather', x, y });
    expect(w.neighbour.acts.length).toBe(NEIGHBOUR.acts);
    expect(w.neighbour.standing).toBeGreaterThanOrEqual(0);
  });

  it('says every people starts out friendly before anything is done', () => {
    expect(standingOf(newWorld(1), 0)).toEqual({
      word: 'friendly',
      why: 'Every people starts out friendly.',
    });
  });
});
