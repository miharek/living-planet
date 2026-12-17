import { expect, test, type Page } from '@playwright/test';
import { GATHER, VIEW } from '../../src/balance';
import { newWorld, type State } from '../../src/sim/state';
import { disc, terrain } from '../../src/sim/world';

/** The world as the game holds it, through the test build's hook. */
const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());

async function begin(page: Page) {
  await page.goto('/?seed=1&hour=12');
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
  await begin(page);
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

test('beside a tree the one button says Chop, and a chop brings wood home', async ({ page }) => {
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
  const button = page.getByRole('button', { name: 'Chop' });
  await expect(button).toBeVisible();
  const before = (await world(page)).resources.wood;
  await button.click();
  await expect(page.locator('.pop')).toContainText(`+${GATHER.forest.wood} wood`);
  const after = await world(page);
  expect(after.resources.wood).toBe(before + GATHER.forest.wood);
  expect(after.spent.length).toBe(1);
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
    await page.waitForTimeout(1200);
    await touch('pointerup', 100, 540);
    await expect(page.locator('.stick')).toBeHidden();
    const after = await world(page);
    expect(Math.hypot(after.me.x - before.me.x, after.me.y - before.me.y)).toBeGreaterThan(1);
  });
});
