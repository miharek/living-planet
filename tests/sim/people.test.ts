import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { DAY_SECONDS, PEOPLE } from '../../src/balance';
import { fromSave } from '../../src/save/format';
import { canBuild } from '../../src/sim/buildings';
import { advance } from '../../src/sim/economy';
import { standingFor, wordOf } from '../../src/sim/people';
import { craftSpot } from '../../src/sim/recipes';
import type { State } from '../../src/sim/state';
import { clock } from '../../src/sim/time';
import { disc } from '../../src/sim/world';
import { must, place, rich } from './helpers';

const P = PEOPLE.standing;
const k = (b: { x: number; y: number }) => `${b.x},${b.y}`;

const hutAt = (s: State) => {
  const [x, y] = disc(0, 0, 20).find(([cx, cy]) => canBuild(s, 'hut', cx, cy) === null)!;
  return { x, y };
};

/** Two huts and a woodcutter, the cottage known; with `wood`, both huts' helpers start works. */
function town(wood = 1000): State {
  let s = rich(1, 1000);
  s = must(s, { type: 'build', building: 'hut', ...hutAt(s) });
  s = must(s, { type: 'build', building: 'hut', ...hutAt(s) });
  s = place(s, 'woodcutter');
  s = must(s, { type: 'craft', recipe: 'workbench', ...craftSpot(s, 'workbench')! });
  return { ...s, pack: [...s.pack, 'lintel'], resources: { ...s.resources, wood } };
}

/** A town where both huts' helpers are rebuilding, short of wood. */
function working(): State {
  let s = town(0);
  s = must(s, { type: 'craft', recipe: 'cottage' });
  s = { ...s, time: s.time + 10 * DAY_SECONDS };
  s = advance(s, 1);
  return s;
}

const huts = (s: State) => s.buildings.filter((b) => b.type === 'hut');

describe("each person's standing with the player (run 2, cycle 3)", () => {
  it('starts with no one, each at the start', () => {
    const s = town();
    expect(s.people).toEqual({});
    expect(standingFor(s, [k(huts(s)[0]!)])).toMatchObject({ standing: P.start, word: 'content' });
  });

  it("raises only that person's standing for putting their work first, with the cause", () => {
    const s = working();
    expect(s.works).toHaveLength(2);
    const second = s.works[1]!;
    const after = must(s, { type: 'first', x: second.x, y: second.y });
    expect(after.works[0]).toMatchObject({ x: second.x, y: second.y });
    expect(after.people).toEqual({
      [k(second)]: {
        standing: P.start + P.first,
        acts: [{ day: clock(s).day, cause: 'You put their work first.', delta: P.first }],
      },
    });
  });

  it('raises it for raising their home, naming what it became', () => {
    const s = town();
    const h = huts(s)[0]!;
    const after = must(s, { type: 'raise', x: h.x, y: h.y });
    expect(Object.keys(after.people)).toEqual([k(h)]);
    expect(after.people[k(h)]!.standing).toBeCloseTo(P.start + P.raise);
    expect(after.people[k(h)]!.acts.at(-1)!.cause).toBe('You raised their home to a cottage.');
  });

  it('lowers it for stopping their work on their home', () => {
    const s = working();
    const w = s.works[0]!;
    const after = must(s, { type: 'cancel', x: w.x, y: w.y });
    expect(Object.keys(after.people)).toEqual([k(w)]);
    expect(after.people[k(w)]!.standing).toBeCloseTo(P.start - P.cancel);
    expect(after.people[k(w)]!.acts.at(-1)!.cause).toBe('You stopped the work on their home.');
    expect(standingFor(after, [k(w)]).word).toBe('restless');
  });

  it('lowers it for pulling down their home, and they move into the next free one', () => {
    const s = town();
    const [a, b] = huts(s);
    const after = must(s, { type: 'remove', x: a!.x, y: a!.y });
    expect(Object.keys(after.people)).toEqual([k(b!)]);
    expect(after.people[k(b!)]!.standing).toBeCloseTo(P.start - P.remove);
    expect(after.people[k(b!)]!.acts.at(-1)!.cause).toBe('You pulled down their home.');
  });

  it('keeps their entry where the home stood when no home is free, so they can come back', () => {
    let s = town();
    const [a, b] = huts(s);
    s = must(s, { type: 'raise', x: b!.x, y: b!.y });
    const after = must(s, { type: 'remove', x: a!.x, y: a!.y });
    expect(after.people[k(a!)]!.standing).toBeCloseTo(P.start - P.remove);
    expect(after.people[k(b!)]).toEqual(s.people[k(b!)]);
  });

  it('says a word from the thresholds', () => {
    expect(wordOf(P.warm)).toBe('warm');
    expect(wordOf(P.warm - 0.01)).toBe('content');
    expect(wordOf(P.content)).toBe('content');
    expect(wordOf(P.content - 0.01)).toBe('restless');
    expect(wordOf(P.restless)).toBe('restless');
    expect(wordOf(P.restless - 0.01)).toBe('unhappy');
  });

  it('takes the lowest of their home and their work, with its cause', () => {
    const s = {
      ...town(),
      people: {
        '1,1': { standing: 0.7, acts: [{ day: 1, cause: 'A.', delta: 0.2 }] },
        '2,2': { standing: 0.1, acts: [{ day: 2, cause: 'B.', delta: -0.4 }] },
      },
    };
    expect(standingFor(s, ['1,1', '2,2'])).toMatchObject({ word: 'unhappy', why: 'B.' });
    expect(standingFor(s, ['1,1', '9,9'])).toMatchObject({ word: 'warm', why: 'A.' });
  });

  it('is the same for the same moves on the same seed', () => {
    const run = () => {
      let s = working();
      const [a, b] = s.works;
      s = must(s, { type: 'first', x: b!.x, y: b!.y });
      s = must(s, { type: 'cancel', x: a!.x, y: a!.y });
      s = must(s, { type: 'remove', x: a!.x, y: a!.y });
      return s.people;
    };
    expect(run()).toEqual(run());
    expect(Object.keys(run())).toHaveLength(2);
  });

  it('changes nothing while away beyond what the acts did', () => {
    let s = working();
    s = must(s, { type: 'cancel', x: s.works[0]!.x, y: s.works[0]!.y });
    const later = advance(s, 3 * DAY_SECONDS);
    expect(later.people).toEqual(s.people);
  });

  it('opens a version 16 world with no one yet', () => {
    const v16 = JSON.parse(
      readFileSync(new URL('./saves/v16.json', import.meta.url), 'utf8'),
    ) as Record<string, unknown>;
    expect(fromSave(v16).state.people).toEqual({});
    const odd = { ...v16, version: 17, people: { '0,0': { standing: 2, acts: [] } } };
    expect(() => fromSave(odd)).toThrow('This save could not be read');
  });
});
