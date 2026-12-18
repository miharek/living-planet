import { expect, test, type Page } from '@playwright/test';
import { NEIGHBOUR } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { townName } from '../../src/sim/neighbour';
import { newWorld, type State } from '../../src/sim/state';
import { townAt } from '../../src/sim/town';
import { disc, natural } from '../../src/sim/world';

// The end-of-run review: the big button is the real next step, and a compass reads the way.

async function open(page: Page, s: State, hour = 12) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto(`/?hour=${hour}&still`);
  await page.waitForSelector('#scene canvas[data-frames]');
}

test('beside a made bike with full stores, the big button says ride, not storage full', async ({
  page,
}) => {
  const base = newWorld(1);
  await open(page, {
    ...base,
    resources: { ...base.resources, wood: 999, food: 999 },
    pack: ['bike'],
    vehicles: { bike: { x: 0.5, y: 0 } },
  });
  await expect(page.locator('button.do')).toHaveText('Ride the bike');
  await page.locator('button.do').click();
  await expect
    .poll(() => page.evaluate(() => (window as unknown as { peek: () => State }).peek().riding))
    .toBe('bike');
  // Riding, the bike does not chop, and a full store is not the big button either.
  await expect(page.getByRole('button', { name: 'Get off' })).toBeVisible();
  await expect(
    page.getByRole('button', { name: /^(Chop|Break|Pick)|storage is full$/ }),
  ).toHaveCount(0);
});

test('in a neighbouring town the big button visits it', async ({ page }) => {
  const base = newWorld(1);
  const town = townAt(base);
  const [sx, sy] = disc(town.x, town.y, NEIGHBOUR.near - 1).find(([x, y]) => {
    const d = Math.hypot(x - town.x, y - town.y);
    return d >= NEIGHBOUR.radius && natural(base, x, y) === 'grass';
  })!;
  await open(page, {
    ...base,
    reveals: [...base.reveals, [town.x, town.y, 10]],
    me: { x: sx, y: sy, facing: 0 },
    reached: [0],
    neighbour: { ...base.neighbour, met: 0 },
  });
  const name = townName(base, 0);
  await expect(page.locator('button.do')).toHaveText(`Visit ${name}`);
  await page.locator('button.do').click();
  await expect(page.getByTestId('town')).toBeVisible();
});

test('the title card carries a compass that turns with the view', async ({ page }) => {
  await open(page, newWorld(1));
  await expect(page.getByTestId('compass')).toBeVisible();
  const north = () =>
    page.evaluate(() => document.documentElement.style.getPropertyValue('--north'));
  // The first view looks from the south-east, so north is up and to the right.
  await expect.poll(north).toBe(`${(Math.PI / 4).toFixed(3)}rad`);
  const box = (await page.locator('#scene canvas').boundingBox())!;
  await page.mouse.move(box.width / 2, box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.width / 2 + 200, box.height / 2, { steps: 5 });
  await page.mouse.up();
  await expect.poll(north).not.toBe(`${(Math.PI / 4).toFixed(3)}rad`);
});
