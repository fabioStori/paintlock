import { expect, test, type Browser, type Page } from '@playwright/test';
import { hang } from './finish';
import { said } from './words';

// A placement is counted aloud on the two numbers beside the table, and can be read again step by step (v0.123).
test.describe.configure({ timeout: 150_000 });

const SIZES = {
  'a phone': { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true },
  'a small phone': { viewport: { width: 360, height: 640 }, hasTouch: true, isMobile: true },
  'a phone on its side': { viewport: { width: 740, height: 360 }, hasTouch: true, isMobile: true },
  'a desktop': { viewport: { width: 1280, height: 720 } },
} as const;
type Size = keyof typeof SIZES;
const TOOLS = 'glue,ribbon,frame,gamble,clean';

const open = async (browser: Browser, size: Size, settings: object = {}, query = `?auto=custom&board=4x6&levels=1&secs=300&goal=900000&seed=3&curios=${TOOLS}`, door = '') => {
  const page = await (await browser.newContext(SIZES[size])).newPage(), errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((all) => { for (const [k, v] of Object.entries(all)) localStorage.setItem(k, v); }, { 'paintlock.taught': 'true', 'paintlock.explained': '9', 'paintlock.opened': '"all"', ...(process.env.TONGUE ? { 'paintlock.lang': process.env.TONGUE } : {}), 'paintlock.settings': JSON.stringify({ lessons: false, ...settings }) });
  await page.goto('/' + query);
  if (door) await page.click(door);
  await page.waitForFunction(() => { const g = (window as any).__game; return g?.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
  await page.evaluate(() => document.fonts.ready);
  await page.addStyleTag({ content: '#tipbox { display: none !important; }' });
  return { page, errors };
};
/** Joins pieces by the rules until a group of `n` lies on the table, then carries it to its place by hand. Notes every sum shown on the way. */
const place = async (page: Page, n = 1) => {
  const piece = await page.evaluate((n) => {
    const { round: r, view: v } = (window as any).__game;
    let best = r.loose()[0];
    for (let k = 0; k < 8 && best.members.length < n; k++) for (const x of r.loose()) {
      const m = r.partners(x).find((o: any) => o.members.length + x.members.length <= n);
      if (!m || !r.table.clusters.has(x.id)) continue;
      const p = x.members[0];
      r.table.move(x, m.x, m.y);
      v.react(r.drop(x));
      const now = r.table.clusterOf(p);
      if (now.members.length > best.members.length || !r.table.clusters.has(best.id)) best = now;
    }
    const w = window as any, t = (id: string) => document.getElementById(id)!.textContent!;
    w.__before = r.lastCount;
    w.__seen = [];
    w.__watch = true;
    const look = () => { const s = { paint: t('chips'), times: t('mult'), note: t('formula-note'), score: t('score'), name: t('chips-name') }; if (JSON.stringify(w.__seen.at(-1)) !== JSON.stringify(s)) w.__seen.push(s); if (w.__watch) requestAnimationFrame(look); };
    look();
    // what the tools gave, each time one is added: does any lie under another?
    w.__under = [];
    w.__gave = 0;
    w.__spy?.disconnect();
    w.__spy = new MutationObserver((list) => {
      if (!list.some((m) => [...m.addedNodes].some((n) => (n as HTMLElement).classList?.contains('gave')))) return;
      w.__gave++;
      const b = [...document.querySelectorAll<HTMLElement>('#curios .gave')].map((e) => { const x = e.closest('.chip')!.getBoundingClientRect().left + e.offsetLeft - e.offsetWidth / 2; return { t: e.textContent, x, end: x + e.offsetWidth }; });
      for (let i = 1; i < b.length; i++) if (b[i - 1]!.end > b[i]!.x + 1) w.__under.push(`${b[i - 1]!.t} lies under ${b[i]!.t}`);
    });
    w.__spy.observe(document.getElementById('curios')!, { childList: true, subtree: true });
    return best.members[0] as number;
  }, n);
  // taken hold of once it lies where it belongs: on a cold, slow computer the table may still be on its way
  let at = [{ x: 0, y: 0 }, { x: 0, y: 0 }];
  for (let i = 0; i < 12; i++) {
    await page.waitForTimeout(400);
    at = await page.evaluate((p) => { const v = (window as any).__game.view; return [v.screen(p), v.screen(p, true)]; }, piece);
    await page.mouse.move(at[0]!.x, at[0]!.y);
    await page.mouse.down();
    await page.evaluate(() => new Promise((f) => requestAnimationFrame(() => requestAnimationFrame(f))));
    if (await page.evaluate((p) => !!(window as any).__game.view.held?.cluster.members.includes(p), piece)) break;
    await page.mouse.up();
  }
  await page.mouse.move((at[0]!.x + at[1]!.x) / 2, (at[0]!.y + at[1]!.y) / 2);
  await page.mouse.move(at[1]!.x, at[1]!.y);
  await page.mouse.up();
  await page.waitForFunction(() => (window as any).__game.round.lastCount !== (window as any).__before, null, { timeout: 20_000 }); // placed: a slow computer takes a moment
};
const last = (page: Page) => page.evaluate(() => (window as any).__game.round.lastCount as { steps: { by: string; tool?: string; on: string; n: number }[]; paint: number; times: number; gained: number });
const shown = (page: Page) => page.evaluate(() => +document.getElementById('score')!.textContent!.replace(/\D/g, ''));

test('a placement is counted aloud, each tool in turn, and the points land last', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a desktop');
  await place(page, 3);
  await expect.poll(() => shown(page), { timeout: 20_000 }).toBe((await last(page)).gained);
  expect(await page.evaluate(() => (window as any).__gave), 'tools jump with what they gave').toBeGreaterThan(0);
  const c = await last(page), seen: { paint: string; times: string; note: string; score: string; name: string }[] = await page.evaluate(() => { (window as any).__watch = false; return (window as any).__seen; });
  const tools = c.steps.filter((s) => s.tool).map((s) => s.tool);
  expect(tools.length).toBeGreaterThan(2);
  const landed = seen.findIndex((s) => s.note.startsWith('= '));
  expect(landed).toBeGreaterThan(3);
  expect(seen.slice(0, landed).every((s) => s.score === '0'), 'the score waits for the count').toBe(true);
  expect(seen[landed]!.name).toBe(said('Paint'));
  // both numbers only grow while it counts, up to what the placement was worth
  const counting = seen.slice(seen.findIndex((s) => /^(Palette|Paleta|\d+ (pieces?|peças?)) \+/.test(s.note)), landed + 1).map((s) => [+s.paint.replace(/\D/g, ''), parseFloat(s.times.replace(',', '.'))]);
  for (let i = 1; i < counting.length; i++) { expect(counting[i]![0]).toBeGreaterThanOrEqual(counting[i - 1]![0]!); expect(counting[i]![1]).toBeGreaterThanOrEqual(counting[i - 1]![1]!); }
  expect(counting.at(-1)![0]).toBe(Math.round(c.paint));
  // at rest the blue number is the palette again
  await expect(page.locator('#chips-name')).toHaveText(said('Palette'));
  await expect(page.locator('#chips')).toHaveText('0');
  expect(errors).toEqual([]);
  await page.context().close();
});

test('a quick second placement ends the first count at once, and no point is lost', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a desktop');
  await place(page, 2);
  await place(page, 1);
  const score = await page.evaluate(() => (window as any).__game.round.score);
  await expect.poll(() => shown(page), { timeout: 20_000 }).toBe(score);
  expect(errors).toEqual([]);
  await page.context().close();
});

