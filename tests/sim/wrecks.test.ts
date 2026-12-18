import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { FINDS, LEVELS } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { FIND_NAMES, findAt } from '../../src/sim/finds';
import { placeLine, placeName } from '../../src/sim/names';
import {
  hint,
  LEVELLED,
  missing,
  onBoat,
  onFoot,
  PARTS,
  RECIPES,
  stash,
  whereIs,
} from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { AROUND, disc, key, natural, shallowAt } from '../../src/sim/world';

const SHIP_PARTS = ['compass', 'keel', 'sail'];
const SEA = ['wreck', 'reef'];
const third = LEVELLED.filter((l) => l.level === 3);

/** Seed 1 in its boat beside the wreck that holds the keel, the water around it explored. */
function byKeel(riding: boolean): { s: State; at: { x: number; y: number } } {
  const base = newWorld(1);
  const at = whereIs(base, { part: 'keel' })!;
  const [x, y] = AROUND.map(([dx, dy]) => [at.x + dx, at.y + dy]).find(([x, y]) =>
    shallowAt(base, x!, y!),
  )!;
  const s: State = {
    ...base,
    reveals: [...base.reveals, [at.x, at.y, 4]],
    me: { x: x!, y: y!, facing: 0 },
    pack: riding ? ['boat'] : [],
    vehicles: { boat: { x: x!, y: y! } },
    riding: riding ? 'boat' : null,
  };
  return { s, at };
}

describe('wrecks and reefs (run 1, the seas)', () => {
  it('each has a name and a sentence', () => {
    const s = newWorld(1);
    for (const kind of SEA) {
      expect(FIND_NAMES[kind as 'wreck']).toBeTruthy();
      expect(FINDS[kind as 'wreck'].on).toEqual(['water']);
      expect(placeName(s, kind as 'wreck', 3, 4)).toMatch(/^The \w+ \w+/);
      expect(placeLine(s, kind as 'wreck', 3, 4)).toMatch(/\.$/);
    }
    for (const p of SHIP_PARTS) expect(PARTS[p as 'keel'].name && PARTS[p as 'keel'].said);
  });

  it('lie only on shallow water with water all around, and never on land', () => {
    const s = newWorld(1);
    let seen = 0;
    for (const [x, y] of disc(0, 0, 90)) {
      const kind = findAt(s, x, y);
      if (!kind || !SEA.includes(kind)) {
        if (kind) expect(natural(s, x, y)).not.toBe('water');
        continue;
      }
      seen++;
      expect(shallowAt(s, x, y)).toBe(true);
      expect(AROUND.every(([dx, dy]) => natural(s, x + dx, y + dy) === 'water')).toBe(true);
    }
    expect(seen).toBeGreaterThan(0);
  });

  it('the ship is level 3, known from the start, from a keel, a sail and a compass', () => {
    expect(RECIPES.ship).toMatchObject({ level: 3, at: 'shipyard', known: true });
    expect([...RECIPES.ship.parts].sort()).toEqual(SHIP_PARTS);
    expect(third.map((l) => ('part' in l.loot ? l.loot.part : '')).sort()).toEqual(SHIP_PARTS);
    // The book says where each lies, out at sea.
    const s = newWorld(1);
    expect(missing(s, 'ship')).toContain(`${PARTS.keel.name}, ${hint(s, { part: 'keel' })}`);
    expect(hint(s, { part: 'keel' })).toMatch(/^at a (wreck|reef), far out to the [a-z-]+$/);
  });

  it(
    'leaves no dead end on 40 seeds: every level 3 part lies at a wreck or reef the boat reaches',
    { timeout: 120_000 },
    () => {
      for (let seed = 1; seed <= 40; seed++) {
        const s = newWorld(seed);
        const sea = onBoat(s);
        const foot = onFoot(s);
        // The water rowed touches land the explorer walks to: a shipyard can stand there.
        expect(
          [...sea].some((k) => {
            const [x, y] = k.split(',').map(Number) as [number, number];
            return AROUND.some(([dx, dy]) => foot.has(key(x + dx, y + dy)));
          }),
          `seed ${seed}`,
        ).toBe(true);
        for (const { loot } of third) {
          const at = whereIs(s, loot);
          const what = `seed ${seed}, ${JSON.stringify(loot)}`;
          expect(at, what).not.toBeNull();
          expect(SEA, what).toContain(findAt(s, at!.x, at!.y));
          expect(sea.has(key(at!.x, at!.y)), what).toBe(true);
          expect(Math.hypot(at!.x, at!.y), what).toBeLessThanOrEqual(LEVELS[3].to);
        }
      }
    },
  );

  it('places them last, so every level 1 and 2 thing stays where it lay (seeds 1 to 3)', () => {
    const before = JSON.parse(
      readFileSync(new URL('./stash-before-ship.json', import.meta.url), 'utf8'),
    ) as Record<string, Record<string, string>>;
    for (const seed of [1, 2, 3]) {
      const now = Object.fromEntries(
        [...stash(newWorld(seed))].map(([k, l]) => [
          'part' in l ? l.part : `recipe:${l.recipe}`,
          k,
        ]),
      );
      // The ship's parts, the watchtower's (run 2, cycle 4) and the lamp's (run 3) came later.
      for (const part of [
        ...SHIP_PARTS,
        ...RECIPES.watchtower.parts,
        ...RECIPES['safety-lamp'].parts,
      ])
        delete now[part];
      expect(now, `seed ${seed}`).toEqual(before[seed]);
    }
  });

  it('a wreck is out of reach on foot, and gives its part from the boat', () => {
    const walking = byKeel(false);
    const refused = apply(walking.s, { type: 'search', ...walking.at });
    expect(refused).toMatchObject({ ok: false, reason: 'Row out to it in a boat' });
    const { s, at } = byKeel(true);
    const far = apply({ ...s, me: { x: at.x + 3, y: at.y, facing: 0 } }, { type: 'search', ...at });
    expect(far).toMatchObject({ ok: false, reason: 'Row closer to it' });
    const r = apply(s, { type: 'search', ...at });
    expect(r.ok).toBe(true);
    if (r.ok) {
      expect(r.state.pack).toContain('keel');
      expect(r.state.found).toContain(key(at.x, at.y));
    }
  });
});
