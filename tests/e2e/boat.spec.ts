import { expect, test, type Page } from '@playwright/test';
import { toSave } from '../../src/save/format';
import { canPlace } from '../../src/sim/buildings';
import { newWorld, type State } from '../../src/sim/state';
import { AROUND, disc, shallowAt } from '../../src/sim/world';

const world = (page: Page) =>
  page.evaluate(() => (window as unknown as { peek: () => State }).peek());
const act = (page: Page, a: object) =>
  page.evaluate((a) => (window as unknown as { act: (a: object) => void }).act(a), a);

/** Seed 1, explored around home, the explorer on a shore where a shipyard can stand. */
function onShore(): State {
  const base: State = { ...newWorld(1), reveals: [[0, 0, 25]] };
  const [x, y] = disc(0, 0, 24).find(
    ([x, y]) =>
      canPlace(base, 'shipyard', x, y) === null &&
      AROUND.some(([dx, dy]) => shallowAt(base, x + dx, y + dy)),
  )!;
  return {
    ...base,
    me: { x, y, facing: 0 },
    resources: { ...base.resources, wood: 200, stone: 50 },
    // Enough on them for the shipyard, which is then a camp: the boat's wood comes from there.
    bag: { wood: 40, stone: 12 },
    pack: ['hull-planks', 'oars', 'rudder'],
  };
}

test('the explorer builds a shipyard, makes a boat and rows it out over the shallows', async ({
  page,
}) => {
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave(onShore(), Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');
  await page.getByRole('button', { name: 'Recipes' }).click();
  await page.getByRole('button', { name: 'Set down a shipyard' }).click();
  await page.getByRole('button', { name: 'Make a boat' }).click();
  await expect.poll(async () => (await world(page)).pack).toEqual(['boat']);
  await page.getByRole('button', { name: 'Close' }).click();
  // The boat is moored on the water beside the shipyard; the explorer goes to it.
  const made = await world(page);
  const boat = made.vehicles.boat!;
  expect(shallowAt(made, boat.x, boat.y)).toBe(true);
  for (let i = 0; i < 10; i++) {
    const { me } = await world(page);
    const [dx, dy] = [boat.x - me.x, boat.y - me.y];
    if (Math.hypot(dx, dy) < 1.2) break;
    await act(page, { type: 'walk', dx, dy, seconds: 0.2 });
  }
  await page.getByRole('button', { name: 'Ride the boat' }).click();
  await expect.poll(async () => (await world(page)).riding).toBe('boat');
  // Rowed out, away from the shipyard: the explorer moves over the water with the boat.
  const yard = made.buildings.find((b) => b.type === 'shipyard')!;
  const [ox, oy] = [boat.x - yard.x, boat.y - yard.y];
  const from = (await world(page)).me;
  for (let i = 0; i < 5; i++) await act(page, { type: 'walk', dx: ox, dy: oy, seconds: 0.4 });
  const out = await world(page);
  expect(Math.hypot(out.me.x - from.x, out.me.y - from.y)).toBeGreaterThan(0.5);
  expect(out.riding).toBe('boat');
  expect(shallowAt(out, Math.round(out.me.x), Math.round(out.me.y))).toBe(true);
  expect(out.vehicles.boat).toEqual({ x: out.me.x, y: out.me.y });
});
