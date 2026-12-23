import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import { kindAt } from '../../src/sim/gather';
import { newWorld, type State } from '../../src/sim/state';
import { placeAt } from '../../src/sim/finds';
import { disc, revealed } from '../../src/sim/world';
import { pack } from './helpers';

/** A tap on the world does the thing tapped; only Build opens the land's sheet (run 5). */
type Hooks = {
  peek: () => State;
  screenOf: (x: number, y: number, lift?: number) => { x: number; y: number };
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const base: State = { ...newWorld(1), reveals: [[0, 0, 16]] };
const land = revealed(base);

/** The middle of a meadow: open grass all round, near enough to home to be explored. */
const [mx, my] = disc(0, 0, 14).find(([x, y]) =>
  disc(x, y, 2).every(
    ([nx, ny]) =>
      kindAt(base, nx, ny) === 'grass' && land.has(`${nx},${ny}`) && !placeAt(base, nx, ny),
  ),
)!;

async function open(page: Page, me = base.me) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave({ ...base, me }, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.evaluate(() => (window as unknown as { zoom: (f: number) => void }).zoom(0.5));
  // The camera glides to the explorer after loading; places on screen hold once it has settled.
  const mine = () =>
    page.evaluate(() => {
      const h = window as unknown as Hooks;
      return h.screenOf(h.peek().me.x, h.peek().me.y);
    });
  let at = await mine();
  await expect
    .poll(
      async () => {
        const now = await mine();
        const moved = Math.hypot(now.x - at.x, now.y - at.y);
        at = now;
        return moved < 0.5 && Math.abs(now.x - 195) < 60;
      },
      { intervals: [500], timeout: 20000 },
    )
    .toBe(true);
}

/** The nearest bare cell of a kind that shows clear of the bars and buttons. */
async function seen(page: Page, kind: string) {
  const { me } = await world(page);
  const cells = disc(Math.round(me.x), Math.round(me.y), 6).filter(
    ([x, y]) =>
      Math.hypot(x - me.x, y - me.y) >= (kind === 'grass' ? 0.9 : 2) &&
      kindAt(base, x, y) === kind &&
      land.has(`${x},${y}`) &&
      !placeAt(base, x, y) &&
      // Open ground, with no tree's crown over it to be tapped instead.
      (kind !== 'grass' || disc(x, y, 1).every(([nx, ny]) => kindAt(base, nx, ny) !== 'forest')),
  );
  const found = await page.evaluate(
    (list) =>
      list
        .map(([x, y]) => ({ x: x!, y: y!, at: (window as unknown as Hooks).screenOf(x!, y!) }))
        .find(({ at }) => at.x > 30 && at.x < 250 && at.y > 200 && at.y < 640),
    cells.sort(
      (a, b) => Math.hypot(a[0] - me.x, a[1] - me.y) - Math.hypot(b[0] - me.x, b[1] - me.y),
    ),
  );
  expect(found, `${kind} in view`).toBeTruthy();
  return found!;
}
const shot = (page: Page, name: string) =>
  process.env.OUT ? page.screenshot({ path: `${process.env.OUT}/${name}.png` }) : null;

test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

test('a tap on a tree walks up to it and cuts it down, with no menu', async ({ page }) => {
  test.slow();
  await open(page);
  const { at } = await seen(page, 'forest');
  await page.touchscreen.tap(at.x, at.y);
  await expect
    .poll(async () => Object.keys((await world(page)).cut).length, { timeout: 20000 })
    .toBe(1);
  await shot(page, 'tap-cut');
  await expect(page.locator('[data-tile]')).toHaveCount(0);
  await expect
    .poll(async () => (await world(page)).spent.length, { timeout: 40000 })
    .toBeGreaterThan(0);
  const s = await world(page);
  expect((s.bag.wood ?? 0) + s.resources.wood).toBeGreaterThan(0);
  await shot(page, 'tap-down');
});

test('a tap on open ground walks there, and a hut picked in the pack goes where it is tapped', async ({
  page,
}) => {
  test.slow();
  await open(page, { x: mx, y: my, facing: Math.PI });
  const to = await seen(page, 'grass');
  await page.touchscreen.tap(to.at.x, to.at.y);
  await expect
    .poll(
      async () => {
        const { me } = await world(page);
        return Math.hypot(me.x - to.x, me.y - to.y);
      },
      { timeout: 20000 },
    )
    .toBeLessThan(0.8);
  await expect(page.locator('[data-tile]')).toHaveCount(0);
  expect((await world(page)).cut).toEqual({});
  await shot(page, 'tap-main');
  // Building: the hut is picked first, then the place.
  await pack(page, 'Build');
  await shot(page, 'pack-build');
  await page.getByTestId('build-list').getByRole('button', { name: /^Hut/ }).click();
  await expect(page.getByText('Tap where the hut goes: on grass')).toBeVisible();
  await page.waitForTimeout(400);
  await shot(page, 'tap-build');
  const spot = await seen(page, 'grass');
  await page.touchscreen.tap(spot.at.x, spot.at.y);
  await expect
    .poll(async () => {
      const w = await world(page);
      return [...w.buildings, ...w.plans].map((b) => b.type);
    })
    .toContain('hut');
  await expect(page.locator('[data-tile]')).toHaveCount(0);
  await shot(page, 'tap-built');
  await page.getByRole('button', { name: 'Done building' }).click();
  await expect(page.getByRole('button', { name: 'Pack', exact: true })).toBeVisible();
});
