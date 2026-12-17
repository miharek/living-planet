import { describe, expect, it } from 'vitest';
import { SCOUT, SIGHTS } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import { explorations, exploreCost } from '../../src/sim/explore';
import { findAt, placeAt, sightAt, type SightId } from '../../src/sim/finds';
import { personAt, placeLine, placeName } from '../../src/sim/names';
import { homeAt, route, scout } from '../../src/sim/scouts';
import { newWorld, type State } from '../../src/sim/state';
import { AROUND, disc, frontier, key, natural, revealed, terrain } from '../../src/sim/world';
import { must } from './helpers';

/** A new world with supplies to spare. */
const stocked = (seed = 1, supplies = 200): State => {
  const s = newWorld(seed);
  return { ...s, resources: { ...s.resources, supplies } };
};

/** The land frontier cells nearest the start first. */
const edge = (s: State) =>
  frontier(s)
    .filter(([x, y]) => terrain(s, x, y) !== 'water')
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b));

describe('scouts (REWORK R3)', () => {
  it('set out at once with the supplies in, and the mist rolls back as they walk', () => {
    const s = stocked();
    const [x, y] = edge(s)[0]!;
    const sent = must(s, { type: 'explore', x, y });
    const trip = sent.trips[0]!;
    expect(trip.left).toBe(s.time);
    expect(trip.home).toEqual([0, 0]);
    expect(sent.resources.supplies).toBe(s.resources.supplies - exploreCost(x, y));
    const path = trip.path!;
    expect(path[0]).toEqual([0, 0]);
    expect(path.at(-1)).toEqual([x, y]);
    // One cell a second, each step to a side, never over water.
    for (let i = 1; i < path.length; i++)
      expect(
        Math.abs(path[i]![0] - path[i - 1]![0]) + Math.abs(path[i]![1] - path[i - 1]![1]),
      ).toBe(1);
    expect(path.every(([px, py]) => terrain(s, px, py) !== 'water')).toBe(true);

    const walk = (path.length - 1) / SCOUT.speed;
    // The mist rolls back a little with each cell, around the cells walked, in order.
    expect(revealed(sent).has(key(x, y))).toBe(false);
    const sizes = [0, 1, 2].map((i) => revealed(advance(sent, (walk * i) / 2)).size);
    expect(sizes[1]).toBeGreaterThan(sizes[0]!);
    expect(sizes[2]).toBeGreaterThan(sizes[1]!);
    const there = advance(sent, walk);
    const centres = there.reveals.slice(s.reveals.length).map(([cx, cy]) => key(cx, cy));
    const order = path.map(([px, py]) => key(px, py));
    expect(centres.map((c) => order.indexOf(c))).toEqual(
      centres.map((c) => order.indexOf(c)).sort((p, q) => p - q),
    );
    expect(revealed(there).has(key(x, y))).toBe(true);
    expect(explorations(there)).toBe(1);
    expect(there.trips).toHaveLength(1);
    // Home again after walking back, and nothing more is revealed on the way.
    const home = advance(sent, 2 * walk);
    expect(home.trips).toHaveLength(0);
    expect(home.reveals).toEqual(there.reveals);
  });

  it('wait in the queue until the supplies come in, before any plan takes them', () => {
    const s = newWorld(1);
    // A camp makes supplies; a lighthouse plan would take every one of them.
    const world: State = {
      ...s,
      resources: { ...s.resources, supplies: 0 },
      buildings: [
        { type: 'hut', x: 1, y: 1 },
        { type: 'camp', x: 0, y: 1 },
      ],
      plans: [{ type: 'lighthouse', x: -1, y: -1, delivered: {} }],
    };
    const [x, y] = edge(world)[0]!;
    const sent = must(world, { type: 'explore', x, y });
    expect(sent.trips[0]!.left).toBeUndefined();
    expect(sent.trips[0]!.home).toEqual([0, 1]);
    const later = advance(sent, 4 * 60);
    expect(later.trips[0]?.left ?? 'home already').toBeDefined();
    expect(later.explored).toBe(1);
  });

  it('each make up to three trips in turn, and the nearest scout goes', () => {
    let s = stocked();
    const cells = edge(s).slice(0, 4);
    for (const [x, y] of cells.slice(0, SCOUT.queue)) s = must(s, { type: 'explore', x, y });
    expect(s.trips.filter((t) => t.left !== undefined)).toHaveLength(1);
    const [x, y] = cells[SCOUT.queue]!;
    expect(apply(s, { type: 'explore', x, y })).toEqual({
      ok: false,
      reason: 'Every scout has 3 trips to make',
    });
    // The second sets out the moment the first is home.
    const first = s.trips[0]!;
    const next = advance(s, homeAt(first) - s.time + 1);
    expect(next.trips[0]!.left).toBeDefined();
    expect(next.trips).toHaveLength(SCOUT.queue - 1);

    // With camps east and west, a trip east goes from the east camp.
    const camps: State = {
      ...stocked(),
      buildings: [
        { type: 'camp', x: 2, y: 0 },
        { type: 'camp', x: -2, y: 0 },
      ],
    };
    const east = edge(camps).find(([cx]) => cx > 2)!;
    expect(must(camps, { type: 'explore', x: east[0], y: east[1] }).trips[0]!.home).toEqual([2, 0]);
  });

  it('can be called off while waiting, not once on the way', () => {
    let s = stocked();
    const [a, b] = edge(s);
    s = must(s, { type: 'explore', x: a![0], y: a![1] });
    s = must(s, { type: 'explore', x: b![0], y: b![1] });
    expect(apply(s, { type: 'cancel', x: a![0], y: a![1] })).toEqual({
      ok: false,
      reason: 'The scout is already on the way',
    });
    const off = must(s, { type: 'cancel', x: b![0], y: b![1] });
    expect(off.trips).toHaveLength(1);
    expect(off.resources.supplies).toBe(s.resources.supplies);
  });

  it('are stopped by water, and cross it near a harbour', () => {
    const reachable = (s: State, x: number, y: number) => {
      const shore = disc(x, y, 3)
        .filter(([cx, cy]) => terrain(s, cx, cy) !== 'water')
        .sort(([ax, ay], [bx, by]) => Math.hypot(ax - x, ay - y) - Math.hypot(bx - x, by - y))[0]!;
      const end = route(s, [0, 0], shore).at(-1)!;
      return end[0] === shore[0] && end[1] === shore[1];
    };
    // A water cell two or three cells off the shore, with water all around it.
    const s = { ...stocked(), buildings: [] };
    const target = disc(0, 0, 40).find(
      ([x, y]) =>
        Math.hypot(x, y) > 5 &&
        terrain(s, x, y) === 'water' &&
        disc(x, y, 1).every(([cx, cy]) => terrain(s, cx, cy) === 'water') &&
        disc(x, y, 3).some(([cx, cy]) => terrain(s, cx, cy) !== 'water') &&
        // Its nearest shore can be walked to, not an island in the lake.
        reachable(s, x, y),
    )!;
    expect(target).toBeDefined();
    const dry = route(s, [0, 0], target);
    expect(dry.at(-1)).not.toEqual(target);
    expect(dry.every(([x, y]) => terrain(s, x, y) !== 'water')).toBe(true);
    // As near as it gets on foot: within a cell of the nearest land to it.
    const shore = Math.min(
      ...disc(target[0], target[1], 3)
        .filter(([cx, cy]) => terrain(s, cx, cy) !== 'water')
        .map(([cx, cy]) => Math.hypot(cx - target[0], cy - target[1])),
    );
    expect(Math.hypot(dry.at(-1)![0] - target[0], dry.at(-1)![1] - target[1])).toBeLessThanOrEqual(
      shore + 1,
    );
    const harbour: State = {
      ...s,
      buildings: [{ type: 'harbour', x: target[0], y: target[1] }],
    };
    expect(route(harbour, [0, 0], target).at(-1)).toEqual(target);
  });

  it('go on while the player is away, revealing what they would in play', () => {
    let s = stocked(2);
    for (const [x, y] of edge(s).slice(0, 3)) s = must(s, { type: 'explore', x, y });
    const away = advance(s, 600);
    let play = s;
    for (let i = 0; i < 1200; i++) play = advance(play, 0.5);
    expect(away.trips).toHaveLength(0);
    expect(play.trips).toHaveLength(0);
    expect(away.explored).toBe(3);
    expect(play.explored).toBe(3);
    expect([...revealed(away)].sort()).toEqual([...revealed(play)].sort());
    expect(away.journal.map((e) => key(e.x, e.y)).sort()).toEqual(
      play.journal.map((e) => key(e.x, e.y)).sort(),
    );
  });

  it('note every place they come upon, with the day and who found it', () => {
    let s = stocked(3, 2000);
    for (let i = 0; i < 40 && s.journal.length < 3; i++) {
      // Always the cell farthest out, so the scouts head away from home.
      const far = frontier(s)
        .filter(([x, y]) => terrain(s, x, y) !== 'water')
        .sort((a, b) => Math.hypot(...b) - Math.hypot(...a))[0]!;
      s = advance(must(s, { type: 'explore', x: far[0], y: far[1] }), 120);
    }
    expect(s.journal.length).toBeGreaterThanOrEqual(3);
    const land = revealed(s);
    for (const e of s.journal) {
      expect(placeAt(s, e.x, e.y)).not.toBeNull();
      expect(land.has(key(e.x, e.y))).toBe(true);
      expect(e.by).toBe(personAt(s.seed, 0, 0));
      expect(e.day).toBeGreaterThanOrEqual(1);
    }
    // Each only once.
    expect(new Set(s.journal.map((e) => key(e.x, e.y))).size).toBe(s.journal.length);
  });

  it('see farther from a lookout rock', () => {
    let lookout: [number, number] | undefined;
    let seed = 1;
    for (; !lookout && seed < 40; seed++) {
      const world = newWorld(seed);
      lookout = disc(0, 0, 30).find(([x, y]) => sightAt(world, x, y) === 'lookout');
    }
    expect(lookout).toBeDefined();
    const s = newWorld(seed - 1);
    const [x, y] = lookout!;
    // A trip that has just reached the rock.
    const at: State = {
      ...s,
      trips: [{ x, y, home: [0, 0], left: s.time, path: [[x, y]], sees: 2, walked: 0 }],
    };
    expect(scout(at).reveals.at(-1)).toEqual([x, y, 2 + SCOUT.lookout]);
  });
});

