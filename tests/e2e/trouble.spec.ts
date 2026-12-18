import { expect, test, type Page } from '@playwright/test';
import { VIEW } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { groundName, groundOf, townName } from '../../src/sim/neighbour';
import { nearX } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { disc, natural } from '../../src/sim/world';

type Hooks = { act: (a: object) => void; peek: () => State };
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, a: object) => page.evaluate((a) => (window as unknown as Hooks).act(a), a);

const base = newWorld(1);
const g = groundOf(base, 0);
// Seed 1: forest runs south of the town, in its ground; from here the hall is near enough.
const me = { x: g.x, y: g.y + 6 };
const trees = disc(me.x, me.y, 2).filter(
  ([x, y]) =>
    natural(base, x, y) === 'forest' &&
    Math.hypot(x - me.x, y - me.y) <= VIEW.reach &&
    Math.hypot(nearX(x - g.x), y - g.y) <= g.r,
);
const name = townName(base, 0);
const wood = groundName(base, 0).replace(/ of .*/, '');

test('felling a town’s trees closes its market, and amends open it again', async ({ page }) => {
  expect(trees.length).toBeGreaterThanOrEqual(4);
  const s: State = {
    ...base,
    reveals: [...base.reveals, [g.x, g.y, 14]],
    me: { ...me, facing: 0 },
    resources: { ...base.resources, wood: 100, stone: 100, food: 100 },
    // Already wary: four more wrongs close the market.
    neighbour: { ...base.neighbour, met: 0, standing: 0.25 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');

  for (const [x, y] of trees.slice(0, 2)) await act(page, { type: 'gather', x, y });
  await expect(page.getByRole('status')).toContainText(
    `${name} complains: you felled trees in ${wood}.`,
  );
  for (const [x, y] of trees.slice(2, 4)) await act(page, { type: 'gather', x, y });
  const closed = `${name}'s market is closed to you: you felled trees in ${wood}.`;
  await expect(page.getByRole('status')).toContainText(closed);

  await page.getByRole('button', { name: `Visit ${name}` }).click();
  const panel = page.getByRole('dialog', { name });
  await expect(panel.getByTestId('trouble')).toHaveText(`${closed} Make amends to open it again.`);
  await expect(panel).toContainText('Their market is closed to you.');
  await expect(panel.getByRole('button', { name: 'Trade' })).toHaveCount(0);
  await expect(panel).toContainText('They ask a gift:');

  await panel.getByRole('button', { name: 'Make amends' }).click();
  await expect
    .poll(async () => (await world(page)).neighbour.acts.at(-1)?.cause)
    .toBe('Amends made.');
  await expect(panel).toContainText('Amends made. They are friendly with you again.');
  await expect(panel.getByTestId('trouble')).toHaveCount(0);

  const packed = (await world(page)).pack.length + (await world(page)).recipes.length;
  await panel.getByRole('button', { name: 'Trade' }).first().click();
  await expect
    .poll(async () => (await world(page)).pack.length + (await world(page)).recipes.length)
    .toBe(packed + 1);
  await expect(panel).toContainText('A fair trade.');
});
