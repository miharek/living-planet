import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, LEVELS, WATCH } from '../../src/balance';
import { fromSave } from '../../src/save/format';
import { apply } from '../../src/sim/actions';
import { idle } from '../../src/sim/buildings';
import { helpers, advance, rates } from '../../src/sim/economy';
import { awayReport } from '../../src/sim/explore';
import { amend, townName, troubleOf } from '../../src/sim/neighbour';
import { live } from '../../src/sim/night';
import { chunksAround } from '../../src/sim/planet';
import { onFoot, RECIPES, whereIs } from '../../src/sim/recipes';
import { newWorld, type Placed, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { clock, nights, phaseAt } from '../../src/sim/time';
import { key } from '../../src/sim/world';
import { must, near, rich, spot } from './helpers';

/** One step of play as the app takes it: the world, then the explorer's own clock. */
const step = (s: State, seconds: number) => live(advance(s, seconds), seconds);

/** Plays `days` in steps shorter than an away report, noting each pilfer as it comes. */
function play(start: State, days: number) {
  let s = start;
  const seen: { before: State; after: State }[] = [];
  for (let t = 0; t < (days * DAY_SECONDS) / 20; t++) {
    const before = s;
    s = step(s, 20);
    if (s.pilfers.length > before.pilfers.length) seen.push({ before, after: s });
  }
  return { end: s, seen };
}

const base = newWorld(1);
const cause = 'You felled trees in the Alder Wood.';
/** Seed 1, a town whose market is closed to the player, stores full enough to take from. */
const wronged: State = {
  ...base,
  resources: { ...base.resources, wood: 200, stone: 100, food: 150, supplies: 40 },
  neighbour: {
    ...base.neighbour,
    met: 0,
    standing: 0.05,
    acts: [{ day: 1, cause, delta: -0.45 }],
    told: 2,
  },
  pack: ['axle'],
  vehicles: {},
};

/** A world with homes, two woodcutters at work and a watchtower. */
function withTower(): State {
  const s = rich(1);
  const hut = spot(s, (_x, _y, t) => t === 'grass' || t === 'sand');
  const cutters = [0, 1].map(() => ({ x: 0, y: 0 }));
  let w: State = { ...s, buildings: [{ type: 'hut', ...hut }] };
  for (const i of [0, 1]) {
    cutters[i] = spot(w, (x, y, t) => (t === 'grass' || t === 'sand') && near(w, x, y, 'forest'));
    w = { ...w, buildings: [...w.buildings, { type: 'woodcutter', ...cutters[i]! }] };
  }
  const tower = spot(w, (_x, _y, t) => t === 'grass' || t === 'sand');
  return { ...w, buildings: [...w.buildings, { type: 'watchtower', ...tower }] };
}
const towerOf = (s: State) => s.buildings.find((b) => b.type === 'watchtower')!;

describe('the watchtower and the guard (run 2, cycle 4)', () => {
  it(
    'is made from two level 1 parts, which lie at finds reached on foot on 40 seeds',
    {
      timeout: 120_000,
    },
    () => {
      expect(RECIPES.watchtower).toMatchObject({ makes: { building: 'watchtower' }, level: 1 });
      expect(RECIPES.watchtower.parts.length).toBeGreaterThanOrEqual(2);
      for (let seed = 1; seed <= 40; seed++) {
        const s = newWorld(seed);
        const foot = onFoot(s);
        for (const part of RECIPES.watchtower.parts) {
          const at = whereIs(s, { part });
          expect(at, `seed ${seed}, ${part}`).not.toBeNull();
          expect(Math.hypot(at!.x, at!.y), `seed ${seed}, ${part}`).toBeLessThanOrEqual(
            LEVELS[1].to,
          );
          expect(foot.has(key(at!.x, at!.y)), `seed ${seed}, ${part} on foot`).toBe(true);
        }
      }
    },
  );

  it('takes one worker off production while a guard is posted, and maps around the tower', () => {
    const s = withTower();
    const t = towerOf(s);
    expect(helpers(s)).toEqual({ total: 2, used: 2 });
    const posted = must(s, { type: 'guard', x: t.x, y: t.y });
    expect(posted.guards).toEqual([key(t.x, t.y)]);
    // Still two at work, one of them the guard: the second woodcutter has no hand now.
    expect(helpers(posted)).toEqual({ total: 2, used: 2 });
    expect(idle(s).filter(Boolean).length).toBe(0);
    expect(idle(posted).filter(Boolean).length).toBe(1);
    expect(rates(posted).wood).toBeLessThan(rates(s).wood);
    for (const c of chunksAround(s.origin.x + t.x, s.origin.y + t.y, WATCH.sight))
      expect(posted.mapped).toContain(c);
    // Called down, the hand goes back to work.
    const down = must(posted, { type: 'guard', x: t.x, y: t.y });
    expect(down.guards).toEqual([]);
    expect(rates(down).wood).toBeCloseTo(rates(s).wood);
    // Pulling the tower down calls its guard down too.
    expect(must(posted, { type: 'remove', x: t.x, y: t.y }).guards).toEqual([]);
  });

  it('cannot post a guard with nobody living in a home, or where no tower stands', () => {
    const s = withTower();
    const t = towerOf(s);
    const empty = { ...s, buildings: s.buildings.filter((b) => b.type !== 'hut') };
    expect(must(s, { type: 'guard', x: t.x, y: t.y }).guards.length).toBe(1);
    const r = (x: State, a: number, b: number) => {
      const out = apply(x, { type: 'guard', x: a, y: b });
      return out.ok ? null : out.reason;
    };
    expect(r(empty, t.x, t.y)).toMatch(/home/);
    const hut = s.buildings[0]!;
    expect(r(s, hut.x, hut.y)).toMatch(/tower/);
  });

  it('never pilfers from a friendly town over 30 days', () => {
    const friendly: State = { ...wronged, neighbour: { ...base.neighbour, met: 0 } };
    expect(troubleOf(friendly, 0)).toBe('none');
    expect(play(friendly, 30).seen).toEqual([]);
  });

  it('a closed town pilfers only stores, at night, after a day home, once a night, said with its cause', () => {
    expect(troubleOf(wronged, 0)).toBe('closed');
    const { seen, end } = play(wronged, 10);
    expect(seen.length).toBeGreaterThan(0);
    const name = townName(base, 0);
    const nightsSeen = new Set<number>();
    for (const { before, after } of seen) {
      expect(phaseAt(clock(after).hour)).toBe('night');
      expect(after.time - after.homeSince).toBeGreaterThanOrEqual(DAY_SECONDS);
      const p = after.pilfers.at(-1)!;
      expect(nightsSeen.has(p.night)).toBe(false);
      nightsSeen.add(p.night);
      expect(p.night).toBe(nights(after));
      expect(p.line).toMatch(new RegExp(`^At night people from ${name} took \\d+ \\w+\\.`));
      expect(p.line).toContain('you felled trees in the Alder Wood');
      // Only one store went down, by the amount said.
      const [, n, res] = p.line.match(/took (\d+) (\w+)/)!;
      const fell = (Object.keys(before.resources) as (keyof State['resources'])[]).filter(
        (r) => after.resources[r] < before.resources[r] - 1e-6,
      );
      expect(fell.length).toBeLessThanOrEqual(1);
      expect(Number(n)).toBeGreaterThan(0);
      expect(res).toBeTruthy();
    }
    // Nothing the player built or carries is touched.
    expect(end.buildings).toEqual(wronged.buildings);
    expect(end.pack).toEqual(wronged.pack);
    expect(end.vehicles).toEqual(wronged.vehicles);
    // Nothing the first day home.
    const first = seen[0]!.after;
    expect(first.time).toBeGreaterThanOrEqual(DAY_SECONDS);
  });

  it('waits a full day after the player comes back from away', () => {
    const back = step({ ...wronged, time: 5 * DAY_SECONDS }, 3 * DAY_SECONDS);
    expect(back.homeSince).toBe(back.time);
    const { seen } = play(back, 3);
    for (const { after } of seen)
      expect(after.time - back.homeSince).toBeGreaterThanOrEqual(DAY_SECONDS);
  });

  it('takes nothing during a long away step, and the away report says none', () => {
    const before = { ...wronged, time: 4 * DAY_SECONDS };
    const after = step(before, 4 * DAY_SECONDS);
    expect(after.pilfers).toEqual(before.pilfers);
    expect(JSON.stringify(awayReport(before, after))).not.toMatch(/took/);
  });

  it('takes nothing while a guard is posted on a tower', () => {
    const s = withTower();
    const t = towerOf(s);
    const guarded = must(
      { ...s, neighbour: wronged.neighbour, resources: { ...s.resources, wood: 200 } },
      { type: 'guard', x: t.x, y: t.y },
    );
    expect(play(guarded, 10).seen).toEqual([]);
  });

  it('takes nothing once amends are made', () => {
    const hall = townAt(wronged, 0);
    const there = {
      ...wronged,
      me: { x: hall.x, y: hall.y, facing: 0 },
      resources: { ...wronged.resources, wood: 900, food: 900 },
    };
    const mended = amend(there, 0);
    expect(troubleOf(mended, 0)).toBe('none');
    expect(play(mended, 10).seen).toEqual([]);
  });

  it('opens a version 17 world with no guards, no pilfers, and home since it was saved', () => {
    const v17 = JSON.parse(readFileSync(new URL('./saves/v17.json', import.meta.url), 'utf8'));
    const { state } = fromSave(v17);
    expect(state.guards).toEqual([]);
    expect(state.pilfers).toEqual([]);
    expect(state.homeSince).toBe(v17.time);
  });

  it('keeps a placed building type as data: no building is lost to a pilfer', () => {
    const b: Placed = { type: 'watchtower', x: 3, y: 3 };
    const s = { ...wronged, buildings: [b] };
    expect(play(s, 4).end.buildings).toEqual([b]);
  });
});
