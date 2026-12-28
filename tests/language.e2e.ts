// Choosing a language (v0.121): on the menu, in Settings opened from it, and by the browser on a first visit.
import { expect, test, type Page } from '@playwright/test';
import { cut, english } from './words';

test.skip(!!process.env.TONGUE, 'chooses its own language');
const ready = (page: Page) => page.waitForFunction(() => '__game' in window && !!document.querySelector('#menu #campaign'));
const open = async (page: Page, query = '') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript(() => { localStorage.setItem('paintlock.taught', 'true'); });
  await page.goto('/' + query);
  await ready(page);
  return errors;
};
const kept = (page: Page) => page.evaluate(() => localStorage.getItem('paintlock.lang'));

test('the menu offers the other language, and keeps the one chosen', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#campaign')).toHaveText('Start the campaign');
  await expect(page.locator('#lang')).toHaveAttribute('aria-label', 'Português (Brasil)');
  await page.click('#lang');
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha', { timeout: 15000 });
  expect(await kept(page)).toBe('pt');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('pt-BR');
  await expect(page.locator('.home-foot h2')).toContainText('Campo de Trigo com Ciprestes');
  // the words of the page itself, there before the game
  expect(await page.evaluate(() => [document.getElementById('pause')!.textContent, document.querySelector('#gauges label')!.textContent])).toEqual(['Pausa', 'Tempo']);
  await page.reload();
  await ready(page);
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha');
  await expect(page.locator('#lang')).toHaveAttribute('aria-label', 'English');
  await page.click('#lang');
  await expect(page.locator('#campaign')).toHaveText('Start the campaign', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('Settings from the menu change it too; Settings during a painting do not offer it', async ({ page }) => {
  const errors = await open(page);
  await page.click('#prefs');
  await page.locator('.langs label', { hasText: 'Português' }).click();
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha', { timeout: 15000 });
  await page.goto('/?auto=custom&board=4x5&levels=1&secs=0&seed=3');
  await page.waitForFunction(() => { const g = (window as any).__game; return g?.round && g.view.round === g.round && !g.view.blocked; });
  await page.click('#settings');
  await expect(page.locator('#card .settings')).toBeVisible();
  await expect(page.locator('#card [data-lang]')).toHaveCount(0);
  await expect(page.locator('#card h2')).toHaveText('Ajustes');
  expect(errors).toEqual([]);
});

test('the address can ask for a language, for the visit only', async ({ page }) => {
  await open(page, '?lang=pt');
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha');
  expect(await kept(page)).toBeNull();
  // from there, the button leads out of it again
  await page.click('#lang');
  await expect(page.locator('#campaign')).toHaveText('Start the campaign', { timeout: 15000 });
  expect(page.url()).not.toContain('lang=');
});

test.describe('a browser in Portuguese', () => {
  test.use({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('opens the game in Portuguese on the first visit, and the button on a phone is big enough', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('#campaign')).toHaveText('Começar a campanha');
    const box = (await page.locator('#lang').boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await expect(page.locator('#lang')).toHaveText(/EN/);
    process.env.TONGUE = 'pt';
    expect([...await cut(page), ...await english(page)]).toEqual([]);
    delete process.env.TONGUE;
    // numbers as Brazil writes them
    await page.goto('/?auto=daily');
    await expect(page.locator('#target')).toHaveText(/^\d{1,3}\.\d{3}$/, { timeout: 15000 });
    expect(errors).toEqual([]);
  });
});
