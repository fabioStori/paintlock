import { expect, test, type Page } from '@playwright/test';
import { said } from './words';

// The pages opened from the menu (v0.116): one head on each, the title and the close at the top, that never scrolls away;
// only the body under it scrolls. The ways in (Daily, Arcade, Custom) and Settings fit the screen, their buttons in sight.
test.describe.configure({ timeout: 150000 });

const SIZES = [['a phone, largest text', 412, 800, true, 1.3], ['a small phone, largest text', 360, 640, true, 1.3], ['a phone on its side', 800, 412, true, 1.3], ['a laptop, largest text', 1280, 720, false, 1.3]] as const;
type Size = (typeof SIZES)[number];

async function open(browser: import('@playwright/test').Browser, [, w, h, finger, text]: Size): Promise<{ page: Page; errors: string[] }> {
  const page = await (await browser.newContext({ viewport: { width: w, height: h }, hasTouch: finger, isMobile: finger })).newPage();
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.addInitScript((t) => {
    if (sessionStorage.getItem('set')) return;
    sessionStorage.setItem('set', '1');
    const set = { taught: true, arcadeSkip: false, won: ['water', 'gold'], step: 3, paintbox: ['glue', 'block', 'solo'], settings: { lessons: true, text: t }, gallery: { irises: 'gold', 'wheat-field-with-cypresses': 'patched' } };
    for (const [k, v] of Object.entries(set)) localStorage.setItem('paintlock.' + k, JSON.stringify(v));
  }, text);
  await page.goto('/');
  await page.waitForSelector('#campaign');
  await page.evaluate(() => document.fonts.ready);
  return { page, errors };
}
/** The card once it has come in, measured: how far it scrolls, and what is outside the screen. */
const look = (page: Page) => page.waitForFunction(() => {
  const c = document.getElementById('card')!, s = getComputedStyle(c);
  return c.getClientRects().length && (s.transform === 'none' || s.transform === 'matrix(1, 0, 0, 1, 0, 0)') && (s.scale === 'none' || s.scale === '1');
}, null, { timeout: 8000 }).catch(() => {}).then(() => page.evaluate(() => {
  const c = document.getElementById('card')!, body = c.querySelector<HTMLElement>(':scope > .page-body');
  const off = (sel: string) => [...c.querySelectorAll<HTMLElement>(sel)].filter((e) => { const r = e.getBoundingClientRect(); return r.bottom > innerHeight + 1 || r.top < -1 || r.right > innerWidth + 1; }).map((e) => (e.textContent ?? e.id).trim().slice(0, 30) || e.id);
  return { card: c.scrollHeight - c.clientHeight, body: body ? body.scrollHeight - body.clientHeight : 0, page: document.documentElement.scrollHeight - innerHeight, off: off('.page-head, .page-head .shut, .foot-row button, .page-foot button') };
}));

/** Back to the menu the way a player goes: by each card's close, or its Menu button. */
async function toMenu(page: Page): Promise<void> {
  for (let i = 0; i < 4 && await page.locator('#overlay').isVisible(); i++) {
    const shut = page.locator('#card > .page-head .shut');
    await (await shut.count() ? shut : page.locator('#card #home')).click();
  }
  await expect(page.locator('#campaign')).toBeVisible();
}

const PAGES: [string, string[], string][] = [
  ['your progress', ['#ledger'], 'home'], ['the paintbox', ['#ledger', '#book'], 'home'], ['the collections', ['#ledger', '#to-board'], 'back'], ['the gallery', ['#hall'], 'home'],
  ['a painting’s label', ['#hall', '[data-label]'], 'back'], ['the looks', ['#looks'], 'home'], ['the settings', ['#prefs'], 'home'], ['the patch notes', ['#patches'], 'home'],
];

