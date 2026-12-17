import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import { findAt } from '../../src/sim/finds';
import { whereIs } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { disc, shallowAt } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, a: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);

/** Seed 1 in its boat a few cells off the wreck that holds the keel, with open water between. */
function offTheKeel(): { s: State; wreck: { x: number; y: number } } {
  const base = newWorld(1);
  const wreck = whereIs(base, { part: 'keel' })!;
  const [x, y] = disc(wreck.x, wreck.y, 4).find(([x, y]) => {
    const d = Math.hypot(x - wreck.x, y - wreck.y);
    // Out of reach of it and of any other find, so the one button offers nothing yet.
    if (d < 3 || disc(x, y, 2).some(([fx, fy]) => findAt(base, fx, fy))) return false;
    // Every cell on the way in is shallow, so the boat rows straight to it.
    return Array.from({ length: 10 }, (_, i) => i / 10).every((t) =>
      shallowAt(base, Math.round(x + (wreck.x - x) * t), Math.round(y + (wreck.y - y) * t)),
    );
  })!;
  const s: State = {
    ...base,
    reveals: [...base.reveals, [wreck.x, wreck.y, 8]],
    me: { x, y, facing: 0 },
    pack: ['boat'],
    vehicles: { boat: { x, y } },
    riding: 'boat',
  };
  return { s, wreck };
}

test('the explorer rows to a wreck, looks closer and finds a ship part', async ({ page }) => {
  const { s, wreck } = offTheKeel();
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?hour=12&still');
  await page.waitForSelector('#scene canvas[data-frames]');
  // Too far out to reach yet: the one button does not offer it.
  await expect(page.locator('button.do')).not.toHaveText('Look closer');
  for (let i = 0; i < 20; i++) {
    const { me } = await world(page);
    const [dx, dy] = [wreck.x - me.x, wreck.y - me.y];
    if (Math.hypot(dx, dy) < 1.2) break;
    await act(page, { type: 'walk', dx, dy, seconds: 0.2 });
  }
  expect((await world(page)).riding).toBe('boat');
  await page.locator('button.do').click();
  const sheet = page.locator('[data-tile]');
  await expect(sheet).toHaveAttribute('data-tile', `${wreck.x},${wreck.y}`);
  await expect(sheet.getByRole('heading')).toHaveText(/^The \w+ (Wreck|Hulk|Reef|Shoal)$/);
  await sheet.getByRole('button', { name: 'Look closer' }).click();
  await expect.poll(async () => (await world(page)).pack).toContain('keel');
  await expect(page.locator('.toast')).toContainText("held a ship's keel");
});
