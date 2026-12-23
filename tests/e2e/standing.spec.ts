import { expect, test, type Page } from '@playwright/test';
import { WALK } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { groundName, groundOf, townName } from '../../src/sim/neighbour';
import { newWorld, type State } from '../../src/sim/state';
import { clock } from '../../src/sim/time';
import { natural } from '../../src/sim/world';

type Hooks = {
  act: (a: object) => void;
  peek: () => State;
  screenOf: (x: number, y: number) => { x: number; y: number };
  zoom: (f: number) => void;
};
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, a: object) => page.evaluate((a) => (window as unknown as Hooks).act(a), a);

const base = newWorld(1);
const g = groundOf(base, 0);
// Seed 1: forest runs south of the town, out past its ground.
const [tx, ty] = [g.x, g.y + 6];
const start = { x: g.x, y: g.y + 12 };

test('felling trees in a town’s own ground is said, and kept in its standing', async ({ page }) => {
  expect(natural(base, tx, ty)).toBe('forest');
  const s: State = {
    ...base,
    reveals: [...base.reveals, [g.x, g.y, 14]],
    me: { ...start, facing: 0 },
    neighbour: { ...base.neighbour, met: 0 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  // The trees round a saved explorer far from home draw as the game opens (end-of-run fix).
  const triangles = async () =>
    Number((await page.locator('#scene canvas').getAttribute('data-calls'))!.split(' ')[1]);
  await page.waitForTimeout(300);
  const opened = await triangles();

  // Walk north into the ground.
  for (let i = 0; i < 20 && (await world(page)).me.y > ty + 1.5; i++)
    await act(page, { type: 'walk', dx: 0, dy: -1, seconds: WALK.longest });
  expect((await world(page)).me.y).toBeLessThanOrEqual(ty + 1.5);

  // Tapped, whose wood it is is said before anything is done.
  await page.evaluate(() => (window as unknown as Hooks).zoom(0.6));
  await page.waitForTimeout(300);
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [tx, ty],
  );
  await page.mouse.click(at.x, at.y);
  // A tap says it, opens nothing and fells nothing (run 5): that takes the button.
  const name = groundName(base, 0);
  await expect(page.getByRole('status')).toContainText(
    `This is ${name}. They will not like it felled.`,
  );
  await expect(page.locator('[data-tile]')).toHaveCount(0);
  expect((await world(page)).cut).toEqual({});

  await act(page, { type: 'gather', x: tx, y: ty });
  const wood = name.replace(/ of .*/, '');
  const cause = `You felled trees in ${wood}.`;
  await expect(page.getByRole('status')).toContainText(cause);
  await expect(page.getByRole('status')).toContainText(
    `${townName(base, 0)} will hear of it. They are still friendly with you.`,
  );
  // A felled tree redraws the land round where the explorer stands: about the same trees.
  await page.waitForTimeout(300);
  expect(opened).toBeGreaterThan((await triangles()) * 0.6);

  await page.locator('.title-card').click();
  const standing = page.getByTestId('standing');
  await expect(standing).toContainText(`${townName(base, 0)}: friendly`);
  await expect(standing).toContainText(`Day ${clock(await world(page)).day}: ${cause}`);
});