for (const size of SIZES) test(`every page keeps its title and close at the top on ${size[0]}`, async ({ browser }) => {
  const { page, errors } = await open(browser, size);
  for (const [name, clicks, close] of PAGES) {
    await toMenu(page);
    for (const c of clicks) await page.click(c);
    const head = page.locator('#card > .page-head');
    await expect(head, name).toBeVisible();
    await expect(page.locator(`#card > .page-head .shut#${close}`), name).toBeVisible();
    // the card itself never scrolls: only the body under the head does
    const before = await look(page);
    expect(before.card, `${name}: the card scrolls`).toBeLessThanOrEqual(1);
    expect(before.page, `${name}: the page scrolls`).toBeLessThanOrEqual(0);
    await page.evaluate(() => { const b = document.querySelector<HTMLElement>('#card > .page-body')!; b.scrollTop = b.scrollHeight; });
    const after = await look(page);
    expect(after.off, `${name}: off the screen at the foot`).toEqual([]);
    const box = await page.locator(`#card > .page-head .shut#${close}`).boundingBox();
    expect(box!.y, `${name}: the close went off the top`).toBeGreaterThanOrEqual(0);
    if (size[3]) expect(Math.min(box!.width, box!.height), `${name}: the close is too small for a finger`).toBeGreaterThanOrEqual(39.5);
  }
  // the close leads back where it came from
  await toMenu(page);
  await page.click('#hall');
  await page.click('[data-label]');
  await page.click('#back');
  await expect(page.locator('#card .wall')).toBeVisible();
  await page.click('#home');
  await expect(page.locator('#menu')).toBeVisible();
  expect(errors).toEqual([]);
});

for (const size of SIZES) test(`the settings, the daily and the ways in fit on ${size[0]}`, async ({ browser }) => {
  const { page, errors } = await open(browser, size);
  const [, w, , finger] = size;
  const fits: [string, string, boolean][] = [['#prefs', 'the settings', true], ['#daily', 'the daily', true], ['#arcade', 'Arcade', w !== 360], ['#custom', 'Custom', !finger || w > 500]];
  for (const [id, name, whole] of fits) {
    await toMenu(page);
    await page.click(id);
    const m = await look(page);
    // where a small phone at the largest text still needs a little scroll, the buttons stay pinned in sight
    if (whole) expect(Math.max(m.card, m.body), `${name} scrolls`).toBeLessThanOrEqual(1);
    expect(m.off, `${name}: off the screen`).toEqual([]);
    expect(m.page, `${name}: the page scrolls`).toBeLessThanOrEqual(0);
    // the fade over the pinned buttons shows only when there is more to scroll to
    const fade = await page.evaluate(() => { const f = document.querySelector('#card .foot-row'); return f ? getComputedStyle(f, '::before').display : 'none'; });
    expect(fade === 'none', `${name}: the fade over its buttons`).toBe(m.card <= 1);
  }
  expect(errors).toEqual([]);
});

test('Settings on the pause card is a page too, and goes back to the pause card', async ({ browser }) => {
  const { page, errors } = await open(browser, SIZES[1]);
  await page.goto('/?seed=3&auto=arcade');
  await page.waitForFunction(() => { const g = (window as any).__game; return g?.round && g.view.round === g.round && !g.view.blocked; });
  await page.click('#pause');
  await page.click('#pause-prefs');
  await expect(page.locator('#card > .page-head h2')).toHaveText(said('Settings'));
  await expect(page.locator('#card .prefs-paused')).toBeVisible();
  const m = await look(page);
  expect(m.card).toBeLessThanOrEqual(1);
  expect(m.off).toEqual([]);
  await page.click('#prefs-back');
  await expect(page.locator('#pause-prefs')).toBeVisible();
  expect(errors).toEqual([]);
});
for (const size of SIZES) test(`the guide's ribbons show their whole names on ${size[0]}`, async ({ browser }) => {
  const { page, errors } = await open(browser, size);
  await page.click('#menu [data-guide]');
  await expect(page.locator('#guide')).toBeVisible();
  // the notch at a ribbon's end is 12 px deep: the words stop before it, chosen or not, and a finger can press it (v0.117)
  const bad = async () => page.evaluate((finger) => [...document.querySelectorAll<HTMLElement>('#guide nav button')].flatMap((b) => {
    const words = document.createRange(), r = b.getBoundingClientRect();
    words.selectNodeContents(b);
    const w = words.getBoundingClientRect();
    return [...(w.right > r.right - 12 || w.left < r.left ? [`${b.textContent} is cut off`] : []), ...(finger && r.height < 43.5 ? [`${b.textContent} is ${Math.round(r.height)} px tall`] : [])];
  }), size[3]);
  expect(await bad()).toEqual([]);
  await page.click('#guide [data-page="links"]');
  expect(await bad()).toEqual([]);
  if (size[3]) expect(await page.locator('#guide .start').evaluateAll((a) => a.filter((x) => x.getBoundingClientRect().height < 43.5).length), 'example links too small for a finger').toBe(0);
  const shut = await page.locator('#guide [data-close]').boundingBox();
  expect(Math.min(shut!.width, shut!.height)).toBeGreaterThanOrEqual(43.5);
  expect(errors).toEqual([]);
});