describe('sights (REWORK R3)', () => {
  const seeds = Array.from({ length: 20 }, (_, i) => i + 1);

  it('lie only where no find does, each by its rule, and one in three places is a sight', () => {
    let finds = 0;
    let sights = 0;
    const kinds = new Set<SightId>();
    for (const seed of seeds) {
      const s = newWorld(seed);
      for (const [x, y] of disc(0, 0, 40)) {
        if (findAt(s, x, y)) finds++;
        const sight = sightAt(s, x, y);
        if (!sight) continue;
        sights++;
        kinds.add(sight);
        expect(findAt(s, x, y)).toBeNull();
        const rule: { on: readonly string[]; distance: number } = SIGHTS[sight];
        expect(rule.on).toContain(natural(s, x, y));
        expect(Math.hypot(x, y)).toBeGreaterThanOrEqual(rule.distance);
        if (sight === 'herons')
          expect(AROUND.some(([dx, dy]) => natural(s, x + dx, y + dy) === 'water')).toBe(true);
        if (sight === 'falls')
          expect(AROUND.some(([dx, dy]) => natural(s, x + dx, y + dy) === 'rock')).toBe(true);
      }
    }
    expect(sights / (finds + sights)).toBeGreaterThanOrEqual(1 / 3);
    expect([...kinds].sort()).toEqual(Object.keys(SIGHTS).sort());
  });

  it('and finds each have a name and a sentence, the same every time', () => {
    const s = newWorld(1);
    const places = disc(0, 0, 40).filter(([x, y]) => placeAt(s, x, y));
    expect(places.length).toBeGreaterThan(20);
    for (const [x, y] of places) {
      const kind = placeAt(s, x, y)!;
      expect(placeName(s, kind, x, y)).toMatch(/^The [A-Z][a-z]+ [A-Z][A-Za-z ]+$/);
      expect(placeLine(s, kind, x, y)).toMatch(/^[A-Z].*\.$/);
      expect(placeLine(s, kind, x, y)).not.toContain('{');
      expect(placeName(s, kind, x, y)).toBe(placeName(newWorld(1), kind, x, y));
    }
  });
});
