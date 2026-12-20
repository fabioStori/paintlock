import { expect, test, type Page } from '@playwright/test';

// The start of a campaign in four steps (v0.114): every step fits every screen with nothing to scroll; End campaign; News closes from the top.
test.describe.configure({ timeout: 150000 });

const SIZES = [['a phone', 412, 800, true, 1.3], ['a small phone', 360, 640, true, 1.3], ['a phone on its side', 800, 412, true, 1.3], ['a small phone on its side', 640, 360, true, 1.3], ['a desktop', 1280, 800, false, 1], ['a laptop, largest text', 1280, 720, false, 1.3]] as const;
const open = async (page: Page, kept: Record<string, string> = {}, query = '') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    localStorage.setItem('paintlock.taught', 'true');
    localStorage.setItem('paintlock.settings', '{"lessons":false}');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, kept);
  await page.goto('/' + query);
  await page.waitForSelector('#campaign');
  return errors;
};
/** What does not fit: anything past the card, words past their panel, a target under 44 px for a finger. */
const misfits = (page: Page, finger: boolean) => page.evaluate((finger) => {
  const out: string[] = [], card = document.getElementById('card')!, c = card.getBoundingClientRect(), shown = (e: Element) => e.getClientRects().length > 0 && getComputedStyle(e).display !== 'none';
  const name = (e: Element) => `${e.tagName} ${(e.textContent ?? '').trim().slice(0, 25)}`, past = (q: DOMRect, b: DOMRect) => q.right > b.right + 1 || q.left < b.left - 1 || q.bottom > b.bottom + 1 || q.top < b.top - 3;
  if (card.scrollHeight > card.clientHeight + 1) out.push('the card scrolls');
  for (const e of card.querySelectorAll('.setup *')) {
    if (!shown(e) || e.closest('svg') || e.closest('.rules.own')) continue; // the thirteen rules of Your own may scroll, as settings do
    const q = e.getBoundingClientRect();
    if (past(q, c)) out.push('past the card: ' + name(e));
    const box = e.parentElement!.closest('.setup-tell, .ladder, .easy, .setup-how, .setup-foot, .setup-pick');
    if (box && past(q, box.getBoundingClientRect())) out.push('past its box: ' + name(e));
    if (finger && e.tagName === 'BUTTON' && (q.width < 43.5 || q.height < 43.5)) out.push(`small: ${name(e)} ${Math.round(q.width)}x${Math.round(q.height)}`);
  }
  const foot = card.querySelector('.setup-foot')!.getBoundingClientRect();
  if (foot.height > 80) out.push('the buttons are stretched');
  return out;
}, finger);

for (const [where, w, h, finger, text] of SIZES) test(`every step of a new campaign fits ${where}, nothing scrolls`, async ({ browser }) => {
  for (const kept of [
    { 'paintlock.opened': '[]' }, // a new player
    { 'paintlock.won': '["water","monet","gold","red","blue"]', 'paintlock.step': '8', 'paintlock.paintbox': '["glue","block"]', 'paintlock.campaign': '{"difficulty":"studio","step":8,"collection":"vangogh","start":"mosaicist"}' },
  ] as Record<string, string>[]) {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(finger ? { hasTouch: true, isMobile: true } : {}) }), page = await ctx.newPage(), found: string[] = [];
    const errors = await open(page, { ...kept, 'paintlock.settings': JSON.stringify({ lessons: false, text }) });
    await page.click('#campaign');
    await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
    const look = async (what: string) => found.push(...(await misfits(page, finger)).map((m) => `${what}: ${m}`));
    await look('first');
    for (const step of ['paintings', 'painter', 'seal', 'difficulty']) {
      await page.click(`[data-to="${step}"]`);
      await look(step);
      const keys = await page.locator('.setup-pick').evaluateAll((bs) => bs.map((b) => { const d = (b as HTMLElement).dataset, k = Object.keys(d)[0]!; return `[data-${k}="${d[k]}"]`; }));
      for (const k of keys) { await page.locator('.setup-pick' + k).dispatchEvent('click'); await look(`${step} ${k}`); }
    }
    for (const level of ['sunday', 'own']) { await page.click(`[data-level="${level}"]`); await look(level); }
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
    await ctx.close();
  }
});

test('the steps go on and back, keep what was chosen, and Start now begins from any of them', async ({ page }) => {
  const errors = await open(page, { 'paintlock.campaign': '{"collection":"water"}' });
  await page.click('#campaign');
  const now = page.locator('.setup-steps [aria-current]');
  await expect(now).toContainText('Waters');
  await page.click('[data-go="1"]');
  await expect(now).toContainText('Painter');
  await page.click('[data-start="apprentice"]');
  await page.click('[data-go="1"]');
  await expect(now).toContainText('Seal');
  await page.click('[data-go="-1"]');
  await expect(now).toContainText('The Apprentice');
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  expect(await page.evaluate(() => { const c = (window as any).__game.camp.c; return [c.collection, c.start]; })).toEqual(['water', 'apprentice']);
  expect(errors).toEqual([]);
});

