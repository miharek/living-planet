import type { Page } from '@playwright/test';

/**
 * Opens the game on a fixed seed at `hour` and waits for its first frame. Time stands still
 * unless `still` is false, so screenshots of the scene can be compared.
 */
export async function open(page: Page, hour = 12, still = true): Promise<void> {
  await page.goto(`/?seed=1&hour=${hour}${still ? '&still' : ''}`);
  await page.waitForSelector('#scene canvas[data-frames]');
  // A first visit opens with the intro; time standing still skips it.
  if (!still) await page.getByRole('button', { name: 'Begin' }).click();
}

/** The middle of the screen, where the start tile sits when the game opens. */
export function centre(page: Page) {
  const size = page.viewportSize()!;
  return { x: size.width / 2, y: size.height / 2 };
}

/** The tile sheet, which shows the selected tile's coordinates in `data-tile`. */
export const sheet = (page: Page) => page.locator('[data-tile]');
