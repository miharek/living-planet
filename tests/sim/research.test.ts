import { describe, expect, it } from 'vitest';
import { BUILDING_NUMBERS, RESEARCH } from '../../src/balance';
import { apply } from '../../src/sim/actions';
import { nameOf } from '../../src/sim/buildings';
import { advance } from '../../src/sim/economy';
import { discover, unlocked } from '../../src/sim/insights';
import { PROJECTS, studyable, teaching } from '../../src/sim/research';
import { newWorld, type State } from '../../src/sim/state';
import { must, place, rich } from './helpers';

// The owner, 17 December 2026: "i want universities, research, underground, space
// exploration" and "not just another idle game, strategic" (docs/EVOLVE.md, step E2).
const TEACH = BUILDING_NUMBERS.school.teaches;
/** A school with a hut to staff it, in a world that has not learned the sawmill. */
const school = (): State => {
  const s = place(place(rich(), 'hut'), 'school');
  return { ...s, insights: s.insights.filter((i) => i !== 'saw-blades') };
};

describe('schools', () => {
  it('are learned when eight buildings stand, of any kind', () => {
    const s = newWorld(1);
    expect(unlocked(s, 'school')).toBe(false);
    // Stone houses count: a player who never builds a third hut still gets schools.
    const homes = [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({
      type: i % 2 ? ('hut' as const) : ('stone-house' as const),
      x: 40 + i,
      y: 40,
    }));
    expect(unlocked(discover({ ...s, buildings: homes.slice(0, 7) }), 'school')).toBe(false);
    expect(unlocked(discover({ ...s, buildings: homes }), 'school')).toBe(true);
  });

  it('teach knowledge with a helper, and a college teaches twice as much', () => {
    const s = school();
    expect(teaching(s)).toBe(TEACH);
    expect(advance(s, 60).knowledge).toBeCloseTo(TEACH, 6);
    const college: State = {
      ...s,
      buildings: s.buildings.map((b) => (b.type === 'school' ? { ...b, level: 2 } : b)),
    };
    expect(nameOf(college.buildings.at(-1)!)).toBe('College');
    expect(teaching(college)).toBe(2 * TEACH);
  });

  it('teach nothing without a helper', () => {
    expect(teaching(place(rich(), 'school'))).toBe(0);
  });
});

describe('research', () => {
  it('opens with the projects that need none before them', () => {
    const s = school();
    const open = PROJECTS.filter((p) => studyable(s, p.id) === null).map((p) => p.id);
    expect(open).toEqual([
      'apprentices',
      'crop-rotation',
      'cartography',
      'carpentry',
      'stonework',
      'pottery',
    ]);
    expect(studyable(s, 'engineering')).toBe('Study carpentry and stonework first');
    expect(studyable(s, 'nonsense')).toBe('There is no such study');
  });

  it('takes knowledge as it is taught, and is learned when it is full', () => {
    let s = must(school(), { type: 'study', project: 'carpentry' });
    expect(s.studying).toBe('carpentry');
    expect(unlocked(s, 'sawmill')).toBe(false);
    const minutes = RESEARCH.carpentry.cost / TEACH;
    s = advance(s, minutes * 60 - 30);
    expect(s.insights).not.toContain('carpentry');
    expect(s.progress.carpentry).toBeCloseTo(RESEARCH.carpentry.cost - TEACH / 2, 6);
    expect(s.knowledge).toBe(0);
    s = advance(s, 90);
    expect(s.insights).toContain('carpentry');
    expect(unlocked(s, 'sawmill')).toBe(true);
    expect(s.studying).toBeNull();
    // What is taught after it is learned stays in the pool for the next study.
    expect(s.knowledge).toBeCloseTo(TEACH, 6);
    expect(studyable(s, 'carpentry')).toBe('Carpentry is learned');
  });

  it('keeps what was put into a study when another is chosen', () => {
    let s = advance(must(school(), { type: 'study', project: 'carpentry' }), 300);
    const put = s.progress.carpentry!;
    expect(put).toBeCloseTo((300 / 60) * TEACH, 6);
    s = advance(must(s, { type: 'study', project: 'stonework' }), 60);
    expect(s.progress.carpentry).toBe(put);
    expect(s.progress.stonework).toBeCloseTo(TEACH, 6);
  });

  it('refuses a study that is learned, unknown or not open yet', () => {
    const s = school();
    expect(apply(s, { type: 'study', project: 'engineering' })).toEqual({
      ok: false,
      reason: 'Study carpentry and stonework first',
    });
    expect(apply(s, { type: 'study', project: 'nonsense' }).ok).toBe(false);
  });

  it('rewards where things stand: farms beside a farm make more', () => {
    // No food in store, so none of what the farms make is lost to a full store.
    const full = place(place(rich(), 'hut'), 'farm');
    const base: State = { ...full, resources: { ...full.resources, food: 0 } };
    const farm = base.buildings.at(-1)!;
    const two: State = {
      ...base,
      buildings: [...base.buildings, { type: 'farm', x: farm.x + 1, y: farm.y }],
    };
    const made = (s: State) => advance(s, 60).produced.food - s.produced.food;
    const learn = (s: State): State => ({ ...s, insights: [...s.insights, 'crop-rotation'] });
    // A farm alone gets nothing from it: it is not beside itself.
    expect(made(learn(base))).toBeCloseTo(made(base), 6);
    expect(made(two)).toBeGreaterThan(0);
    expect(made(learn(two)) / made(two)).toBeCloseTo(RESEARCH.cropRotation.factor, 6);
  });

  it('gives every project a name, a sentence and what it does', () => {
    for (const p of PROJECTS) {
      expect(p.name, p.id).toMatch(/^[A-Z]/);
      expect(p.hint, p.id).toMatch(/\.$/);
      expect(p.does, p.id).toMatch(/\.$/);
    }
  });
});
