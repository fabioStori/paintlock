// Past the goal of a campaign's painting the player hangs it, or paints on (v0.124); a won campaign is celebrated before its last card.
import type { Page } from '@playwright/test';

/** Presses Hang it now once the goal is reached. Where it ends by itself, as for two players, there is nothing to press. */
export async function hang(page: Page): Promise<void> {
  await page.waitForFunction(() => { const r = (window as any).__game.round; return r.hangable || r.settled || r.over; });
  if (await page.evaluate(() => (window as any).__game.round.hangable)) await page.locator('#cash').click();
}
/** Whether the goal is reached and the painting waits to be hung. */
export const hangable = (page: Page): Promise<boolean> => page.evaluate(() => !!(window as any).__game.round?.hangable);
/** Goes on from the celebration of a won campaign to its last card. */
export async function pastGala(page: Page): Promise<void> { await page.locator('#gala-on').click({ timeout: 40_000 }); }
