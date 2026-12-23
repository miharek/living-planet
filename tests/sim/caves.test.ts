import { describe, expect, it } from 'vitest';
import { CAVES, LEVELS } from '../../src/balance';
import { apply, type Action } from '../../src/sim/actions';
import {
  caveMouthAt,
  downAt,
  FIREDAMP,
  caveOf,
  cavesNear,
  mouthNear,
  openAt,
  openBelow,
  seamAt,
  SEAMS,
  sightBelowAt,
  SIGHTS_BELOW,
  type Cave,
  type SeamId,
} from '../../src/sim/caves';
import { hint, lootAt, whereIs } from '../../src/sim/recipes';
import { wayIn } from './helpers';
import { newWorld, type State } from '../../src/sim/state';
import { disc, findStart, key, natural, type Land } from '../../src/sim/world';

const land = (seed: number): Land => ({ seed, origin: findStart(seed), reveals: [] });

/** A mouth a bike reaches in the level 2 band, the nearest to home, or null. */
function bikeMouth(l: Land): { x: number; y: number } | null {
  const { from, to } = LEVELS[2];
  let best: { x: number; y: number; d: number } | null = null;
  for (let y = -to; y <= to; y++)
    for (let x = -to; x <= to; x++) {
      const d = Math.hypot(x, y);
      if (d < from || d > to || (best && d >= best.d) || !caveMouthAt(l, x, y)) continue;
      const beside = [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ].some(([dx, dy]) => ['grass', 'sand', 'forest'].includes(natural(l, x + dx!, y + dy!)));
      if (beside) best = { x, y, d };
    }
  return best && { x: best.x, y: best.y };
}

/** The open cells joined to (x, y), side to side, within the window. */
function flood(l: Land, x: number, y: number): Set<string> {
  const seen = new Set([key(x, y)]);
  const queue: [number, number][] = [[x, y]];
  for (let i = 0; i < queue.length; i++) {
    const [cx, cy] = queue[i]!;
    for (const [dx, dy] of [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ] as const) {
      const [nx, ny] = [cx + dx, cy + dy];
      if (seen.has(key(nx, ny)) || Math.hypot(nx - x, ny - y) > CAVES.window) continue;
      if (!openAt(l, 1, nx, ny)) continue;
      seen.add(key(nx, ny));
      queue.push([nx, ny]);
    }
  }
  return seen;
}

const move = (s: State, a: Action): State => {
  const r = apply(s, a);
  if (!r.ok) throw new Error(`${a.type}: ${r.reason}`);
  return r.state;
};

describe('caves', () => {
  it('leaves a mouth a bike reaches in the level 2 band on every seed', () => {
    for (let seed = 1; seed <= 40; seed++)
      expect(bikeMouth(land(seed)), `seed ${seed}`).not.toBe(null);
  }, 60_000);

  it('opens the same cells for the same seed, and others for another', () => {
    const a = land(1);
    const m = bikeMouth(a)!;
    const cells = (l: Land) => {
      const out: boolean[] = [];
      for (let y = m.y - 10; y <= m.y + 10; y++)
        for (let x = m.x - 10; x <= m.x + 10; x++) out.push(openAt(l, 1, x, y));
      return out;
    };
    expect(cells(a)).toEqual(cells(land(1)));
    // Another seed's cave lies elsewhere, if anywhere, under the same cells.
    expect(cells({ ...a, seed: 2 })).not.toEqual(cells(a));
    // Far from any mouth, the rock is whole.
    expect(openAt(a, 1, 0, 0)).toBe(false);
  });

  it('opens a joined area of at least CAVES.minOpen cells round each mouth', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const l = land(seed);
      const m = bikeMouth(l)!;
      expect(openAt(l, 1, m.x, m.y)).toBe(true);
      expect(flood(l, m.x, m.y).size, `seed ${seed}`).toBeGreaterThanOrEqual(CAVES.minOpen);
    }
  });

  it('goes in only beside a mouth, walks only the open floor, and comes out at the mouth', () => {
    const s0 = newWorld(1);
    const m = bikeMouth(s0)!;
    expect(apply(s0, { type: 'go-in' })).toEqual({ ok: false, reason: 'No way down here' });
    expect(apply(s0, { type: 'go-out' }).ok).toBe(false);
    // Standing on the ground beside the mouth.
    const at = { ...s0, me: { x: m.x + 0.9, y: m.y, facing: 0 } };
    expect(mouthNear(at, at.me.x, at.me.y)).toEqual(m);
    const below = move(at, { type: 'go-in' });
    expect(below.me).toMatchObject({ x: m.x, y: m.y, depth: 1 });
    expect(apply(below, { type: 'go-in' }).ok).toBe(false);
    // A long walk one way stops at the rock: every place stood on is open.
    let s = below;
    for (let i = 0; i < 40; i++) {
      s = move(s, { type: 'walk', dx: 1, dy: 0.3, seconds: 0.25 });
      expect(openAt(s, 1, Math.round(s.me.x), Math.round(s.me.y))).toBe(true);
    }
    // Nothing on the surface is seen from below.
    expect(s.reveals).toEqual(below.reveals);
    expect(apply(s, { type: 'gather', x: m.x, y: m.y })).toEqual({
      ok: false,
      reason: 'Go out first',
    });
    // Back to the mouth and out, onto the mouth cell on the surface.
    const back = { ...s, me: { ...s.me, x: m.x, y: m.y + 0.5 } };
    const out = move(back, { type: 'go-out' });
    expect(out.me).toEqual({ x: m.x, y: m.y, facing: back.me.facing });
    expect(out.me.depth ?? 0).toBe(0);
  });

  it('never clears a cave mouth to grass (end-of-run fix, run 3)', () => {
    const s0 = newWorld(1);
    const m = bikeMouth(s0)!;
    const at: State = {
      ...s0,
      reveals: [...s0.reveals, [m.x, m.y, 3]],
      resources: { ...s0.resources, wood: 100 },
    };
    expect(apply(at, { type: 'clear', ...m })).toEqual({
      ok: false,
      reason: 'A cave opens here',
    });
  });

  it('leaves a vehicle at the mouth when the rider goes in', () => {
    const s0 = newWorld(1);
    const m = bikeMouth(s0)!;
    const by = { x: m.x + 1, y: m.y };
    const riding: State = {
      ...s0,
      me: { ...by, facing: 0 },
      vehicles: { bike: by },
      riding: 'bike',
    };
    const below = move(riding, { type: 'go-in' });
    expect(below.riding).toBe(null);
    expect(below.vehicles.bike).toEqual(by);
    expect(apply(below, { type: 'ride' }).ok).toBe(false);
  });
});

