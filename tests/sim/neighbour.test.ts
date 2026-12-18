import { describe, expect, it } from 'vitest';
import {
  BASE_CAP,
  DAY_SECONDS,
  NEIGHBOUR,
  RECIPE_NUMBERS,
  VEHICLES,
  WALK,
} from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import { canPlace } from '../../src/sim/buildings';
import { advance } from '../../src/sim/economy';
import { findAt } from '../../src/sim/finds';
import {
  homesOf,
  offers,
  playerLevel,
  standingOf,
  teaches,
  townLevel,
  townLine,
  townName,
  townsfolk,
} from '../../src/sim/neighbour';
import { nearWarmth } from '../../src/sim/night';
import { BARRIER } from '../../src/sim/planet';
import { craftSpot, LEVELLED, RECIPES, whereIs, type Loot } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { disc, key, natural, type Terrain } from '../../src/sim/world';

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

const barred: readonly Terrain[] = [...BARRIER, ...VEHICLES.bike.barred];

/** The way from home to every cell within `far` over land a bike crosses. Written apart. */
function paths(land: State, far: number): Map<string, string | null> {
  const from = new Map<string, string | null>([[key(0, 0), null]]);
  const queue: [number, number][] = [[0, 0]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as [number, number][]) {
      if (from.has(key(nx, ny)) || Math.hypot(nx, ny) > far) continue;
      if (barred.includes(natural(land, nx, ny))) continue;
      from.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  return from;
}

/** A world standing in the town, met, with plenty in the stores. */
function inTown(seed = 1, extra: Partial<State> = {}): State {
  const s = newWorld(seed);
  const at = townAt(s);
  return {
    ...s,
    me: { x: at.x, y: at.y + 1, facing: 0 },
    resources: { ...s.resources, wood: 140, stone: 140, food: 140 },
    neighbour: { ...s.neighbour, met: 0 },
    ...extra,
  };
}

const lootKey = (l: Loot) => ('part' in l ? l.part : l.recipe);

describe('the first neighbouring town (P3c)', () => {
  it('lies a bike ride from home, on grass, with no find in it, the same on every load', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const s = newWorld(seed);
      const at = townAt(s);
      const d = Math.hypot(at.x, at.y);
      expect(d, `seed ${seed}`).toBeGreaterThanOrEqual(NEIGHBOUR.from);
      expect(d, `seed ${seed}`).toBeLessThanOrEqual(NEIGHBOUR.to);
      expect(natural(s, at.x, at.y), `seed ${seed}`).toBe('grass');
      expect(paths(s, NEIGHBOUR.to + 1).has(key(at.x, at.y)), `seed ${seed}`).toBe(true);
      for (const [x, y] of disc(at.x, at.y, NEIGHBOUR.radius))
        expect(findAt(s, x, y), `seed ${seed} ${x},${y}`).toBeNull();
      expect(townAt(newWorld(seed))).toEqual(at);
    }
  }, 60_000);

  it('is met on the first walk or ride into it, with a name and a sentence', () => {
    for (let seed = 1; seed <= 3; seed++) {
      let s: State = { ...newWorld(seed), pack: ['bike'], vehicles: { bike: { x: 0, y: 0 } } };
      s = move(s, { type: 'ride' });
      const at = townAt(s);
      const from = paths(s, NEIGHBOUR.to + 1);
      const way: [number, number][] = [];
      for (let c: string | null = key(at.x, at.y); c; c = from.get(c)!)
        way.unshift(c.split(',').map(Number) as [number, number]);
      let metAt = -1;
      for (const [i, [x, y]] of way.entries()) {
        // One cell at a time, each walk exactly as long as the step at the bike's pace.
        const [dx, dy] = [x - s.me.x, y - s.me.y];
        const len = Math.hypot(dx, dy);
        if (len > 1e-9)
          s = move(s, {
            type: 'walk',
            dx: dx / len,
            dy: dy / len,
            seconds: len / (WALK.speed * VEHICLES.bike.pace),
          });
        if (metAt < 0 && s.neighbour.met !== null) metAt = i;
        s = { ...s, time: s.time + 1 };
      }
      expect(metAt, `seed ${seed}`).toBeGreaterThan(0);
      const [mx, my] = way[metAt]!;
      expect(Math.hypot(mx - at.x, my - at.y)).toBeLessThanOrEqual(NEIGHBOUR.meet);
      expect(Math.hypot(mx - at.x, my - at.y)).toBeGreaterThan(NEIGHBOUR.meet - 1.5);
      expect(townName(s)).toMatch(/^[A-Z][a-z]+$/);
      expect(townLine(s)).toMatch(/^[A-Z].+\.$/);
    }
  });

  it('has its own named people, each with work and a sentence', () => {
    const s = inTown();
    const folk = townsfolk(s);
    expect(folk.length).toBe(NEIGHBOUR.folk);
    expect(new Set(folk.map((p) => p.name)).size).toBe(folk.length);
    for (const p of folk) {
      expect(p.name).toMatch(/^[A-Z]/);
      expect(p.work).toMatch(/^[A-Z].+\.$/);
      expect(p.says).toMatch(/^[A-Z].+[.?!]$/);
    }
  });

  it('trades a part for stores, and thinks better of the player for it', () => {
    const s = inTown();
    const offer = offers(s).find((o) => 'part' in o.loot)!;
    expect(offer).toBeDefined();
    const part = (offer.loot as { part: string }).part;
    const after = move(s, { type: 'trade', loot: offer.loot });
    expect(after.pack).toContain(part);
    for (const [res, n] of Object.entries(offer.price))
      expect(after.resources[res as 'wood']).toBe(s.resources[res as 'wood'] - n);
    expect(after.neighbour.standing).toBeGreaterThan(s.neighbour.standing);
    expect(after.neighbour.trades).toBe(1);
    expect(offers(after).map((o) => lootKey(o.loot))).not.toContain(part);
    // Out of town, short of stores, or a thing not offered: refused, nothing changes.
    const away = { ...s, me: { x: 0, y: 0, facing: 0 } };
    expect(apply(away, { type: 'trade', loot: offer.loot }).ok).toBe(false);
    const poor = { ...s, resources: newWorld(1).resources };
    expect(apply(poor, { type: 'trade', loot: offer.loot }).ok).toBe(false);
    expect(apply(after, { type: 'trade', loot: offer.loot }).ok).toBe(false);
  });

  it('prices fairly: a level 2 thing costs more, and every price fits the first stores', () => {
    const total = (p: object) => Object.values(p).reduce((a: number, b: number) => a + b, 0);
    expect(total(NEIGHBOUR.price[2])).toBeGreaterThan(total(NEIGHBOUR.price[1]));
    for (const level of [1, 2] as const)
      for (const n of Object.values(NEIGHBOUR.price[level]))
        expect(n).toBeLessThanOrEqual(BASE_CAP);
    // Only things the player lacks, of the town's level or below, at most `holds` at a time.
    const s = inTown();
    const list = offers(s);
    expect(list.length).toBeGreaterThan(0);
    expect(list.length).toBeLessThanOrEqual(NEIGHBOUR.holds);
    for (const o of list) {
      const level = LEVELLED.find((l) => lootKey(l.loot) === lootKey(o.loot))!.level;
      expect(level).toBeLessThanOrEqual(townLevel(s));
      // A ship's parts (level 3) lie at sea and are never sold.
      expect(level).toBeLessThanOrEqual(2);
      expect(o.price).toEqual(NEIGHBOUR.price[level as 1 | 2]);
    }
  });

  it("sees the neighbour's level change over time as the player's does", () => {
    for (let seed = 1; seed <= 6; seed++) {
      const s0 = newWorld(seed);
      const base = townLevel(s0);
      expect(base).toBeGreaterThanOrEqual(1);
      expect(base).toBeLessThanOrEqual(2);
      // A level 1 player's neighbour stays where it is, however long the world runs.
      expect(townLevel(advance(s0, 20 * DAY_SECONDS))).toBe(base);
      // The bike made: the player is level 2, and the town follows within days.
      let s: State = {
        ...s0,
        resources: {
          ...s0.resources,
          wood: RECIPE_NUMBERS.workshop.wood + RECIPE_NUMBERS.bike.wood,
          stone: RECIPE_NUMBERS.workshop.stone,
        },
        pack: [...RECIPES.bike.parts],
      };
      s = move(s, { type: 'craft', recipe: 'workshop', ...craftSpot(s, 'workshop')! });
      s = move(s, { type: 'craft', recipe: 'bike' });
      expect(playerLevel(s)).toBe(2);
      expect(s.reached).toEqual([s.time]);
      expect(townLevel(s)).toBe(base);
      const later = advance(s, 3 * DAY_SECONDS + 1);
      expect(townLevel(later), `seed ${seed}`).toBe(base + 1);
      // A town looks its level: more homes.
      expect(homesOf(later).length).toBeGreaterThan(homesOf(s).length);
    }
  });

  it('teaches one recipe once the player has traded fairly twice', () => {
    let s = inTown();
    const taught = teaches(s)!;
    expect(taught).not.toBeNull();
    expect(RECIPES[taught].known).toBe(false);
    expect(offers(s).map((o) => lootKey(o.loot))).not.toContain(taught);
    expect(apply(s, { type: 'learn' }).ok).toBe(false);
    expect(standingOf(s).word).toBe('friendly');
    for (let i = 0; i < 2; i++) s = move(s, { type: 'trade', loot: offers(s)[0]!.loot });
    // Its why is now the newest cause (run 2, cycle 1), and both trades are kept.
    expect(standingOf(s).why).toBe('A fair trade.');
    expect(s.neighbour.acts.map((a) => a.cause)).toEqual(['A fair trade.', 'A fair trade.']);
    s = move(s, { type: 'learn' });
    expect(s.recipes).toContain(taught);
    expect(s.neighbour.taught).toBe(true);
    expect(apply(s, { type: 'learn' }).ok).toBe(false);
  });

  it('takes the explorer in from the cold: its hearths warm a guest', () => {
    const s = inTown();
    expect(nearWarmth(s)).toBe(true);
    expect(nearWarmth({ ...s, me: { x: townAt(s).x + 20, y: townAt(s).y, facing: 0 } })).toBe(
      false,
    );
  });

  it('is theirs: the player cannot build or set anything down in it', () => {
    const s = inTown(1, { reveals: [[0, 0, NEIGHBOUR.to + 10]] });
    const at = townAt(s);
    const open = disc(at.x, at.y, NEIGHBOUR.radius).find(([x, y]) => natural(s, x, y) === 'grass')!;
    expect(canPlace(s, 'campfire', open[0], open[1])).toMatch(/town/);
    expect(craftSpot(s, 'campfire')).toBeNull();
    expect(apply(s, { type: 'build', building: 'hut', x: open[0], y: open[1] }).ok).toBe(false);
  });

  it('places nothing of a part where the town stands, so no part is lost to it', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = newWorld(seed);
      const at = townAt(s);
      for (const { loot } of LEVELLED) {
        const where = whereIs(s, loot);
        if (where)
          expect(Math.hypot(where.x - at.x, where.y - at.y)).toBeGreaterThan(NEIGHBOUR.radius);
      }
    }
  }, 60_000);
});
