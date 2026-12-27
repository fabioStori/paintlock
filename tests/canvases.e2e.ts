import { expect, test, type Page } from '@playwright/test';
import { turnTo } from './parts';
import { readAll } from './lessons';

// New canvases on the doors (v0.111): a Study, a Master copy and an Underpainting, opened by choice.
test.describe.configure({ timeout: 150000 });

const open = async (page: Page, setup: Record<string, string> = {}, query = '') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') errors.push(`${m.text()} ${m.location().url}`); });
  await page.addInitScript((s) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    localStorage.setItem('paintlock.taught', 'true');
    localStorage.setItem('paintlock.settings', '{"lessons":false}');
    for (const [k, v] of Object.entries(s)) localStorage.setItem(k, v);
  }, setup);
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });

test('a Study on a door says what it is, its lesson comes once before it starts, the banner names it, and the pause card keeps it', async ({ page }) => {
  const errors = await open(page, { 'paintlock.settings': '{"lessons":true}' }, '?seed=9&auto=campaign&painting=2&door=study');
  await page.waitForSelector('[data-door]');
  const door = page.locator('[data-door][data-kind="study"]');
  await expect(door).toHaveCount(1);
  await expect(door).toContainText('A Study: smaller, on shorter clocks');
  await expect(door).toContainText('$5');
  // the other door is a plain canvas
  await expect(page.locator('[data-door]:not([data-kind])')).toHaveCount(1);
  await door.click();
  await expect(page.locator('#card [data-lesson="study"]')).toBeVisible();
  await readAll(page);
  await expect(page.locator('#banner')).toContainText('A Study: a smaller canvas on shorter clocks');
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.layout.cells.length)).toBeLessThan(5 * 6);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paintlock.lessons')!))).toContain('study');
  await page.click('#pause');
  await page.locator('#card details.lessons summary').click();
  await expect(page.locator('#card [data-lesson="study"]')).toBeVisible();
  expect(errors).toEqual([]);
});

test('on a small phone at the largest text, the lesson card opens at its top: the new canvas first', async ({ browser }) => {
  const ctx = await browser.newContext({ viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true });
  const page = await ctx.newPage();
  const errors = await open(page, { 'paintlock.settings': '{"lessons":true,"text":1.3}' }, '?seed=9&auto=campaign&painting=2&door=under');
  await page.waitForSelector('[data-door]');
  await page.locator('[data-door][data-kind="under"]').tap();
  await page.waitForSelector('#card [data-lesson="under"]');
  await page.waitForFunction(() => !document.getElementById('card')!.getAnimations({ subtree: true }).length);
  const top = await page.evaluate(() => document.querySelector('#card [data-lesson="under"]')!.getBoundingClientRect().top);
  expect(top).toBeGreaterThanOrEqual(0);
  expect(top).toBeLessThan(640 / 2);
  expect(await page.evaluate(() => document.documentElement.scrollHeight <= innerHeight + 1)).toBe(true); // no page scroll
  expect(errors).toEqual([]);
  await ctx.close();
});

test('on a Master copy the supplies wait: shown greyed, pressing one does nothing and says why', async ({ page }) => {
  // Light from the start: a machine that draws slowly would show the tip about that, and one tip waits for another to go
  const errors = await open(page, { 'paintlock.settings': '{"lessons":false,"graphics":"light"}' }, '?seed=9&auto=campaign&painting=2&door=copy');
  await page.waitForSelector('[data-door]');
  const door = page.locator('[data-door][data-kind="copy"]');
  await expect(door).toContainText('A Master copy: no supplies, no helps');
  await door.click();
  await started(page);
  await expect(page.locator('#boosters .chip.shut').first()).toBeVisible();
  // greyed, not reshaped: the close button's .shut once squashed them to 42 px squares (v0.117)
  const width = () => page.locator('#boosters .chip').first().evaluate((c) => c.getBoundingClientRect().width);
  const greyed = await width();
  await page.evaluate(() => document.querySelectorAll('#boosters .chip').forEach((c) => c.classList.remove('shut')));
  expect(greyed).toBeCloseTo(await width(), 0);
  await page.evaluate(() => document.querySelectorAll('#boosters .chip').forEach((c) => c.classList.add('shut')));
  const before = await page.evaluate(() => (window as any).__game.run.boosters.length);
  expect(before).toBeGreaterThan(0);
  await page.keyboard.press('1'); // the first supply's key; a tap does the same
  await expect(page.locator('#tipbox')).toContainText('No supplies on a Master copy');
  expect(await page.evaluate(() => (window as any).__game.run.boosters.length)).toBe(before);
  expect(await page.evaluate(() => (window as any).__game.round.spec.bare)).toBe(true);
  expect(errors).toEqual([]);
});

test('an Underpainting begins each level with pieces painted in', async ({ page }) => {
  const errors = await open(page, {}, '?seed=9&auto=campaign&painting=2&door=under');
  await page.waitForSelector('[data-door]');
  await page.locator('[data-door][data-kind="under"]').click();
  await started(page);
  expect(await page.evaluate(() => (window as any).__game.round.mods.assist)).toBeGreaterThanOrEqual(3);
  expect(errors).toEqual([]);
});

test('a player from before is offered the new canvases at a campaign’s end, and Your progress counts them', async ({ page }) => {
  const errors = await open(page, { 'paintlock.opened': '"all"' }, '?seed=9&time=1&auto=campaign');
  await page.waitForSelector('[data-door]');
  await page.click('[data-door="0"]');
  await started(page);
  // the clock starts with the first piece
  await page.evaluate(() => { const g = (window as any).__game; g.round.clock = 0.05; });
  const pt = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; return [v.screen(c.members[0], false), v.screen(c.members[0], true)]; });
  await page.mouse.move(pt[0].x, pt[0].y); await page.mouse.down(); await page.mouse.move(pt[1].x, pt[1].y, { steps: 3 }); await page.mouse.up();
  await page.waitForFunction(() => (window as any).__game.round.over, null, { timeout: 60000 });
  await page.waitForSelector('#card > .over', { timeout: 15000 });
  await turnTo(page, 'opens');
  await page.waitForSelector('#card .choose-open');
  const ids = await page.locator('#card .choose-open [data-open-pick]').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.openPick!).sort());
  expect(ids).toEqual(['canvas:copy', 'canvas:study', 'canvas:under']);
  await page.click('#card [data-open-pick="canvas:study"]');
  await expect(page.locator('#card [data-open-pick="canvas:study"]')).toContainText('Open now');
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paintlock.canvases')!))).toEqual(['canvas:study']);
  expect(await page.evaluate(() => JSON.parse(localStorage.getItem('paintlock.opened')!))).toBe('all');
  await page.goto('/');
  await page.waitForSelector('#ledger');
  await page.click('#ledger');
  await expect(page.locator('#card .choose-row')).toContainText('2 kinds of canvas still closed');
  expect(errors).toEqual([]);
});