test('with Less motion the sum is there at once', async ({ browser }) => {
  const { page, errors } = await open(browser, 'a desktop', { motion: 'less', calm: true, still: true });
  await page.evaluate(() => { document.body.classList.add('calm'); });
  await place(page, 2);
  await expect.poll(() => shown(page), { timeout: 20_000 }).toBe((await last(page)).gained);
  expect(errors).toEqual([]);
  await page.context().close();
});

// a long sum, at every size of text: the largest is not always the tightest, for some rules only tighten there
for (const size of ['a small phone', 'a phone on its side'] as Size[]) test(`the pause card and the result hold a long sum on ${size}, at every size of text`, async ({ browser }) => {
  const found: string[] = [];
  for (const text of [1, 1.15, 1.3]) {
    const { page, errors } = await open(browser, size, { text }, `?seed=12&auto=campaign&curios=${TOOLS}`, '[data-door="0"]');
    const over = (what: string) => page.evaluate(([what, text]) => {
      const card = document.getElementById('card')!, part = card.querySelector('.view.on') ?? card, out: string[] = [];
      for (const e of [card, part]) if (e.scrollHeight > e.clientHeight + 1) out.push(`${what} at ${text}: ${e === card ? 'the card' : 'the part'} scrolls, ${e.scrollHeight - e.clientHeight} px`);
      for (const e of card.querySelectorAll('h2, .counted, .route, #go')) { const r = e.getBoundingClientRect(); if (r.height && (r.top < 0 || r.bottom > innerHeight || r.left < 0 || r.right > innerWidth)) out.push(`${what} at ${text}: ${e.id || e.className || e.tagName} is off the screen`); }
      return out;
    }, [what, text] as const);
    await page.evaluate(() => { (window as any).__game.round.spec.target = 900000; });
    // the two numbers beside the table, in every look's letters
    found.push(...await page.evaluate(async (text) => {
      const r = (window as any).__game.round, card = document.getElementById('ticket')!, was = document.body.dataset.look, out: string[] = [];
      for (const look of ['monet', 'vangogh', 'hokusai', 'seurat', 'cezanne', 'vermeer']) for (const [pot, combo] of [[250, 9], [12480, 19]]) {
        document.body.dataset.look = look; r.pot = pot; r.combo = combo;
        for (let i = 0; i < 3; i++) await new Promise(requestAnimationFrame);
        const q = card.getBoundingClientRect();
        for (const e of card.querySelectorAll('b, small')) { const x = e.getBoundingClientRect(); if (x.width && (x.left < q.left - 1 || x.right > q.right + 1 || x.top < q.top - 1 || x.bottom > q.bottom + 1)) out.push(`${look} at ${text}, ${pot} on the palette: ${e.id} spills out`); }
      }
      document.body.dataset.look = was; r.pot = 0; r.combo = 0;
      return out;
    }, text));
    await place(page);
    await page.evaluate(() => { const r = (window as any).__game.round; r.lastCount = r.bestCount = { ...r.lastCount, paint: 1265, times: 128.75, gained: 162869 }; });
    await page.click('#pause');
    await expect(page.locator('#card [data-counted="last"]')).toBeVisible();
    await page.waitForTimeout(500);
    found.push(...await over('the pause card'));
    await page.click('#go');
    await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
    await place(page);
    await hang(page);
    await page.waitForSelector('#card .result #go', { timeout: 40_000 });
    await page.waitForFunction(() => !document.getElementById('card')!.getAnimations().length);
    await page.waitForTimeout(400);
    await expect(page.locator('#card [data-counted="best"]')).toBeVisible();
    found.push(...await over('the result'));
    expect(errors).toEqual([]);
    await page.context().close();
  }
  expect(found).toEqual([]);
});

