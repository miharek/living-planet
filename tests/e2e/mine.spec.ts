import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import { placeName } from '../../src/sim/names';
import { newWorld, type Placed, type State } from '../../src/sim/state';
import { AROUND, natural } from '../../src/sim/world';
import { seamBeside } from '../sim/helpers';
import { pack } from './helpers';

type Hooks = { peek: () => State };
const world = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
const calls = async (page: Page) =>
  (await page.locator('#scene canvas').getAttribute('data-calls'))!.split(' ').map(Number);

const { seed, cave, seam, from } = seamBeside();
const base: State = {
  ...newWorld(seed),
  resources: { ...newWorld(seed).resources, wood: 140, stone: 60, metal: 20 },
  pack: ['pickaxe'],
};
const { mouth } = cave;
/** A cell beside the mouth on walkable ground, for a storehouse and for standing on. */
const side = AROUND.map(([dx, dy]) => ({ x: mouth.x + dx, y: mouth.y + dy })).find((c) =>
  ['grass', 'sand', 'forest'].includes(natural(base, c.x, c.y)),
)!;
const mine: Placed = { type: 'mine', x: seam[0], y: seam[1], depth: 1 };

async function open(page: Page, s: State, savedAt = Date.now()) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(s, savedAt),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.locator('#scene canvas')).toHaveAttribute('data-calls', /\d/);
}

test('below by a seam, a mine is set down from the book, and its sheet says what it waits for', async ({
  page,
}) => {
  const facing = Math.atan2(seam[0] - from[0], seam[1] - from[1]);
  await open(page, {
    ...base,
    me: { x: from[0], y: from[1], facing, depth: 1 },
    // What it is made of is carried down (run 5).
    bag: { wood: 40, stone: 10, metal: 10 },
  });
  await pack(page, 'Make');
  await page.getByRole('button', { name: 'Set down a mine' }).click();
  expect((await world(page)).buildings.at(-1)).toEqual(mine);
  await page.getByRole('dialog').locator('button.primary').last().click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const go = page.locator('button.do');
  await expect(go).toHaveText('Look closer');
  await go.click();
  const sheet = page.locator('[data-tile]');
  await expect(sheet).toContainText('Mine');
  await expect(sheet).toContainText(
    'The mouth is too far from your stores: set a store or a belt near it.',
  );
  const [n, triangles] = await calls(page);
  console.log(`a mine in the cave: ${n} draw calls, ${triangles} triangles`);
  expect(n).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThanOrEqual(600_000);
});

test('a mine with a store by its mouth sends ore up while away, under a headframe', async ({
  page,
  context,
}) => {
  const up: State = {
    ...base,
    reveals: [...base.reveals, [mouth.x, mouth.y, 8]],
    buildings: [...base.buildings, mine, { type: 'storehouse', ...side }],
    me: { ...side, facing: 0 },
  };
  await open(page, up);
  const [n, triangles] = await calls(page);
  console.log(`a headframe over the mouth: ${n} draw calls, ${triangles} triangles`);
  expect(n).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThanOrEqual(600_000);
  // The headframe rides in the sights' mesh: no draw call of its own.
  const bare = await context.newPage();
  await open(bare, { ...up, buildings: up.buildings.filter((b) => b.type !== 'mine') });
  expect((await calls(bare))[0]).toBe(n);
  // Two hours away, the report names the cave.
  const away = await context.newPage();
  await open(away, up, Date.now() - 2 * 60 * 60 * 1000);
  const name = placeName(base, 'cave', mouth.x, mouth.y).replace(/^The /, 'the ');
  await expect(away.getByRole('dialog')).toContainText(
    new RegExp(`The mine in ${name} sent up \\d+ (ore|tin)\\.`),
  );
});
