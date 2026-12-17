import { expect, test, type Page } from '@playwright/test';
import { WALK } from '../../src/balance';
import { findHere } from '../../src/sim/finds';
import { roomAt, roomOf, rooms, type Room } from '../../src/sim/rooms';
import { newWorld, type State } from '../../src/sim/state';
import { disc, key, revealed, terrain } from '../../src/sim/world';

/** The world as the game holds it, through the test build's hook. */
const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, action: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), action);

/** Walks the explorer to (x, y) in short walks, as held keys would. */
async function walkTo(page: Page, x: number, y: number) {
  for (let i = 0; i < 40; i++) {
    const { me } = await world(page);
    const d = Math.hypot(x - me.x, y - me.y);
    if (d < 0.03) return;
    const seconds = Math.min(WALK.longest, d / WALK.speed);
    await act(page, { type: 'walk', dx: (x - me.x) / d, dy: (y - me.y) / d, seconds });
  }
  throw new Error(`Could not walk to ${x}, ${y}`);
}

const local = (r: Room, x: number, y: number) => (x - r.x) * r.front[0] + (y - r.y) * r.front[1];

/** A hut's cell near home whose door faces home, with open ground all the way to it. */
function hutSpot(s: State) {
  const land = revealed(s);
  const ok = (x: number, y: number) => !['water', 'ice'].includes(terrain(s, x, y));
  for (const [x, y] of disc(0, 0, 5)) {
    if (Math.hypot(x, y) < 2 || !land.has(key(x, y)) || findHere(s, x, y)) continue;
    if (!['grass', 'sand'].includes(terrain(s, x, y))) continue;
    const r = roomOf(s.seed, { type: 'hut', x, y })!;
    if (local(r, 0, 0) < r.deep + 1) continue;
    if (disc(x, y, 2).some(([a, b]) => !ok(a, b))) continue;
    if (
      !Array.from({ length: 21 }, (_, i) => i / 20).every((t) =>
        ok(Math.round(x * t), Math.round(y * t)),
      )
    )
      continue;
    return { x, y, r };
  }
  throw new Error('No hut spot near home');
}

test('the explorer walks into a hut by its door, the roof comes off, and back out', async ({
  page,
}) => {
  await page.goto('/?seed=1&hour=12&wood=60&stone=10&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const canvas = page.locator('#scene canvas');
  const { x, y, r } = hutSpot(newWorld(1));
  await act(page, { type: 'build', building: 'hut', x, y });
  const s = await world(page);
  const index = s.buildings.findIndex((b) => b.x === x && b.y === y);
  expect(index).toBeGreaterThanOrEqual(0);
  await expect(canvas).toHaveAttribute('data-inside', '-1');
  // To the door, and in.
  const out = (k: number) => [r.x + r.front[0] * k, r.y + r.front[1] * k] as const;
  await walkTo(page, ...out(r.deep + 0.5));
  await walkTo(page, r.x, r.y);
  const inside = await world(page);
  expect(roomAt(rooms(inside.seed, inside.buildings), inside.me.x, inside.me.y)).toBe(index);
  await expect(canvas).toHaveAttribute('data-inside', String(index));
  // And out again: the roof is back.
  await walkTo(page, ...out(r.deep + 0.5));
  await expect(canvas).toHaveAttribute('data-inside', '-1');
});
