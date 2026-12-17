import { expect, test, type Page } from '@playwright/test';
import { canBuild } from '../../src/sim/buildings';
import { BARRIER } from '../../src/sim/planet';
import { craftSpot, hint, whereIs } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { paceOf } from '../../src/sim/works';
import { disc, key, natural } from '../../src/sim/world';

type Hooks = {
  act: (a: object) => void;
  peek: () => State;
  zoom: (f: number) => void;
  screenOf: (x: number, y: number) => { x: number; y: number };
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, action: object) =>
  page.evaluate((a) => (window as unknown as Hooks).act(a), action);

/** The cells on foot from (sx, sy) to (x, y), along the axes over land. */
function way(s: State, sx: number, sy: number, x: number, y: number): [number, number][] {
  const from = new Map<string, string | null>([[key(sx, sy), null]]);
  const queue: [number, number][] = [[sx, sy]];
  for (let i = 0; i < queue.length && !from.has(key(x, y)); i++) {
    const [cx, cy] = queue[i]!;
    for (const [nx, ny] of [
      [cx + 1, cy],
      [cx - 1, cy],
      [cx, cy + 1],
      [cx, cy - 1],
    ] as [number, number][]) {
      if (from.has(key(nx, ny)) || Math.hypot(nx, ny) > 40) continue;
      if (BARRIER.includes(natural(s, nx, ny))) continue;
      from.set(key(nx, ny), key(cx, cy));
      queue.push([nx, ny]);
    }
  }
  const out: [number, number][] = [];
  for (let at = key(x, y) as string | null | undefined; at; at = from.get(at))
    out.unshift(at.split(',').map(Number) as [number, number]);
  return out;
}

/** Walks the explorer cell by cell along the way on foot, as held keys would. */
async function walkTo(page: Page, x: number, y: number) {
  const s = await world(page);
  const cells = way(s, Math.round(s.me.x), Math.round(s.me.y), x, y);
  await page.evaluate((cells) => {
    const h = window as unknown as Hooks;
    for (const [cx, cy] of cells)
      for (let i = 0; i < 8; i++) {
        const { me } = h.peek();
        const d = Math.hypot(cx! - me.x, cy! - me.y);
        if (d < 0.05) break;
        h.act({ type: 'walk', dx: (cx! - me.x) / d, dy: (cy! - me.y) / d, seconds: d / 2.2 });
      }
  }, cells);
}

test('the book points the way to the bike parts', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Recipes' }).click();
  const book = page.getByTestId('recipe-book');
  await expect(book).toContainText('Bike');
  await expect(book).toContainText('A workshop close by');
  await expect(book).toContainText(`A bike frame, ${hint(newWorld(1), { part: 'frame' })}`);
  await expect(book).toContainText(/A pair of wheels, at [a-z ]+, (a short walk|far) to the /);
});

test('a part found on foot shows the helpers the cottage, and one starts on their hut', async ({
  page,
}) => {
  await page.goto('/?seed=1&hour=12&wood=60&stone=40&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const start = await world(page);
  // Out to the lintel, by the way on foot, and look closer.
  const lintel = whereIs(start, { part: 'lintel' })!;
  await walkTo(page, lintel.x, lintel.y);
  await act(page, { type: 'search', ...lintel });
  await expect.poll(async () => (await world(page)).pack).toContain('lintel');
  // Home again, a workbench, and the cottage shown to the helpers from the book.
  await walkTo(page, 0, 0);
  await act(page, {
    type: 'craft',
    recipe: 'workbench',
    ...craftSpot(await world(page), 'workbench')!,
  });
  // A hut whose helper is eager, so they start the moment they hear.
  const home = await world(page);
  const [hx, hy] = disc(0, 0, 6).find(
    ([x, y]) =>
      Math.hypot(x, y) >= 2 &&
      paceOf(1, { x, y }) === 'eager' &&
      canBuild(home, 'hut', x, y) === null,
  )!;
  await act(page, { type: 'build', building: 'hut', x: hx, y: hy });
  await page.getByRole('button', { name: 'Recipes' }).click();
  await page.getByRole('button', { name: 'Show your helpers the cottage' }).click();
  await expect.poll(async () => (await world(page)).made).toHaveProperty('cottage');
  await expect(page.getByTestId('recipe-book')).toContainText('Your helpers know it.');
  // The helper's work shows on the hut's sheet, and can be called off.
  const s = await world(page);
  expect(s.works.map((w) => [w.x, w.y])).toEqual([[hx, hy]]);
  await page.getByRole('button', { name: 'Close' }).click();
  await page.evaluate(() => (window as unknown as Hooks).zoom(0.3));
  await page.waitForTimeout(400);
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [hx, hy],
  );
  await page.mouse.click(at.x, at.y);
  const sheet = page.locator('[data-tile]');
  await expect(sheet).toHaveAttribute('data-tile', `${hx},${hy}`);
  await expect(sheet).toContainText('is rebuilding the hut as a cottage');
  await sheet.getByRole('button', { name: 'Leave it as it is' }).click();
  await expect.poll(async () => (await world(page)).works).toEqual([]);
});
