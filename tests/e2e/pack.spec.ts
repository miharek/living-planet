import { expect, test, type Page } from '@playwright/test';
import { SMELT } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { newWorld, type State } from '../../src/sim/state';
import { disc, natural } from '../../src/sim/world';

type Hooks = { peek: () => State };
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const base = newWorld(1);
const [ax, ay] = disc(0, 0, 30)
  .filter(([x, y]) => Math.hypot(x, y) > 9 && natural(base, x, y) === 'grass')
  .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;

async function open(page: Page, more: Partial<State>) {
  await page.setViewportSize({ width: 390, height: 844 });
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave({ ...base, ...more }, Date.now()),
  );
  await page.goto('/?still&hour=12');
  await page.waitForSelector('#scene canvas[data-frames]');
}
const shot = (page: Page, name: string) =>
  process.env.OUT ? page.screenshot({ path: `${process.env.OUT}/${name}.png` }) : null;
const thing = (page: Page, res: string, zone = 'bag') =>
  page.locator(`[data-zone="${zone}"] [data-thing="${res}"]`).first();

/** Drags with the pointer from the middle of one thing to the middle of another. */
async function drag(page: Page, from: ReturnType<typeof thing>, to: ReturnType<typeof thing>) {
  const [a, b] = [(await from.boundingBox())!, (await to.boundingBox())!];
  await page.mouse.move(a.x + a.width / 2, a.y + a.height / 2);
  await page.mouse.down();
  await page.mouse.move(b.x + b.width / 2, b.y + b.height / 2, { steps: 6 });
  await page.mouse.up();
}

test('far from camp, two things pushed together become an axe', async ({ page }) => {
  await open(page, { me: { x: ax, y: ay, facing: 0 }, bag: { wood: 24, stone: 9, food: 4 } });
  // The bar shows what is carried, not what lies at camp.
  await expect(page.getByTestId('bag-wood')).toHaveText('Wood 24');
  await expect(page.getByTestId('stock-wood')).toHaveCount(0);
  await shot(page, 'pack-0');
  await page.getByRole('button', { name: 'Pack', exact: true }).click();
  await drag(page, thing(page, 'wood'), thing(page, 'stone'));
  const axe = page.locator('.could', { hasText: 'Stone axe' });
  await expect(page.locator('.could')).toHaveCount(3);
  await expect(axe.getByRole('button', { name: 'Make it' })).toBeVisible();
  await shot(page, 'pack-1');
  await axe.getByRole('button', { name: 'Make it' }).click();
  await expect.poll(async () => (await world(page)).pack).toEqual(['stone-axe']);
  expect((await world(page)).bag).toEqual({ wood: 20, stone: 6, food: 4 });
  // No sideways scroll on a phone, and every target is a thumb wide.
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(390);
  for (const b of await page.locator('.blanket button').all())
    expect((await b.boundingBox())!.height).toBeGreaterThanOrEqual(44);
});

test('the furnace melts ore while the heat is held in the gold', async ({ page }) => {
  await open(page, {
    me: { x: ax, y: ay, facing: 0 },
    buildings: [{ type: 'furnace', x: ax + 1, y: ay }],
    bag: { ore: 4, wood: 3 },
  });
  await page.getByRole('button', { name: 'Work the furnace' }).click();
  const heat = async () => Number(await page.getByTestId('furnace').getAttribute('data-heat'));
  const pump = page.getByRole('button', { name: 'Pump' });
  const metal = async () => (await world(page)).bag.metal ?? 0;
  for (let i = 0; i < 200 && !(await metal()); i++) {
    if ((await heat()) < SMELT.gold[0] + 0.06) await pump.dispatchEvent('pointerdown');
    else await page.waitForTimeout(40);
    if (i === 25) await shot(page, 'furnace');
  }
  expect(await metal()).toBe(SMELT.makes.metal);
});

test('at camp, things are dragged from the bag to the pile and back', async ({ page }) => {
  await open(page, {
    bag: { wood: 24, stone: 9 },
    pack: ['frame'],
    resources: { ...base.resources, wood: 40, stone: 12 },
  });
  await expect(page.getByRole('button', { name: 'Put it all down' })).toBeVisible();
  await page.getByRole('button', { name: 'Pack', exact: true }).click();
  await shot(page, 'pack-2');
  await drag(page, thing(page, 'stone'), page.locator('[data-zone="camp"]'));
  await expect.poll(async () => (await world(page)).bag).toEqual({ wood: 24 });
  expect((await world(page)).resources.stone).toBe(21);
  await drag(page, thing(page, 'food', 'camp'), page.locator('[data-zone="bag"]').first());
  await expect.poll(async () => (await world(page)).bag).toEqual({ wood: 24, food: 10 });
  // The same by taps alone.
  await thing(page, 'wood').click();
  await page.getByRole('button', { name: 'Put the wood down' }).click();
  await expect.poll(async () => (await world(page)).bag).toEqual({ food: 10 });
  await page.getByRole('button', { name: 'Close' }).click();
  await page.getByRole('button', { name: 'Put it all down' }).click();
  await expect.poll(async () => (await world(page)).bag).toEqual({});
});
