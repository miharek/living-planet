import type { Page } from '@playwright/test';

/**
 * Opens the game on a fixed seed at `hour` and waits for its first frame. Time stands still
 * unless `still` is false, so screenshots of the scene can be compared.
 */
export async function open(page: Page, hour = 12, still = true, look = true): Promise<void> {
  // With the old start's stock in: these tests are about later play, not the first chops.
  await page.goto(`/?seed=1&hour=${hour}&wood=60&stone=10${still ? '&still' : ''}`);
  await page.waitForSelector('#scene canvas[data-frames]');
  // A first visit opens with the intro; time standing still skips it.
  if (!still) await page.getByRole('button', { name: 'Begin' }).click();
  // Pulled back from the character, so the cells around home are all on screen to tap.
  await page.evaluate(() => (window as unknown as { zoom: (f: number) => void }).zoom(0.3));
  await page.waitForTimeout(100);
  // These tests choose cells to build on, which takes the pack's Build tab since run 5: else a tap walks there.
  if (look) await building(page);
}

/** Opens the pack on one of its tabs. */
export async function pack(page: Page, tab: 'Carry' | 'Make' | 'Build') {
  await page.getByRole('button', { name: 'Pack', exact: true }).click();
  await page.getByRole('button', { name: tab, exact: true }).click();
}

/** Looks at the land, so that a tap on it opens its sheet. */
export async function building(page: Page) {
  await pack(page, 'Build');
  await page.getByRole('button', { name: /^Look at the land/ }).click();
}

/** The middle of the screen, where the start tile sits when the game opens. */
export function centre(page: Page) {
  const size = page.viewportSize()!;
  return { x: size.width / 2, y: size.height / 2 };
}

/** The tile sheet, which shows the selected tile's coordinates in `data-tile`. */
export const sheet = (page: Page) => page.locator('[data-tile]');
