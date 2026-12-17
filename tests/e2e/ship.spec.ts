import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import { homeLand, landmassOf, nearestUnseen, openSea } from '../../src/sim/sea';
import { newWorld, type State } from '../../src/sim/state';
import { AROUND, natural } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, a: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);

/** Seed 5 in the morning, the explorer on their ship on the open sea by home's coast. */
function aboard(): State {
  const s = newWorld(5);
  const home = homeLand(s);
  for (let r = 1; ; r++)
    for (let i = -r; i <= r; i++)
      for (const [x, y] of [
        [i, -r],
        [i, r],
        [-r, i],
        [r, i],
      ] as const)
        if (
          natural(s, x, y) === 'water' &&
          AROUND.some(([dx, dy]) => natural(s, x + dx, y + dy) !== 'water') &&
          landmassOf(s, x, y) === home &&
          openSea(s, x, y)
        )
          return {
            ...s,
            reveals: [...s.reveals, [x, y, 6]],
            me: { x, y, facing: 0 },
            pack: ['ship'],
            vehicles: { ship: { x, y } },
            riding: 'ship',
          };
}

test('the explorer sails the way the sign points and makes a landfall', async ({ page }) => {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(aboard(), Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  // Out on the water, the title card says where land lies, and by what sign.
  const sign = page.getByTestId('title-sign');
  await expect(sign).toHaveText(/^Land lies to the [a-z-]+\. Clouds stand still over the sea/);
  for (let i = 0; i < 80; i++) {
    const s = await world(page);
    if (s.landfalls.length) break;
    const way = nearestUnseen(s)!;
    await act(page, { type: 'walk', dx: way.dx, dy: way.dy, seconds: 1 });
  }
  const landed = await world(page);
  expect(landed.landfalls).toHaveLength(1);
  expect(landed.riding).toBeNull();
  await expect(sign).toHaveCount(0);
  await expect(page.locator('.toast')).toContainText(/Landfall: The \w+ \w+\./);
  // The journal keeps it, with the day.
  await page.locator('.title-card').click();
  await page.getByRole('button', { name: 'Journal' }).click();
  await expect(page.locator('.journal')).toContainText('Landfall on day 1.');
});
