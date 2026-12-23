import { describe, expect, it } from 'vitest';
import { CROSS, CUT, GATHER, RECIPE_NUMBERS } from '../../src/balance';
import { apply, vehicleNear } from '../../src/sim/actions';
import { bridgeAhead, fallsOver, stepAhead } from '../../src/sim/cross';
import { newWorld, type State } from '../../src/sim/state';
import { disc, key, shallowAt, terrain } from '../../src/sim/world';
import { must } from './helpers';

const DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;
const world = newWorld(1);
const at = (x: number, y: number) => terrain(world, x, y);
const dry = (x: number, y: number) => !['water', 'ice'].includes(at(x, y));

/** The nearest place where `test` holds going one way from a cell. */
function find(test: (x: number, y: number, dx: number, dy: number) => boolean) {
  for (const [x, y] of disc(0, 0, 60).sort((a, b) => Math.hypot(...a) - Math.hypot(...b)))
    for (const [dx, dy] of DIRS) if (test(x, y, dx, dy)) return { x, y, dx, dy };
  throw new Error('No such place on this seed');
}
const stand = (x: number, y: number, dx: number, dy: number, more: Partial<State> = {}): State => ({
  ...world,
  me: { x, y, facing: Math.atan2(dx, dy) },
  ...more,
});
const fell = (s: State, x: number, y: number) =>
  Array.from({ length: CUT.forest.byHand }).reduce<State>(
    (w) => must(w, { type: 'strike', x, y }),
    s,
  );
const walk = (s: State, dx: number, dy: number, seconds: number) =>
  Array.from({ length: Math.ceil(seconds / 0.1) }).reduce<State>(
    (w) => must(w, { type: 'walk', dx, dy, seconds: 0.1 }),
    s,
  );

describe('crossing water', () => {
  // A tree at the edge, dry ground before it, and dry ground past at most a trunk of water.
  const river = find((x, y, dx, dy) => {
    if (at(x, y) !== 'forest' || !dry(x - dx, y - dy) || at(x + dx, y + dy) !== 'water')
      return false;
    let n = 1;
    while (n <= CROSS.log && at(x + dx * n, y + dy * n) === 'water') n++;
    return n <= CROSS.log && dry(x + dx * n, y + dy * n);
  });

  it('is barred to a walker until something lies over it', () => {
    const { x, y, dx, dy } = river;
    const s = walk(stand(x, y, dx, dy), dx, dy, 4);
    expect(at(Math.round(s.me.x), Math.round(s.me.y))).not.toBe('water');
    expect(Math.hypot(s.me.x - x, s.me.y - y)).toBeLessThan(1);
  });

  it('is crossed on a tree felled over it, to the far side', () => {
    const { x, y, dx, dy } = river;
    const from = stand(x - dx, y - dy, dx, dy);
    const cells = fallsOver(from, x, y);
    expect(bridgeAhead(from)).toEqual({ x, y });
    const laden = { ...from, bag: { wood: 60 }, resources: { ...from.resources, wood: 1e4 } };
    expect(bridgeAhead(laden)).toEqual({ x, y });
    expect(bridgeAhead({ ...from, me: { ...from.me, facing: Math.atan2(-dx, -dy) } })).not.toEqual({
      x,
      y,
    });
    const s = fell(from, x, y);
    expect(fell(laden, x, y).crossings).toEqual(s.crossings);
    expect(cells.length).toBeGreaterThan(0);
    for (const [cx, cy] of cells) expect(s.crossings[key(cx, cy)]).toBe(dx ? 'log-x' : 'log-y');
    // The trunk is the bridge, so it leaves no wood.
    expect(s.drops).toEqual([]);
    const over = walk({ ...s, me: { ...s.me, x, y } }, dx, dy, 3);
    const gone = (over.me.x - x) * dx + (over.me.y - y) * dy;
    expect(gone).toBeGreaterThan(cells.length + 0.5);
  });

  it('gives wood when a trunk already lies there, or felled away from the water', () => {
    const { x, y, dx, dy } = river;
    const once = fell(stand(x - dx, y - dy, dx, dy), x, y);
    const twice = fell(once, x, y);
    expect(twice.crossings).toEqual(once.crossings);
    const got = (s: State) => s.resources.wood + s.drops.reduce((n, d) => n + d.n, 0);
    expect(got(twice)).toBe(GATHER.forest.wood);
  });

  it('gives wood when the water is too wide for a trunk', () => {
    const { x, y, dx, dy } = find(
      (x, y, dx, dy) =>
        at(x, y) === 'forest' &&
        dry(x - dx, y - dy) &&
        [1, 2, 3, 4].every((n) => at(x + dx * n, y + dy * n) === 'water'),
    );
    const s = fell(stand(x - dx, y - dy, dx, dy), x, y);
    expect(s.crossings).toEqual({});
    expect(s.drops.length).toBeGreaterThan(0);
  });

  it('is filled with stones where it is shallow, and only there', () => {
    const { x, y, dx, dy } = find((x, y, dx, dy) => dry(x, y) && shallowAt(world, x + dx, y + dy));
    const poor = stand(x, y, dx, dy);
    const drop = { type: 'drop', x: x + dx, y: y + dy } as const;
    expect(stepAhead(poor)).toBeNull();
    expect(apply(poor, drop)).toMatchObject({ ok: false });
    const rich = { ...poor, resources: { ...poor.resources, stone: CROSS.stones + 1 } };
    expect(stepAhead(rich)).toEqual({ x: x + dx, y: y + dy });
    const s = must(rich, drop);
    expect(s.resources.stone).toBe(1);
    expect(s.crossings[key(x + dx, y + dy)]).toBe('stones');
    const on = walk(s, dx, dy, 0.6);
    expect([Math.round(on.me.x), Math.round(on.me.y)]).toEqual([x + dx, y + dy]);
    expect(apply({ ...s, resources: rich.resources }, drop)).toMatchObject({ ok: false });
    expect(apply(rich, { ...drop, x, y })).toMatchObject({ ok: false });
  });

  it('is crossed on a raft made by hand at the water', () => {
    const { x, y, dx, dy } = find((x, y, dx, dy) => dry(x, y) && shallowAt(world, x + dx, y + dy));
    const s = stand(x, y, dx, dy, {
      resources: { ...world.resources, wood: RECIPE_NUMBERS.raft.wood },
    });
    const made = must(s, { type: 'craft', recipe: 'raft' });
    const { x: rx, y: ry } = made.vehicles.raft!;
    expect(shallowAt(world, rx, ry)).toBe(true);
    expect(vehicleNear(made)).toBe('raft');
    const on = must(made, { type: 'ride' });
    expect(on.riding).toBe('raft');
    // Inland there is nothing to float it on.
    const inland = find((cx, cy) => disc(cx, cy, 3).every(([a, b]) => dry(a, b)));
    expect(
      apply(
        { ...s, me: { x: inland.x, y: inland.y, facing: 0 } },
        { type: 'craft', recipe: 'raft' },
      ),
    ).toMatchObject({ ok: false });
  });
});