/** Stands below in `cave`, with a pickaxe, at the mouth. */
const inCave = (s: State, cave: Cave): State => ({
  ...s,
  pack: ['pickaxe'],
  me: { ...cave.mouth, facing: 0, depth: 1 },
});

describe('what lies only below (run 3, cycle 2)', () => {
  it('has in every cave an old working 1 to 3 solid cells from its floor, and a named sight', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const l = land(seed);
      const cave = caveOf(l, 1, bikeMouth(l)!);
      const what = `seed ${seed}`;
      expect(cave.working, what).not.toBe(null);
      const { x, y } = cave.working!;
      expect(openAt(l, 1, x, y), what).toBe(false);
      const way = wayIn(l, cave);
      expect(way.length, what).toBeGreaterThanOrEqual(1);
      expect(way.length, what).toBeLessThanOrEqual(3);
      // Sealed: nothing open beside it, so it is reached only by digging.
      for (const [dx, dy] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ])
        expect(openAt(l, 1, x + dx!, y + dy!), what).toBe(false);
      expect(cave.sight, what).not.toBe(null);
      expect(openAt(l, 1, cave.sight!.x, cave.sight!.y)).toBe(true);
      const { name, said } = SIGHTS_BELOW[cave.sight!.id];
      expect(name.length && said.length, what).toBeGreaterThan(0);
    }
  }, 60_000);

  it('has copper, iron and tin seams in the walls, and none on open floor', () => {
    const l = land(1);
    const m = bikeMouth(l)!;
    const kinds = new Set<string>();
    for (let seed = 1; seed <= 6; seed++)
      for (const [x, y] of disc(m.x, m.y, CAVES.window)) {
        const seam = seamAt({ ...l, seed }, 1, x, y);
        if (seam) kinds.add(seam);
        if (openAt({ ...l, seed }, 1, x, y)) expect(seam).toBe(null);
      }
    expect([...kinds].sort()).toEqual(['copper', 'iron', 'tin']);
    for (const id of Object.keys(SEAMS) as SeamId[]) expect(SEAMS[id].said).toBeTruthy();
  });

  it('digs only with a pickaxe, below, beside open ground; a dug cell is walked on', () => {
    const s0 = newWorld(1);
    const cave = caveOf(s0, 1, bikeMouth(s0)!);
    const [first] = wayIn(s0, cave);
    const [fx, fy] = first!;
    // Standing on the open cell beside it.
    const [ox, oy] = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([dx, dy]) => [fx + dx!, fy + dy!] as const)
      .find(([x, y]) => cave.open.has(key(x, y)))!;
    const s = { ...inCave(s0, cave), me: { x: ox, y: oy, facing: 0, depth: 1 } };
    expect(apply({ ...s, pack: [] }, { type: 'dig', x: fx, y: fy })).toEqual({
      ok: false,
      reason: 'Make a pickaxe to dig',
    });
    expect(apply({ ...s, me: { x: ox, y: oy, facing: 0 } }, { type: 'dig', x: fx, y: fy }).ok).toBe(
      false,
    );
    expect(apply(s, { type: 'dig', x: ox, y: oy })).toEqual({
      ok: false,
      reason: 'It is open already',
    });
    // The working itself lies past more rock, or is the next cell; a cell farther in is not
    // beside open ground until the way reaches it.
    const sealed = disc(fx, fy, 3).find(
      ([x, y]) =>
        !openAt(s, 1, x, y) &&
        !(x === cave.working!.x && y === cave.working!.y) &&
        [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ].every(([dx, dy]) => !openAt(s, 1, x + dx!, y + dy!)),
    )!;
    expect(apply(s, { type: 'dig', x: sealed[0], y: sealed[1] })).toEqual({
      ok: false,
      reason: 'Dig next to open ground',
    });
    const dug = move(s, { type: 'dig', x: fx, y: fy });
    expect(dug.dug).toEqual([`1:${fx},${fy}`]);
    expect(openBelow(dug, 1, fx, fy)).toBe(true);
    // Walked onto: a few steps toward it end in it.
    let w = dug;
    for (let i = 0; i < 6; i++)
      w = move(w, { type: 'walk', dx: fx - ox, dy: fy - oy, seconds: 0.1 });
    expect([Math.round(w.me.x), Math.round(w.me.y)]).toEqual([fx, fy]);
    // The surface keeps no hole: digging up there is refused.
    expect(apply(s0, { type: 'dig', x: 0, y: 0 }).ok).toBe(false);
  });

  it('opens the way to the old working and searching it gives the wire gauze', () => {
    const s0 = newWorld(1);
    const at = whereIs(s0, { part: 'wire-gauze' })!;
    expect(at.depth).toBe(1);
    const cave = cavesNear(s0, 1, at.x, at.y, CAVES.workingWithin).find(
      (c) => c.working?.x === at.x && c.working.y === at.y,
    )!;
    let s = inCave(s0, cave);
    expect(apply({ ...s, me: { ...at, facing: 0, depth: 1 } }, { type: 'search', ...at })).toEqual({
      ok: false,
      reason: 'Dig through to it first',
    });
    const way = wayIn(s0, cave);
    // From the open cell beside the first rock, each cell dug is stood on for the next.
    const start = [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ]
      .map(([dx, dy]) => [way[0]![0] + dx!, way[0]![1] + dy!])
      .find(([x, y]) => cave.open.has(key(x!, y!)))!;
    let [px, py] = [start[0]!, start[1]!];
    for (const [x, y] of way) {
      s = move({ ...s, me: { x: px, y: py, facing: 0, depth: 1 } }, { type: 'dig', x, y });
      [px, py] = [x, y];
    }
    s = { ...s, me: { x: px, y: py, facing: 0, depth: 1 } };
    expect(lootAt(s, at.x, at.y)).toEqual({ part: 'wire-gauze' });
    const found = move(s, { type: 'search', ...at });
    expect(found.pack).toContain('wire-gauze');
    // The lamp's recipe comes with its first part.
    expect(found.recipes).toContain('safety-lamp');
    expect(found.found).toContain(`1:${at.x},${at.y}`);
    expect(found.resources.stone).toBeGreaterThan(s.resources.stone);
    expect(apply(found, { type: 'search', ...at })).toEqual({
      ok: false,
      reason: 'Already searched',
    });
    expect(hint(s0, { part: 'oil-font' })).toBe('in an old working, under a hill');
  });

  it('mines a seam with the pickaxe, and notes the sight once', () => {
    const s0 = newWorld(1);
    const cave = caveOf(s0, 1, bikeMouth(s0)!);
    // A seam in the wall beside the open floor.
    let seam: { x: number; y: number; from: [number, number] } | null = null;
    for (let seed = 1; seed <= 40 && !seam; seed++) {
      const l = newWorld(seed);
      const c = caveOf(l, 1, bikeMouth(l)!);
      for (const k of c.open) {
        const [x, y] = k.split(',').map(Number) as [number, number];
        const n = [
          [x + 1, y],
          [x - 1, y],
          [x, y + 1],
          [x, y - 1],
        ].find(([nx, ny]) => seamAt(l, 1, nx!, ny!));
        if (n) {
          seam = { x: n[0]!, y: n[1]!, from: [x, y] };
          const s = { ...inCave(l, c), me: { x, y, facing: 0, depth: 1 } };
          const kind = seamAt(l, 1, n[0]!, n[1]!) === 'tin' ? 'tin' : 'ore';
          const after = move(s, { type: 'gather', x: n[0]!, y: n[1]! });
          // Below, it goes into the bag (run 5).
          expect(after.bag[kind] ?? 0).toBeGreaterThan(0);
          expect(apply(after, { type: 'gather', x: n[0]!, y: n[1]! })).toEqual({
            ok: false,
            reason: 'It grows back soon',
          });
          // The surface cell above is not spent by it.
          expect(after.spent.at(-1)![0]).toBe(`1:${n[0]},${n[1]}`);
          break;
        }
      }
    }
    expect(seam).not.toBe(null);
    // Coming near the sight notes it in the journal, once, though more mouths open on it.
    const at = whereIs(s0, { part: 'wire-gauze' })!;
    const shared = cavesNear(s0, 1, at.x, at.y, CAVES.window);
    expect(shared.length).toBeGreaterThan(1);
    const sight = shared[0]!.sight!;
    let s: State = { ...inCave(s0, cave), me: { x: sight.x, y: sight.y, facing: 0, depth: 1 } };
    s = move(s, { type: 'walk', dx: 0.1, dy: 0, seconds: 0.1 });
    s = move(s, { type: 'walk', dx: -0.1, dy: 0, seconds: 0.1 });
    const noted = s.journal.filter((e) => e.depth === 1);
    expect(noted).toHaveLength(1);
    expect(sightBelowAt(s, 1, noted[0]!.x, noted[0]!.y)).toEqual(SIGHTS_BELOW[sight.id]);
  });
});

