import { expect, test, type Page } from '@playwright/test';
import { NEIGHBOUR, VEHICLES, WALK } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { offers, townLine, townName } from '../../src/sim/neighbour';
import { BARRIER } from '../../src/sim/planet';
import { PARTS } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { key, natural } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, a: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);

async function open(page: Page, s: State) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
}

const base = newWorld(1);
const town = townAt(base);

/** The way into the town from a cell a few steps outside where it is met, over land a bike crosses. */
function wayIn(): [number, number][] {
  const barred = [...BARRIER, ...VEHICLES.bike.barred];
  const from = new Map<string, string | null>([[key(town.x, town.y), null]]);
  const queue: [number, number][] = [[town.x, town.y]];
  for (let i = 0; i < queue.length; i++) {
    const [x, y] = queue[i]!;
    if (Math.hypot(x - town.x, y - town.y) > NEIGHBOUR.meet + 1.5) {
      const way: [number, number][] = [];
      for (let c: string | null = key(x, y); c; c = from.get(c)!)
        way.push(c.split(',').map(Number) as [number, number]);
      return way;
    }
    for (const [nx, ny] of [
      [x + 1, y],
      [x - 1, y],
      [x, y + 1],
      [x, y - 1],
    ] as [number, number][]) {
      if (from.has(key(nx, ny)) || barred.includes(natural(base, nx, ny))) continue;
      from.set(key(nx, ny), key(x, y));
      queue.push([nx, ny]);
    }
  }
  throw new Error('No way into the town');
}

test('the explorer rides into the neighbouring town, meets it and trades for a part', async ({
  page,
}) => {
  const way = wayIn();
  const [sx, sy] = way[0]!;
  const start: State = {
    ...base,
    reveals: [...base.reveals, [sx, sy, 8]],
    me: { x: sx, y: sy, facing: 0 },
    resources: { ...base.resources, wood: 140, stone: 140, food: 140 },
    pack: ['bike'],
    vehicles: { bike: { x: sx, y: sy } },
    riding: 'bike',
    reached: [0],
  };
  await open(page, start);
  // Not met yet: no Visit button, and the world panel says where smoke rises.
  await expect(page.getByRole('button', { name: /^Visit / })).toHaveCount(0);
  for (const [x, y] of way.slice(1)) {
    const { me } = await world(page);
    const [dx, dy] = [x - me.x, y - me.y];
    const len = Math.hypot(dx, dy);
    if (len < 1e-9) continue;
    await act(page, {
      type: 'walk',
      dx: dx / len,
      dy: dy / len,
      seconds: len / (WALK.speed * VEHICLES.bike.pace),
    });
  }
  const name = townName(base);
  // Its first visit is a find, with a name and a sentence.
  await expect(page.getByRole('status')).toContainText(`You found ${name}. ${townLine(base)}`);
  expect((await world(page)).neighbour.met).not.toBeNull();

  await page.getByRole('button', { name: `Visit ${name}` }).click();
  const panel = page.getByRole('dialog', { name });
  await expect(panel).toContainText('They are friendly with you.');
  await expect(panel.locator('.folk li')).toHaveCount(NEIGHBOUR.folk);

  const s = await world(page);
  const offer = offers(s).find((o) => 'part' in o.loot)!;
  const part = (offer.loot as { part: keyof typeof PARTS }).part;
  // Each part offered says what it goes into, so the trade can be weighed.
  await expect(panel.locator('li', { hasText: PARTS[part].name })).toContainText('It goes into');
  await panel
    .locator('li', { hasText: PARTS[part].name })
    .getByRole('button', { name: 'Trade' })
    .click();
  await expect.poll(async () => (await world(page)).pack).toContain(part);
  await expect(panel).toContainText('You have traded fairly with them once.');
  // The list keeps its order: the offer stays in its place, said traded, so the next Trade
  // button does not slide under the finger.
  await expect(panel.locator('li', { hasText: PARTS[part].name })).toContainText('Traded');
  await expect(
    panel.locator('li', { hasText: PARTS[part].name }).getByRole('button', { name: 'Trade' }),
  ).toHaveCount(0);
  await panel.getByRole('button', { name: 'Close' }).click();

  // The world panel names the town and how it stands with the player.
  await page.locator('.title-card').click();
  await expect(page.getByTestId('neighbours')).toContainText(`${name}, to the`);
});

test('in phone landscape every side button stays on screen', async ({ browser }) => {
  const context = await browser.newContext({
    viewport: { width: 844, height: 390 },
    hasTouch: true,
    isMobile: true,
  });
  const page = await context.newPage();
  // On the way in, close enough to visit, clear of the hall and homes.
  const [sx, sy] = wayIn().find(([x, y]) => {
    const d = Math.hypot(x - town.x, y - town.y);
    return d <= NEIGHBOUR.near - 1 && d >= NEIGHBOUR.radius;
  })!;
  await open(page, {
    ...base,
    reveals: [...base.reveals, [town.x, town.y, 10]],
    me: { x: sx, y: sy, facing: 0 },
    pack: ['bike'],
    vehicles: { bike: { x: sx, y: sy } },
    riding: 'bike',
    reached: [0],
    neighbour: { ...base.neighbour, met: 0 },
    body: { warmth: 1, fullness: 0.2 },
    resources: { ...base.resources, food: 50 },
  });
  const buttons = page.locator('.side > button');
  await expect(page.getByRole('button', { name: /^Visit / })).toBeVisible();
  for (const box of await buttons.evaluateAll((els) =>
    els.map((e) => e.getBoundingClientRect().toJSON() as DOMRect),
  )) {
    expect(box.top).toBeGreaterThanOrEqual(0);
    expect(box.bottom).toBeLessThanOrEqual(390);
  }
  await context.close();
});
