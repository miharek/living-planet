import { expect, test, type Page } from '@playwright/test';
import { apply } from '../../src/sim/actions';
import { helpers } from '../../src/sim/economy';
import { W } from '../../src/sim/planet';
import { newWorld, type State } from '../../src/sim/state';
import { DAY_SECONDS } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { disc, terrain, type Reveal } from '../../src/sim/world';
import { building } from './helpers';

type Hooks = {
  act: (a: object) => void;
  peek: () => State;
  screenOf: (x: number, y: number) => { x: number; y: number };
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, a: object) => page.evaluate((x) => (window as unknown as Hooks).act(x), a);

/** Opens the game on a saved world, time standing still. */
async function openWorld(page: Page, state: State) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(state, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
}

type Point = { x: number; y: number };

/** The median colour change between the two points of each pair, in a screenshot. */
async function jumps(page: Page, png: Buffer, pairs: [Point, Point][][]) {
  return page.evaluate(
    async ({ b64, pairs }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      [c.width, c.height] = [img.width, img.height];
      const ctx = c.getContext('2d')!;
      ctx.drawImage(img, 0, 0);
      const d = ctx.getImageData(0, 0, c.width, c.height).data;
      const k = img.width / innerWidth;
      const at = (p: Point) => (Math.round(p.y * k) * c.width + Math.round(p.x * k)) * 4;
      return pairs.map((list) => {
        const each = list.map(([p, q]) => {
          const [a, b] = [at(p), at(q)];
          return [0, 1, 2].reduce((n, i) => n + Math.abs(d[a + i]! - d[b + i]!), 0);
        });
        return each.sort((a, b) => a - b)[Math.floor(each.length / 2)]!;
      });
    },
    { b64: png.toString('base64'), pairs },
  );
}

test('where east and west meet, half a world from home, the land shows no seam', async ({
  page,
}) => {
  const home = newWorld(1);
  // The far side of the planet from home, in game cells: x = W / 2 - 1 and x = -W / 2 meet.
  // The explorer stands just east of the line, where it lies at x = -W / 2 - 0.5.
  const edge = -W / 2 - 0.5;
  // A stretch of open grass across the line, so only a seam could make a colour jump there.
  const grass = (x: number, y: number) => terrain(home, x, y) === 'grass';
  const fits = (cy: number) =>
    disc(0, 0, 4).every(([dx, dy]) => grass(Math.round(edge + dx), cy - 2 + dy)) &&
    disc(0, 0, 3).every(
      ([dx, dy]) => terrain(home, Math.round(edge) + 2 + dx, cy + dy) !== 'water',
    );
  const y = Array.from({ length: 6000 }, (_, i) => (i % 2 ? 1 : -1) * Math.ceil(i / 2)).find(fits);
  if (y === undefined) throw new Error('No open grass across the line on seed 1');
  // Walked up to the line from both sides: west of it explored under its own name, east of it
  // under its twin's a world away, so a seam in what counts as explored would show.
  // Midday where the explorer stands: half a world east of home it is twelve hours later.
  const state: State = {
    ...home,
    time: (DAY_SECONDS * 16) / 24,
    me: { x: edge + 1.5, y, facing: 0 },
    reveals: [
      ...home.reveals,
      ...Array.from({ length: 16 }, (_, i): Reveal => [W / 2 - 3, y + 1 - i, 2]),
      ...Array.from({ length: 16 }, (_, i): Reveal => [-W / 2 + 2, y + 1 - i, 2]),
    ],
  };
  await openWorld(page, state);
  await page.evaluate(() => (window as unknown as { zoom: (f: number) => void }).zoom(0.5));
  await page.waitForTimeout(300);
  // Pairs of points half a cell either side of the line, and of other lines a cell or two off.
  const lines = [0, -2, -1, 1, 2];
  const pairs = await page.evaluate(
    ({ edge, y, lines }) => {
      const at = (window as unknown as Hooks).screenOf;
      return lines.map((o) =>
        Array.from({ length: 4 }, (_, i) => [
          at(edge + o - 0.5, y - 1 - i),
          at(edge + o + 0.5, y - 1 - i),
        ]),
      );
    },
    { edge, y, lines },
  );
  const size = page.viewportSize()!;
  for (const p of pairs.flat(2)) {
    expect(p.x).toBeGreaterThan(0);
    expect(p.x).toBeLessThan(size.width);
    expect(p.y).toBeGreaterThan(100);
    expect(p.y).toBeLessThan(size.height);
  }
  const png = await page.screenshot();
  test.info().attachments.push({ name: 'seam', contentType: 'image/png', body: png });
  const [seam, ...elsewhere] = await jumps(page, png, pairs as [Point, Point][][]);
  const usual = [...elsewhere].sort((a, b) => a - b)[elsewhere.length / 2]!;
  expect(seam).toBeLessThanOrEqual(usual * 1.5 + 6);
});

test('land walked to can be built on, and a hut there brings helpers', async ({ page }) => {
  await page.goto('/?seed=1&hour=12&wood=60&stone=10&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const start = newWorld(1);
  // Open grass some way from the start, past the land the new world shows, that a walk reaches.
  const reaches = ([x, y]: [number, number]) => {
    let s = start;
    for (let i = 0; i < 60 && Math.hypot(x - s.me.x, y - s.me.y) >= 1.5; i++) {
      const r = apply(s, { type: 'walk', dx: x - s.me.x, dy: y - s.me.y, seconds: 0.5 });
      if (r.ok) s = r.state;
    }
    return Math.hypot(x - s.me.x, y - s.me.y) < 1.5;
  };
  const [gx, gy] = disc(0, 0, 14)
    .filter(([x, y]) => Math.hypot(x, y) > 9 && terrain(start, x, y) === 'grass')
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))
    .find(reaches)!;
  await act(page, { type: 'build', building: 'hut', x: gx, y: gy });
  expect((await world(page)).plans.length).toBe(0);
  for (let i = 0; i < 60; i++) {
    const { me } = await world(page);
    if (Math.hypot(gx - me.x, gy - me.y) < 1.5) break;
    await act(page, { type: 'walk', dx: gx - me.x, dy: gy - me.y, seconds: 0.5 });
  }
  await page.evaluate(() => (window as unknown as { zoom: (f: number) => void }).zoom(0.3));
  await page.waitForTimeout(600);
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [gx, gy],
  );
  await building(page);
  await page.mouse.click(at.x, at.y);
  await expect(page.locator('[data-tile]')).toHaveAttribute('data-tile', `${gx},${gy}`);
  await expect(page.locator('[data-tile]')).not.toContainText('Unknown land');
  await page.locator('[data-tile]').getByRole('button', { name: /^Hut/ }).click();
  await expect(page.locator('[data-tile]').getByRole('heading')).toHaveText('Hut');
  await expect.poll(async () => helpers(await world(page)).total).toBe(2);
});
