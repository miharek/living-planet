import { expect, test, type Page } from '@playwright/test';
import { VEHICLES, WALK } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { townLine, townName } from '../../src/sim/neighbour';
import { BARRIER } from '../../src/sim/planet';
import { openSea } from '../../src/sim/sea';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { AROUND, key, natural } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, a: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);

const base = newWorld(1);
const town = townAt(base, 1);

/** The way from water of the open sea, over land, to the far town's middle: sea cell first. */
function fromTheSea(): [number, number][] {
  const from = new Map<string, string | null>([[key(town.x, town.y), null]]);
  const queue: [number, number][] = [[town.x, town.y]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    for (const [dx, dy] of AROUND) {
      const [nx, ny] = [x + dx, y + dy];
      if (from.has(key(nx, ny))) continue;
      const kind = natural(base, nx, ny);
      if (kind === 'water' && openSea(base, nx, ny)) {
        const way: [number, number][] = [[nx, ny]];
        for (let c: string | null = key(x, y); c; c = from.get(c)!)
          way.push(c.split(',').map(Number) as [number, number]);
        return way;
      }
      if (kind === 'water' || BARRIER.includes(kind)) continue;
      from.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  throw new Error('No way in from the sea');
}

test('the explorer lands by the far town, meets its people and trades once', async ({ page }) => {
  const way = fromTheSea();
  const [sx, sy] = way[0]!;
  const start: State = {
    ...base,
    reveals: [...base.reveals, [town.x, town.y, 12]],
    me: { x: sx, y: sy, facing: 0 },
    pack: ['ship'],
    vehicles: { ship: { x: sx, y: sy } },
    riding: 'ship',
    resources: { ...base.resources, wood: 300, stone: 300, food: 300, metal: 300 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(start, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  // Before it is met, the world panel tells of it from sailors.
  await page.locator('.title-card').click();
  await expect(page.getByTestId('neighbours')).toContainText('a market people across the sea');
  await page.getByRole('button', { name: 'Close' }).click();

  for (const [x, y] of way.slice(1)) {
    const s = await world(page);
    if (Math.hypot(s.me.x - town.x, s.me.y - town.y) < 5) break;
    const [dx, dy] = [x - s.me.x, y - s.me.y];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    const pace = s.riding ? VEHICLES[s.riding].pace : 1;
    await act(page, {
      type: 'walk',
      dx: dx / len,
      dy: dy / len,
      seconds: len / (WALK.speed * pace),
    });
  }
  const landed = await world(page);
  // Stepped ashore and walked in.
  expect(landed.riding).toBeNull();
  expect(landed.towns[0]!.met).not.toBeNull();
  expect(landed.neighbour.met).toBeNull();
  const name = townName(base, 1);
  await expect(page.getByRole('status')).toContainText(`You found ${name}. ${townLine(base, 1)}`);

  await page.getByRole('button', { name: `Visit ${name}` }).click();
  const panel = page.getByRole('dialog', { name });
  await expect(panel).toContainText('They bargain hard');
  const steel = panel.locator('li', { hasText: 'A strip of spring steel' });
  await expect(steel).toContainText('It goes into a bow saw.');
  await steel.getByRole('button', { name: 'Trade' }).click();
  await expect.poll(async () => (await world(page)).pack).toContain('spring-steel');
  await expect(panel).toContainText('You have traded fairly with them once.');
  // One fair trade and they will teach.
  await expect(panel.getByRole('button', { name: /^Learn the / })).toBeVisible();
  expect((await world(page)).neighbour.trades).toBe(0);
  await panel.getByRole('button', { name: 'Close' }).click();

  // The journal keeps the town, with the day it was met.
  await page.locator('.title-card').click();
  await page.getByRole('button', { name: 'Journal' }).click();
  await expect(page.locator('.journal')).toContainText(name);
});
