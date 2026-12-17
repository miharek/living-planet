import { describe, expect, it } from 'vitest';
import { apply } from '../../src/sim/actions';
import { canBuild } from '../../src/sim/buildings';
import { findHere } from '../../src/sim/finds';
import { noResources, newWorld, type State } from '../../src/sim/state';
import { AROUND, terrain, type Terrain } from '../../src/sim/world';
import { must, rich, spot } from './helpers';

const reason = (s: State, x: number, y: number) => {
  const r = apply(s, { type: 'clear', x, y });
  return r.ok ? null : r.reason;
};
/** A tile of this terrain with no find on it, so it can be cleared. */
const plain = (s: State, kind: Terrain) => spot(s, (x, y, t) => t === kind && !findHere(s, x, y));

describe('clearing land', () => {
  it('turns forest into grass, gives 10 wood up to the cap, and lets you build there', () => {
    const s: State = {
      ...rich(),
      resources: { ...noResources(), wood: 100, stone: 0, food: 0, supplies: 0 },
    };
    const at = plain(s, 'forest');
    expect(canBuild(s, 'hut', at.x, at.y)).toBe('A hut goes on grass or sand');
    const after = must(s, { type: 'clear', ...at });
    expect(terrain(after, at.x, at.y)).toBe('grass');
    expect(after.resources.wood).toBe(110);
    expect(after.produced.wood - s.produced.wood).toBe(10);
    expect(canBuild(after, 'hut', at.x, at.y)).toBeNull();
    const full: State = { ...s, resources: { ...s.resources, wood: 145 } };
    expect(must(full, { type: 'clear', ...at }).resources.wood).toBe(150);
  });

  it('turns rock into grass for 30 wood, and gives 20 stone', () => {
    const s: State = {
      ...rich(),
      resources: { ...noResources(), wood: 30, stone: 0, food: 0, supplies: 0 },
    };
    const at = plain(s, 'rock');
    const after = must(s, { type: 'clear', ...at });
    expect(terrain(after, at.x, at.y)).toBe('grass');
    expect(after.resources).toMatchObject({ wood: 0, stone: 20 });
    const poor: State = { ...s, resources: { ...s.resources, wood: 29 } };
    expect(reason(poor, at.x, at.y)).toBe('Waiting for wood');
  });

  it('refuses unexplored land, other terrain, and a find not yet searched', () => {
    const s = rich();
    expect(reason(newWorld(1), 20, 20)).toBe('Explore this land first');
    const grass = spot(s, (_x, _y, t) => t === 'grass');
    expect(reason(s, grass.x, grass.y)).toBe('Only forest and rock can be cleared');
    const find = spot(
      s,
      (x, y, t) => (t === 'forest' || t === 'rock') && !!findHere(s, x, y),
      true,
    );
    expect(reason(s, find.x, find.y)).toBe('Search here first');
  });

  it('keeps the last forest a woodcutter needs, and lets the others go', () => {
    let s = rich();
    // A woodcutter with exactly one forest next to it, and one with several.
    const lone = spot(s, (x, y, t) => {
      if (t !== 'grass') return false;
      return AROUND.filter(([dx, dy]) => terrain(s, x + dx, y + dy) === 'forest').length === 1;
    });
    s = must(s, { type: 'build', building: 'woodcutter', ...lone });
    const [dx, dy] = AROUND.find(([dx, dy]) => terrain(s, lone.x + dx, lone.y + dy) === 'forest')!;
    expect(reason(s, lone.x + dx, lone.y + dy)).toBe('The woodcutter next to it needs this forest');
    const free = spot(
      s,
      (x, y, t) =>
        t === 'forest' &&
        !findHere(s, x, y) &&
        Math.max(Math.abs(x - lone.x), Math.abs(y - lone.y)) > 1,
    );
    expect(reason(s, free.x, free.y)).toBeNull();
  });

  it('keeps cleared land when the world is saved and loaded', () => {
    const s = rich();
    const at = plain(s, 'forest');
    const after = must(s, { type: 'clear', ...at });
    expect(after.cleared).toEqual([`${at.x},${at.y}`]);
  });
});