describe('the safety lamp and the level below (run 3, cycle 4)', () => {
  /** Stands at depth 1 on the down cell of the cave under the bike mouth, with `pack`. */
  const atDown = (seed: number, pack: string[] = []) => {
    const s0 = newWorld(seed);
    const cave = caveOf(s0, 1, bikeMouth(s0)!);
    const s: State = { ...s0, pack, me: { ...cave.down!, facing: 0, depth: 1 } };
    return { s, cave };
  };

  it('has in every cave a way down, and depth 2 round it open and joined', () => {
    for (let seed = 1; seed <= 10; seed++) {
      const l = land(seed);
      const m = bikeMouth(l)!;
      const cave = caveOf(l, 1, m);
      const down = cave.down!;
      expect(down, `seed ${seed}`).toBeTruthy();
      expect(downAt(l, m)).toEqual(down);
      expect(cave.open.has(key(down.x, down.y)), `seed ${seed}`).toBe(true);
      expect(caveMouthAt(l, down.x, down.y)).toBe(false);
      const deep = caveOf(l, 2, m);
      expect(deep.open.has(key(down.x, down.y))).toBe(true);
      expect(deep.open.size, `seed ${seed}`).toBeGreaterThanOrEqual(CAVES.minOpen);
      // Every cell within the core of the down cell is open, so the floor round it is joined.
      for (const [x, y] of disc(down.x, down.y, 2))
        if (Math.hypot(x - down.x, y - down.y) <= CAVES.core)
          expect(deep.open.has(key(x, y))).toBe(true);
      // Its own sight: the Crystal Hall.
      expect(deep.sight?.id, `seed ${seed}`).toBe('crystal-hall');
    }
  });

  it('turns back without the lamp, noting firedamp once, and goes down with it', () => {
    const { s, cave } = atDown(1);
    expect(
      apply({ ...s, me: { ...cave.mouth, facing: 0, depth: 1 } }, { type: 'go-down' }),
    ).toEqual({ ok: false, reason: 'No way down here' });
    const turned = move(s, { type: 'go-down' });
    expect(turned.me).toEqual(s.me);
    const noted = turned.journal.filter((e) => e.depth === 1);
    expect(noted).toEqual([expect.objectContaining({ ...cave.down, depth: 1 })]);
    expect(sightBelowAt(turned, 1, cave.down!.x, cave.down!.y)).toEqual(FIREDAMP);
    // Every try after says why, and notes nothing more.
    expect(apply(turned, { type: 'go-down' })).toEqual({ ok: false, reason: FIREDAMP.said });
    // With the lamp the way opens, and the explorer comes up the same way.
    const lit = { ...turned, pack: ['safety-lamp'] };
    const down = move(lit, { type: 'go-down' });
    expect(down.me).toMatchObject({ ...cave.down, depth: 2 });
    expect(apply(down, { type: 'go-down' }).ok).toBe(false);
    expect(apply(down, { type: 'go-out' }).ok).toBe(false);
    const up = move(down, { type: 'go-up' });
    expect(up.me).toMatchObject({ ...cave.down, depth: 1 });
    expect(apply(up, { type: 'go-up' }).ok).toBe(false);
  });

  it('has richer seams at depth 2 than at depth 1', () => {
    const l = land(1);
    const share = (d: number) =>
      disc(0, 0, 60).filter(([x, y]) => seamAt({ ...l }, d, x, y) !== null).length;
    // Far from mouths every cell is rock, so the count is the share of the seed's seams.
    expect(share(2)).toBeGreaterThan(share(1) * (CAVES.richer - 0.3));
  });
});
