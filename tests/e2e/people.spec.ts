import { expect, test, type Page } from '@playwright/test';
import { DAY_SECONDS, START_HOUR } from '../../src/balance';
import { people, pose } from '../../src/render/life';
import { toSave } from '../../src/save/format';
import type { State } from '../../src/sim/state';
import { grow } from '../sim/player';

type Hooks = {
  act: (a: object) => void;
  peek: () => State;
  zoom: (f: number) => void;
  screenOf: (x: number, y: number, h?: number) => { x: number; y: number };
};
const act = (page: Page, a: object) => page.evaluate((a) => (window as unknown as Hooks).act(a), a);

test('a helper put out with the player stands about, says why, and turns with what is done', async ({
  page,
}) => {
  // A small town at midday, its hut's helpers restless: the player stopped their work.
  const { state } = grow(1, ['hut', 'woodcutter', 'storehouse']);
  const hut = state.buildings.find((b) => b.type === 'hut')!;
  const cutter = state.buildings.find((b) => b.type === 'woodcutter')!;
  const cause = 'You stopped the work on their home.';
  const H = DAY_SECONDS / 24;
  const time = Math.ceil(state.time / DAY_SECONDS + 1) * DAY_SECONDS + (12 - START_HOUR) * H;
  const s: State = {
    ...state,
    time,
    resources: { ...state.resources, wood: 200, stone: 100 },
    people: { [`${hut.x},${hut.y}`]: { standing: 0.35, acts: [{ day: 2, cause, delta: -0.15 }] } },
  };
  const who = people(s).find((p) => p.home[0] === hut.x && p.home[1] === hut.y)!;
  expect(who.sulk).toBe(true);
  const q = pose(who, time);
  expect(q.doing).toBe('idle');
  await page.addInitScript(
    (save) => localStorage.setItem('living-planet.save', JSON.stringify(save)),
    toSave({ ...s, me: { x: q.x + 1, y: q.z + 1, facing: 0 } }, Date.now()),
  );
  await page.goto('/?still');
  await page.waitForSelector('#scene canvas[data-frames]');

  // Tapped where they stand about by their door, their card says how they see the player.
  const screen = () =>
    page.evaluate(([x, z]) => (window as unknown as Hooks).screenOf(x!, z!, 0.07), [q.x, q.z]);
  let at = await screen();
  await expect
    .poll(async () => {
      const now = await screen();
      const still = Math.hypot(now.x - at.x, now.y - at.y) < 0.5;
      at = now;
      return still;
    })
    .toBe(true);
  await page.mouse.click(at.x, at.y);
  const card = page.locator('[data-person]');
  await expect(card).toContainText('Standing about by the door instead of going to work.');
  await expect(card.getByTestId('person-standing')).toHaveText(
    /^\w+ is restless with you: you stopped the work on their home\.$/,
  );
  // And it points to what wins them back.
  await expect(card.getByTestId('person-mend')).toContainText('Upgrading their home');
  await card.getByRole('button', { name: 'Close' }).click();

  // The world panel lists them, worst first, and the ledger counts them.
  await page.locator('.title-card').click();
  await expect(page.getByTestId('standing')).toContainText(`${who.name}: restless`);
  await expect(page.getByTestId('standing')).toContainText(`Day 2: ${cause}`);
  await page.getByRole('button', { name: 'Ledger' }).click();
  await expect(page.getByTestId('moods')).toHaveText(
    /^People: \d+ content, 2 restless, 0 unhappy\.$/,
  );
  await page.getByRole('button', { name: 'Close' }).click();

  // Raising their home brings them round; pulling down a workplace turns its helper restless.
  await act(page, { type: 'raise', x: hut.x, y: hut.y });
  await expect(page.getByRole('status')).toContainText(
    `${who.name} is content with you: you raised their home to a cottage.`,
  );
  const worker = people(s).find((p) => p.job !== undefined && s.buildings[p.job] === cutter)!;
  await act(page, { type: 'remove', x: cutter.x, y: cutter.y });
  await expect(page.getByRole('status')).toContainText(
    `${worker.name} is restless with you: you pulled down their workplace.`,
  );
});
