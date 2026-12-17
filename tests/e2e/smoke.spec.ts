import { expect, test, type Page } from '@playwright/test';
import type { Action } from '../../src/sim/actions';
import { findHere, placeAt } from '../../src/sim/finds';
import { placeName } from '../../src/sim/names';
import { INSIGHTS } from '../../src/sim/insights';
import { AROUND, disc, key, revealed, revealedTiles, terrain } from '../../src/sim/world';
import { apply } from '../../src/sim/actions';
import { canBuild, idle } from '../../src/sim/buildings';
import { helpers } from '../../src/sim/economy';
import { noResources, newWorld, type State } from '../../src/sim/state';
import { START_RESOURCES } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { LIFE, people, pose } from '../../src/render/life';
import { DAY_SECONDS, START_HOUR } from '../../src/balance';
import { bigWorld } from '../sim/big';
import { grow } from '../sim/player';
import { centre, open, sheet } from './helpers';

function must(state: State, action: Action): State {
  const result = apply(state, action);
  if (!result.ok) throw new Error(result.reason);
  return result.state;
}

function watchErrors(page: Page): string[] {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => {
    if (m.type() === 'error') errors.push(m.text());
  });
  return errors;
}

/**
 * Screenshots the canvas over a solid magenta backdrop (the canvas itself is transparent over the
 * sky) and returns the image and the share of pixels the scene drew.
 */
async function drawn(page: Page): Promise<{ png: Buffer; share: number }> {
  await page.evaluate(() => (document.getElementById('scene')!.style.background = '#ff00ff'));
  const png = await page.locator('#scene canvas').screenshot();
  const share = await page.evaluate(async (b64) => {
    const img = new Image();
    img.src = `data:image/png;base64,${b64}`;
    await img.decode();
    const c = document.createElement('canvas');
    c.width = img.width;
    c.height = img.height;
    const ctx = c.getContext('2d')!;
    ctx.drawImage(img, 0, 0);
    const d = ctx.getImageData(0, 0, c.width, c.height).data;
    let hit = 0;
    let all = 0;
    for (let i = 0; i < d.length; i += 4 * 7, all++) {
      if (d[i]! < 230 || d[i + 1]! > 25 || d[i + 2]! < 230) hit++;
    }
    return hit / all;
  }, png.toString('base64'));
  return { png, share };
}

test('the slab loads, is drawn, and night looks different from midday', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, 12);
  const midday = await drawn(page);
  expect(midday.share).toBeGreaterThan(0.15);

  await open(page, 23);
  const night = await drawn(page);
  expect(night.png.equals(midday.png)).toBe(false);
  await expect(page.getByText('night')).toBeVisible();
  expect(errors).toEqual([]);
});

test('tapping the centre opens the tile sheet, and a hut adds two helpers', async ({ page }) => {
  const errors = watchErrors(page);
  await open(page, 8, false);
  const lateRequests: string[] = [];
  page.on('request', (r) => lateRequests.push(r.url()));

  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  await expect(sheet(page)).toHaveAttribute('data-tile', '0,0');
  await expect(sheet(page).getByRole('heading')).toHaveText('Grass');

  await sheet(page).getByRole('button', { name: /^Hut/ }).click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Hut');
  await expect(sheet(page)).toContainText('A small home where two helpers live.');

  // The ledger counts what the world shows.
  await page.locator('.title-card').click();
  const panel = page.getByRole('dialog', { name: 'Mossford' });
  await panel.getByRole('button', { name: 'Ledger' }).click();
  await expect(panel.getByTestId('helpers')).toHaveText('0/2');
  await expect(panel.locator('.ledger tbody tr').first()).toContainText(
    `Wood${START_RESOURCES.wood - 15}150`,
  );
  await panel.getByRole('button', { name: 'Close' }).click();

  await page.mouse.click(c.x, c.y);
  await sheet(page).getByRole('button', { name: 'Remove' }).click();
  await sheet(page)
    .getByRole('button', { name: /^Remove and get back 7 wood/ })
    .click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Grass');
  expect(await crew(page)).toBe('0/0');

  expect(lateRequests).toEqual([]);
  expect(errors).toEqual([]);
});

test('Escape closes the tile sheet', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  await expect(sheet(page)).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(sheet(page)).toHaveCount(0);
});

test('a double click on Remove does not remove the building', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  await sheet(page).getByRole('button', { name: /^Hut/ }).click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Hut');
  // The first click asks to be sure; the second lands on the question and is not an answer.
  await sheet(page).getByRole('button', { name: 'Remove' }).dblclick();
  await expect(sheet(page).getByRole('button', { name: /^Remove and get back/ })).toBeVisible();
  await page.waitForTimeout(200);
  await expect(sheet(page).getByRole('heading')).toHaveText('Hut');
  expect(await crew(page)).toBe('0/2');
});

test('with a mouse: a right click selects nothing, and land shows a pointer', async ({ page }) => {
  await open(page);
  const c = centre(page);
  const canvas = page.locator('#scene canvas');
  await page.mouse.move(c.x, c.y);
  await expect(canvas).toHaveCSS('cursor', 'pointer');
  await page.mouse.move(4, page.viewportSize()!.height - 4);
  await expect(canvas).not.toHaveCSS('cursor', 'pointer');
  await page.mouse.click(c.x, c.y, { button: 'right' });
  await page.waitForTimeout(200);
  await expect(sheet(page)).toHaveCount(0);
});

