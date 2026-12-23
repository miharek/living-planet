import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, DAYS_PER_SEASON, GATHER } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { canBuild, costOf, staffed } from '../../src/sim/buildings';
import { advance, effectiveRates, helpers } from '../../src/sim/economy';
import { needOf, readyIn, planReady } from '../../src/sim/plans';
import { noResources, newWorld, type State } from '../../src/sim/state';
import { season } from '../../src/sim/time';
import { must, near, place, rich, spot } from './helpers';
import { beside } from './player';

const empty = noResources();
const grass = (s: State) =>
  spot(
    s,
    (x, y, t) => t === 'grass' && ![...s.buildings, ...s.plans].some((b) => b.x === x && b.y === y),
  );

/** A world with a working, well-fed woodcutter and no wood in store, so wood comes only from it. */
function cutting(stone = 0): State {
  const s = place(place(rich(), 'hut'), 'woodcutter');
  return { ...s, resources: { ...empty, stone, food: 500 } };
}

describe('plans', () => {
  it('build at once when the stock is there', () => {
    const s = rich();
    const at = grass(s);
    const after = must(s, { type: 'build', building: 'hut', ...at });
    expect(after.buildings).toEqual([{ type: 'hut', ...at }]);
    expect(after.plans).toEqual([]);
    expect(after.resources.wood).toBe(1000 - 15);
  });

  it('never refuse for cost: a plan holds the cell and takes what there is', () => {
    const s: State = { ...rich(), resources: { ...empty, wood: 6 } };
    const at = grass(s);
    const after = must(s, { type: 'build', building: 'farm', ...at });
    expect(after.buildings).toEqual([]);
    expect(after.plans).toEqual([{ type: 'farm', ...at, delivered: { wood: 6 } }]);
    expect(after.resources.wood).toBe(0);
    expect(needOf(after, 0)).toEqual({ wood: 4, stone: 5 });
  });

  it('count as no building, but hold their cell', () => {
    const s: State = { ...rich(), resources: { ...empty } };
    const at = grass(s);
    const planned = must(s, { type: 'build', building: 'hut', ...at });
    expect(helpers(planned)).toEqual({ total: 0, used: 0 });
    expect(staffed(planned)).toEqual([]);
    expect(canBuild(planned, 'farm', at.x, at.y)).toBe('Something is already planned here');
    expect(apply(planned, { type: 'gather', ...at }).ok).toBe(false);
  });

  it('let only one plan of a landmark stand', () => {
    const s: State = { ...rich(5, 5000), resources: { ...empty } };
    const at = grass(s);
    const planned = must(s, { type: 'build', building: 'tower', ...at });
    const other = grass(planned);
    expect(canBuild(planned, 'tower', other.x, other.y)).toBe('Only one can be built');
  });

  it('complete on their own once stock arrives, in play', () => {
    let s = cutting();
    s = must(s, { type: 'build', building: 'hut', ...grass(s) });
    expect(s.plans).toHaveLength(1);
    const minutes = 15 / effectiveRates(s).wood;
    for (let t = 0; t < (minutes + 1) * 60; t += 0.5) s = advance(s, 0.5);
    expect(s.plans).toEqual([]);
    expect(s.buildings.filter((b) => b.type === 'hut')).toHaveLength(2);
  });

  it('complete while the player is away, in the order they were placed', () => {
    let s = cutting(20);
    s = must(s, { type: 'build', building: 'hut', ...grass(s) });
    s = must(s, { type: 'build', building: 'lantern', ...grass(s) });
    s = must(s, { type: 'build', building: 'hut', ...grass(s) });
    const order = s.plans.map((p) => `${p.type} ${p.x},${p.y}`);
    const away = advance(s, DAY_SECONDS);
    expect(away.plans).toEqual([]);
    expect(away.buildings.slice(-3).map((b) => `${b.type} ${b.x},${b.y}`)).toEqual(order);
  });

  it('take stock in order, each resource going to the first plan that needs it', () => {
    let s: State = { ...rich(), resources: { ...empty, wood: 10 } };
    s = must(s, { type: 'build', building: 'hut', ...grass(s) });
    expect(s.plans[0]!.delivered).toEqual({ wood: 10 });
    // The farm waits behind the hut for wood, but nothing ahead of it wants stone.
    s = must(s, { type: 'build', building: 'farm', ...grass(s) });
    const rock = spot(s, (_x, _y, t) => t === 'rock');
    s = must({ ...beside(s, rock.x, rock.y), bag: {} }, { type: 'gather', ...rock });
    // Away from camp it is carried, and the plan gets it once it is put down there (run 5).
    expect([s.bag, s.plans[1]!.delivered]).toEqual([GATHER.rock, {}]);
    s = must({ ...s, me: { x: 0, y: 0, facing: 0 } }, { type: 'stow' });
    expect(s.plans[1]!.delivered).toEqual(GATHER.rock);
  });

  it('move to the front when asked, and finish first', () => {
    let s = cutting(20);
    s = must(s, { type: 'build', building: 'hut', ...grass(s) });
    const lantern = grass(s);
    s = must(s, { type: 'build', building: 'lantern', ...lantern });
    s = must(s, { type: 'first', ...lantern });
    expect(s.plans[0]).toMatchObject({ type: 'lantern', ...lantern });
    s = advance(s, 60);
    expect(s.buildings.at(-1)).toEqual({ type: 'lantern', ...lantern });
  });

  it('give back what was delivered when cancelled, even past the cap', () => {
    let s: State = { ...rich(), resources: { ...empty, wood: 40 } };
    const at = grass(s);
    s = must(s, { type: 'build', building: 'tower', ...at });
    s = { ...s, resources: { ...s.resources, wood: 150 } };
    s = must(s, { type: 'cancel', ...at });
    expect(s.plans).toEqual([]);
    expect(s.resources.wood).toBe(190);
    expect(apply(s, { type: 'cancel', ...at }).ok).toBe(false);
  });

  it('take food that people eat only all at once, as paying did', () => {
    // Winter, with more eaten than made: no trickle that would empty the store bit by bit.
    let s = place(place(place(rich(), 'hut'), 'hut'), 'woodcutter');
    s = {
      ...s,
      time: DAYS_PER_SEASON * DAY_SECONDS * 3,
      resources: { ...empty, wood: 50, food: 15 },
    };
    expect(season(s)).toBe('winter');
    expect(effectiveRates(s).food).toBeLessThan(0);
    const at = grass(s);
    s = must(s, { type: 'build', building: 'camp', ...at });
    expect(s.plans[0]!.delivered.food ?? 0).toBe(0);
    expect(s.resources.food).toBe(15);
    // With all the plan needs in store, it takes it, and the camp stands.
    s = must({ ...s, resources: { ...s.resources, food: 50 } }, { type: 'first', ...at });
    expect(s.plans).toEqual([]);
    expect(s.resources.food).toBe(30);
  });

  it('take food a little at a time while more is made than eaten', () => {
    let s = place(place(place(rich(), 'hut'), 'dock'), 'dock');
    s = { ...s, resources: { ...empty, wood: 50, food: 5 } };
    expect(effectiveRates(s).food).toBeGreaterThan(0);
    s = must(s, { type: 'build', building: 'camp', ...grass(s) });
    expect(s.plans[0]!.delivered.food).toBe(5);
  });

  it('cost what the next of their kind would, counting plans ahead of them', () => {
    let s: State = { ...rich(), resources: { ...empty } };
    s = must(s, {
      type: 'build',
      building: 'woodcutter',
      ...spot(s, (x, y, t) => t === 'grass' && near(s, x, y, 'forest')),
    });
    const second = spot(
      s,
      (x, y, t) =>
        t === 'grass' && near(s, x, y, 'forest') && !s.plans.some((p) => p.x === x && p.y === y),
    );
    s = must(s, { type: 'build', building: 'woodcutter', ...second });
    expect(needOf(s, 0)).toEqual(costOf(s, 'woodcutter', 0));
    expect(needOf(s, 1)).toEqual(costOf(s, 'woodcutter', 1));
  });

  it('say when they would be ready at the current rates', () => {
    let s = cutting();
    const rate = effectiveRates(s).wood;
    expect(readyIn(s, { wood: 15 })).toBeCloseTo((15 / rate) * 60);
    s = must(s, { type: 'build', building: 'hut', ...grass(s) });
    const need = needOf(s, 0).wood!;
    // A second plan waits for the first.
    expect(readyIn(s, { wood: 15 })).toBeCloseTo(((15 + need) / rate) * 60);
    expect(planReady(s, 0)).toBeCloseTo((need / rate) * 60);
    expect(readyIn(s, { stone: 5 })).toBe(Infinity);
    expect(readyIn({ ...s, plans: [], resources: { ...empty, wood: 20 } }, { wood: 15 })).toBe(0);
  });

  it('start empty in a new world', () => {
    expect(newWorld(1).plans).toEqual([]);
  });
});

it('no text in the game says "not enough"', () => {
  const files = (dir: string): string[] =>
    readdirSync(new URL(dir, import.meta.url), { withFileTypes: true }).flatMap((f) =>
      f.isDirectory() ? files(`${dir}${f.name}/`) : [`${dir}${f.name}`],
    );
  for (const file of files('../../src/')) {
    if (!/\.(ts|tsx)$/.test(file)) continue;
    const text = readFileSync(new URL(file, import.meta.url), 'utf8');
    expect(/not enough/i.test(text), file).toBe(false);
  }
});
