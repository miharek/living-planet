import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import { newWorld, type State } from '../../src/sim/state';

/** The mouse points at the tree itself, and a click cuts that tree (run 5, cycle 6). */
type Hooks = {
  peek: () => State;
  props: () => { id: string; x: number; y: number; shape: string }[];
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const props = (page: Page) => page.evaluate(() => (window as unknown as Hooks).props());
const base: State = { ...newWorld(1), reveals: [[0, 0, 16]] };
const shot = (page: Page, name: string) =>
  process.env.OUT ? page.screenshot({ path: `${process.env.OUT}/${name}.png` }) : null;

test.use({ viewport: { width: 1440, height: 900 } });

test('the mouse lights up a tree, and a click that slips a little fells that very tree', async ({
  page,
}) => {
  test.slow();
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(base, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.waitForTimeout(2500);
  // The middle of a crown, clear of the edges, that the word by the mouse agrees is a tree.
  const word = page.locator('.aim');
  const list = (await props(page))
    .filter((p) => p.shape === 'round' || p.shape === 'pine')
    .filter((p) => p.x > 250 && p.x < 1150 && p.y > 130 && p.y < 700)
    .sort((a, b) => Math.hypot(a.x - 720, a.y - 450) - Math.hypot(b.x - 720, b.y - 450));
  expect(list.length).toBeGreaterThan(0);
  let aim = list[0]!;
  for (const p of list.slice(0, 12)) {
    aim = p;
    await page.mouse.move(p.x, p.y);
    if ((await word.isVisible()) && (await word.textContent()) === 'Chop') break;
  }
  await expect(word).toHaveText('Chop');
  await expect(word).toBeInViewport();
  await page.waitForTimeout(300);
  await shot(page, 'mouse-hover');
  // Another tree may stand in front of the one aimed at: the lit one is the frontmost there.
  const near = list.filter((p) => Math.hypot(p.x - aim.x, p.y - aim.y) < 1).map((p) => p.id);
  const stands = async () => (await props(page)).some((p) => near.includes(p.id));
  await page.mouse.down();
  await page.mouse.move(aim.x + 6, aim.y + 6);
  await page.mouse.up();
  await expect
    .poll(async () => Object.keys((await world(page)).cut).length, { timeout: 20000 })
    .toBe(1);
  await shot(page, 'mouse-chop');
  await expect.poll(stands, { timeout: 40000 }).toBe(false);
  const s = await world(page);
  expect((s.bag.wood ?? 0) + s.resources.wood + s.drops.length).toBeGreaterThan(0);
  await shot(page, 'mouse-down');
  // Open ground says something else, and nothing opens a menu.
  await expect(page.locator('[data-tile]')).toHaveCount(0);
});
