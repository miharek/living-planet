import { expect, test, type Page } from '@playwright/test';
import { CAVES } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { caveOf, cavesNear, FIREDAMP, type Cave } from '../../src/sim/caves';
import { craftSpot, whereIs } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { pack } from './helpers';

type Hooks = { peek: () => State; act: (a: object) => void };
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, a: object) => page.evaluate((a) => (window as unknown as Hooks).act(a), a);
const calls = async (page: Page) =>
  (await page.locator('#scene canvas').getAttribute('data-calls'))!.split(' ').map(Number);

const s0 = newWorld(1);
const at = whereIs(s0, { part: 'wire-gauze' })!;
const cave: Cave = cavesNear(s0, 1, at.x, at.y, CAVES.workingWithin).find(
  (c) => c.working?.x === at.x && c.working.y === at.y,
)!;
const down = cave.down!;
const hall = caveOf(s0, 2, cave.mouth).sight!;
/** Both lamp parts carried, its recipe known, stores for it, and a workbench by home. */
const base: State = {
  ...s0,
  resources: { ...s0.resources, wood: 40, metal: 20 },
  pack: ['pickaxe', 'wire-gauze', 'oil-font'],
  recipes: ['safety-lamp'],
  buildings: [...s0.buildings, { type: 'workbench', ...craftSpot(s0, 'workbench')! }],
};

async function open(page: Page, s: State) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.locator('#scene canvas')).toHaveAttribute('data-calls', /\d/);
}

test('the firedamp turns the explorer back, and the sheet says what the way needs', async ({
  page,
}) => {
  await open(page, { ...base, me: { ...down, facing: 0, depth: 1 } });
  const go = page.locator('button.do');
  await expect(go).toHaveText('Go down');
  await go.click();
  await expect(page.locator('.toast')).toContainText(FIREDAMP.said);
  const sheet = page.locator('[data-tile]');
  await expect(sheet).toContainText('A way down');
  await expect(sheet).toContainText('Wire gauze: you carry it');
  expect((await world(page)).me.depth).toBe(1);
  // Tried again, it says so again.
  await sheet.getByRole('button', { name: /close/i }).click();
  await go.click();
  await expect(page.locator('.toast').first()).toContainText(FIREDAMP.said);
  expect((await world(page)).journal.filter((e) => e.depth === 1)).toHaveLength(1);
});

test('with both parts, the lamp is made, the way opens, and the Crystal Hall lies below', async ({
  page,
  context,
}) => {
  await open(page, { ...base, me: { x: 0, y: 0, facing: 0 } });
  await pack(page, 'Make');
  const book = page.getByRole('dialog');
  await book.getByText('How it works').last().click();
  await expect(book).toContainText("Humphry Davy's lamp of 1815");
  await book.getByRole('button', { name: 'Make a safety lamp' }).click();
  const made = await world(page);
  expect(made.pack).toContain('safety-lamp');
  // Below at the way down, with the lamp.
  const deep = await context.newPage();
  await open(deep, { ...made, me: { ...down, facing: 0, depth: 1 } });
  const go = deep.locator('button.do');
  await expect(go).toHaveText('Go down');
  await go.click();
  await expect.poll(async () => (await world(deep)).me.depth).toBe(2);
  await expect(deep.locator('.title-card')).toContainText('depth 2');
  await expect(go).toHaveText('Go up');
  // At the hall, it is named and told of.
  const lit = await world(deep);
  const there = await context.newPage();
  await open(there, { ...lit, me: { ...hall, facing: 0, depth: 2 } });
  await act(there, { type: 'walk', dx: 0.1, dy: 0, seconds: 0.05 });
  await expect(there.locator('.toast')).toContainText('You found the Crystal Hall');
  const [n, triangles] = await calls(there);
  console.log(`the Crystal Hall at depth 2: ${n} draw calls, ${triangles} triangles`);
  expect(n).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThanOrEqual(600_000);
});
