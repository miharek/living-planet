import { describe, expect, it } from 'vitest';
import { canBuild, caps, staffed, type BuildingId } from '../../src/sim/buildings';
import { findHere } from '../../src/sim/finds';
import { cannotGather } from '../../src/sim/gather';
import { nextCell, roomAt, roomOf, rooms, walls, type Room } from '../../src/sim/rooms';
import type { State } from '../../src/sim/state';
import { disc, terrain } from '../../src/sim/world';
import { must, place, rich, spot } from './helpers';

const ground = (t: string) => t === 'grass' || t === 'sand';
/** A free grass or sand cell, with free ground next along and no water within three cells. */
function roomy(s: State, type: BuildingId) {
  return spot(s, (x, y, t) => {
    if (!ground(t) || disc(x, y, 3).some(([a, b]) => ['water', 'ice'].includes(terrain(s, a, b))))
      return false;
    const [nx, ny] = nextCell(s.seed, { type, x, y });
    return ground(terrain(s, nx, ny)) && !findHere(s, nx, ny);
  });
}
const build = (s: State, building: BuildingId, at: { x: number; y: number }) =>
  must(s, { type: 'build', building, ...at });
const standAt = (s: State, x: number, y: number): State => ({ ...s, me: { x, y, facing: 0 } });
const walk = (s: State, dx: number, dy: number, seconds: number) =>
  must(s, { type: 'walk', dx, dy, seconds });
/** A point in a room's measure: u along its length, v toward its front. */
const at = (r: Room, u: number, v: number): [number, number] => [
  r.x + u * r.along[0] + v * r.front[0],
  r.y + u * r.along[1] + v * r.front[1],
];

describe('buildings you walk into', () => {
  it('lets the explorer in and out by the door, and stops them at the wall', () => {
    let s = rich(1);
    s = build(s, 'hut', roomy(s, 'hut'));
    const hut = s.buildings.at(-1)!;
    const r = roomOf(s.seed, hut)!;
    // From in front of the door, walking in.
    s = standAt(s, ...at(r, 0, r.deep + 0.4));
    s = walk(s, -r.front[0], -r.front[1], 0.4);
    expect(roomAt(rooms(s.seed, s.buildings), s.me.x, s.me.y)).toBe(s.buildings.indexOf(hut));
    // And out again the same way.
    s = walk(s, r.front[0], r.front[1], 0.5);
    expect(roomAt(rooms(s.seed, s.buildings), s.me.x, s.me.y)).toBe(-1);
    // At the side wall the walker stops outside.
    s = standAt(s, ...at(r, r.long + 0.4, 0));
    s = walk(s, -r.along[0], -r.along[1], 0.5);
    expect(roomAt(rooms(s.seed, s.buildings), s.me.x, s.me.y)).toBe(-1);
    expect(Math.hypot(s.me.x - r.x, s.me.y - r.y)).toBeGreaterThanOrEqual(r.long - 1e-9);
    // From inside, the back wall holds them in.
    s = standAt(s, r.x, r.y);
    s = walk(s, -r.front[0], -r.front[1], 1);
    expect(roomAt(rooms(s.seed, s.buildings), s.me.x, s.me.y)).toBe(s.buildings.indexOf(hut));
  });

  it('has no walls in a woodcutter', () => {
    const s = place(rich(1), 'woodcutter');
    const b = s.buildings.at(-1)!;
    expect(roomOf(s.seed, b)).toBeNull();
    expect(walls(rooms(s.seed, s.buildings), b.x - 1, b.y, b.x, b.y)).toBe(false);
  });

  it('grows a cottage into the free cell beside it, keeping its own', () => {
    let s = rich(1);
    const where = roomy(s, 'hut');
    s = build(s, 'hut', where);
    expect(s.buildings.at(-1)!.wide).toBeUndefined();
    s = must(s, { type: 'raise', ...where });
    const cottage = s.buildings.at(-1)!;
    expect(cottage).toMatchObject({ ...where, level: 2, wide: true });
    const [nx, ny] = nextCell(s.seed, cottage);
    expect(canBuild(s, 'hut', nx, ny)).toBe('Something is already built here');
    expect(cannotGather(standAt(s, nx, ny), nx, ny)).toMatch(/built here|Nothing to gather/);
    // The room spans both cells.
    expect(roomAt(rooms(s.seed, s.buildings), nx, ny)).toBe(s.buildings.length - 1);
  });

  it('keeps a cottage one cell when the cell beside it is planned, losing nothing', () => {
    let s = rich(1);
    const where = roomy(s, 'hut');
    s = build(s, 'hut', where);
    const [nx, ny] = nextCell(s.seed, s.buildings.at(-1)!);
    const wood = s.resources.wood;
    s = build({ ...s, resources: { ...s.resources, wood: 0 } }, 'hut', { x: nx, y: ny });
    expect(s.plans).toHaveLength(1);
    s = { ...s, resources: { ...s.resources, wood } };
    s = must(s, { type: 'raise', ...where });
    const cottage = s.buildings.find((b) => b.x === where.x && b.y === where.y)!;
    expect(cottage.level).toBe(2);
    expect(cottage.wide).toBeUndefined();
    // The plan, now given its wood, stands where it was planned.
    expect(s.buildings.some((b) => b.x === nx && b.y === ny)).toBe(true);
  });

  it('covers two cells with a stone house and the long hall as soon as they stand', () => {
    for (const type of ['stone-house', 'long-hall'] as const) {
      let s = rich(1);
      s = build(s, type, roomy(s, type));
      expect(s.buildings.at(-1), type).toMatchObject({ type, wide: true });
    }
  });

  it('houses the same helpers and keeps the same stores, one cell or two', () => {
    let s = rich(1);
    const where = roomy(s, 'hut');
    s = must(build(s, 'hut', where), { type: 'raise', ...where });
    s = place(s, 'woodcutter');
    const narrow = { ...s, buildings: s.buildings.map((b) => ({ ...b, wide: undefined })) };
    expect(caps(s)).toEqual(caps(narrow));
    expect(staffed(s)).toEqual(staffed(narrow));
  });
});
