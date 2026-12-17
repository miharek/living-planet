import { describe, expect, it } from 'vitest';
import { AGE } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { canBuild, surroundings } from '../../src/sim/buildings';
import { advance, rates } from '../../src/sim/economy';
import { findAt, findHere } from '../../src/sim/finds';
import {
  boost,
  discover,
  exploreRadius,
  INSIGHTS,
  unlocked,
  learnedWhen,
} from '../../src/sim/insights';
import { noResources, newWorld, type State } from '../../src/sim/state';
import { disc, revealed, terrain } from '../../src/sim/world';
import { effectText, num, placeReasons } from '../../src/ui/text';
import { must, near, place, rich, spot, openSeed } from './helpers';
import { beside } from './player';

const DAY = 480;
const fired = (s: State, id: string) => s.insights.filter((i) => i === id).length;

/** A rich world with no insights at all. */
const bare = (): State => ({ ...rich(), insights: [] });

describe('insights', () => {
  it('are the nineteen of SPEC section 15 and the studies, each with a toast and a hint', () => {
    expect(INSIGHTS.map((i) => i.id)).toEqual([
      'stilts',
      'saw-blades',
      'masonry',
      'letters',
      'irrigation',
      'lanterns',
      'map-making',
      'preserving',
      'old-stories',
      'granaries',
      'shipwrights',
      'great-works',
      'fish-racks',
      'timber-yards',
      'star-paths',
      'stonecutters',
      'grafting',
      'clay',
      'kilns',
      'apprentices',
      'crop-rotation',
      'cartography',
      'carpentry',
      'stonework',
      'seafaring',
      'husbandry',
      'forestry',
      'engineering',
      'pottery',
    ]);
    for (const i of INSIGHTS) {
      expect(i.toast, i.id).toMatch(/^[A-Z].*\.$/);
      expect(i.hint, i.id).toMatch(/^[A-Z].*\.$/);
      expect(i.name, i.id).toMatch(/^[A-Z]/);
    }
  });

  it('stilts: fires once, when 2 fishing docks stand', () => {
    let s = place(bare(), 'dock');
    expect(fired(s, 'stilts')).toBe(0);
    s = place(s, 'dock');
    expect(fired(s, 'stilts')).toBe(1);
    s = place(s, 'dock');
    expect(fired(s, 'stilts')).toBe(1);
  });

  it('saw blades: fires once, when 300 wood has been produced in total', () => {
    let s = place(place(bare(), 'hut'), 'woodcutter');
    s = { ...s, resources: { ...s.resources, wood: 0 }, produced: { ...s.produced, wood: 290 } };
    s = advance(s, 60);
    expect(fired(s, 'saw-blades')).toBe(0);
    s = advance(s, 15);
    expect(fired(s, 'saw-blades')).toBe(1);
    s = advance(s, 600);
    expect(fired(s, 'saw-blades')).toBe(1);
  });

  it('masonry: fires when 120 stone has been produced, gathering included', () => {
    const base = bare();
    let s: State = {
      ...base,
      resources: { ...base.resources, stone: 0 },
      produced: { ...base.produced, stone: 119 },
    };
    expect(fired(s, 'masonry')).toBe(0);
    const rock = spot(s, (_x, _y, t) => t === 'rock');
    s = must(beside(s, rock.x, rock.y), { type: 'gather', ...rock });
    expect(fired(s, 'masonry')).toBe(1);
  });

  it('irrigation: fires when 3 farms stand, and farms with water within 2 tiles grow 50% more', () => {
    let s = place(place(bare(), 'hut'), 'hut');
    const wet = spot(
      s,
      (x, y, t) => t === 'grass' && disc(x, y, 2).some(([a, b]) => terrain(s, a, b) === 'water'),
    );
    const dry = spot(
      s,
      (x, y, t) => t === 'grass' && !disc(x, y, 2).some(([a, b]) => terrain(s, a, b) === 'water'),
    );
    s = must(s, { type: 'build', building: 'farm', ...wet });
    s = must(s, { type: 'build', building: 'farm', ...dry });
    expect(rates(s).food).toBe(10);
    expect(fired(s, 'irrigation')).toBe(0);
    s = must(s, {
      type: 'build',
      building: 'farm',
      ...spot(
        s,
        (x, y, t) => t === 'grass' && !disc(x, y, 2).some(([a, b]) => terrain(s, a, b) === 'water'),
      ),
    });
    expect(fired(s, 'irrigation')).toBe(1);
    // Three farms also begin the Age of Orchards, which gives farms its bonus.
    expect(s.age).toBe('growth');
    expect(rates(s).food).toBeCloseTo((7.5 + 5 + 5) * (1 + AGE.bonus));
  });

  it('lanterns: fires once the first night has passed', () => {
    const s = newWorld(1);
    expect(fired(advance(s, DAY * 0.8), 'lanterns')).toBe(0);
    expect(fired(advance(s, DAY * 0.9), 'lanterns')).toBe(1);
  });

  it('map making: fires after 6 explorations, and exploring then reveals radius 3', () => {
    let s: State = {
      ...newWorld(openSeed()),
      resources: { ...noResources(), wood: 0, stone: 0, food: 0, supplies: 150 },
    };
    expect(exploreRadius(s)).toBe(2);
    const targets: [number, number][] = [
      [4, 0],
      [-4, 0],
      [0, 4],
      [0, -4],
      [7, 0],
      [-7, 0],
    ];
    // Each scout walks there and back before the next is sent: one goes round a lake.
    targets.forEach(([x, y], i) => {
      expect(fired(s, 'map-making'), `before exploration ${i + 1}`).toBe(0);
      s = advance(must(s, { type: 'explore', x, y }), 60);
    });
    expect(fired(s, 'map-making')).toBe(1);
    expect(exploreRadius(s)).toBe(3);
    s = advance(must(s, { type: 'explore', x: 10, y: 0 }), 10);
    expect(s.reveals.at(-1)).toEqual([10, 0, 3]);
  });

  // Learned in the first autumn, so the smokehouse can be ready before the first winter.
  it('preserving: fires as the first autumn begins, and unlocks the smokehouse', () => {
    const s = bare();
    // The sixth night ends at dawn on day 7, the first morning of autumn.
    const dawn = ((6 * 24 + 5 - 8) / 24) * DAY;
    expect(fired(advance(s, dawn - 10), 'preserving')).toBe(0);
    const later = advance(s, dawn + 10);
    expect(fired(later, 'preserving')).toBe(1);
    expect(unlocked(later, 'smokehouse')).toBe(true);
    expect(unlocked(s, 'smokehouse')).toBe(false);
  });

  it('old stories: fires after 3 finds are searched, and exploring then reveals radius 4', () => {
    let s: State = {
      ...bare(),
      reveals: [[0, 0, 30]],
      resources: { ...noResources(), wood: 0, stone: 0, food: 0, supplies: 0 },
    };
    const finds = disc(0, 0, 30).filter(([x, y]) => findHere(s, x, y));
    finds.slice(0, 3).forEach(([x, y], i) => {
      expect(fired(s, 'old-stories'), `before find ${i + 1}`).toBe(0);
      // Emptied after each search: far finds fill the stores, and a find waits while they are full.
      s = {
        ...must(s, { type: 'search', x, y }),
        resources: { ...noResources(), wood: 0, stone: 0, food: 0, supplies: 0 },
      };
    });
    expect(fired(s, 'old-stories')).toBe(1);
    expect(exploreRadius(s)).toBe(4);
  });

  it('granaries: fires when 1,500 food has been made, and unlocks the granary', () => {
    const s = {
      ...bare(),
      produced: { ...noResources(), wood: 0, stone: 0, food: 1499, supplies: 0 },
    };
    expect(fired(discover(s), 'granaries')).toBe(0);
    const more = discover({ ...s, produced: { ...s.produced, food: 1500 } });
    expect(fired(more, 'granaries')).toBe(1);
    expect(unlocked(more, 'granary')).toBe(true);
  });

  // Review 15: nothing new came after minute 95. These two come in the third hour.
  it("stonecutters: fires when 5,000 stone has been made, and unlocks the mason's yard", () => {
    const s = {
      ...bare(),
      produced: { ...noResources(), wood: 0, stone: 4999, food: 0, supplies: 0 },
    };
    expect(fired(discover(s), 'stonecutters')).toBe(0);
    const more = discover({ ...s, produced: { ...s.produced, stone: 5000 } });
    expect(fired(more, 'stonecutters')).toBe(1);
    expect(unlocked(more, 'mason')).toBe(true);
  });

  it('grafting: fires when 5,500 food has been made, and unlocks the orchard', () => {
    const s = {
      ...bare(),
      produced: { ...noResources(), wood: 0, stone: 0, food: 5499, supplies: 0 },
    };
    expect(fired(discover(s), 'grafting')).toBe(0);
    const more = discover({ ...s, produced: { ...s.produced, food: 5500 } });
    expect(fired(more, 'grafting')).toBe(1);
    expect(unlocked(more, 'orchard')).toBe(true);
  });

  it('shipwrights: fires after 12 explorations, and unlocks the harbour', () => {
    const at = (n: number): State => ({ ...bare(), explored: n });
    expect(fired(discover(at(11)), 'shipwrights')).toBe(0);
    expect(fired(discover(at(12)), 'shipwrights')).toBe(1);
    expect(unlocked(discover(at(12)), 'harbour')).toBe(true);
  });

  it('great works: fires when 25 buildings stand, and unlocks the three landmarks', () => {
    let s: State = {
      ...bare(),
      resources: { ...noResources(), wood: 5000, stone: 5000, food: 5000, supplies: 0 },
    };
    for (let i = 0; i < 24; i++) s = place(s, 'hut');
    expect(fired(s, 'great-works')).toBe(0);
    expect(unlocked(s, 'lighthouse')).toBe(false);
    // Lanterns light the way but house, work and store nothing, so they do not count.
    const lit = discover({ ...s, buildings: [...s.buildings, { type: 'lantern', x: 30, y: 30 }] });
    expect(fired(lit, 'great-works')).toBe(0);
    s = place(s, 'hut');
    expect(fired(s, 'great-works')).toBe(1);
    for (const id of ['lighthouse', 'long-hall', 'tower'] as const)
      expect(unlocked(s, id)).toBe(true);
  });

  // Late insights reward building one kind beside another, so placement matters after m71.
  it('fish racks: after 12 nights, smokehouses beside a fishing dock make 50% more', () => {
    const s = place(place(bare(), 'hut'), 'dock');
    const dock = s.buildings[1]!;
    const beside = { type: 'smokehouse' as const, x: dock.x + 1, y: dock.y };
    const apart = { type: 'smokehouse' as const, x: dock.x + 6, y: dock.y };
    const dawn = ((12 * 24 + 5 - 8) / 24) * DAY;
    const before = advance(s, dawn - 10);
    expect(fired(before, 'fish-racks')).toBe(0);
    expect(boost(before, beside)).toBe(1);
    const after = advance(s, dawn + 10);
    expect(fired(after, 'fish-racks')).toBe(1);
    expect(boost(after, beside)).toBe(1.5);
    expect(boost(after, apart)).toBe(1);
  });

  it('timber yards: at 28 buildings, sawmills within 2 of a woodcutter make 25% more', () => {
    const huts = (n: number) =>
      Array.from({ length: n }, (_, i) => ({ type: 'hut' as const, x: i, y: 40 }));
    const cutter = { type: 'woodcutter' as const, x: 0, y: 0 };
    const near = { type: 'sawmill' as const, x: 2, y: 0 };
    const far = { type: 'sawmill' as const, x: 4, y: 0 };
    const before = discover({ ...bare(), buildings: [cutter, ...huts(26)] });
    expect(fired(before, 'timber-yards')).toBe(0);
    const after = discover({ ...bare(), buildings: [cutter, ...huts(27)] });
    expect(fired(after, 'timber-yards')).toBe(1);
    expect(boost(after, near)).toBe(1.25);
    expect(boost(after, far)).toBe(1);
  });

  it('star paths: searching far standing stones makes exploring reveal radius 5', () => {
    const s = bare();
    const at = (kind: string) => {
      const t = spot(s, (x, y) => findAt(s, x, y) === kind, true);
      return `${t.x},${t.y}`;
    };
    const stones = at('stones');
    const other = at('ruins');
    expect(exploreRadius(discover({ ...s, found: [other] }))).toBe(2);
    const after = discover({ ...s, found: [other, stones] });
    expect(fired(after, 'star-paths')).toBe(1);
    expect(exploreRadius(after)).toBe(5);
  });

  it('a building sheet names each reason it makes more where it stands', () => {
    const s = place(place({ ...bare(), insights: ['fish-racks'] }, 'hut'), 'dock');
    const dock = s.buildings[1]!;
    const land = revealed(s);
    const beside = { type: 'smokehouse' as const, x: dock.x + 1, y: dock.y };
    const reasons = placeReasons(s, beside, land);
    expect(reasons).toContain('50% more beside a fishing dock');
    expect(placeReasons(s, { ...beside, x: dock.x + 6 }, land)).not.toContain(
      '50% more beside a fishing dock',
    );
    // The water around it is named first. Restated in Review 16: the dock beside it needs
    // water too, so the tiles they both touch are shared and said to be.
    const around = surroundings(s, 'smokehouse', beside.x, beside.y, land);
    expect(reasons).toEqual([
      `${around > 1 ? `${num((around - 1) * 100)}% more` : 'nothing more'} for the water it shares`,
      '50% more beside a fishing dock',
    ]);
  });

  it('say what the late boosts give, beside or near', () => {
    const text = (id: string) => effectText(INSIGHTS.find((i) => i.id === id)!.effect);
    expect(text('fish-racks')).toBe('Smokehouses beside a fishing dock make 50% more.');
    expect(text('timber-yards')).toBe('Sawmills near a woodcutter make 25% more.');
  });

  it('keep locked buildings out of reach until they are discovered', () => {
    const s = bare();
    const water = spot(s, (x, y, t) => t === 'water' && near(s, x, y, 'land'));
    expect(unlocked(s, 'stilt-house')).toBe(false);
    expect(canBuild(s, 'stilt-house', water.x, water.y)).toBe('Not discovered yet');
    expect(unlocked(s, 'hut')).toBe(true);
    const later = { ...s, insights: ['stilts'] };
    expect(canBuild(later, 'stilt-house', water.x, water.y)).toBeNull();
  });

  it('come in the order they were discovered, and survive a failed move', () => {
    let s = place(place(bare(), 'dock'), 'dock');
    expect(s.insights).toEqual(['stilts']);
    expect(apply(s, { type: 'remove', x: 999, y: 999 }).ok).toBe(false);
    s = advance(s, DAY);
    expect(s.insights).toEqual(['stilts', 'lanterns']);
  });
});

// The owner, 17 December 2026: "I have 8 buildings". Locked buildings show how they are learned.
describe('how a building is learned', () => {
  it('says the condition and how far along it is, and nothing once known', () => {
    const s = newWorld(1);
    expect(learnedWhen(s, 'sawmill')).toBe(
      'Learned after 300 wood made. 0 so far. Or study carpentry at a school.',
    );
    expect(learnedWhen(s, 'stilt-house')).toBe(
      'Learned when 2 fishing docks stand. 0 so far. Or study seafaring at a school.',
    );
    expect(learnedWhen(s, 'hut')).toBeNull();
    const known = { ...s, insights: INSIGHTS.map((i) => i.id) };
    expect(learnedWhen(known, 'sawmill')).toBeNull();
  });
});