test('with a keyboard: Enter closes the intro, arrows look around', async ({ page }) => {
  await page.goto('/?seed=1&hour=12');
  await expect(page.getByRole('dialog')).toBeVisible();
  await page.keyboard.press('Enter');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const at = () => page.evaluate(() => (window as unknown as Hooks).screenOf(1, 0));
  // Zoomed in first: the small start island leaves little room to pan.
  const far = await at();
  await page.keyboard.press('+');
  await page.keyboard.press('+');
  const before = await at();
  expect(before.x - 640).toBeGreaterThan((far.x - 640) * 1.4);
  await page.keyboard.press('ArrowRight');
  // The view glides over a dozen frames, which software drawing in tests makes slow.
  await expect.poll(async () => (await at()).x, { timeout: 10_000 }).toBeLessThan(before.x - 50);
});

test('with a keyboard alone: Tab to the map, arrows pick a tile, Enter opens it', async ({
  page,
}) => {
  await open(page);
  await page.keyboard.press('Tab');
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toHaveAttribute('data-tile', '0,0');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('Enter');
  await expect(sheet(page)).not.toHaveAttribute('data-tile', '0,0');
  const [x, y] = (await sheet(page).getAttribute('data-tile'))!.split(',').map(Number);
  const at = (t: { x: number; y: number }) =>
    page.evaluate((t) => (window as unknown as Hooks).screenOf(t.x, t.y), t);
  // The tile opened is the one shown to the right of the start tile.
  const start = await at({ x: 0, y: 0 });
  const next = await at({ x: x!, y: y! });
  expect(next.x).toBeGreaterThan(start.x + 20);
  expect(Math.abs(next.y - start.y)).toBeLessThan(12);
  // Building from the sheet by keyboard hands focus back to the map, on the same tile.
  await page.keyboard.press('Escape');
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toHaveAttribute('data-tile', `${x},${y}`);
  // Focused directly: WebKit, like Safari by default, does not Tab to buttons.
  await sheet(page).getByRole('button', { name: /^Hut/ }).focus();
  await page.keyboard.press('Enter');
  await expect(sheet(page).getByRole('heading')).toHaveText('Hut');
  await expect(page.locator('#scene canvas')).toBeFocused();
  await page.keyboard.press('Enter');
  await expect(sheet(page)).toHaveAttribute('data-tile', `${x},${y}`);
});

test('on a wide screen the sheet is a panel at the side showing every building', async ({
  page,
}) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  const { width, height } = page.viewportSize()!;
  expect((await sheet(page).boundingBox())!.x).toBeGreaterThan(width / 2);
  const cards = await sheet(page).locator('.build').all();
  expect(cards.length).toBeGreaterThan(5);
  for (const card of cards) {
    const b = (await card.boundingBox())!;
    expect(b.x + b.width).toBeLessThanOrEqual(width);
    expect(b.y + b.height).toBeLessThanOrEqual(height);
  }
});

test('the clock runs', async ({ page }) => {
  // Three real seconds before midday, so the intro is dismissed while it is still morning.
  await open(page, 10.85, false);
  await expect(page.getByText('morning')).toBeVisible();
  await expect(page.getByText('midday')).toBeVisible({ timeout: 5000 });
});

test('a click selects a tile, a drag pans instead, and the wheel zooms', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  await expect(sheet(page)).toHaveAttribute('data-tile', '0,0');
  await sheet(page).getByRole('button', { name: 'Close' }).click();
  await expect(sheet(page)).toHaveCount(0);

  await page.mouse.move(c.x, c.y);
  await page.mouse.down();
  await page.mouse.move(c.x - 200, c.y, { steps: 8 });
  await page.mouse.up();
  await expect(sheet(page)).toHaveCount(0);
  await page.mouse.click(c.x, c.y);
  await expect(sheet(page)).not.toHaveAttribute('data-tile', '0,0');

  const canvas = page.locator('#scene canvas');
  const before = await canvas.screenshot();
  await page.mouse.wheel(0, -400);
  await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
});

