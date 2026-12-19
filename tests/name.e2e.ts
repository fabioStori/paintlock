import { expect, test } from '@playwright/test';

// The game is Paintlock from v0.113; saves under the old name are cleared and nothing else is.
test('the game is called Paintlock, and a save from Interlock starts afresh', async ({ browser }) => {
  const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] } }), page = await ctx.newPage();
  await page.addInitScript(() => { if (sessionStorage.getItem('set')) return; sessionStorage.setItem('set', '1'); localStorage.setItem('interlock.gallery', '{"irises":"gold"}'); localStorage.setItem('interlock.taught', 'true'); localStorage.setItem('another.page', 'kept'); localStorage.setItem('paintlock.taught', 'true'); });
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await expect(page).toHaveTitle('Paintlock');
  await expect(page.locator('.home-title')).toHaveText('Paintlock');
  await expect(page.locator('.home-sub')).toHaveText(/^0 of /);
  const keys = await page.evaluate(() => Object.keys(localStorage));
  expect(keys.filter((k) => k.startsWith('interlock.'))).toEqual([]);
  expect(keys).toEqual(expect.arrayContaining(['another.page', 'paintlock.taught']));
  await expect(page.locator('#daily-closed, #arcade-closed, #custom-closed')).toHaveCount(3);
  // News is marked until it is read, for it says why the gallery is empty
  await expect(page.locator('#patches .home-new')).toHaveText('New');
  await page.click('#patches');
  await expect(page.locator('.patches')).toContainText('nothing saved as Interlock is kept');
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await expect(page.locator('#patches')).toHaveText('News');
  await ctx.close();
});

for (const [w, h, size] of [[360, 640, 1.3], [412, 800, 1.3], [800, 412, 1.3], [1280, 800, 1]] as const) {
  test(`the mark on News fits the menu at ${w}x${h}`, async ({ browser }) => {
    const ctx = await browser.newContext({ storageState: { cookies: [], origins: [] }, viewport: { width: w, height: h } }), page = await ctx.newPage();
    await page.addInitScript((s) => { localStorage.setItem('interlock.best', '1'); localStorage.setItem('paintlock.taught', 'true'); localStorage.setItem('paintlock.settings', JSON.stringify({ text: s })); }, size);
    await page.goto('/');
    await page.waitForSelector('#patches .home-new');
    const at = await page.evaluate(() => {
      const box = (q: string) => document.querySelector(q)!.getBoundingClientRect(), title = document.createRange();
      title.selectNodeContents(document.querySelector('.home-title')!);
      const news = box('#patches'), mark = box('#patches .home-new'), last = box('#prefs');
      return { ts: getComputedStyle(document.documentElement).getPropertyValue('--ts'), gap: news.left - title.getBoundingClientRect().right, inside: mark.top >= news.top && mark.bottom <= news.bottom && mark.left >= news.left && mark.right <= news.right, bottom: innerHeight - last.bottom, tall: news.height };
    });
    if (size > 1) expect(Number(at.ts)).toBeGreaterThan(1);
    expect(at.gap).toBeGreaterThan(0);
    expect(at.inside).toBe(true);
    expect(at.bottom).toBeGreaterThanOrEqual(0);
    expect(at.tall).toBeGreaterThanOrEqual(44);
    await ctx.close();
  });
}