test('the thirteen rules of Your own stay where they were scrolled to', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true }), page = await ctx.newPage();
  await open(page);
  await page.click('#campaign');
  await page.click('[data-to="difficulty"]');
  await page.click('[data-level="own"]');
  await page.locator('[data-rule="encore,1"]').scrollIntoViewIfNeeded();
  const at = () => page.evaluate(() => document.querySelector('.rules.own')!.scrollTop), was = await at();
  expect(was).toBeGreaterThan(50);
  await page.click('[data-rule="encore,1"]');
  expect(Math.abs(await at() - was)).toBeLessThan(3);
  await expect(page.locator('.setup-sum')).toContainText('The whole gallery · Bare canvas · No seal');
  await ctx.close();
});

test('a friend asked for in a campaign that was ended does not come into the next one', async ({ page }) => {
  await open(page);
  await page.click('#campaign');
  await page.click('#go');
  await page.click('[data-door="0"]');
  await started(page);
  await page.click('#pause');
  await page.click('#friend-next');
  await page.click('#end-campaign');
  await page.waitForTimeout(500);
  await page.click('#end-campaign');
  await page.click('#campaign');
  await page.click('#go');
  await expect(page.locator('[data-door]')).not.toHaveCount(0);
  expect(await page.evaluate(() => (window as any).__game.camp.friendNext)).toBe(false);
});

const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
test('End campaign on the pause card asks twice; with nothing hung it goes back to the menu, the save gone', async ({ page }) => {
  const errors = await open(page, {}, '?auto=campaign').catch(async () => []);
  await page.click('[data-door="0"]');
  await started(page);
  await page.click('#pause');
  await page.evaluate(() => { const b = document.getElementById('end-campaign')!; b.click(); b.click(); }); // a double-click does not end it
  await expect(page.locator('#end-campaign')).toHaveText('End it? Press again');
  expect(await page.evaluate(() => localStorage.getItem('paintlock.save'))).not.toBe('null');
  await expect(page.locator('#end-campaign')).toBeVisible();
  await page.waitForTimeout(500);
  await page.click('#end-campaign');
  await expect(page.locator('#campaign')).toContainText('Start the campaign');
  expect(await page.evaluate(() => [localStorage.getItem('paintlock.save'), localStorage.getItem('paintlock.midlevel')].map((x) => x === null || x === 'null'))).toEqual([true, true]);
  await page.click('#campaign');
  await page.click('#go');
  await page.waitForSelector('[data-door]'); // a new one begins
  expect(errors).toEqual([]);
});
for (const from of ['the pause card', 'Your progress']) test(`with paintings hung, End campaign from ${from} counts as a campaign that ended`, async ({ page }) => {
  await open(page, { 'paintlock.opened': '[]' });
  await page.click('#campaign');
  await page.click('#go');
  await page.evaluate(() => { const g = (window as any).__game, c = g.camp.c; c.gallery = [{ id: c.art[0].id, score: 500, gold: true, met: true }]; c.score = 500; c.run.curios = ['glue']; c.index = 1; });
  await page.click('[data-door="0"]');
  await started(page);
  await page.click('#pause');
  if (from === 'Your progress') {
    await page.click('#quit');
    await page.click('#ledger');
  }
  await page.click('#end-campaign');
  await page.waitForTimeout(500);
  await page.click('#end-campaign');
  await expect(page.locator('#card h2').first()).toHaveText('Campaign ended');
  expect(await page.evaluate(() => document.getElementById('card')!.scrollTop)).toBe(0); // it opens at its top
  await expect(page.locator('#card')).toContainText('You ended it with 1 painting hung');
  await expect(page.locator('#card [data-open-pick]')).toHaveCount(3);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paintlock.paintbox')!))).toContain('glue');
  await page.click('#home');
  await expect(page.locator('#campaign')).toContainText('Start the campaign');
});

for (const [w, h, finger] of [[360, 640, true], [800, 412, true], [1280, 800, false]] as const) test(`News closes from the top, always in sight, at ${w}x${h}`, async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(finger ? { hasTouch: true, isMobile: true } : {}) }), page = await ctx.newPage();
  await open(page, { 'paintlock.settings': '{"lessons":false,"text":1.3}' });
  await page.click('#patches');
  await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
  const where = () => page.evaluate(() => { const r = document.getElementById('home')!.getBoundingClientRect(); return { top: r.top, bottom: r.bottom, size: Math.min(r.width, r.height) }; });
  const at = await where();
  expect(at.top).toBeGreaterThanOrEqual(0);
  expect(at.bottom).toBeLessThan(h / 3);
  expect(at.size).toBeGreaterThanOrEqual(44);
  expect(await page.evaluate(() => { const p = document.querySelector('.patches')!; p.scrollTop = 5000; return p.scrollTop > 100 && document.getElementById('card')!.scrollTop === 0; })).toBe(true);
  expect(await where()).toEqual(at);
  await page.click('#home');
  await expect(page.locator('#card')).toBeHidden();
  await ctx.close();
});