test.describe('on a phone', () => {
  test.use({ viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true });

  test('a tile is at least 44 px tall, the touch target rule', async ({ page }) => {
    await page.goto('/?seed=1&still');
    await page.waitForSelector('#scene canvas[data-frames]');
    const tall = await page.evaluate(() => {
      const { screenOf } = window as unknown as {
        screenOf: (x: number, y: number) => { x: number; y: number };
      };
      // Measured out in the mist, where the ground is level: the slopes of the land would
      // add their rise to the camera's scale, which is what this guards.
      return screenOf(21, 21).y - screenOf(20, 20).y;
    });
    expect(tall).toBeGreaterThanOrEqual(44);
  });

  test('a tap selects the start tile', async ({ page }) => {
    await open(page);
    const c = centre(page);
    await page.touchscreen.tap(c.x, c.y);
    await expect(sheet(page)).toHaveAttribute('data-tile', '0,0');
  });

  test('a pinch zooms and does not select', async ({ page, browserName }) => {
    test.skip(browserName !== 'chromium', 'two-finger touches are sent through Chrome only');
    await open(page);
    const canvas = page.locator('#scene canvas');
    const before = await canvas.screenshot();
    const c = centre(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', spread: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [
                { x: c.x - spread, y: c.y, id: 1 },
                { x: c.x + spread, y: c.y, id: 2 },
              ],
      });
    await touch('touchStart', 40);
    for (const spread of [60, 80, 100, 120]) await touch('touchMove', spread);
    await touch('touchEnd', 0);
    await expect.poll(async () => (await canvas.screenshot()).equals(before)).toBe(false);
    await expect(sheet(page)).toHaveCount(0);
  });

  test('a two-finger twist turns the view and settles on an eighth', async ({
    page,
    browserName,
  }) => {
    test.skip(browserName !== 'chromium', 'two-finger touches are sent through Chrome only');
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
    const at = () =>
      page.evaluate(() =>
        (
          window as unknown as { screenOf: (x: number, y: number) => { x: number; y: number } }
        ).screenOf(2, 0),
      );
    const start = await at();
    const c = centre(page);
    const cdp = await page.context().newCDPSession(page);
    const touch = (type: 'touchStart' | 'touchMove' | 'touchEnd', turn: number) =>
      cdp.send('Input.dispatchTouchEvent', {
        type,
        touchPoints:
          type === 'touchEnd'
            ? []
            : [
                { x: c.x - 80 * Math.cos(turn), y: c.y - 80 * Math.sin(turn), id: 1 },
                { x: c.x + 80 * Math.cos(turn), y: c.y + 80 * Math.sin(turn), id: 2 },
              ],
      });
    // Half a radian clockwise: past half an eighth, so it settles a whole eighth on.
    await touch('touchStart', 0);
    for (const turn of [0.1, 0.2, 0.3, 0.4, 0.5]) await touch('touchMove', turn);
    await touch('touchEnd', 0);
    await expect(sheet(page)).toHaveCount(0);
    const twisted = await at();
    expect(twisted.y).toBeGreaterThan(start.y + 10);
    // Q turns back an eighth, to the start, and E turns on to where the twist settled.
    await page.keyboard.press('q');
    expect((await at()).y).toBeCloseTo(start.y, 0);
    await page.keyboard.press('e');
    expect((await at()).y).toBeCloseTo(twisted.y, 0);
  });
});

type Hooks = {
  act: (a: Action) => void;
  screenOf: (x: number, y: number) => { x: number; y: number };
  peek: () => State;
};

/** The world as the game holds it now. */
const current = (page: Page) => page.evaluate(() => (window as unknown as Hooks).peek());
/** Helpers at work out of all, as the ledger counts them. */
const crew = async (page: Page) => {
  const { used, total } = helpers(await current(page));
  return `${used}/${total}`;
};

test('a click on rock picks that cell, though the rock rises above the ground', async ({
  page,
}) => {
  await open(page);
  const rock = revealedTiles(newWorld(1)).filter((t) => t.terrain === 'rock');
  expect(rock.length).toBeGreaterThan(0);
  for (const r of rock) {
    const at = await page.evaluate(([x, y]) => (window as unknown as Hooks).screenOf(x, y), [
      r.x,
      r.y,
    ] as const);
    await page.mouse.click(at.x, at.y);
    await expect(sheet(page)).toHaveAttribute('data-tile', `${r.x},${r.y}`);
    await page.keyboard.press('Escape');
  }
});

test.describe('turning the view', () => {
  // Turns glide over a dozen frames; with less motion they are instant, so a cell's place on
  // screen can be read straight after.
  test.beforeEach(async ({ page }) => {
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await open(page);
  });
  const at = (page: Page) => page.evaluate(() => (window as unknown as Hooks).screenOf(2, 0));

  test('E and Q turn it an eighth each way, and a click still finds its cell', async ({ page }) => {
    const start = await at(page);
    await page.keyboard.press('e');
    const turned = await at(page);
    // An eighth clockwise: a cell right of the middle swings down the screen.
    expect(turned.y).toBeGreaterThan(start.y + 10);
    await page.mouse.click(turned.x, turned.y);
    await expect(sheet(page)).toHaveAttribute('data-tile', '2,0');
    await page.keyboard.press('Escape');
    await page.keyboard.press('q');
    const back = await at(page);
    expect(back.x).toBeCloseTo(start.x, 0);
    expect(back.y).toBeCloseTo(start.y, 0);
  });
});

test('a scout walks out, and the mist rolls back as they go', async ({ page }) => {
  await open(page, 10, false);
  const at = await page.evaluate(() => (window as unknown as Hooks).screenOf(4, 0));
  await page.mouse.click(at.x, at.y);
  await expect(sheet(page).getByRole('heading')).toHaveText('Unknown land');
  await expect(sheet(page)).toContainText('can walk out and see what lies here');
  await sheet(page).getByRole('button', { name: 'Send a scout 6 supplies' }).click();
  // The sheet closes, the supplies go with the scout, and the new land is well inside the screen.
  await expect(sheet(page)).toHaveCount(0);
  expect((await current(page)).resources.supplies).toBe(6);
  expect((await current(page)).trips).toHaveLength(1);
  // Four cells there at a cell a second.
  await expect
    .poll(async () => revealed(await current(page)).has(key(4, 0)), { timeout: 10_000 })
    .toBe(true);
  const now = await page.evaluate(() => (window as unknown as Hooks).screenOf(4, 0));
  const { width, height } = page.viewportSize()!;
  const side = Math.min(width * 0.3, 220);
  expect(now.x).toBeGreaterThanOrEqual(side - 2);
  expect(now.x).toBeLessThanOrEqual(width - side + 2);
  expect(now.y).toBeGreaterThanOrEqual(height * 0.25 - 2);
  expect(now.y).toBeLessThanOrEqual(height * 0.7 + 2);
  await page.mouse.click(now.x, now.y);
  await expect(sheet(page).getByRole('heading')).not.toHaveText('Unknown land');
});

