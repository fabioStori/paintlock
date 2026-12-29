import { expect, test, type Browser, type Page } from '@playwright/test';
import { hang, pastGala } from './finish';
import { readAll } from './lessons';
import { said } from './words';

// The crowded cards show one part at a time where the screen is too small for all (v0.118): a painting's result, the shop and a
// campaign's last card. At the largest text, on every screen, nothing on them has to be scrolled to, runs off the screen, lies on
// other words or is cut, and what is pressed is a finger's size. Also the doors for two, and Arcade's four picks.
test.describe.configure({ timeout: 150_000 });

const SIZES = {
  'a phone': { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true },
  'a small phone': { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true },
  'a phone on its side': { viewport: { width: 800, height: 412 }, hasTouch: true, isMobile: true },
  'a desktop': { viewport: { width: 1280, height: 800 } },
} as const;
type Size = keyof typeof SIZES;

const open = async (browser: Browser, size: Size, query: string, more: Record<string, string> = {}, text = 1.3) => {
  const page = await (await browser.newContext(SIZES[size])).newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, { 'paintlock.taught': 'true', 'paintlock.arcadeSkip': 'true', 'paintlock.opened': '"all"', 'paintlock.settings': JSON.stringify({ lessons: false, text }), ...more });
  await page.goto('/' + query);
  await page.waitForFunction(() => '__game' in window);
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
};
const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
const slam = async (page: Page) => {
  const pt = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; return c && !r.between && !r.over ? [v.screen(c.members[0], false), v.screen(c.members[0], true)] : null; });
  if (!pt) return;
  await page.mouse.move(pt[0].x, pt[0].y);
  await page.mouse.down();
  await page.mouse.move((pt[0].x + pt[1].x) / 2, (pt[0].y + pt[1].y) / 2);
  await page.mouse.move(pt[1].x, pt[1].y);
  await page.mouse.up();
};
/** Wins the painting in play at once, as far as its result. */
const win = async (page: Page) => {
  await started(page);
  await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
  await slam(page);
  await hang(page);
  await page.waitForSelector('#card .result #go', { timeout: 40_000 });
};

