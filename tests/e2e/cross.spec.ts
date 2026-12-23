import { expect, test, type Page } from '@playwright/test';
import { CUT, RECIPE_NUMBERS } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { fallsOver } from '../../src/sim/cross';
import { newWorld, type State } from '../../src/sim/state';
import { disc, natural } from '../../src/sim/world';

type Hooks = { act: (a: object) => void; peek: () => State };
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, a: object) => page.evaluate((a) => (window as unknown as Hooks).act(a), a);

const base = newWorld(1);
/** The nearest tree a trunk from which reaches over the water, felled from the dry side. */
const spot = disc(0, 0, 30)
  .filter(([x, y]) => natural(base, x, y) === 'forest')
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
  .flatMap(([x, y]) =>
    [
      [1, 0],
      [-1, 0],
      [0, 1],
      [0, -1],
    ].map(([dx, dy]) => ({ x, y, dx: dx!, dy: dy! })),
  )
  .find(({ x, y, dx, dy }) => {
    if (['water', 'ice'].includes(natural(base, x - dx, y - dy))) return false;
    return fallsOver({ ...base, me: { x: x - dx, y: y - dy, facing: 0 } }, x, y).length > 0;
  })!;

/** Opens a world with the explorer behind that tree, facing the water. */
async function open(page: Page, more: Partial<State> = {}, ahead = 0) {
  const { x, y, dx, dy } = spot;
  const s: State = {
    ...base,
    reveals: [...base.reveals, [x, y, 8]],
    me: { x: x - dx * (1 - ahead), y: y - dy * (1 - ahead), facing: Math.atan2(dx, dy) },
    ...more,
  };
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still&hour=12');
  await page.waitForSelector('#scene canvas[data-frames]');
}
const shot = (page: Page, name: string) =>
  process.env.OUT ? page.screenshot({ path: `${process.env.OUT}/${name}.png` }) : null;

test('a felled tree is a bridge the explorer walks over', async ({ page }) => {
  await open(page);
  await expect(page.getByRole('button', { name: 'Fell it over the water' })).toBeVisible();
  await shot(page, 'log-0');
  const { x, y, dx, dy } = spot;
  for (let i = 0; i < CUT.forest.byHand; i++) await act(page, { type: 'strike', x, y });
  const { crossings } = await world(page);
  const cells = Object.keys(crossings).length;
  expect(cells).toBeGreaterThan(0);
  // Out onto the first cell of the trunk.
  for (let i = 0; i < 9; i++) await act(page, { type: 'walk', dx, dy, seconds: 0.1 });
  await page.waitForTimeout(1200);
  await shot(page, 'log-1');
  for (let i = 0; i < 25; i++) await act(page, { type: 'walk', dx, dy, seconds: 0.1 });
  const { me } = await world(page);
  expect((me.x - x) * dx + (me.y - y) * dy).toBeGreaterThan(cells + 0.4);
});

test('stones dropped from the button can be stepped on', async ({ page }) => {
  await open(page, { resources: { ...base.resources, stone: 40 } }, 1);
  await page.getByRole('button', { name: 'Drop stones to step on' }).click();
  await expect.poll(async () => Object.values((await world(page)).crossings)).toEqual(['stones']);
  for (let i = 0; i < 4; i++)
    await act(page, { type: 'walk', dx: spot.dx, dy: spot.dy, seconds: 0.1 });
  await page.waitForTimeout(700);
  await shot(page, 'stones');
});

test('a raft made by hand carries the explorer over the shallows', async ({ page }) => {
  await open(page, { resources: { ...base.resources, wood: RECIPE_NUMBERS.raft.wood } }, 1);
  await page.getByRole('button', { name: 'Recipes' }).click();
  await page.getByRole('button', { name: 'Make a raft' }).click();
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Ride the raft' }).click();
  expect((await world(page)).riding).toBe('raft');
  await page.waitForTimeout(700);
  await shot(page, 'raft');
});
