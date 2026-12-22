import { test, type Page } from '@playwright/test';
import { DAY_SECONDS, START_HOUR } from '../../src/balance';
import { toSave } from '../../src/save/format';
import { newWorld, noResources, type State } from '../../src/sim/state';
import { apply } from '../../src/sim/actions';
import { advance } from '../../src/sim/economy';
import { canBuild } from '../../src/sim/buildings';
import { findHere } from '../../src/sim/finds';
import { disc, revealed } from '../../src/sim/world';
import { play } from '../sim/bot';
import { centre, open } from './helpers';

// `npm run shots`: a grown world at phone and desktop size, midday and night, plus the start,
// the intro, the world panel and the away report, into screenshots/.
const sizes = {
  phone: {
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  },
  desktop: { viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 },
};
const times = { midday: 12.5, night: 23 };

/** Two hours of the balance bot's play: every kind of building, explored land. */
const grown = play(1, 120).state;

/** The same world at a given hour of its current day. */
function at(state: State, hour: number): State {
  const hours = START_HOUR + (state.time / DAY_SECONDS) * 24;
  const target = Math.floor(hours / 24) * 24 + hour;
  return { ...state, time: ((target - START_HOUR) / 24) * DAY_SECONDS };
}

/** Opens a saved world as a returning player would, with time standing still. */
async function openSaved(page: Page, state: State, savedAt = Date.now()) {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(state, savedAt),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
}

async function tapCentre(page: Page, phone: boolean) {
  const c = centre(page);
  if (phone) await page.touchscreen.tap(c.x, c.y);
  else await page.mouse.click(c.x, c.y);
  await page.waitForSelector('[data-tile]');
  await page.waitForTimeout(400);
}

for (const [size, options] of Object.entries(sizes)) {
  test.describe(size, () => {
    test.use(options);
    for (const [time, hour] of Object.entries(times)) {
      test(time, async ({ page }) => {
        await openSaved(page, at(grown, hour));
        await tapCentre(page, size === 'phone');
        await page.screenshot({ path: `screenshots/${size}-${time}.png` });
      });
    }
  });
}

