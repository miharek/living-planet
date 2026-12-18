import { expect, test, type Page } from '@playwright/test';
import { LEVELS } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { caveMouthAt } from '../../src/sim/caves';
import { newWorld, type State } from '../../src/sim/state';
import { natural } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const calls = async (page: Page) =>
  (await page.locator('#scene canvas').getAttribute('data-calls'))!.split(' ').map(Number) as [
    number,
    number,
  ];

const base = newWorld(1);

/** The nearest mouth in the level 2 band with grass, sand or forest on one side, and that side. */
function mouthAndSide() {
  const { from, to } = LEVELS[2];
  for (let r = from; r <= to; r++)
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== r || !caveMouthAt(base, x, y)) continue;
        for (const [dx, dy] of [
          [1, 0],
          [-1, 0],
          [0, 1],
          [0, -1],
        ] as const)
          if (['grass', 'sand', 'forest'].includes(natural(base, x + dx, y + dy)))
            return { x, y, side: { x: x + dx, y: y + dy } };
      }
  throw new Error('No mouth in the band');
}

test('the explorer goes in at a cave mouth, stands in the cave, and comes out', async ({
  page,
}) => {
  const { x, y, side } = mouthAndSide();
  const start: State = {
    ...base,
    reveals: [...base.reveals, [x, y, 8]],
    me: { ...side, facing: 0 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(start, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const canvas = page.locator('#scene canvas');
  await expect(canvas).toHaveAttribute('data-calls', /\d/);
  const [surfaceCalls, surfaceTriangles] = await calls(page);
  console.log(`beside a mouth: ${surfaceCalls} draw calls, ${surfaceTriangles} triangles`);

  // In: the cave is drawn instead of the surface, and the card says where.
  const go = page.locator('button.do');
  await expect(go).toHaveText('Go in');
  await go.click();
  await expect(canvas).toHaveAttribute('data-below', 'true');
  expect((await world(page)).me).toMatchObject({ x, y, depth: 1 });
  await expect(page.getByTestId('title-cave')).toContainText('below the hill, depth 1');
  await page.waitForTimeout(100);
  const [caveCalls, caveTriangles] = await calls(page);
  console.log(`in the cave: ${caveCalls} draw calls, ${caveTriangles} triangles`);
  expect(caveCalls).toBeLessThan(surfaceCalls / 2);
  expect(caveTriangles).toBeLessThanOrEqual(600_000);
  // Nothing up on the surface is offered below.
  await expect(go).toHaveText('Go out');
  await expect(page.locator('.side .near, .side .ride')).toHaveCount(0);

  // Out again, onto the mouth's cell.
  await go.click();
  await expect(canvas).toHaveAttribute('data-below', 'false');
  const after = await world(page);
  expect(after.me.depth ?? 0).toBe(0);
  expect([after.me.x, after.me.y]).toEqual([x, y]);
  await expect(page.getByTestId('title-cave')).toHaveCount(0);
});
