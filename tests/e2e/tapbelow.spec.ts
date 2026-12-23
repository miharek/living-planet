import { expect, test, type Page } from '@playwright/test';
import { LEVELS } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { caveMouthAt, openAt } from '../../src/sim/caves';
import { newWorld, type State } from '../../src/sim/state';
import { disc, natural } from '../../src/sim/world';
import { building } from './helpers';

type Hooks = {
  screenOf: (x: number, y: number) => { x: number; y: number };
  zoom: (f: number) => void;
};
const base = newWorld(1);
const SIDES = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** The nearest mouth in the level 2 band with walkable ground beside it, and that side. */
function mouthAndSide() {
  const { from, to } = LEVELS[2];
  for (let r = from; r <= to; r++)
    for (let y = -r; y <= r; y++)
      for (let x = -r; x <= r; x++) {
        if (Math.max(Math.abs(x), Math.abs(y)) !== r || !caveMouthAt(base, x, y)) continue;
        for (const [dx, dy] of SIDES)
          if (['grass', 'sand', 'forest'].includes(natural(base, x + dx, y + dy)))
            return { x, y, side: { x: x + dx, y: y + dy } };
      }
  throw new Error('No mouth in the band');
}

const tapCell = async (page: Page, x: number, y: number) => {
  const p = await page.evaluate(([x, y]) => (window as unknown as Hooks).screenOf(x!, y!), [x, y]);
  await page.mouse.click(p.x, p.y);
};

test('a cave mouth offers Go in, never clearing, and cells below name themselves', async ({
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

  // The mouth's sheet: its name, Go in, and no Clear to grass.
  await tapCell(page, x, y);
  const sheet = page.locator(`[data-tile="${x},${y}"]`);
  await expect(sheet).toBeVisible();
  await expect(sheet.getByRole('button', { name: /^Clear to grass/ })).toHaveCount(0);
  await sheet.getByRole('button', { name: 'Go in' }).click();
  await expect(page.locator('#scene canvas')).toHaveAttribute('data-below', 'true');

  // Below, a rock cell beside the floor names itself and offers to dig.
  // Pinched out a little, so the cells round the mouth are all on screen.
  await page.evaluate(() => (window as unknown as Hooks).zoom(0.6));
  const rocks = disc(x, y, 3).filter(([cx, cy]) => !openAt(base, 1, cx, cy));
  let [rx, ry] = rocks[0]!;
  for (const [cx, cy] of rocks) {
    const p = await page.evaluate(
      ([cx, cy]) => (window as unknown as Hooks).screenOf(cx!, cy!),
      [cx, cy],
    );
    if (p.x > 200 && p.x < 1000 && p.y > 200 && p.y < 520) [rx, ry] = [cx, cy];
  }
  await page.keyboard.press('Escape');
  await tapCell(page, rx, ry);
  const rock = page.locator(`[data-tile="${rx},${ry}"]`);
  await expect(rock.locator('h2')).toHaveText(/Rock|seam/);
  await expect(rock.locator('.status')).not.toBeEmpty();

  // The mouth below is the way out.
  await page.keyboard.press('Escape');
  await tapCell(page, x, y);
  await expect(page.locator(`[data-tile="${x},${y}"] h2`)).toHaveText('The way out');
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, hasTouch: true });

  test('a quick tap on the thumb stick side still opens what is there', async ({ page }) => {
    await page.addInitScript(
      (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
      toSave(base, Date.now()),
    );
    await page.goto('/?still');
    await page.waitForSelector('#scene canvas[data-frames]');
    // Looking at the land, as a tap on bare ground walks there since run 5.
    await building(page);
    // Left of the middle, where a touch starts the thumb stick, and clear of the bar and card.
    await page.touchscreen.tap(80, 480);
    await expect(page.locator('[data-tile]')).toBeVisible();
  });
});