test.describe('phone', () => {
  test.use(sizes.phone);

  test('start', async ({ page }) => {
    await open(page, 12.5);
    await tapCentre(page, true);
    await page.screenshot({ path: 'screenshots/phone-start.png' });
  });

  test('intro', async ({ page }) => {
    await page.goto('/?seed=1&hour=9');
    await page.waitForSelector('[role=dialog]');
    await page.screenshot({ path: 'screenshots/phone-intro.png' });
  });

  test('world panel', async ({ page }) => {
    await openSaved(page, at(grown, 16));
    await page.locator('.title-card').tap();
    await page.waitForSelector('[role=dialog]');
    await page.screenshot({ path: 'screenshots/phone-panel.png' });
  });

  for (const [name, day] of [
    ['spring', 2],
    ['autumn', 8],
    ['winter', 11],
  ] as const) {
    test(name, async ({ page }) => {
      const hours = (day - 1) * 24 + 12.5;
      await openSaved(page, { ...grown, time: ((hours - START_HOUR) / 24) * DAY_SECONDS });
      await page.screenshot({ path: `screenshots/phone-${name}.png` });
    });
  }

  test('find', async ({ page }) => {
    const land = revealed(grown);
    const finds = disc(0, 0, 20).filter(
      ([x, y]) => land.has(`${x},${y}`) && findHere({ ...grown, found: [] }, x, y),
    );
    // The bot searched the finds near home; unsearched, they show.
    await openSaved(page, { ...at(grown, 12.5), found: [] });
    // The first find that shows on screen, clear of the bars at the top.
    const p = await page.evaluate((list) => {
      const { screenOf } = window as unknown as {
        screenOf: (x: number, y: number) => { x: number; y: number };
      };
      return list
        .map(([x, y]) => screenOf(x!, y!))
        .find((q) => q.x > 40 && q.x < innerWidth - 40 && q.y > 300 && q.y < innerHeight - 80);
    }, finds);
    if (p) {
      await page.touchscreen.tap(p.x, p.y);
      await page.waitForSelector('[data-tile]');
      await page.waitForTimeout(400);
    }
    await page.screenshot({ path: 'screenshots/phone-find.png' });
  });

  test('town', async ({ page }) => {
    // Nothing selected: the main screen as it is most of the time.
    await openSaved(page, at(grown, 12.5));
    await page.screenshot({ path: 'screenshots/phone-town.png' });
  });

  test('ledger', async ({ page }) => {
    await openSaved(page, at(grown, 16));
    await page.locator('.title-card').tap();
    await page.getByRole('button', { name: 'Ledger' }).tap();
    await page.screenshot({ path: 'screenshots/phone-ledger.png' });
  });

  test('plan', async ({ page }) => {
    // A storehouse planned near the middle, waiting for stone, its scaffold part way up.
    const land = revealed(grown);
    const [x, y] = disc(0, 0, 6).find(
      ([cx, cy]) => land.has(`${cx},${cy}`) && canBuild(grown, 'storehouse', cx!, cy!) === null,
    )!;
    await openSaved(page, {
      ...at(grown, 12.5),
      resources: { ...grown.resources, stone: 0 },
      // Beside it, so it is on a phone's screen to be tapped.
      me: { x: x!, y: y! + 1, facing: 0 },
      plans: [{ type: 'storehouse', x: x!, y: y!, delivered: { wood: 30, stone: 6 } }],
    });
    const p = await page.evaluate(
      ([px, py]) =>
        (
          window as unknown as { screenOf: (x: number, y: number) => { x: number; y: number } }
        ).screenOf(px!, py!),
      [x, y],
    );
    await page.touchscreen.tap(p.x, p.y);
    await page.waitForSelector('[data-tile]');
    await page.waitForTimeout(400);
    await page.screenshot({ path: 'screenshots/phone-plan.png' });
  });

  test('scout', async ({ page }) => {
    // A new world with a scout three cells out on a trip east, the mist rolling back.
    const s = at(newWorld(1), 10);
    const result = apply(
      { ...s, resources: { ...s.resources, supplies: 50 } },
      { type: 'explore', x: 4, y: 0 },
    );
    if (!result.ok) throw new Error(result.reason);
    const sent = advance(result.state, 3);
    await openSaved(page, sent);
    await page.screenshot({ path: 'screenshots/phone-scout.png' });
  });

  test('research', async ({ page }) => {
    // The grown world's school, a study under way, and what waits (docs/EVOLVE.md, E2).
    await openSaved(page, at(grown, 12.5));
    await page.screenshot({ path: 'screenshots/phone-studying.png' });
    await page.locator('.title-card').tap();
    await page.getByRole('button', { name: 'Research' }).tap();
    await page.screenshot({ path: 'screenshots/phone-research.png' });
  });

  test('bricks', async ({ page }) => {
    // docs/LOOP.md, cycle 1: a kiln and a short street of brick houses by the start.
    let s: State = {
      ...newWorld(1),
      insights: ['clay'],
      resources: { ...noResources(), wood: 2000, stone: 2000, food: 500, bricks: 400 },
    };
    for (const type of ['hut', 'kiln', 'brick-house', 'brick-house', 'brick-house'] as const) {
      const land = revealed(s);
      const at = [...land]
        .map((k) => k.split(',').map(Number) as [number, number])
        .filter(([x, y]) => canBuild(s, type, x, y, land) === null)
        .sort((p, q) => Math.hypot(...p) - Math.hypot(...q))[0]!;
      const result = apply(s, { type: 'build', building: type, x: at[0], y: at[1] });
      if (!result.ok) throw new Error(result.reason);
      s = result.state;
    }
    await openSaved(page, at(s, 12.5));
    await page.screenshot({ path: 'screenshots/phone-bricks-day.png' });
    await openSaved(page, at(s, 22));
    await page.screenshot({ path: 'screenshots/phone-bricks-night.png' });
  });

  test('journal', async ({ page }) => {
    // The grown world's scouts found a few places; their journal, newest first.
    await openSaved(page, at(grown, 12.5));
    await page.locator('.title-card').tap();
    await page.getByRole('button', { name: 'Journal' }).tap();
    await page.screenshot({ path: 'screenshots/phone-journal.png' });
  });

  test('away report', async ({ page }) => {
    const early = play(1, 4).state;
    await openSaved(page, at(early, 10), Date.now() - (3 * 60 + 17) * 60 * 1000);
    await page.waitForSelector('[role=dialog]');
    await page.screenshot({ path: 'screenshots/phone-away.png' });
  });
});
