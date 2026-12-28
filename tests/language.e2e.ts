// Choosing a language (v0.121; from a list since v0.122): on the menu, in Settings opened from it, and by the browser on a first visit.
import { expect, test, type Page } from '@playwright/test';
import { LESSONS, TITLES, line } from '../src/core/teach';
import pt from '../src/i18n/pt';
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

test('the menu has a list of languages, and keeps the one chosen', async ({ page }) => {
  const errors = await open(page);
  await expect(page.locator('#campaign')).toHaveText('Start the campaign');
  await expect(page.locator('#menu [data-lang]')).toHaveValue('en');
  await expect(page.locator('#menu [data-lang] option')).toHaveText(['English', 'Português (Brasil)']);
  await expect(page.locator('#menu .lang-pick .long')).toHaveText('English');
  await page.selectOption('#menu [data-lang]', 'pt');
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha', { timeout: 15000 });
  expect(await kept(page)).toBe('pt');
  expect(await page.evaluate(() => document.documentElement.lang)).toBe('pt-BR');
  await expect(page.locator('.home-foot h2')).toContainText('Campo de Trigo com Ciprestes');
  // the words of the page itself, there before the game
  expect(await page.evaluate(() => [document.getElementById('pause')!.textContent, document.querySelector('#gauges label')!.textContent])).toEqual(['Pausa', 'Tempo']);
  await page.reload();
  await ready(page);
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha');
  await expect(page.locator('#menu [data-lang]')).toHaveValue('pt');
  await expect(page.locator('#menu .lang-pick .long')).toHaveText('Português');
  await page.selectOption('#menu [data-lang]', 'en');
  await expect(page.locator('#campaign')).toHaveText('Start the campaign', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('Settings from the menu change it too; Settings during a painting do not offer it', async ({ page }) => {
  const errors = await open(page);
  await page.click('#prefs');
  await page.selectOption('#card [data-lang]', 'pt');
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha', { timeout: 15000 });
  await page.goto('/?auto=custom&board=4x5&levels=1&secs=0&seed=3');
  await page.waitForFunction(() => { const g = (window as any).__game; return g?.round && g.view.round === g.round && !g.view.blocked; });
  await page.click('#settings');
  await expect(page.locator('#card .settings')).toBeVisible();
  await expect(page.locator('#card [data-lang]')).toHaveCount(0);
  await expect(page.locator('#card h2')).toHaveText('Ajustes');
  expect(errors).toEqual([]);
});

test('the list works by keys and by controller', async ({ page, browserName }) => {
  const errors = await open(page);
  const list = page.locator('#menu [data-lang]');
  await list.focus();
  // an arrow or a letter opens the list; it does not start the page again in the next language
  if (browserName === 'chromium') {
    for (const key of ['ArrowRight', 'p', 'End', 'ArrowDown']) {
      await page.keyboard.press(key);
      await page.waitForTimeout(300);
      await expect(list, key).toHaveValue('en');
      await page.keyboard.press('Escape');
    }
    await page.keyboard.press('ArrowDown');
    await page.waitForTimeout(300);
    await page.keyboard.press('ArrowDown');
    await page.keyboard.press('Enter');
    await expect(page.locator('#campaign')).toHaveText('Começar a campanha', { timeout: 15000 });
    await page.selectOption('#menu [data-lang]', 'en');
    await expect(page.locator('#campaign')).toHaveText('Start the campaign', { timeout: 15000 });
  }
  await list.focus();
  // the ring of the controller goes round what is seen of the list
  expect(await page.evaluate(() => { document.body.classList.add('pad'); return getComputedStyle(document.querySelector('#menu .lang-pick')!).outlineStyle; })).toBe('solid');
  await page.evaluate(() => {
    const pad = (down: boolean) => ({ id: 'pretend pad', index: 0, connected: true, mapping: 'standard', timestamp: 0, axes: [0, 0, 0, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ pressed: down && !i, value: down && !i ? 1 : 0, touched: false })) });
    let frames = 0;
    navigator.getGamepads = () => [pad(++frames > 4 && frames < 8)] as any;
    dispatchEvent(new Event('gamepadconnected'));
  });
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha', { timeout: 15000 });
  expect(errors).toEqual([]);
});

test('the address can ask for a language, for the visit only', async ({ page }) => {
  await open(page, '?lang=pt');
  await expect(page.locator('#campaign')).toHaveText('Começar a campanha');
  expect(await kept(page)).toBeNull();
  // from there, the list leads out of it again
  await page.selectOption('#menu [data-lang]', 'en');
  await expect(page.locator('#campaign')).toHaveText('Start the campaign', { timeout: 15000 });
  expect(page.url()).not.toContain('lang=');
});

test.describe('a browser in Portuguese', () => {
  test.use({ locale: 'pt-BR', viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  test('opens the game in Portuguese on the first visit, and the list on a phone is big enough', async ({ page }) => {
    const errors = await open(page);
    await expect(page.locator('#campaign')).toHaveText('Começar a campanha');
    const box = (await page.locator('#menu [data-lang]').boundingBox())!;
    expect(Math.min(box.width, box.height)).toBeGreaterThanOrEqual(44);
    await expect(page.locator('#menu .lang-pick .brief')).toBeVisible();
    await expect(page.locator('#menu .lang-pick .brief')).toHaveText('PT');
    process.env.TONGUE = 'pt';
    expect([...await cut(page), ...await english(page)]).toEqual([]);
    delete process.env.TONGUE;
    // numbers as Brazil writes them
    await page.goto('/?auto=daily');
    await expect(page.locator('#target')).toHaveText(/^\d{1,3}\.\d{3}$/, { timeout: 15000 });
    expect(errors).toEqual([]);
  });
});

/** Every title and line the coach can show, put into the coach on the smallest phone at the largest text: a step's line is always whole. */
for (const tongue of ['pt', 'en']) test(`every step of the tutorial shows its whole line on the smallest phone, ${tongue}`, async ({ browser }) => {
  const page = await (await browser.newContext({ ...test.info().project.use, viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true, storageState: { cookies: [], origins: [] } })).newPage();
  await page.addInitScript((tongue) => { localStorage.setItem('paintlock.lang', tongue); localStorage.setItem('paintlock.settings', '{"text":1.3}'); }, tongue);
  await page.goto('/');
  await ready(page);
  await page.click('#campaign');
  await page.waitForFunction(() => document.body.classList.contains('coached') && !document.getElementById('coach')!.hidden);
  const steps = LESSONS.flat().flatMap((id) => [true, false].flatMap((outline) => [true, false].flatMap((ready) => [true, false].map((joined) => {
    const said = line(id, { outline, rest: false, ready, joined, desktop: false, target: 0 });
    return `${TITLES[id]}|${id === 'goal' ? 'Reach <b>{0}</b> points before the clock runs out.' : said}|${id}`;
  }))));
  const shown = [...new Set(steps)].map((s) => { const [t, l, id] = s.split('|') as [string, string, string]; const words = (s: string) => (tongue === 'pt' ? pt[s]! : s); return [words(t), words(l).replace('{0}', '12.500'), id]; });
  expect(shown.length).toBeGreaterThan(18);
  const cut = await page.evaluate((shown) => shown.flatMap(([title, line, id]) => {
    const text = document.getElementById('coach-text')!, what = text.parentElement!;
    document.getElementById('coach-title')!.innerHTML = title + (['block', 'fits', 'five'].includes(id!) ? `<span class="${id === 'block' ? 'quad' : 'quad row'}">${'<i></i>'.repeat(id === 'five' ? 5 : 4)}</span>` : '');
    text.innerHTML = `<span>${line}</span>`;
    return what.scrollHeight > what.clientHeight + 4 ? /* as src/tutorial.ts measures: Safari counts 2 px of the font's box below the letters */ [`${what.scrollHeight} in ${what.clientHeight}: ${title} / ${line}`] : [];
  }), shown);
  expect(cut).toEqual([]);
  await page.context().close();
});