/** What cannot be read or pressed on the card as it stands, in plain words; empty when all can. */
const problems = (page: Page, where: string): Promise<string[]> => page.evaluate((where) => {
  const card = document.getElementById('card')!, out: string[] = [], finger = document.body.classList.contains('touch');
  const shown = (e: Element) => {
    if (e.closest('details:not([open])') && !e.closest('summary')) return false;
    for (let p: Element | null = e; p; p = p.parentElement) { const s = getComputedStyle(p); if (s.display === 'none' || s.visibility === 'hidden' || +s.opacity < 0.05) return false; }
    const r = e.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const name = (e: Element) => `"${(e.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 34) || e.id || e.className}"`;
  if (card.scrollHeight > card.clientHeight + 1) out.push(`${where}: the card scrolls, ${card.scrollHeight - card.clientHeight} px`);
  for (const v of card.querySelectorAll('.view')) if (shown(v) && getComputedStyle(v).display !== 'contents' && v.scrollHeight > v.clientHeight + 1) out.push(`${where}: a part scrolls, ${v.scrollHeight - v.clientHeight} px`);
  // each piece of text on its own: the smallest boxes that hold words
  const words = [...card.querySelectorAll('h2, h3, p, b, small, span, dt, dd, li, em, summary, button')].filter((e) => shown(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent!.trim()));
  const boxes = words.map((e) => { const range = document.createRange(); range.selectNodeContents(e); return { e, r: range.getBoundingClientRect(), lines: [...range.getClientRects()].filter((q) => q.width > 1) }; });
  for (const { e, r } of boxes) {
    if (r.left < -1 || r.right > innerWidth + 1 || r.top < -1 || r.bottom > innerHeight + 1) out.push(`${where}: ${name(e)} runs off the screen`);
    if (getComputedStyle(e).display !== 'inline' && !e.closest('.tile') && e.scrollWidth > e.clientWidth + 2) out.push(`${where}: ${name(e)} is cut`);
  }
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) {
    const a = boxes[i]!, b = boxes[j]!;
    if (a.e.contains(b.e) || b.e.contains(a.e) || a.e.closest('.tile, .n') || b.e.closest('.tile, .n')) continue;
    // line by line, and the letters only: a line's box is taller than its letters, so tight lines touch without harm
    const meet = a.lines.some((p) => b.lines.some((q) => Math.min(p.right, q.right) - Math.max(p.left, q.left) > 2 && Math.min(p.bottom - p.height * 0.22, q.bottom - q.height * 0.22) - Math.max(p.top + p.height * 0.22, q.top + q.height * 0.22) > 1));
    if (meet) out.push(`${where}: ${name(a.e)} lies on ${name(b.e)}`);
  }
  // a button's own paper hides words too, even where the letters don't touch
  for (const b of card.querySelectorAll('button')) if (shown(b)) for (const w of boxes) {
    if (b.contains(w.e) || w.e.contains(b) || w.e.closest('.tile, .n')) continue;
    const r = b.getBoundingClientRect();
    if (w.lines.some((q) => Math.min(r.right, q.right) - Math.max(r.left, q.left) > 2 && Math.min(r.bottom, q.bottom - q.height * 0.22) - Math.max(r.top, q.top + q.height * 0.22) > 1)) out.push(`${where}: ${name(b)} covers ${name(w.e)}`);
  }
  if (finger) for (const b of card.querySelectorAll('button')) if (shown(b) && b.getBoundingClientRect().height < 43.5) out.push(`${where}: ${name(b)} is ${Math.round(b.getBoundingClientRect().height)} px tall`);
  return out;
}, where);
const settled = async (page: Page) => { await page.waitForFunction(() => !document.getElementById('card')!.getAnimations().length); await page.waitForTimeout(250); };
/** Reads every part of the card, by its tabs where it has them. */
const read = async (page: Page, where: string): Promise<string[]> => {
  await settled(page);
  const tabs = await page.locator('#card [data-to-view]:visible').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.toView!)), found: string[] = [];
  if (!tabs.length) return problems(page, where);
  for (const t of tabs) {
    await page.click(`#card [data-to-view="${t}"]`);
    await expect(page.locator(`#card [data-to-view="${t}"]`)).toHaveAttribute('aria-pressed', 'true');
    found.push(...await problems(page, `${where}, ${t}`));
  }
  await page.click(`#card [data-to-view="${tabs[0]}"]`);
  return found;
};