test('the journal names the places scouts found, and shows the way there', async ({ page }) => {
  const base = newWorld(1);
  const spot = disc(0, 0, 12)
    .filter(([x, y]) => placeAt(base, x, y) && !findHere(base, x, y))
    .concat(disc(0, 0, 12).filter(([x, y]) => placeAt(base, x, y)))[0]!;
  const world: State = {
    ...base,
    reveals: [[0, 0, 12]],
    journal: [{ x: spot[0], y: spot[1], day: 3, by: 'Mira' }],
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const name = placeName(world, placeAt(world, ...spot)!, ...spot);
  await page.locator('.title-card').click();
  await page.getByRole('button', { name: 'Journal' }).click();
  const entry = page.locator('.journal li').first();
  await expect(entry).toContainText(name);
  await expect(entry).toContainText('Found by Mira on day 3.');
  await entry.getByRole('button', { name: 'Show' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(sheet(page)).toHaveAttribute('data-tile', `${spot[0]},${spot[1]}`);
  await expect(sheet(page).getByRole('heading')).toHaveText(name);
});

test('build cards say what a building would make on this tile', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  await expect(sheet(page).getByRole('button', { name: /^Woodcutter/ })).toContainText(
    /\d+(\.\d)? wood a minute here/,
  );
  await expect(sheet(page).getByRole('button', { name: /^Hut/ })).not.toContainText('a minute');
});

test('each building of a kind costs more than the last, and its card says so', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  const hut = () => sheet(page).getByRole('button', { name: /^Hut/ });
  await expect(hut()).toContainText('15 wood');
  await hut().click();
  // The next hut, on a tile beside it, costs 15% more.
  const next = await page.evaluate(() => (window as unknown as Hooks).screenOf(1, 0));
  await page.mouse.click(next.x, next.y);
  await expect(hut()).toContainText('17 wood');
});

test('a building with no free helper is said to stand idle, before and after', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  const cards = sheet(page).locator('.build');
  // The cards that can be built now come first.
  await expect(cards.first()).toBeEnabled();
  const camp = sheet(page).getByRole('button', { name: /^Explorer camp/ });
  await expect(camp).toContainText('Will stand idle: no free helper');
  await camp.click();
  await expect(sheet(page)).toContainText('It waits for a helper: build a home');
  expect(idle(await current(page))).toEqual([true]);
});

test('a reload keeps the world, and a later return reports the time away', async ({ page }) => {
  await open(page, 8, false);
  const { moves } = grow(1, ['hut', 'woodcutter']);
  await page.evaluate((list) => list.forEach((m) => (window as unknown as Hooks).act(m)), moves);
  expect(await crew(page)).toBe('1/2');

  // A plain address, as a player opens it; ?seed= would ask the test build for a fresh world.
  await page.goto('/');
  await page.waitForSelector('#scene canvas[data-frames]');
  expect(await crew(page)).toBe('1/2');
  await expect(page.getByRole('dialog')).toHaveCount(0);
  const wood = (await current(page)).resources.wood;
  expect(wood).toBeGreaterThanOrEqual(15);

  await page.goto('about:blank');
  await page.clock.setSystemTime(Date.now() + 2 * 60 * 60 * 1000);
  await page.goto('/');
  const report = page.getByRole('dialog', { name: 'While you were away' });
  await expect(report).toContainText('2 h went by, and 15 nights passed.');
  // The woodcutter keeps 2 hours of its table output (Review 15), and the forest beside it may
  // make it faster, so the store may fill: the store holds what was there plus what the
  // report says was gained, up to the cap.
  const gained = Number((await report.textContent())!.match(/\+(\d+) wood/)![1]);
  expect(gained).toBeGreaterThan(300);
  await report.getByRole('button', { name: 'Carry on' }).click();
  await expect(report).toHaveCount(0);
  const cap = 150 + 8 * 120;
  expect((await current(page)).resources.wood).toBeCloseTo(
    Math.min(cap, Math.floor(wood) + gained),
    -2,
  );
  // The ledger says the same; the resource bar opens it straight away.
  await page.locator('.resource-bar').click();
  await expect(page.locator('.ledger tbody tr').first()).toContainText('1.1k');
});

