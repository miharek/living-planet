import { expect, test, type Page } from '@playwright/test';
import { DAY_SECONDS, START_HOUR } from '../../src/balance';
import { toSave } from '../../src/save/format';
import type { State } from '../../src/sim/state';
import { grow } from '../sim/player';

type Hooks = {
  peek: () => State;
  zoom: (f: number) => void;
  screenOf: (x: number, y: number, h?: number) => { x: number; y: number };
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());

test('the explorer makes a watchtower from its parts and posts a guard on it', async ({ page }) => {
  // Seed 1 at midday: a hut and a woodcutter at work, the tower's parts in the pack.
  const { state } = grow(1, ['hut', 'woodcutter']);
  const time =
    Math.ceil(state.time / DAY_SECONDS + 1) * DAY_SECONDS + (12 - START_HOUR) * (DAY_SECONDS / 24);
  const s: State = {
    ...state,
    time,
    resources: { ...state.resources, wood: 200, stone: 100 },
    pack: ['lookout-platform', 'ladder'],
    me: { x: 0, y: 0, facing: 0 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');

  // The recipe says what a guard does before it is made, and how a watch works.
  await page.getByRole('button', { name: 'Recipes' }).click();
  await expect(page.getByText('Post a guard there: they see far')).toBeVisible();
  await page.getByRole('button', { name: 'Set down a watchtower' }).click();
  await expect
    .poll(async () => (await world(page)).buildings.some((b) => b.type === 'watchtower'))
    .toBe(true);
  expect((await world(page)).pack).toEqual([]);
  await page.getByRole('button', { name: 'Close' }).click();

  // Tapped, its sheet says a guard makes nothing before the player posts one.
  const tower = (await world(page)).buildings.find((b) => b.type === 'watchtower')!;
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [tower.x, tower.y],
  );
  await page.mouse.click(at.x, at.y);
  const sheet = page.locator('[data-tile]');
  await expect(sheet).toContainText('Watchtower');
  await expect(sheet).toContainText('A guard makes nothing: one less hand at work.');
  const mapped = (await world(page)).mapped.length;
  await sheet.getByRole('button', { name: 'Post a guard' }).click();
  await expect.poll(async () => (await world(page)).guards).toEqual([`${tower.x},${tower.y}`]);
  // The guard sees farther: more of the planet is mapped.
  expect((await world(page)).mapped.length).toBeGreaterThan(mapped);
  const button = sheet.getByRole('button', { name: 'Call the guard down' });
  await expect(button).toBeVisible();
  const box = (await button.boundingBox())!;
  expect(box.height).toBeGreaterThanOrEqual(44);
  await expect(sheet).toContainText('A guard keeps watch');
  await button.click();
  await expect.poll(async () => (await world(page)).guards).toEqual([]);
});
