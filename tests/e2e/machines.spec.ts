import { expect, test, type Page } from '@playwright/test';
import { GATHER, TOOLS } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { veinAt } from '../../src/sim/machines';
import { newWorld, type State } from '../../src/sim/state';
import { disc } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());

/** Seed 1, the explorer standing on the nearest vein with a pickaxe, a storehouse in reach. */
function atVein(): State {
  const fresh = newWorld(1);
  const [x, y] = disc(0, 0, 14)
    .filter(([cx, cy]) => veinAt(fresh, cx, cy))
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
  return {
    ...fresh,
    reveals: [[0, 0, 16]],
    resources: { ...fresh.resources, wood: 100, stone: 60, metal: 20 },
    pack: ['pickaxe'],
    me: { x, y, facing: 0 },
    buildings: [{ type: 'storehouse', x: x + 2, y: y + 1 }],
  };
}

test('on a vein the one button says Mine, and a drill set down there digs ore on its own', async ({
  page,
}) => {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(atVein(), Date.now()),
  );
  await page.goto('/');
  await page.waitForSelector('#scene canvas[data-frames]');
  const begin = page.getByRole('button', { name: 'Begin' });
  if (await begin.isVisible()) await begin.click();
  const mine = page.getByRole('button', { name: 'Mine' });
  await expect(mine).toBeVisible();
  // Held, it strikes till a lump comes away (run 5); it is there to pick up, or picked up.
  const b = (await mine.boundingBox())!;
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2);
  await page.mouse.down();
  const ore = GATHER.ore.ore * TOOLS.pickaxe.ore;
  const won = async () => {
    const w = await world(page);
    const lying = w.drops.reduce((n, d) => n + (d.res === 'ore' ? d.n : 0), 0);
    return w.resources.ore + (w.bag.ore ?? 0) + lying;
  };
  await expect.poll(won, { timeout: 15000 }).toBeGreaterThanOrEqual(ore);
  await page.mouse.up();
  await page.getByRole('button', { name: 'Recipes' }).click();
  await expect(page.getByTestId('recipe-book')).toContainText('Furnace');
  await page.getByRole('button', { name: 'Set down a drill' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await expect
    .poll(async () => (await world(page)).buildings.map((b) => b.type))
    .toContain('drill');
  const dug = (await world(page)).resources.ore;
  await expect.poll(async () => (await world(page)).resources.ore).toBeGreaterThan(dug);
  // The ore shows in the bar.
  await expect(page.getByTestId('stock-ore')).toBeVisible();
});

test('a furnace set down from the book makes metal known', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&wood=60&stone=40&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.getByTestId('stock-metal')).toHaveCount(0);
  await page.getByRole('button', { name: 'Recipes' }).click();
  await page.getByRole('button', { name: 'Set down a furnace' }).click();
  await expect
    .poll(async () => (await world(page)).buildings.map((b) => b.type))
    .toContain('furnace');
  await page.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('stock-metal')).toBeVisible();
});