test('resting a building frees its helper for one that stands idle', async ({ page }) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  await sheet(page)
    .getByRole('button', { name: /^Explorer camp/ })
    .click();
  // A hut and two woodcutters: two helpers for three jobs, so the last woodcutter waits.
  let world = must(newWorld(1), { type: 'build', building: 'camp', x: 0, y: 0 });
  const moves: Extract<Action, { type: 'build' }>[] = [];
  for (const building of ['hut', 'woodcutter', 'woodcutter'] as const) {
    const at = [...revealed(world)]
      .map((k) => k.split(',').map(Number) as [number, number])
      .find(([x, y]) => canBuild(world, building, x, y) === null)!;
    const move = { type: 'build' as const, building, x: at[0], y: at[1] };
    world = must(world, move);
    moves.push(move);
  }
  await page.evaluate((list) => list.forEach((m) => (window as unknown as Hooks).act(m)), moves);
  expect(await crew(page)).toBe('2/2');
  expect(idle(await current(page)).filter(Boolean)).toHaveLength(1);

  const last = moves[2]!;
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [last.x, last.y],
  );
  await page.keyboard.press('Escape');
  await page.mouse.click(at.x, at.y);
  await expect(sheet(page)).toContainText(
    'It waits for a helper: build a home, or rest another building.',
  );

  await page.keyboard.press('Escape');
  await page.mouse.click(c.x, c.y);
  await sheet(page).getByRole('button', { name: 'Rest' }).click();
  await expect(sheet(page)).toContainText('Resting: its helper is free for other work.');
  expect(idle(await current(page)).filter(Boolean)).toHaveLength(0);
  expect(await crew(page)).toBe('2/2');

  await sheet(page).getByRole('button', { name: 'Back to work' }).click();
  await expect(sheet(page)).toContainText('A helper works here.');
  expect(idle(await current(page)).filter(Boolean)).toHaveLength(1);
});

test('the world panel shows the leans, what was learned and a hint', async ({ page }) => {
  await open(page);
  await page.locator('.title-card').click();
  const panel = page.getByRole('dialog', { name: 'Mossford' });
  await expect(panel).toContainText('What your world leans to');
  await expect(panel).toContainText('Nothing yet.');
  await expect(panel).toContainText('Each find you search makes what it gives faster, for good.');
  await expect(panel).toContainText('Your people keep looking at the water.');
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(panel).toHaveCount(0);
});

test('two fishing docks bring an insight, its toast and the stilt house', async ({ page }) => {
  await open(page);
  const { moves, state } = grow(1, ['dock', 'dock']);
  await page.evaluate((list) => list.forEach((m) => (window as unknown as Hooks).act(m)), moves);
  await expect(page.getByRole('status')).toHaveText(
    'Your people learned to build on water. New to build: stilt house.',
  );
  // Two docks are not yet enough to name an age: that takes a lean of 3.
  await expect(page.locator('.title-card')).toContainText('The First Days');

  const land = revealed(state);
  const [wx, wy] = [...land]
    .map((k) => k.split(',').map(Number) as [number, number])
    .find(
      ([x, y]) =>
        terrain(state, x, y) === 'water' &&
        AROUND.some(
          ([dx, dy]) =>
            land.has(`${x + dx},${y + dy}`) && terrain(state, x + dx, y + dy) !== 'water',
        ),
    )!;
  const at = await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).screenOf(x!, y!),
    [wx, wy],
  );
  // The second dock cost 17 wood, so gather once more to afford the 30-wood stilt house.
  const forest = [...land]
    .map((k) => k.split(',').map(Number) as [number, number])
    .find(([x, y]) => terrain(state, x, y) === 'forest' && !findHere(state, x, y))!;
  await page.evaluate(
    ([x, y]) => (window as unknown as Hooks).act({ type: 'gather', x: x!, y: y! }),
    forest,
  );
  await page.mouse.click(at.x, at.y);
  await expect(sheet(page).getByRole('heading')).toHaveText('Water');
  // Discovered, allowed on this tile, and affordable.
  await expect(sheet(page).getByRole('button', { name: /^Stilt house/ })).toBeEnabled();
});

test('a save copied out loads back, and a new world asks first', async ({ page }) => {
  await open(page);
  await page.evaluate(() => (window as unknown as Hooks).act({ type: 'gather', x: 0, y: 0 }));
  await page.locator('.title-card').click();
  const panel = page.getByRole('dialog');
  await panel.getByRole('button', { name: 'Copy save' }).click();
  const text = await panel.getByLabel('Save text').inputValue();
  expect(text.length).toBeGreaterThan(100);
  await panel.getByRole('button', { name: 'Back' }).click();

  await panel.getByRole('button', { name: 'Load a save' }).click();
  await panel.getByLabel('Save text').fill('not a save');
  await panel.getByRole('button', { name: 'Read save' }).click();
  await expect(panel).toContainText('This save could not be read');
  await panel.getByLabel('Save text').fill(text);
  await panel.getByRole('button', { name: 'Read save' }).click();
  await expect(panel.getByRole('button', { name: 'Keep Mossford' })).toBeVisible();
  await panel
    .getByRole('button', { name: 'Back' })
    .or(panel.getByRole('button', { name: 'Keep Mossford' }))
    .click();

  await panel.getByRole('button', { name: 'New world' }).click();
  await expect(panel).toContainText('A new island takes the place of Mossford.');
  await panel.getByRole('button', { name: 'Start a new world' }).click();
  await page.waitForURL((url) => !url.search.includes('seed'));
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.locator('.title-card')).toContainText('Day 1');
});

test.describe('offline', () => {
  test.use({ serviceWorkers: 'allow' });

  test('the game loads with no connection after one visit', async ({ page, context }) => {
    await page.goto('/?seed=1&still');
    await page.waitForSelector('#scene canvas[data-frames]');
    await page.evaluate(async () => {
      const ready = await navigator.serviceWorker.ready;
      if (!navigator.serviceWorker.controller)
        await new Promise((done) =>
          navigator.serviceWorker.addEventListener('controllerchange', done),
        );
      return ready.active?.state;
    });
    await context.setOffline(true);
    await page.reload();
    await page.waitForSelector('#scene canvas[data-frames]');
    await expect(page.locator('.title-card')).toContainText('Mossford');
  });
});

