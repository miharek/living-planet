import { expect, test, type Page } from '@playwright/test';
import { DELIVERY, ROADS, VEHICLES, WALK } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { newWorld, type Placed, type State } from '../../src/sim/state';
import { terrain } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, a: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);

async function open(page: Page, s: State) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
}

const base = newWorld(1);
const open_ = (x: number, y: number) => ['grass', 'sand'].includes(terrain(base, x, y));

test('the explorer gets in the car, lays a road, and drives faster on it', async ({ page }) => {
  // A road east from home, but for the cell underfoot, which the player lays.
  const roads: Placed[] = [1, 2, 3, 4, 5, 6]
    .filter((x) => open_(x, 0))
    .map((x) => ({ type: 'road', x, y: 0 }));
  await open(page, {
    ...base,
    resources: { ...base.resources, stone: 20 },
    pack: ['car'],
    vehicles: { car: { x: 0.5, y: 0 } },
    buildings: roads,
  });
  await page.getByRole('button', { name: 'Ride the car' }).click();
  await expect.poll(async () => (await world(page)).riding).toBe('car');
  await page.getByRole('button', { name: 'Lay road' }).click();
  await expect
    .poll(async () => (await world(page)).buildings)
    .toContainEqual({ type: 'road', x: 0, y: 0 });
  // On the road the car goes ROADS.pace times as fast as off it: a short nudge stays on it.
  const start = (await world(page)).me;
  await act(page, { type: 'walk', dx: 0, dy: 0.05, seconds: 0.2 });
  const nudged = (await world(page)).me;
  expect(Math.hypot(nudged.x - start.x, nudged.y - start.y)).toBeCloseTo(
    WALK.speed * 0.2 * 0.05 * VEHICLES.car.pace * ROADS.pace,
    5,
  );
  // Driven with the keys, the car goes with its driver.
  await page.locator('#scene canvas').focus();
  const from = (await world(page)).me;
  await page.keyboard.down('s');
  await expect
    .poll(async () => {
      const { me } = await world(page);
      return Math.hypot(me.x - from.x, me.y - from.y);
    })
    .toBeGreaterThan(2);
  await page.keyboard.up('s');
  const driven = await world(page);
  expect(driven.vehicles.car).toEqual({ x: driven.me.x, y: driven.me.y });
});

/**
 * A world and a far grass cell past the stores' reach, reached from home along a straight line
 * of land a van can cross: the first seed that has one.
 */
function farLine(): { w: State; at: { x: number; y: number } } {
  for (let seed = 1; seed < 40; seed++) {
    const w = newWorld(seed);
    const crossed = (x: number, y: number) => !['water', 'ice', 'rock'].includes(terrain(w, x, y));
    for (let n = DELIVERY.far + 3; n < DELIVERY.far + 6; n++)
      for (let a = 0; a < 64; a++) {
        const [ux, uy] = [Math.cos((a / 32) * Math.PI), Math.sin((a / 32) * Math.PI)];
        const at = { x: Math.round(ux * n), y: Math.round(uy * n) };
        const line = Array.from({ length: n * 4 + 3 }, (_, i) => [
          Math.round((ux * i) / 4),
          Math.round((uy * i) / 4),
        ]);
        if (
          ['grass', 'sand'].includes(terrain(w, at.x, at.y)) &&
          line.every(([x, y]) => crossed(x!, y!))
        )
          return { w, at };
      }
  }
  throw new Error('No straight way out on seeds 1 to 39');
}

test('the van loads at the stores, drives to a far plan and fills it', async ({ page }) => {
  const { w, at } = farLine();
  await open(page, {
    ...w,
    resources: { ...w.resources, wood: 60 },
    pack: ['van'],
    vehicles: { van: { x: 0.5, y: 0 } },
    plans: [{ type: 'hut', x: at.x, y: at.y, delivered: {} }],
  });
  // Far from the stores, the plan waits however long the stores hold enough.
  expect((await world(page)).plans).toHaveLength(1);
  await page.getByRole('button', { name: 'Ride the van' }).click();
  await page.getByRole('button', { name: 'Load the van' }).click();
  await expect.poll(async () => (await world(page)).cargo).toEqual({ wood: 15 });
  // Driven out along the open line until the plan is close.
  for (let i = 0; i < 40; i++) {
    const { me } = await world(page);
    const [dx, dy] = [at.x - me.x, at.y - me.y];
    const d = Math.hypot(dx, dy);
    if (d < 1.5) break;
    const seconds = Math.min(WALK.longest, (d - 1) / (WALK.speed * VEHICLES.van.pace));
    await act(page, { type: 'walk', dx: dx / d, dy: dy / d, seconds });
  }
  await page.getByRole('button', { name: 'Unload' }).click();
  await expect.poll(async () => (await world(page)).plans).toHaveLength(0);
  const after = await world(page);
  expect(after.buildings).toContainEqual({ type: 'hut', x: at.x, y: at.y });
  expect(after.cargo).toEqual({});
});

test('Ride names the vehicle it takes: the nearest of two', async ({ page }) => {
  await open(page, {
    ...base,
    pack: ['car', 'van'],
    vehicles: { car: { x: 0.2, y: 0 }, van: { x: -1, y: 0 } },
  });
  await page.getByRole('button', { name: 'Ride the car' }).click();
  await expect.poll(async () => (await world(page)).riding).toBe('car');
});
