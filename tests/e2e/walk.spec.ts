import { expect, test, type Page } from '@playwright/test';
import { GATHER, VIEW } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { newWorld, type State } from '../../src/sim/state';
import { disc, terrain } from '../../src/sim/world';
import { building, pack } from './helpers';

/** The world as the game holds it, through the test build's hook. */
const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());

async function begin(page: Page, more = '') {
  await page.goto(`/?seed=1&hour=12${more}`);
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Begin' }).click();
}

test('W walks the character away from home, and the map fills in', async ({ page }) => {
  await begin(page);
  const before = await world(page);
  await page.keyboard.down('w');
  // Held until the walk has gone a cell, however slowly a loaded test machine steps.
  await expect
    .poll(async () => {
      const now = await world(page);
      return Math.hypot(now.me.x - before.me.x, now.me.y - before.me.y);
    })
    .toBeGreaterThan(1);
  await page.keyboard.up('w');
  const after = await world(page);
  expect(after.mapped.length).toBeGreaterThanOrEqual(before.mapped.length);
});

test('zooming out past the farthest view opens the globe, and zooming in closes it', async ({
  page,
}) => {
  await begin(page);
  const canvas = page.locator('#scene canvas');
  const { width, height } = page.viewportSize()!;
  await page.mouse.move(width / 2, height / 2);
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, 300);
  await expect(canvas).toHaveAttribute('data-globe', 'true');
  for (let i = 0; i < 30; i++) await page.mouse.wheel(0, -300);
  await expect(canvas).toHaveAttribute('data-globe', 'false');
});

test('a building close by brings the one button, which opens its sheet', async ({ page }) => {
  // Stores and hands full, so gathering, which comes before a building, has nothing to offer.
  const w = newWorld(1);
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(
      {
        ...w,
        resources: { ...w.resources, wood: 999, food: 999, stone: 999 },
        bag: { wood: 30, food: 30 },
      },
      Date.now(),
    ),
  );
  await page.goto('/?hour=12');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.locator('button.do')).toHaveText(/storage is full$/);
  await expect(page.getByRole('button', { name: 'Look closer' })).toHaveCount(0);
  await page.evaluate(() =>
    (window as unknown as { act: (a: object) => void }).act({
      type: 'build',
      building: 'hut',
      x: 1,
      y: 0,
    }),
  );
  await page.getByRole('button', { name: 'Look closer' }).click();
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', '1,0');
  await expect(page.getByRole('button', { name: 'Look closer' })).toHaveCount(0);
});

test('beside a tree the one button says Chop, and held it fells one and brings wood home', async ({
  page,
}) => {
  await begin(page);
  const land = newWorld(1);
  // The nearest tree with open ground before it, walked to through the same door as a thumb.
  const [tx, ty] = disc(0, 0, 4)
    .filter(([x, y]) => terrain(land, x, y) === 'forest')
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
  const act = (a: object) =>
    page.evaluate((x) => (window as unknown as { act: (a: object) => void }).act(x), a);
  for (let i = 0; i < 40; i++) {
    const { me } = await world(page);
    if (Math.hypot(tx - me.x, ty - me.y) <= VIEW.reach - 0.3) break;
    await act({ type: 'walk', dx: tx - me.x, dy: ty - me.y, seconds: 0.2 });
  }
  // The button says what will come in before the tap.
  const button = page.getByRole('button', { name: 'Chop for wood' });
  await expect(button).toBeVisible();
  const before = (await world(page)).resources.wood;
  const b = (await button.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  const cut = () =>
    world(page).then((w) => Object.values(w.cut).reduce((n, c) => n + c.down, w.spent.length));
  await expect.poll(cut, { timeout: 15000 }).toBeGreaterThan(0);
  await page.mouse.up();
  // Its wood lies on the ground until walked over; every bit of it is there to pick up.
  const all = async () => {
    const w = await world(page);
    return w.resources.wood - before + w.drops.reduce((n, d) => n + d.n, 0);
  };
  expect(await all()).toBeGreaterThanOrEqual(GATHER.forest.wood);
  for (let i = 0; i < 60; i++) {
    const { me, drops } = await world(page);
    const d = drops[0];
    if (!d) break;
    await act({ type: 'walk', dx: d.x - me.x, dy: d.y - me.y, seconds: 0.1 });
  }
  const after = await world(page);
  expect(after.drops).toEqual([]);
  expect(after.resources.wood).toBeGreaterThanOrEqual(before + GATHER.forest.wood);
});

test('a campfire set down beside the trees leaves the one button chopping', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&wood=60&stone=30&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.locator('button.do')).toHaveText(/^Chop for/);
  await pack(page, 'Make');
  await page.getByRole('button', { name: 'Set down a campfire' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect
    .poll(async () => (await world(page)).buildings.map((b) => b.type))
    .toContain('campfire');
  await expect(page.locator('button.do')).toHaveText(/^Chop for/);
});

test('E tapped once strikes one blow, however often the key repeats', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.locator('#scene canvas').focus();
  await page.keyboard.down('e');
  for (let i = 0; i < 5; i++) await page.keyboard.down('e');
  await page.keyboard.up('e');
  const blows = async () => Object.values((await world(page)).cut).map((c) => c.blows);
  await expect.poll(blows).toEqual([1]);
  await page.waitForTimeout(700);
  expect(await blows()).toEqual([1]);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a thumb on the left of the screen walks the character', async ({ page }) => {
    await begin(page);
    const before = await world(page);
    const canvas = page.locator('#scene canvas');
    const touch = (type: string, x: number, y: number) =>
      canvas.dispatchEvent(type, {
        pointerId: 7,
        pointerType: 'touch',
        isPrimary: true,
        clientX: x,
        clientY: y,
        button: 0,
        buttons: type === 'pointerup' ? 0 : 1,
      });
    await touch('pointerdown', 100, 600);
    await expect(page.locator('.stick')).toBeVisible();
    for (let y = 600; y >= 540; y -= 10) await touch('pointermove', 100, y);
    // Held until the walk has gone a cell, however slowly a loaded test machine steps, as W is.
    await expect
      .poll(async () => {
        const now = await world(page);
        return Math.hypot(now.me.x - before.me.x, now.me.y - before.me.y);
      })
      .toBeGreaterThan(1);
    await touch('pointerup', 100, 540);
    await expect(page.locator('.stick')).toBeHidden();
  });

  test('a tile sheet fits the screen, with its title and close button in view', async ({
    page,
  }) => {
    await page.goto('/?seed=1&hour=12&still');
    await page.waitForSelector('#scene canvas[data-frames]');
    await page.evaluate(() => (window as unknown as { zoom: (f: number) => void }).zoom(0.3));
    const at = await page.evaluate(() =>
      (
        window as unknown as { screenOf: (x: number, y: number) => { x: number; y: number } }
      ).screenOf(2, 1),
    );
    await building(page);
    await page.touchscreen.tap(at.x, at.y);
    const box = (await page.locator('.tile-sheet').boundingBox())!;
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.y + box.height).toBeLessThanOrEqual(844);
    await expect(
      page.locator('.tile-sheet').getByRole('button', { name: 'Close' }),
    ).toBeInViewport();
  });
});
