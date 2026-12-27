import type { Page } from '@playwright/test';

/** Turns a crowded card to one of its parts, where it shows them one at a time (v0.118); where all are in sight there is nothing to press. */
export async function turnTo(page: Page, part: string): Promise<void> {
  const tab = page.locator(`#card.paged [data-to-view="${part}"]`);
  if (await tab.isVisible()) await tab.click();
}
