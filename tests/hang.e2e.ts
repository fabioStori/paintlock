// v0.124: once the goal is reached the player hangs the painting or paints on, and what else came with it.
import { expect, test, type Page } from '@playwright/test';

test.describe.configure({ timeout: 120_000 });
const PHONE = { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true };
const open = async (page: Page, query = '', settings = '{"lessons":false}') => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((s) => { localStorage.setItem('paintlock.taught', 'true'); if (!localStorage.getItem('paintlock.settings')) localStorage.setItem('paintlock.settings', s); }, settings);
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  return errors;
};
const started = async (page: Page) => { await page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over && !g.round.between; }); await page.waitForTimeout(500); };
/** Drops the first loose piece on its place, by the game's own rules. */
const place = (page: Page) => page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; if (!c || r.between || r.over) return false; r.running = true; r.table.move(c, 0.05, 0); v.apply(() => r.drop(c)); return true; });
/** Reaches the goal with one piece. */
const reach = async (page: Page) => { await page.evaluate(() => { const r = (window as any).__game.round; r.spec.target = r.score + 1; }); await place(page); };
/** Paints the rest of it by hand. */
const paintAll = async (page: Page) => {
  for (let i = 0; i < 120; i++) {
    if (await page.evaluate(() => (window as any).__game.round.over)) break;
    if (!(await place(page))) await page.waitForTimeout(250); else await page.waitForTimeout(20);
  }
  await page.waitForSelector('#card h2 ~ .row #go', { state: 'visible', timeout: 20_000 });
};
const begin = async (page: Page, door = 0) => { await page.click(`[data-door="${door}"]`); await started(page); };
const result = (page: Page) => page.waitForSelector('#card h2 ~ .row #go', { state: 'visible', timeout: 20_000 });
const box = (page: Page, sel: string) => page.evaluate((s) => { const e = document.querySelector<HTMLElement>(s)!, r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, right: r.right, bottom: r.bottom }; }, sel);

test('a player’s first campaign begins at its canvases, and its first painting has no rule', async ({ page }) => {
  await page.addInitScript(() => localStorage.removeItem('paintlock.campaign')); // never set one up
  const errors = await open(page, '?seed=7');
  await page.click('#campaign');
  await expect(page.locator('[data-door]')).toHaveCount(2);
  await expect(page.locator('#card h2')).toHaveText('Painting 1 of 10');
  expect(await page.evaluate(() => { const c = (window as any).__game.camp.c; return [c.first, c.rulesAt() ?? null]; })).toEqual([true, null]);
  await begin(page);
  await expect(page.locator('#cash')).toBeHidden();
  expect(errors).toEqual([]);
});

test('after the goal: the painting stays open, Space hangs it, and the rest places itself', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=campaign');
  await begin(page);
  await reach(page);
  await expect(page.locator('#cash')).toBeVisible();
  await expect(page.locator('#cash')).toContainText('Hang it now');
  await expect(page.locator('#banner')).toContainText('Goal reached!');
  expect(await page.evaluate(() => { const r = (window as any).__game.round; return [r.settled, r.over]; })).toEqual([false, false]);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => (window as any).__game.round.settled);
  await expect(page.locator('#cash')).toBeHidden();
  await result(page);
  await expect(page.locator('#card')).not.toContainText('Painted to the end');
  await expect(page.locator('.hung.gold')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('painting on to the end pays more and hangs in gold', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=campaign');
  await begin(page);
  await reach(page);
  await paintAll(page);
  await expect(page.locator('#card')).toContainText('painted it to the end');
  await expect(page.locator('#card')).toContainText('Painted to the end');
  await expect(page.locator('.hung.gold')).toHaveCount(1);
  expect(errors).toEqual([]);
});

test('left after the goal, it can still be hung or painted on; it pays once', async ({ page }) => {
  const errors = await open(page, '?seed=7');
  await page.click('#campaign');
  await page.click('#go');
  await begin(page);
  await place(page);
  await reach(page);
  const target = await page.evaluate(() => { const g = (window as any).__game, c = g.camp.c; c.canvas.goal = g.round.spec.target; g.camp.save(); return c.canvas.goal; });
  const score = await page.evaluate(() => (window as any).__game.round.score);
  await page.click('#pause');
  await page.click('#quit');
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await started(page);
  expect(await page.evaluate(() => { const r = (window as any).__game.round; return [r.score, r.spec.target, r.hangable, r.settled]; })).toEqual([score, target, true, false]);
  await page.click('#cash');
  await result(page);
  const coins = await page.evaluate(() => (window as any).__game.run.coins);
  await page.reload();
  await page.waitForFunction(() => '__game' in window);
  await page.click('#campaign');
  await expect(page.locator('#card h2')).toContainText('Shop');
  expect(await page.evaluate(() => (window as any).__game.run.coins)).toBe(coins);
  expect(errors).toEqual([]);
});

test('asked while a level changes, it is hung as soon as it can be', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=campaign');
  await begin(page);
  await reach(page);
  while (await place(page));
  await expect(page.locator('#cash')).toBeVisible(); // a frame drawn since the goal
  expect(await page.evaluate(() => (window as any).__game.round.between)).toBe(true);
  await page.keyboard.press('Space');
  await page.waitForFunction(() => (window as any).__game.round.settled, null, { timeout: 15_000 });
  expect(await page.evaluate(() => (window as any).__game.round.painted)).toBe(false);
  await result(page);
  expect(errors).toEqual([]);
});

