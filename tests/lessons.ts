import type { Page } from '@playwright/test';

/** Reads a lesson card to its end: several lessons come one at a time (v0.115), the main button reading Next until the last. */
export async function readAll(page: Page, o: { tap?: boolean; timeout?: number } = {}): Promise<void> {
  const ok = page.locator('#lesson-ok');
  await ok.waitFor({ timeout: o.timeout });
  for (let i = 0; i < 16; i++) {
    const next = (await ok.textContent())?.trim() === 'Next';
    if (o.tap) await ok.tap({ timeout: o.timeout }); else await ok.click({ timeout: o.timeout });
    if (!next) return;
  }
}