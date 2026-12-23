import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import type { State } from '../../src/sim/state';
import { companion, residents } from '../../src/sim/wishes';
import { apply } from '../../src/sim/actions';
import { grow } from '../sim/player';
import { pack } from './helpers';

type Hooks = {
  act: (a: object) => void;
  peek: () => State;
  screenOf: (x: number, y: number) => { x: number; y: number };
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());

test('someone is asked along from their home, and their wish comes true on the way', async ({
  page,
}) => {
  const { state } = grow(1, ['hut', 'hut', 'woodcutter']);
  // Whoever has a wish with a place to walk to.
  const r = residents(state).find((o) => ['old', 'far', 'folk'].includes(o.wish))!;
  const me = { x: r.x, y: r.y + 1, facing: 0 };
  await page.addInitScript(
    (save) => {
      if (!localStorage.getItem('living-planet.save'))
        localStorage.setItem('living-planet.save', JSON.stringify(save));
    },
    toSave({ ...state, me }, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.waitForTimeout(500);
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [r.x, r.y],
  );
  await page.mouse.click(at.x, at.y);
  const home = page.getByTestId('residents');
  await expect(home).toContainText('Wishes to');
  await home.getByRole('button', { name: `Ask ${r.name} along` }).click();
  await expect(home.getByRole('button', { name: `Send ${r.name} home` })).toBeVisible();
  await page.locator('[data-tile]').getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('title-companion')).toContainText(`${r.name} wishes to`);

  // Their button opens their card.
  await pack(page, 'Carry');
  await page.getByRole('button', { name: `With ${r.name}` }).click();
  await expect(page.locator('[data-person]')).toContainText('Walking with you.');
  await page.locator('[data-person]').getByRole('button', { name: 'Close' }).click();

  // The same walk by the rules: set down by the place, one step makes the wish come true.
  const s = await world(page);
  const near = { ...s, me: { ...s.companion!.goal!, facing: 0 } };
  const there = apply(near, { type: 'walk', dx: 0.01, dy: 0, seconds: 0.1 });
  expect(there.ok && companion(there.state)!.called).toBe(true);
});