for (const size of Object.keys(SIZES) as Size[]) test(`the two numbers and the count can be read on ${size}, at the largest text`, async ({ browser }) => {
  const { page, errors } = await open(browser, size, { text: 1.3 }), found: string[] = [];
  /** Words that run out of what holds them, or off the screen. */
  const spills = (where: string, box: string) => page.evaluate(([where, box]) => {
    const card = document.querySelector(box!)!, r = card.getBoundingClientRect(), out: string[] = [];
    if (r.left < -1 || r.top < -1 || r.right > innerWidth + 1 || r.bottom > innerHeight + 1) out.push(`${where}: ${box} runs off the screen`);
    for (const e of card.querySelectorAll('*')) { const q = e.getBoundingClientRect(); if (q.width && q.height && getComputedStyle(e).display !== 'none' && (q.left < r.left - 1 || q.right > r.right + 1 || q.top < r.top - 1 || q.bottom > r.bottom + 1)) out.push(`${where}: ${e.id || e.className || e.tagName} spills out of ${box}`); }
    return out;
  }, [where, box]);
  found.push(...await spills('at rest', '#ticket'));
  const pause = await page.locator('#pause').boundingBox();
  if (pause!.y + pause!.height > SIZES[size].viewport.height) found.push('Pause runs off the screen');
  await place(page, 3);
  // while it counts: no tool's amount hides another's
  found.push(...await spills('counting', '#ticket'));
  await expect.poll(() => shown(page), { timeout: 20_000 }).toBe((await last(page)).gained);
  expect(await page.evaluate(() => (window as any).__gave)).toBeGreaterThan(0);
  found.push(...await page.evaluate(() => (window as any).__under as string[]));
  await page.waitForFunction(() => document.getElementById('chips')!.textContent === '0'); // the count has made way
  // large numbers
  await page.evaluate(() => { const r = (window as any).__game.round; r.pot = 1480; r.combo = 19; });
  await page.waitForTimeout(120);
  found.push(...await spills('large numbers', '#ticket'));
  // the fullest receipt: every kind of step, and a boss's share
  await page.evaluate(() => {
    const r = (window as any).__game.round, step = (by: string, on: string, n: number, more = {}) => ({ by, on, op: '+', n, paint: 1234, times: 128.75, ...more });
    r.lastCount = { paint: 1234, times: 128.75, gained: 158878, steps: [step('palette', 'paint', 480), step('pieces', 'paint', 90, { count: 9 }), step('edges', 'paint', 48, { count: 12 }), step('speed', 'paint', 120), step('gold', 'paint', 60), step('tool', 'paint', 200, { tool: 'assistant' }), step('flow', 'times', 10, { count: 20 }), step('group', 'times', 8, { count: 9 }), step('bonus', 'times', 4, { count: 2 }), step('tool', 'times', 2.5, { tool: 'stamp' }), step('tool', 'times', 4.5, { tool: 'gardener', op: '×' }), step('tool', 'times', 15, { tool: 'years' }), step('own', 'points', 1.75, { op: '×' })] };
  });
  await page.click('#ticket', { timeout: 5000 });
  await page.waitForSelector('#receipt[open]');
  const clock = () => page.evaluate(() => (window as any).__game.round.clock as number), was = await clock();
  await page.waitForTimeout(700);
  expect(await clock(), 'the clock waits').toBe(was);
  found.push(...await page.evaluate(() => {
    const d = document.getElementById('receipt')!, r = d.getBoundingClientRect(), out: string[] = [], list = d.querySelector('.receipt')!;
    if (r.left < 0 || r.top < 0 || r.right > innerWidth || r.bottom > innerHeight) out.push('the receipt runs off the screen');
    for (const e of d.querySelectorAll<HTMLElement>('h2, h3 *, .what, .amt, li b, .receipt-sum, .receipt-sum *')) { const q = e.getBoundingClientRect(); if (q.left < r.left || q.right > r.right || e.scrollWidth > e.clientWidth + 2 && getComputedStyle(e).display !== 'inline') out.push(`"${e.textContent}" is cut`); }
    if (list.scrollWidth > list.clientWidth + 1) out.push('the receipt scrolls sideways');
    const shut = d.querySelector('.shut')!.getBoundingClientRect();
    if (Math.min(shut.width, shut.height) < 43.5) out.push('the close button is smaller than a finger');
    return out;
  }));
  await page.click('#receipt [data-close]');
  await expect(page.locator('#receipt')).toBeHidden();
  // the same from the pause card
  await page.click('#pause');
  const strip = page.locator('#card [data-counted="last"]');
  await page.waitForFunction(() => !document.getElementById('card')!.getAnimations().length); // the card has landed
  expect((await strip.boundingBox())!.height).toBeGreaterThan(43.5);
  await strip.click();
  await expect(page.locator('#receipt')).toBeVisible();
  await page.keyboard.press('Escape');
  await expect(page.locator('#receipt')).toBeHidden();
  await expect(page.locator('#card #go')).toBeVisible(); // still paused: only the receipt closed
  await page.click('#go');
  expect(found).toEqual([]);
  expect(errors).toEqual([]);
  await page.context().close();
});