for (const size of Object.keys(SIZES) as Size[]) {
  test(`a painting's result and the shop fit ${size}, every part of them`, async ({ browser }) => {
    const { page, errors } = await open(browser, size, '?seed=12&auto=campaign'), found: string[] = [];
    await page.click('[data-door="0"]');
    await win(page);
    found.push(...await read(page, 'the result'));
    // the painting is never hidden, nor shrunk to a stamp
    expect(await page.locator('#card .result-art .hung img').evaluate((i) => i.getBoundingClientRect().height)).toBeGreaterThan(80);
    await page.evaluate(() => { (window as any).__game.camp.c.run.coins = 40; });
    await page.click('#go');
    await page.waitForSelector('#slots', { state: 'attached' });
    found.push(...await read(page, 'the shop'));
    await page.click('[data-shelf] >> nth=0');
    found.push(...await read(page, 'the shop, a shelf open'));
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test(`a campaign's last card fits ${size}, every part of it`, async ({ browser }) => {
    const { page, errors } = await open(browser, size, '?seed=9&time=1&curios=glue,hot,solo&auto=campaign', { 'paintlock.opened': '["daily","arcade","custom"]' });
    await page.click('[data-door="0"]');
    await started(page);
    await slam(page);
    await page.waitForSelector('#card > .over', { timeout: 40_000 });
    expect(await read(page, 'the campaign over')).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  test(`the doors for two and what the pair is told fit ${size}`, async ({ browser }) => {
    const { page, errors } = await open(browser, size, '?auto=duo&seed=7&acts=halves,relay,sweep'), found: string[] = [];
    await page.waitForSelector('.duo-plan');
    found.push(...await read(page, 'the doors for two'));
    for (const id of ['#swap-parts', '#quit', '#alone']) await expect(page.locator(id)).toBeVisible();
    await expect(page.locator('#card .camp-head')).toContainText(said('Either of you may choose a canvas.').slice(0, 20));
    await page.click('[data-door="0"]');
    await readAll(page);
    await win(page);
    found.push(...await read(page, 'the result for two'));
    await page.click('#go');
    await page.waitForSelector('.duo-bar', { state: 'attached' });
    await page.click('[data-shelf] >> nth=0');
    await expect(page.locator('#undo')).toBeVisible();
    found.push(...await read(page, 'the shop for two'));
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });
}

/** Paintings hung earlier in the campaign, without playing them. */
const hung = (page: Page, n: number) => page.evaluate((n) => { const c = (window as any).__game.camp.c; c.gallery = c.art.slice(3, 3 + n).map((a: { id: string }, i: number) => ({ id: a.id, score: 4000 + i, gold: i % 3 !== 1, met: true })); }, n);
for (const size of Object.keys(SIZES) as Size[]) {
  test(`a campaign won with every painting hung fits ${size}`, async ({ browser }) => {
    const { page, errors } = await open(browser, size, '?seed=12&painting=10&curios=glue,hot,solo,corner,frame&auto=campaign');
    await page.waitForSelector('[data-door]');
    await hung(page, 9);
    await page.click('[data-door="0"]');
    await started(page);
    await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
    await slam(page);
    await hang(page);
    await page.waitForSelector('.gala.told .hung.up:nth-child(10)', { timeout: 60_000 });
    await page.waitForTimeout(700); // its last words have come up
    expect(await read(page, 'the celebration')).toEqual([]);
    await pastGala(page);
    await page.waitForSelector('#card > .over .abyme', { timeout: 40_000, state: 'attached' });
    await page.waitForTimeout(3300); // the wall draws back into view
    expect(await read(page, 'the campaign won')).toEqual([]);
    expect(errors).toEqual([]);
    await page.context().close();
  });

  // finished, but short of its goal: the line about its plain frame, the Sunday Painter's button and three things to choose from (v0.124)
  test(`a campaign lost with its painting finished fits ${size}, at every size of text`, async ({ browser }) => {
    for (const text of [1, 1.15, 1.3]) {
      const { page, errors } = await open(browser, size, '?seed=9&curios=glue,hot&auto=campaign', { 'paintlock.opened': '["daily","arcade","custom"]' }, text);
      await page.click('[data-door="0"]');
      await started(page);
      await page.evaluate(() => { const r = (window as any).__game.round; r.spec.target = 1e7; r.level = r.spec.levels.length - 1; }); // its last level, so one section is enough
      for (let i = 0; i < 80 && !(await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; if (!c || r.over || r.between) return r.over; r.running = true; r.table.move(c, 0.05, 0); v.apply(() => r.drop(c)); return r.over; })); i++) await page.waitForTimeout(20);
      await page.waitForSelector('#card > .over #sunday', { timeout: 40_000 });
      expect(await read(page, `lost at text ${text}`)).toEqual([]);
      expect(errors).toEqual([]);
      await page.context().close();
    }
  });

  test(`a campaign lost late, with many tools to keep, fits ${size}`, async ({ browser }) => {
    test.setTimeout(300_000); // its levels run out on game time, which crawls where there is no graphics card
    const late = await open(browser, size, '?seed=9&painting=8&time=1&curios=glue,hot,solo,corner,frame&auto=campaign', { 'paintlock.settings': JSON.stringify({ lessons: false, text: 1.3, graphics: 'light' }) });
    await late.page.waitForSelector('[data-door]');
    await hung(late.page, 7);
    await late.page.click('[data-door="0"]');
    await started(late.page);
    await slam(late.page);
    await late.page.waitForSelector('#card > .over', { timeout: 200_000 });
    // which tools are kept is a choice still to make: a dot says so, until it is looked at
    const keep = late.page.locator('[data-to-view="keep"]');
    if (await keep.isVisible()) await expect(keep).toHaveClass(/waits/);
    expect(await read(late.page, 'the campaign lost late')).toEqual([]);
    if (await keep.isVisible()) await expect(keep).toHaveClass(/seen/);
    expect(late.errors).toEqual([]);
    await late.page.context().close();
  });

  test(`the shop on two devices fits ${size}, and says how the other player stands`, async ({ browser }) => {
    const { page: a, errors } = await open(browser, size, '?duo=tab&seed=11&target=1&auto=campaign');
    await a.waitForSelector('#friend-joins', { state: 'attached' });
    await a.goto('/?duo=tab&seed=11&target=1');
    await a.waitForFunction(() => '__game' in window);
    await a.click('#duo');
    await a.fill('#me', 'Annabella');
    await a.click('#host-net');
    const code = (await a.locator('#card .code').textContent())!.trim(), b = await a.context().newPage();
    await b.addInitScript(() => localStorage.setItem('paintlock.duo.names', JSON.stringify({ me: 'Bartholomew', friend: 'x' })));
    await b.goto(`/?duo=tab&join=${code}`);
    await b.waitForSelector('[data-door="0"]');
    await a.bringToFront();
    await a.click('[data-door="0"]');
    for (const p of [b, a]) { await p.bringToFront(); await p.waitForSelector('#lesson-ok'); await readAll(p); }
    await win(a);
    await a.click('#go');
    await a.waitForSelector('.duo-bar', { state: 'attached' });
    await a.click('[data-shelf] >> nth=0');
    await expect(a.locator('.duo-bar .who:not(.me)')).toContainText('Bartholomew');
    await expect(a.locator('.duo-bar .who:not(.me)')).toBeVisible();
    await expect(a.locator('#undo')).toBeVisible();
    expect(await read(a, 'the shop on two devices')).toEqual([]);
    expect(errors).toEqual([]);
    await a.context().close();
  });
}

test('a shop in parts, by the keys: a tool moves twice, its panel is reached, and the focus is never lost', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a small phone', '?seed=5&painting=2&curios=glue,hot,solo&auto=campaign');
  await page.click('[data-door="0"]');
  await win(page);
  await page.evaluate(() => { (window as any).__game.camp.c.run.coins = 60; });
  await page.click('#go');
  await page.click('[data-to-view="mine"]');
  const tools = () => page.evaluate(() => [...(window as any).__game.camp.c.run.curios]), at = () => page.evaluate(() => { const e = document.activeElement as HTMLElement; return e.dataset.polish ? `polish ${e.dataset.polish}` : e.dataset.sell ? `sell ${e.dataset.sell}` : e.dataset.slotId ?? e.id; });
  await page.focus('[data-tool="0"]');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  expect(await tools()).toEqual(['hot', 'solo', 'glue']);
  expect(await at()).toBe('tool-glue');
  // Enter goes on to what can be done with it; polished, the focus stays there
  await page.keyboard.press('Enter');
  expect(await at()).toBe('polish glue');
  await page.keyboard.press('Enter');
  await expect(page.locator('.slot-tell')).toContainText(said('Strong Glue'));
  expect(['polish glue', 'tool-glue']).toContain(await at());
  // the card arranged once more, as when a font comes late or the phone is turned: still there
  await page.focus('.slot-tell [data-sell]');
  await page.evaluate(() => { dispatchEvent(new Event('resize')); });
  await page.waitForTimeout(200);
  expect(await at()).toBe('sell curio,2');
  // a supply is reached and sold the same way, and the focus goes on to something in the shop
  await page.focus('[data-slot-id^="supply-"] >> nth=0');
  await page.keyboard.press('Enter');
  expect(await at()).toBe('sell booster,0');
  await page.keyboard.press('Enter');
  expect(await page.evaluate(() => document.getElementById('card')!.contains(document.activeElement) && document.activeElement!.id !== 'card')).toBe(true);
  expect(await at()).not.toContain('sell');
  // a tool dragged is a picture, not its words spilling out
  const from = (await page.locator('[data-tool="0"] .grab').boundingBox())!;
  await page.mouse.move(from.x + 20, from.y + 20);
  await page.mouse.down();
  await page.mouse.move(from.x + 50, from.y + 24, { steps: 4 });
  const ghost = page.locator('.ghost');
  await expect(ghost).toBeVisible();
  expect(await ghost.evaluate((g) => [g.scrollWidth - g.clientWidth <= 8, getComputedStyle(g.querySelector('.about') ?? document.createElement('i')).display !== 'contents'])).toEqual([true, true]);
  await page.mouse.up();
  expect(errors).toEqual([]);
  await page.context().close();
});

for (const [size, text] of [['a desktop', 1], ['a desktop', 1.3], ['a phone', 1], ['a phone', 1.3], ['a small phone', 1.3], ['a phone on its side', 1.3]] as [Size, number][]) test(`all four of Arcade's picks are whole on ${size} at text ${text}`, async ({ browser }) => {
  const { page, errors } = await open(browser, size, '?seed=4&target=1&auto=1', {}, text);
  await started(page);
  await slam(page);
  await page.click('#cash');
  await page.waitForSelector('[data-pick]');
  await settled(page);
  expect(await problems(page, 'the picks')).toEqual([]);
  const out = await page.locator('[data-pick]').evaluateAll((bs) => { const c = document.getElementById('card')!.getBoundingClientRect(); return bs.map((b) => b.getBoundingClientRect()).filter((r) => r.left < c.left || r.right > c.right || r.bottom > c.bottom).length; });
  expect([await page.locator('[data-pick]').count(), out]).toEqual([4, 0]);
  expect(errors).toEqual([]);
  await page.context().close();
});

test('a font that comes after the card, as on a slow line, still leaves it fitting', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a small phone', '?seed=12&auto=campaign');
  await page.click('[data-door="0"]');
  await started(page);
  // the title's own font comes late, and what stands in for it is so narrow that the title takes one line instead of two
  let late = 0, release = () => {};
  const card = new Promise<void>((go) => { release = go; });
  // asked for only when the title is drawn, and sent once the card is up; the title is held narrow, so any painting's name wraps in it
  await page.route('**/late.woff2', async (r) => { late++; await card; await r.fulfill({ path: 'node_modules/@fontsource/fraunces/files/fraunces-latin-600-normal.woff2' }); });
  await page.addStyleTag({ content: '@font-face { font-family: Late; src: url(/late.woff2) format("woff2"); font-display: swap; } @font-face { font-family: Narrow; src: local("Arial"), local("Liberation Sans"), local("DejaVu Sans"); size-adjust: 55%; } .result .result-art figcaption b { font-family: Late, Narrow, sans-serif !important; max-width: 240px; }' });
  await win(page);
  const title = page.locator('#card .result-art figcaption b'), tall = () => title.evaluate((e) => (e as HTMLElement).offsetHeight), before = await tall();
  release();
  await page.waitForFunction(() => document.fonts.status === 'loaded', null, { timeout: 20_000 });
  await page.waitForTimeout(400);
  expect([late > 0, await tall() > before]).toEqual([true, true]); // it did come late, and the title grew
  expect(await read(page, 'the result')).toEqual([]);
  expect(errors).toEqual([]);
  await page.context().close();
});
test('a first boss beaten, at the usual text size on a phone: what is new can be read and pressed', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a phone', '?seed=12&painting=4&auto=campaign', { 'paintlock.opened': '["daily","arcade","custom"]' }, 1);
  await page.click('[data-door="0"]');
  await win(page);
  await expect(page.locator('#card .unlock .quiet').first()).toBeAttached(); // Wear it
  expect(await read(page, 'the boss beaten')).toEqual([]);
  expect(errors).toEqual([]);
  await page.context().close();
});