for (const [name, size] of [['upright', PHONE.viewport], ['on its side', { width: 740, height: 360 }]] as const) {
  test(`on a phone ${name}, in the largest words, Hang it now is a full target that no tip covers`, async ({ browser }) => {
    const context = await browser.newContext({ ...PHONE, viewport: size }), page = await context.newPage();
    const errors = await open(page, '?seed=7&auto=campaign', '{"lessons":false,"text":1.3}');
    await begin(page);
    await reach(page);
    await expect(page.locator('#cash')).toBeVisible();
    const b = await box(page, '#cash');
    expect(b.h).toBeGreaterThanOrEqual(44);
    expect([b.x >= 0, b.y >= 0, b.right <= size.width, b.bottom <= size.height]).toEqual([true, true, true, true]);
    await expect(page.locator('#tipbox')).toContainText('Nothing can be lost now', { timeout: 8000 });
    await page.waitForTimeout(400); // it lands
    const t = await box(page, '#tipbox');
    expect(t.bottom <= b.y + 1 || t.y >= b.bottom - 1 || t.right <= b.x || t.x >= b.right, JSON.stringify({ tip: t, button: b })).toBe(true);
    expect([t.y >= 0, t.bottom <= size.height]).toEqual([true, true]);
    await page.tap('#cash');
    await result(page);
    expect(errors).toEqual([]);
    await context.close();
  });
}

test('a lost campaign offers the Sunday Painter at once, and a finished painting hangs all the same', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=campaign');
  await begin(page);
  await page.evaluate(() => { (window as any).__game.round.spec.target = 1e7; });
  await paintAll(page);
  await expect(page.locator('#card h2')).toContainText('short');
  await expect(page.locator('#card')).toContainText('in a plain frame');
  expect(await page.evaluate(() => Object.values(JSON.parse(localStorage.getItem('paintlock.gallery') ?? '{}')))).toHaveLength(1);
  if (await page.locator('[data-to-view="campaign"]').isVisible()) await page.click('[data-to-view="campaign"]');
  await expect(page.locator('.tracks')).toContainText('1 painting hung this campaign');
  if (await page.locator('[data-to-view="opens"]').isVisible()) await page.click('[data-to-view="opens"]');
  await page.click('#sunday');
  await expect(page.locator('[data-door]')).toHaveCount(2);
  await expect(page.locator('#card')).toContainText('Sunday Painter');
  expect(errors).toEqual([]);
});

test('a won campaign is celebrated before its last card', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=campaign');
  await page.evaluate(() => {
    const { camp } = (window as any).__game, c = camp.c;
    c.gallery = c.art.slice(20, 29).map((a: { id: string }, i: number) => ({ id: a.id, score: 4000, gold: i !== 2, met: true, best: 900 + i, flow: 9 }));
    c.index = 9; c.score = 50_000; c.phase = 'choice'; camp.go();
  });
  await expect(page.locator('[data-door="0"]')).toContainText('the campaign is won');
  await begin(page);
  await reach(page);
  await page.click('#cash');
  await expect(page.locator('.gala h2')).toHaveText('The gallery is complete!', { timeout: 20_000 });
  await expect(page.locator('.gala .hung')).toHaveCount(10);
  // the win is kept already, should the page be closed while the wall is watched
  expect(await page.evaluate(() => [JSON.parse(localStorage.getItem('paintlock.save') ?? 'null'), JSON.parse(localStorage.getItem('paintlock.won') ?? '[]').length, JSON.parse(localStorage.getItem('paintlock.past') ?? '[]').length])).toEqual([null, 1, 1]);
  // the one painting with grey left in it hangs in a grey frame, in the built game too
  expect(await page.locator('.gala .hung.patched img').first().evaluate((i) => getComputedStyle(i).borderImageSource)).toBe('none');
  await page.locator('.gala-wall').click(); // a press hurries it
  await expect(page.locator('.gala.told .gala-facts')).toContainText('9 of 10');
  await expect(page.locator('.gala .hung.up')).toHaveCount(10);
  await page.click('#gala-on');
  await expect(page.locator('#card h2')).toHaveText('The gallery is complete!');
  await expect(page.locator('.gala')).toHaveCount(0);
  await expect(page.locator('#sunday')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('the shop after a boss shows everything on one page, and sells one more hook', async ({ page }) => {
  await page.setViewportSize({ width: 1280, height: 800 });
  const errors = await open(page, '?seed=7&auto=campaign');
  await page.evaluate(() => {
    const { camp } = (window as any).__game, c = camp.c;
    c.index = 3; c.phase = 'shop'; c.canvas = null; c.gift = ['wheel', 'stamp'];
    Object.assign(c.run, { coins: 30, curios: ['encore', 'clean', 'thread'], boosters: ['knife', 'ice'] });
    c.run.openShop(); camp.go();
  });
  await expect(page.locator('[data-take]')).toHaveCount(2);
  await expect(page.locator('#card.paged')).toHaveCount(0);
  const room = await page.evaluate(() => (window as any).__game.run.toolSlots);
  await page.click('[data-counter=hook]');
  expect(await page.evaluate(() => { const { run } = (window as any).__game; return [run.toolSlots, run.coins]; })).toEqual([room + 1, 12]);
  await expect(page.locator('[data-counter=hook]')).toHaveCount(0);
  expect(errors).toEqual([]);
});

test('a tool beside the table says how it stands', async ({ page }) => {
  const errors = await open(page, '?seed=7&auto=campaign&curios=encore,varnishing');
  await begin(page);
  const chip = (id: string) => page.locator(`#curios .chip[data-id="${id}"]`);
  await expect(chip('encore').locator('.state')).toHaveText('3');
  await expect(chip('varnishing')).toHaveClass(/rest/);
  for (let i = 0; i < 3; i++) { await place(page); await page.waitForTimeout(150); }
  await expect(chip('encore')).toHaveClass(/rest/);
  await expect(chip('encore').locator('.now')).toContainText('At rest until the next level');
  expect(errors).toEqual([]);
});
