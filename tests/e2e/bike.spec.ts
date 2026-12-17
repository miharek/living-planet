import { expect, test, type Page } from '@playwright/test';
import { VEHICLES } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { newWorld, type State } from '../../src/sim/state';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());

/** Opens seed 1 at midday with a made bike standing beside the explorer at home. */
async function withBike(page: Page) {
  const s: State = { ...newWorld(1), pack: ['bike'], vehicles: { bike: { x: 0.5, y: 0 } } };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
}

/** Holds S, east from home over open land, until the explorer has gone `cells`. */
async function hold(page: Page, cells: number) {
  const from = (await world(page)).me;
  await page.keyboard.down('s');
  await expect
    .poll(async () => {
      const { me } = await world(page);
      return Math.hypot(me.x - from.x, me.y - from.y);
    })
    .toBeGreaterThan(cells);
  await page.keyboard.up('s');
}

test('the explorer gets on the bike, rides it, and gets off, and the bike stays', async ({
  page,
}) => {
  await withBike(page);
  await page.getByRole('button', { name: 'Ride', exact: true }).click();
  await expect.poll(async () => (await world(page)).riding).toBe('bike');
  await expect(page.getByRole('button', { name: 'Get off' })).toBeVisible();
  await page.locator('#scene canvas').focus();
  await hold(page, 2);
  // The bike goes with its rider.
  const ridden = await world(page);
  expect(ridden.vehicles.bike).toEqual({ x: ridden.me.x, y: ridden.me.y });
  await page.getByRole('button', { name: 'Get off' }).click();
  await expect.poll(async () => (await world(page)).riding).toBeNull();
  const left = (await world(page)).vehicles.bike!;
  // Walking off, the bike stays where it was left, and out of reach the button goes.
  await page.locator('#scene canvas').focus();
  await hold(page, VEHICLES.bike.reach + 0.5);
  const after = await world(page);
  expect(after.vehicles.bike).toEqual(left);
  expect(after.riding).toBeNull();
  await expect(page.getByRole('button', { name: 'Ride', exact: true })).toHaveCount(0);
});

test('riding goes three times as far as walking in the same time', async ({ page }) => {
  await withBike(page);
  const act = (a: object) =>
    page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);
  const before = (await world(page)).me;
  // The bike is in reach from home; a short step each way, on foot and then on the bike.
  await act({ type: 'walk', dx: 0, dy: 0.1, seconds: 0.5 });
  const walked = (await world(page)).me;
  await act({ type: 'walk', dx: 0, dy: -0.1, seconds: 0.5 });
  await act({ type: 'ride' });
  const start = (await world(page)).me;
  await act({ type: 'walk', dx: 0, dy: 0.1, seconds: 0.5 });
  const rode = (await world(page)).me;
  const d = (a: { x: number; y: number }, b: { x: number; y: number }) =>
    Math.hypot(a.x - b.x, a.y - b.y);
  expect(d(rode, start)).toBeCloseTo(d(walked, before) * VEHICLES.bike.pace, 3);
});
