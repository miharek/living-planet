import { expect, test, type Page } from '@playwright/test';
import { RECIPE_NUMBERS } from '../../src/balance';
import type { State } from '../../src/sim/state';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());

test('the recipe book lists what is still to get on a fresh world', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Recipes' }).click();
  const book = page.getByTestId('recipe-book');
  await expect(book).toContainText('Stone axe');
  await expect(book).toContainText(`${RECIPE_NUMBERS['stone-axe'].wood} more wood`);
  await expect(book).toContainText('A workbench close by');
  await expect(page.getByRole('button', { name: 'Make a stone axe' })).toHaveCount(0);
});

test('with stock in, the player makes an axe and sets down a workbench from the book', async ({
  page,
}) => {
  await page.goto('/?seed=1&hour=12&wood=60&stone=30&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Recipes' }).click();
  await page.getByRole('button', { name: 'Make a stone axe' }).click();
  await expect.poll(async () => (await world(page)).pack).toEqual(['stone-axe']);
  await expect(page.getByTestId('recipe-book')).toContainText('Carried.');
  await page.getByRole('button', { name: 'Set down a workbench' }).click();
  await expect
    .poll(async () => (await world(page)).buildings.map((b) => b.type))
    .toContain('workbench');
  // With the bench close by, the pickaxe can be made.
  await page.getByRole('button', { name: 'Make a pickaxe' }).click();
  await expect.poll(async () => (await world(page)).pack).toContain('pickaxe');
});