test('the doors name the step of the ladder, as the setup does', async ({ browser }) => {
  const { page } = await open(browser, 'a desktop', '?seed=12', { 'paintlock.step': '3' }, 1);
  await page.click('#campaign');
  await page.click('[data-to="difficulty"]');
  const name = await page.locator('#card .ladder b').first().textContent();
  expect(name).toContain(said('Step {0}').replace('{0}', '3'));
  await page.click('#go');
  await page.waitForSelector('[data-door]');
  await expect(page.locator('.camp-head .which')).toHaveText(name!);
  await page.context().close();
});

test('a shop on a phone: a tool pressed is told about, polished and sold there, and the shop stays on the part being used', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a phone', '?seed=5&painting=2&curios=glue,hot,solo&auto=campaign');
  await page.click('[data-door="0"]');
  await win(page);
  await page.evaluate(() => { (window as any).__game.camp.c.run.coins = 60; });
  await page.click('#go');
  await page.click('[data-to-view="mine"]');
  const tell = page.locator('.slot-tell'), run = () => page.evaluate(() => { const r = (window as any).__game.camp.c.run; return { tools: [...r.curios], hot: r.level('hot') }; });
  await expect(tell).toContainText(said('Strong Glue'));
  await page.tap('[data-tool="1"]');
  await expect(tell).toContainText(said('Wet on Wet'));
  await expect(page.locator('[data-tool="1"]')).toHaveClass(/told/);
  await tell.locator('[data-polish]').tap();
  expect((await run()).hot).toBe(2);
  await expect(page.locator('[data-to-view="mine"]')).toHaveAttribute('aria-pressed', 'true');
  await expect(tell).toContainText(said('Wet on Wet')); // still the one being worked on
  // moved to another place, it is still the one told about
  await page.focus('[data-tool="1"]');
  await page.keyboard.press('ArrowRight');
  expect((await run()).tools).toEqual(['glue', 'solo', 'hot']);
  await expect(tell).toContainText(said('Wet on Wet'));
  await tell.locator('[data-sell]').tap();
  expect((await run()).tools).toEqual(['glue', 'solo']);
  await expect(tell).toBeVisible();
  // turned on its side and back, every tool keeps its words
  await page.setViewportSize({ width: 800, height: 412 });
  await expect(tell).toBeVisible();
  await page.setViewportSize({ width: 412, height: 800 });
  await page.tap('[data-tool="0"]');
  await expect(tell).toContainText(said('Strong Glue'));
  expect(errors).toEqual([]);
  await page.context().close();
});

test('the shop’s tour turns to the part it tells about', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a small phone', '');
  await page.click('#menu [data-guide]');
  await page.evaluate(() => { const b = document.querySelector<HTMLElement>('#guide [data-try]')!; b.dataset.try = '2'; b.click(); }); // the tutorial's third part, which begins in the shop
  await page.waitForSelector('#tour-again');
  await page.click('#tour-again');
  const lit = async () => { const h = (await page.locator('#tour .hole').boundingBox())!, t = (await page.locator('#tour .tip').boundingBox())!; return h.width > 40 && h.height > 30 && h.y > -10 && h.y + h.height < 660 && t.y >= 0 && t.y + t.height <= 640; };
  const at: string[] = [];
  for (let i = 0; i < 4; i++) {
    at.push((await page.locator('#card .views').getAttribute('data-at'))!);
    await expect.poll(lit, { message: `stop ${i + 1}` }).toBe(true); // once the light has slid there
    if (i < 3) await page.click('#tour-next');
  }
  expect(at).toEqual(['sale', 'mine', 'mine', 'mine']);
  await page.click('#tour-next');
  await expect(page.locator('#tour')).toHaveCount(0);
  expect(errors).toEqual([]);
});
