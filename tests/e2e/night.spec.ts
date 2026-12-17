import { expect, test, type Page } from '@playwright/test';
import { NIGHT } from '../../src/balance';
import type { State } from '../../src/sim/state';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());

test('at night away from warmth the explorer cools, and a campfire warms them again', async ({
  page,
}) => {
  await page.goto('/?seed=1&hour=23&wood=60&stone=30&warmth=0.5');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Begin' }).click();
  await expect(page.getByTestId('title-body')).toContainText('Cold');
  await expect.poll(async () => (await world(page)).body.warmth).toBeLessThan(0.49);
  await page.getByRole('button', { name: 'Recipes' }).click();
  await page.getByRole('button', { name: 'Set down a campfire' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  const cold = (await world(page)).body.warmth;
  await expect.poll(async () => (await world(page)).body.warmth).toBeGreaterThan(cold + 0.05);
});

test('a hungry explorer eats from the town with the Eat button', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&still&fullness=0.3');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.getByTestId('title-body')).toContainText('Hungry');
  const food = (await world(page)).resources.food;
  await page.getByRole('button', { name: 'Eat' }).click();
  await expect
    .poll(async () => (await world(page)).body.fullness)
    .toBeCloseTo(0.3 + NIGHT.meal.fills, 5);
  expect((await world(page)).resources.food).toBe(food - NIGHT.meal.food);
  await expect(page.getByRole('button', { name: 'Eat' })).toHaveCount(0);
});