test('a world of 2,000 tiles and 100 buildings stays within the drawing budget', async ({
  page,
}) => {
  // SPEC section 20. Frame time can't be measured here (the test browser draws in software),
  // so this guards what decides it on a phone: draw calls and triangles.
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(bigWorld(), Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const [calls, triangles] = (await page.locator('#scene canvas').getAttribute('data-calls'))!
    .split(' ')
    .map(Number);
  expect(calls).toBeLessThanOrEqual(40);
  expect(triangles).toBeLessThanOrEqual(600_000);
});

test('the title card names the season and says when the food has run out', async ({ page }) => {
  const { state } = grow(1, ['hut', 'woodcutter']);
  const winter = {
    ...state,
    time: ((9 * 24 + 12 - 8) / 24) * 480,
    resources: { ...state.resources, food: 0 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(winter, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const card = page.locator('.title-card');
  await expect(card).toContainText('Day 10 · winter · midday');
  // No number on the main screen (screen rule 2): the ledger has the details.
  await expect(card).toContainText('Out of food: work is slower');
});

test('clearing a forest tile turns it to grass you can build on', async ({ page }) => {
  const world = grow(1, ['hut']).state;
  const forest = disc(0, 0, 3)
    .filter(([x, y]) => terrain(world, x, y) === 'forest' && !findHere(world, x, y))
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
  // Only the first load gets this world, so the reload below shows what the game saved.
  await page.addInitScript(
    (save) => {
      if (!localStorage.getItem('living-planet.save'))
        localStorage.setItem('living-planet.save', JSON.stringify(save));
    },
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const at = await page.evaluate(([x, y]) => (window as unknown as Hooks).screenOf(x!, y!), forest);
  await page.mouse.click(at.x, at.y);
  await expect(sheet(page).getByRole('heading')).toHaveText('Forest');
  await expect(sheet(page)).toContainText('Makes room to build. It cannot be undone.');
  await sheet(page)
    .getByRole('button', { name: /^Clear to grass/ })
    .click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Grass');
  await expect(sheet(page).getByRole('button', { name: /^Hut/ })).toBeEnabled();
  // Kept after a reload.
  await page.reload();
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.mouse.click(at.x, at.y);
  await expect(sheet(page).getByRole('heading')).toHaveText('Grass');
});

test('a returning player sees their town in the middle of the screen', async ({ page }) => {
  const { state } = grow(1, ['hut']);
  const away = { ...state, reveals: [[0, 0, 8]] as [number, number, number][] };
  const town = { ...away, buildings: [{ type: 'hut' as const, x: 6, y: -4 }] };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(town, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const at = await page.evaluate(() => (window as unknown as Hooks).screenOf(6, -4));
  const c = centre(page);
  expect(Math.abs(at.x - c.x)).toBeLessThan(4);
  expect(Math.abs(at.y - c.y)).toBeLessThan(4);
});

test('building a landmark is told in a toast', async ({ page }) => {
  const base = grow(1, ['hut']).state;
  const world = {
    ...base,
    insights: INSIGHTS.map((i) => i.id),
    resources: { ...noResources(), wood: 1000, stone: 1000, food: 1000, supplies: 1000 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const free = disc(0, 0, 3).find(
    ([x, y]) =>
      terrain(world, x, y) === 'grass' && !world.buildings.some((b) => b.x === x && b.y === y),
  )!;
  await page.evaluate(
    ([x, y]) =>
      (window as unknown as Hooks).act({ type: 'build', building: 'tower', x: x!, y: y! }),
    free,
  );
  await expect(page.getByRole('status')).toHaveText(
    'The stone tower stands. It can be seen from far away.',
  );
});

test('a find on explored land is searched once, from its sheet', async ({ page }) => {
  // Land explored out to 12 tiles, so the nearest finds are in reach.
  const world = { ...grow(1, ['hut']).state, reveals: [[0, 0, 12]] as [number, number, number][] };
  const find = disc(0, 0, 12)
    .filter(([x, y]) => findHere(world, x, y))
    .sort((a, b) => Math.hypot(...a) - Math.hypot(...b))[0]!;
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const at = await page.evaluate(([x, y]) => (window as unknown as Hooks).screenOf(x!, y!), find);
  await page.mouse.click(at.x, at.y);
  // A name and a sentence first; what it gives is under Details (screen rule 4).
  const search = sheet(page).getByRole('button', { name: 'Look closer' });
  await expect(sheet(page).getByRole('heading')).toHaveText(/^The /);
  await expect(sheet(page)).toContainText('Look closer before you build.');
  await expect(sheet(page).locator('details')).toContainText(/Gives \+\d+/);
  await expect(sheet(page)).toContainText(/And for good: .+ made 3% faster\./);
  await search.click();
  await expect(page.locator('.pop')).toBeVisible();
  await expect(sheet(page)).not.toContainText('Look closer before you build.');
  await expect(sheet(page).getByRole('button', { name: 'Look closer' })).toHaveCount(0);
  // The world panel keeps count of what finds gave for good.
  await page.locator('.title-card').click();
  await expect(page.getByRole('dialog')).toContainText(/3% faster, from 1 find\./);
});

test('a nudge comes a few minutes before the food runs out', async ({ page }) => {
  // The woodcutter eats 0.75 a minute, so 2 food lasts under three minutes.
  const { state } = grow(1, ['hut', 'woodcutter']);
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave({ ...state, resources: { ...state.resources, food: 2 } }, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.getByRole('status')).toHaveText(
    'Food is running low. A fishing dock or a farm makes more.',
  );
});

test('a landmark can be raised a level, and then holds twice as much', async ({ page }) => {
  // A tower on the start tile, with stores just big enough for the 1,400 stone a raise costs.
  const stores = AROUND.slice(0, 4).map(([x, y]) => ({ type: 'storehouse' as const, x, y }));
  const world: State = {
    ...newWorld(1),
    insights: ['great-works'],
    buildings: [{ type: 'tower', x: 0, y: 0 }, ...stores],
    resources: { ...noResources(), wood: 1000, stone: 1450, food: 100, supplies: 0 },
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const at = await page.evaluate(() => (window as unknown as Hooks).screenOf(0, 0));
  await page.mouse.click(at.x, at.y);
  await expect(sheet(page)).toContainText('Level 1 · Holds 500 more wood, stone and supplies');
  await sheet(page).getByRole('button', { name: 'Raise to level 2 1400 stone, 600 wood' }).click();
  await expect(sheet(page)).toContainText('Level 2 · Holds 1000 more wood, stone and supplies');
  await expect(sheet(page)).toContainText('Needs room for 2800 stone');
});

test('a building short of stock is planned, waits in its scaffold, and can be cancelled', async ({
  page,
}) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  // 10 stone of the 15 a storehouse needs, and no quarry yet: the card says so, calmly.
  const card = sheet(page).getByRole('button', { name: /^Storehouse/ });
  await expect(card).toBeEnabled();
  await expect(card).toContainText('Ready once stone comes in. A quarry cuts it.');
  await card.click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Storehouse, planned');
  await expect(sheet(page)).toContainText('30/30 wood');
  await expect(sheet(page)).toContainText('10/15 stone');
  expect((await current(page)).plans).toHaveLength(1);
  await expect(page.locator('#scene canvas')).toHaveAttribute('data-calls', /\d+/);
  await sheet(page).getByRole('button', { name: 'Cancel and get back 30 wood, 10 stone' }).click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Grass');
  expect((await current(page)).resources).toMatchObject({ wood: 60, stone: 10 });
});

test('people walk to work at dawn, and a tap on one says who they are', async ({ page }) => {
  // A small town on day 2, stopped while a woodcutter walks from home to work.
  const { state } = grow(1, ['hut', 'woodcutter', 'storehouse']);
  const p = people(state).find((q) => q.job !== undefined && q.toWork.length > 2)!;
  const H = DAY_SECONDS / 24;
  const leave = (24 + LIFE.leave + LIFE.spread * p.rest - START_HOUR) * H;
  const time = leave + (p.toWork.length - 1) / 2 / LIFE.speed;
  expect(pose(p, time).doing).toBe('to work');
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave({ ...state, time }, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  const { x, z } = pose(p, time);
  const at = await page.evaluate(
    ([px, pz]) => (window as unknown as Hooks).screenOf(px!, pz!),
    [x, z],
  );
  await page.mouse.click(at.x, at.y - 6);
  const card = page.locator('[data-person]');
  await expect(card.getByRole('heading')).toHaveText(p.name);
  await expect(card).toContainText('Walking to the woodcutter.');
  await expect(card).toContainText('Lives in the hut. Works at the woodcutter.');
  await card.getByRole('button', { name: 'Close' }).click();
  await expect(card).toHaveCount(0);
});

test('a hut is upgraded to a cottage, and the build row says what is still to learn', async ({
  page,
}) => {
  await open(page);
  const c = centre(page);
  await page.mouse.click(c.x, c.y);
  // Nothing learned yet: the sawmill and the rest are listed with how they are learned.
  await sheet(page).getByText('Still to learn').click();
  await expect(sheet(page).locator('.later')).toContainText(/Learned (after|when) /);
  await sheet(page).getByRole('button', { name: /^Hut/ }).click();
  await page.mouse.click(c.x, c.y);
  await expect(sheet(page).getByRole('heading')).toHaveText('Hut');
  const upgrade = sheet(page).getByRole('button', { name: /^Upgrade to cottage/ });
  await expect(upgrade).toBeVisible();
  // What the upgrade does is said before it is done, and the details are open.
  await expect(sheet(page).locator('.upgrade-what')).toHaveText(
    'A cottage is home for 4 helpers instead of 2.',
  );
  await expect(sheet(page).locator('details.details')).toHaveAttribute('open', '');
  // 45 wood: the start has 60, less the 15 the hut took.
  await expect(upgrade).toBeEnabled();
  await upgrade.click();
  await expect(sheet(page).getByRole('heading')).toHaveText('Cottage');
  expect(helpers(await current(page)).total).toBe(4);
  await expect(sheet(page).getByRole('button', { name: /^Upgrade to house/ })).toBeVisible();
});

test('a school opens the research tab, and a study chosen there is named under the day', async ({
  page,
}) => {
  // docs/EVOLVE.md, E2: a hut to staff it, and a school.
  const base = grow(1, ['hut']).state;
  let world: State = {
    ...base,
    insights: [...base.insights, 'letters'],
    resources: { ...noResources(), wood: 500, stone: 500, food: 500, supplies: 50 },
  };
  const at = [...revealed(world)]
    .map((k) => k.split(',').map(Number) as [number, number])
    .find(([x, y]) => canBuild(world, 'school', x, y) === null)!;
  world = must(world, { type: 'build', building: 'school', x: at[0], y: at[1] });
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.getByTestId('title-study')).toHaveText('Choose what to study');

  const spot = await page.evaluate(([x, y]) => (window as unknown as Hooks).screenOf(x!, y!), at);
  await page.mouse.click(spot.x, spot.y);
  await expect(sheet(page).getByRole('heading')).toHaveText('School');
  await expect(sheet(page)).toContainText('knowledge a minute');
  await sheet(page).getByRole('button', { name: 'Choose what to study' }).click();

  const panel = page.getByRole('dialog');
  await expect(panel.getByRole('button', { name: 'Research' })).toHaveAttribute(
    'aria-pressed',
    'true',
  );
  // Engineering waits on two studies before it; carpentry can be chosen now.
  await expect(panel.locator('li', { hasText: 'Engineering' })).toContainText(
    'Study carpentry and stonework first.',
  );
  await panel
    .locator('li', { hasText: 'Carpentry' })
    .getByRole('button', { name: /^Study · 0\/60 knowledge$/ })
    .click();
  await expect(
    panel.locator('li', { hasText: 'Carpentry' }).getByRole('button', { name: /^Studying/ }),
  ).toBeVisible();
  expect((await current(page)).studying).toBe('carpentry');
  await panel.getByRole('button', { name: 'Close' }).click();
  await expect(page.getByTestId('title-study')).toHaveText('Studying carpentry');
});

test('bricks join the bar once a kiln stands, and not before', async ({ page }) => {
  // docs/LOOP.md, cycle 1: a material shows only once the player knows it.
  await open(page);
  await expect(page.getByTestId('stock-wood')).toBeVisible();
  await expect(page.getByTestId('stock-bricks')).toHaveCount(0);
  const base = grow(1, ['hut']).state;
  let world: State = {
    ...base,
    insights: [...base.insights, 'clay'],
    resources: { ...noResources(), wood: 500, stone: 500, food: 500 },
  };
  const at = [...revealed(world)]
    .map((k) => k.split(',').map(Number) as [number, number])
    .find(([x, y]) => canBuild(world, 'kiln', x, y) === null)!;
  world = must(world, { type: 'build', building: 'kiln', x: at[0], y: at[1] });
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.getByTestId('stock-bricks')).toContainText(/^Bricks0\/\d+\+\d+(\.\d)?\/min$/);
});

test('a store that plans are taking from says so in the bar', async ({ page }) => {
  // A woodcutter at work, no wood in store, and a hut planned that takes all it cuts.
  const { state } = grow(1, ['hut', 'woodcutter']);
  const world: State = {
    ...state,
    resources: { ...state.resources, wood: 0 },
    plans: [{ type: 'hut', x: -2, y: 2, delivered: { wood: 3 } }],
  };
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(world, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await expect(page.getByTestId('stock-wood')).toContainText('into plans');
  await expect(page.getByTestId('stock-food')).not.toContainText('into plans');
});

test('no message anywhere says the player cannot afford something', async ({ page }) => {
  await open(page);
  // Every card on the start cell, with almost nothing in store: none refuses for cost.
  await page.evaluate(() => {
    const hooks = window as unknown as Hooks;
    hooks.act({ type: 'build', building: 'camp', x: 0, y: 0 });
  });
  const near = await page.evaluate(() => (window as unknown as Hooks).screenOf(1, 0));
  await page.mouse.click(near.x, near.y);
  const text = (await sheet(page).textContent()) ?? '';
  expect(text).not.toMatch(/not enough/i);
  for (const why of await sheet(page).locator('.why').all())
    expect(await why.evaluate((e) => getComputedStyle(e).color)).not.toBe('rgb(181, 72, 47)');
});

test('the resource bar shows the stores and helpers, and nothing else is a number', async ({
  page,
}) => {
  await open(page, 8, false);
  // A small town, a plan waiting, and the clock running for a while.
  const { moves } = grow(1, ['hut', 'woodcutter', 'dock', 'hut', 'quarry']);
  await page.evaluate((list) => list.forEach((m) => (window as unknown as Hooks).act(m)), moves);
  await page.evaluate(() => {
    const hooks = window as unknown as Hooks;
    hooks.act({ type: 'build', building: 'storehouse', x: 0, y: 1 });
  });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(1500);
  // The owner wants it all at a glance: amount, cap and rate, and helpers at work.
  await expect(page.getByTestId('stock-wood')).toHaveText(
    /^Wood\d+\/\d+(\.\d)?k?(\+\d+(\.\d)?\/min|into plans)$/,
  );
  const { used, total } = helpers(await current(page));
  await expect(page.getByTestId('bar-helpers')).toHaveText(`${used}/${total}`);
  const text = await page.evaluate(() => {
    const bar = (document.querySelector('.resource-bar') as HTMLElement).innerText;
    return document.body.innerText.replace(bar, '');
  });
  expect(text.replace(/Day \d+/, '')).not.toMatch(/\d/);
});
