import { expect, test, type Page } from '@playwright/test';
import { CAVES } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { cavesNear, type Cave } from '../../src/sim/caves';
import { whereIs } from '../../src/sim/recipes';
import { newWorld, type State } from '../../src/sim/state';
import { key } from '../../src/sim/world';
import { wayIn } from '../sim/helpers';
import { pack } from './helpers';

type Hooks = { peek: () => State; act: (a: object) => void };
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const act = (page: Page, a: object) => page.evaluate((a) => (window as unknown as Hooks).act(a), a);
const calls = async (page: Page) =>
  (await page.locator('#scene canvas').getAttribute('data-calls'))!.split(' ').map(Number);

const base = newWorld(1);
const at = whereIs(base, { part: 'wire-gauze' })!;
const cave: Cave = cavesNear(base, 1, at.x, at.y, CAVES.workingWithin).find(
  (c) => c.working?.x === at.x && c.working.y === at.y,
)!;
const way = wayIn(base, cave);
/** The open cell beside the first rock on the way in. */
const start = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
]
  .map(([dx, dy]) => ({ x: way[0]![0] + dx!, y: way[0]![1] + dy! }))
  .find((c) => cave.open.has(key(c.x, c.y)))!;

async function below(page: Page, me: State['me']) {
  const s: State = { ...base, pack: ['pickaxe'], me };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-below="true"]');
}

test('the explorer digs through rock to an old working and finds wire gauze in it', async ({
  page,
}) => {
  const [fx, fy] = way[0]!;
  // Facing the rock: the button names it.
  await below(page, { ...start, facing: Math.atan2(fx - start.x, fy - start.y), depth: 1 });
  const go = page.locator('button.do');
  await expect(go).toHaveText('Dig here');
  await go.click();
  // It opens a short while after the press.
  await expect(go).toHaveText('Digging');
  await expect.poll(async () => (await world(page)).dug).toEqual([`1:${fx},${fy}`]);
  const [n, triangles] = await calls(page);
  console.log(`digging in the cave: ${n} draw calls, ${triangles} triangles`);
  expect(n).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThanOrEqual(600_000);
  // The rest of the way, each cell from the last.
  let from = { x: fx, y: fy };
  for (const [x, y] of way.slice(1)) {
    // Onto the last dug cell, by walking into it.
    for (let i = 0; i < 8; i++) {
      const { me } = await world(page);
      await act(page, { type: 'walk', dx: from.x - me.x, dy: from.y - me.y, seconds: 0.1 });
    }
    await act(page, { type: 'dig', x, y });
    from = { x, y };
  }
  expect((await world(page)).dug).toHaveLength(way.length);
});

test('an old working dug through is looked into, and gives its part with its sentence', async ({
  page,
}) => {
  // The way dug already, standing on its last cell.
  const [lx, ly] = way.at(-1)!;
  const dug = way.map(([x, y]) => `1:${x},${y}`);
  const s: State = { ...base, pack: ['pickaxe'], dug, me: { x: lx, y: ly, facing: 0, depth: 1 } };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-below="true"]');
  const go = page.locator('button.do');
  await expect(go).toHaveText('Look closer');
  await go.click();
  await expect(page.locator('.toast')).toContainText('The old working held wire gauze: a cylinder');
  const after = await world(page);
  expect(after.pack).toContain('wire-gauze');
  expect(after.recipes).toContain('safety-lamp');
  // The book says where the other part lies.
  await pack(page, 'Make');
  await expect(page.getByRole('dialog')).toContainText('in an old working, under a hill');
});

test("a cave's sight is named and told of when the explorer comes near", async ({ page }) => {
  const sight = cave.sight!;
  await below(page, { x: sight.x, y: sight.y, facing: 0, depth: 1 });
  await act(page, { type: 'walk', dx: 0.1, dy: 0, seconds: 0.05 });
  await expect(page.locator('.toast')).toContainText(
    /You found the [A-Z]\w+ \w+, deep in the cave/,
  );
  expect((await world(page)).journal.filter((e) => e.depth === 1)).toHaveLength(1);
});
