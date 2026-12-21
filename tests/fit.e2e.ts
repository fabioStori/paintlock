import { expect, test, type Page } from '@playwright/test';

// Play-loop cards fit the screen (v0.115): a lesson card shows one lesson at a time, the canvas choice fits phones and sideways,
// and its buttons stay in sight.
test.describe.configure({ timeout: 120000 });

const SIZES = [['a phone, largest text', 412, 800, true, 1.3], ['a small phone, largest text', 360, 640, true, 1.3], ['a phone on its side', 800, 412, true, 1.3], ['a laptop, largest text', 1280, 720, false, 1.3]] as const;
const at = async (page: Page, text: number, query: string) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((t) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    localStorage.setItem('paintlock.taught', 'true');
    localStorage.setItem('paintlock.settings', JSON.stringify({ lessons: true, text: t }));
  }, text);
  await page.goto('/' + query);
  await page.waitForSelector('[data-door="0"]');
  await page.waitForTimeout(400);
  return errors;
};
const scrolls = (page: Page) => page.evaluate(() => { const c = document.getElementById('card')!; return c.scrollHeight - c.clientHeight; });
/** The buttons under the canvases: inside the screen, and a finger's size on touch. */
const footOk = (page: Page, finger: boolean) => page.evaluate((finger) => [...document.querySelectorAll('#card .choose > .foot-row :is(button, summary)')].flatMap((e) => {
  const r = e.getBoundingClientRect(), name = (e.textContent ?? '').trim();
  return [...(r.bottom > innerHeight + 1 || r.top < 0 ? [`${name} off the screen`] : []), ...(finger && r.height < 43.5 ? [`${name} ${Math.round(r.height)}px tall`] : [])];
}), finger);

for (const [where, w, h, finger, text] of SIZES) test(`the canvases to choose from fit ${where}, their buttons in sight`, async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: finger, isMobile: finger })).newPage();
  const errors = await at(page, text, '?seed=12&auto=campaign');
  expect(await scrolls(page)).toBeLessThanOrEqual(1);
  expect(await footOk(page, finger)).toEqual([]);
  // a boss brings its box: the buttons stay in sight even where the smallest phone must scroll a little
  await page.goto('/?seed=12&painting=7&auto=campaign');
  await page.waitForSelector('[data-door="0"]');
  await page.waitForTimeout(400);
  expect(await footOk(page, finger)).toEqual([]);
  if (w > 360) expect(await scrolls(page)).toBeLessThanOrEqual(1);
  expect(errors).toEqual([]);
});

for (const [where, w, h, finger, text] of SIZES.slice(1, 3)) test(`a lesson card shows one lesson at a time and fits ${where}`, async ({ browser }) => {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: finger, isMobile: finger })).newPage();
  const errors = await at(page, text, '?seed=12&painting=7&auto=campaign');
  await page.click('[data-door="0"]');
  const ok = page.locator('#lesson-ok'), count = page.locator('.lesson-nav > span'), back = page.locator('.lesson-nav [data-page="-1"]');
  await ok.waitFor();
  const n = await page.locator('#card .lesson').count();
  expect(n).toBeGreaterThan(1);
  await expect(page.locator('#card .lesson:visible')).toHaveCount(1);
  await expect(count).toHaveText(`1 of ${n}`);
  await expect(ok).toHaveText('Next');
  await expect(back).toBeHidden();
  expect(await scrolls(page)).toBeLessThanOrEqual(1);
  await ok.click();
  await expect(count).toHaveText(`2 of ${n}`);
  await back.click();
  await expect(count).toHaveText(`1 of ${n}`);
  for (let i = 1; i < n; i++) { expect(await scrolls(page)).toBeLessThanOrEqual(1); await ok.click(); }
  await expect(count).toHaveText(`${n} of ${n}`);
  await expect(ok).toHaveText('Got it');
  expect(await scrolls(page)).toBeLessThanOrEqual(1);
  await ok.click();
  await page.waitForFunction(() => (window as any).__game.round && !document.getElementById('card')!.getClientRects().length);
  expect(errors).toEqual([]);
});