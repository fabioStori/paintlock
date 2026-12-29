import { expect, test, type Browser, type Page } from '@playwright/test';
import { hang } from './finish';
import { readAll } from './lessons';

// Every look keeps its words readable (v0.120): on every kind of screen, each run of words is compared with what is really
// drawn behind it. The words are made clear, the screen is photographed, and the colours are held against each other:
// 4.5 to 1 for words, 3 to 1 for large ones and for buttons that can't be pressed (the usual rule, WCAG AA).
// A player of the Van Gogh look saw a menu in near-black on dark blue.
test.describe.configure({ timeout: 360_000 });

const LOOKS = ['monet', 'vangogh', 'hokusai', 'seurat', 'cezanne', 'vermeer'] as const;
const SIZES = {
  'a desktop': { viewport: { width: 1280, height: 800 } },
  'a phone': { viewport: { width: 412, height: 800 }, hasTouch: true, isMobile: true },
} as const;

/** Words that are always round the table: were they not measured, the test would pass without having looked. */
const TABLE = ['Goal', 'Flow', 'Pause'];
const CLEAR = 'looks-test-clear';
/** The words on the screen that are too close in colour to what is behind them, in plain words. */
async function faint(page: Page, where: string, must: string[] = []): Promise<string[]> {
  // held still, and every box able to be found by its place, for as long as it is measured
  await page.evaluate((id) => {
    const s = document.createElement('style'); s.id = id;
    s.textContent = '*, *::before, *::after { animation-play-state: paused !important; transition: none !important; pointer-events: auto !important; } #scene, #drift, #glow, #words, #flash, #banner, .gala .sky { pointer-events: none !important; }'; // these lie over the whole table and hide none of it
    document.head.append(s);
  }, CLEAR);
  const words = await page.evaluate(() => {
    const hits = (e: Element, x: number, y: number) => { const at = document.elementFromPoint(x, y); return !!at && (at === e || e.contains(at) || at.contains(e)); };
    const out: { text: string; color: string; opacity: number; large: boolean; off: boolean; x: number; y: number; w: number; h: number; who: string }[] = [];
    const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    for (let n = walk.nextNode(); n; n = walk.nextNode()) {
      const text = n.textContent!.replace(/\s+/g, ' ').trim(), e = n.parentElement!;
      if (!/[\p{L}\p{N}]/u.test(text) || e.closest('script, style, svg')) continue; // a drawing's letters are part of the drawing
      if (!e.checkVisibility()) continue; // folded away
      if (document.querySelector('#reference.big') && !e.closest('#reference')) continue; // dimmed on purpose, behind the large painting
      const s = getComputedStyle(e);
      if (s.visibility === 'hidden' || parseFloat(s.webkitTextStrokeWidth) > 1) continue; // outlined words carry their own ground
      let opacity = 1;
      for (let p: Element | null = e; p; p = p.parentElement) opacity *= +getComputedStyle(p).opacity;
      if (opacity < 0.05 || (opacity < 1 && e.closest('#tipbox'))) continue; // a tip on its way in or out
      // a page that scrolls fades at its foot: words in the fade are read once scrolled up
      let foot = innerHeight, top = 0;
      for (let p: Element | null = e; p; p = p.parentElement) {
        const c = getComputedStyle(p);
        if (!/auto|scroll|hidden|clip/.test(c.overflowY)) continue;
        const q = p.getBoundingClientRect(), fade = c.maskImage && c.maskImage !== 'none' ? 32 : 0;
        foot = Math.min(foot, q.bottom - fade); top = Math.max(top, q.top);
      }
      const range = document.createRange(); range.selectNodeContents(n);
      // the first line of it that can be seen: not under another card, nor scrolled away
      const line = [...range.getClientRects()].find((r) => {
        if (r.width < 3 || r.height < 3 || r.left < 0 || r.right > innerWidth || r.top + r.height * 0.25 < top || r.bottom - r.height * 0.25 > foot) return false; // by its letters: a line's box may be taller than what holds it
        const at = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
        return !!at && (at === e || e.contains(at) || at.contains(e) && !at.querySelector('dialog[open]') || at.matches('.lang-pick select') && at.parentElement!.contains(e)); // the list of languages lies unseen over its words
      });
      if (!line) continue;
      const size = parseFloat(s.fontSize), bold = +s.fontWeight >= 700;
      const id = (p: Element) => p.tagName.toLowerCase() + (p.id ? '#' + p.id : '') + (typeof p.className === 'string' && p.className ? '.' + p.className.trim().split(/\s+/).join('.') : '');
      out.push({ text: text.slice(0, 40), color: s.color, opacity, large: size >= 24 || (bold && size >= 18.66), off: !!e.closest(':disabled, [aria-disabled="true"]'), x: line.x, y: line.y, w: line.width, h: line.height, who: `${id(e.parentElement!)} > ${id(e)}` });
    }
    // words that are not text of their own: what a box holds, or hints at while empty, and the labels drawn before the tools
    const add = (e: HTMLElement, text: string, s: CSSStyleDeclaration, own: number, x: number, y: number, w: number, h: number) => {
      let opacity = own; for (let p: Element | null = e; p; p = p.parentElement) opacity *= +getComputedStyle(p).opacity;
      if (text && opacity > 0.05 && e.checkVisibility() && x >= 0 && y >= 0 && x + w <= innerWidth && y + h <= innerHeight && hits(e, x + w / 2, y + h / 2)) out.push({ text, color: s.color, opacity, large: false, off: !!e.closest(':disabled'), x, y, w, h, who: e.id || e.tagName.toLowerCase() });
    };
    for (const e of document.querySelectorAll<HTMLInputElement | HTMLSelectElement>('input:not([type=range], [type=checkbox], [type=radio]), select')) {
      const r = e.getBoundingClientRect(), hint = !e.value && 'placeholder' in e;
      add(e, hint ? (e as HTMLInputElement).placeholder : e.value || 'a choice', hint ? getComputedStyle(e, '::placeholder') : getComputedStyle(e), hint ? +getComputedStyle(e, '::placeholder').opacity : 1, r.x + 8, r.y + 4, r.width / 2, r.height - 8);
    }
    if (document.getElementById('overlay')!.hidden && !document.querySelector('#reference.big')) for (const id of ['curios', 'boosters']) {
      const e = document.getElementById(id)!, s = getComputedStyle(e, '::before'), r = e.getBoundingClientRect();
      if (/[a-z]/i.test(s.content) && s.content !== 'none' && s.display !== 'none' && e.checkVisibility({ visibilityProperty: true }) && r.width > 0) {
        const h = parseFloat(s.fontSize), right = s.left === 'auto' || parseFloat(s.right) < parseFloat(s.left), x = right ? r.right - 50 : r.x + 2, y = r.y + (parseFloat(s.top) || 0);
        if (y >= 0 && y + h <= innerHeight && x >= 0) out.push({ text: s.content, color: s.color, opacity: +s.opacity, large: false, off: false, x, y, w: 46, h, who: `${id}::before` });
      }
    }
    return out;
  });
  const missing = must.filter((m) => !words.some((w) => w.text.toLowerCase().includes(m.toLowerCase()))).map((m) => `${where}: "${m}" was not measured`);
  await page.evaluate((id) => { document.getElementById(id)!.textContent += '* { -webkit-text-fill-color: transparent !important; text-decoration-color: transparent !important; } svg { opacity: 0 !important; } #curios::before, #boosters::before, ::placeholder { color: transparent !important; -webkit-text-fill-color: transparent !important; }'; }, CLEAR);
  const shot = (await page.screenshot()).toString('base64');
  const found = await page.evaluate(async ({ shot, words, where }) => {
    const img = new Image(); img.src = 'data:image/png;base64,' + shot; await img.decode();
    const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
    const g = c.getContext('2d', { willReadFrequently: true })!; g.drawImage(img, 0, 0);
    const one = document.createElement('canvas'); one.width = one.height = 1; const o = one.getContext('2d', { willReadFrequently: true })!;
    const k = img.width / innerWidth, lin = (v: number) => { v /= 255; return v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    const lum = (q: number[]) => 0.2126 * lin(q[0]!) + 0.7152 * lin(q[1]!) + 0.0722 * lin(q[2]!), out: string[] = [];
    for (const w of words) {
      const d = g.getImageData(Math.floor(w.x * k), Math.floor(w.y * k), Math.max(1, Math.floor(w.w * k)), Math.max(1, Math.floor(w.h * k))).data, ground = [0, 0, 0];
      for (let i = 0; i < d.length; i += 4) for (const m of [0, 1, 2]) ground[m]! += d[i + m]!;
      for (const m of [0, 1, 2]) ground[m]! /= d.length / 4;
      o.clearRect(0, 0, 1, 1); o.fillStyle = w.color; o.fillRect(0, 0, 1, 1);
      const p = o.getImageData(0, 0, 1, 1).data, a = (p[3]! / 255) * w.opacity, ink = [0, 1, 2].map((m) => p[m]! * a + ground[m]! * (1 - a));
      const x = lum(ink), y = lum(ground), r = (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05), need = w.large || w.off ? 3 : 4.5;
      if (r < need - 0.05) out.push(`${where}: "${w.text}" ${r.toFixed(2)} of ${need} (${w.who})`);
    }
    return out;
  }, { shot, words, where });
  await page.evaluate((id) => document.getElementById(id)!.remove(), CLEAR);
  return [...missing, ...found];
}

const started = (page: Page) => page.waitForFunction(() => { const g = (window as any).__game; return g.round && g.view.round === g.round && !g.view.blocked && !g.round.over; });
const settled = async (page: Page) => { await page.waitForFunction(() => !document.getAnimations().some((a) => a.playState === 'running' && a.effect?.getTiming().iterations !== Infinity && (a.effect as KeyframeEffect).target?.closest('#card, #menu, #tour')), null, { timeout: 5000 }).catch(() => {}); await page.waitForTimeout(150); };
const slam = async (page: Page) => {
  const pt = await page.evaluate(() => { const { round: r, view: v } = (window as any).__game, c = r.loose()[0]; return c && !r.between && !r.over ? [v.screen(c.members[0], false), v.screen(c.members[0], true)] : null; });
  if (!pt) return;
  await page.mouse.move(pt[0].x, pt[0].y);
  await page.mouse.down();
  await page.mouse.move((pt[0].x + pt[1].x) / 2, (pt[0].y + pt[1].y) / 2);
  await page.mouse.move(pt[1].x, pt[1].y);
  await page.mouse.up();
};

async function walk(browser: Browser, look: string, size: keyof typeof SIZES) {
  const found = new Set<string>(), errors: string[] = [];
  const open = async (query: string, fresh = false) => {
    const page = await (await browser.newContext({ ...SIZES[size], storageState: { cookies: [], origins: [] } })).newPage();
    page.on('pageerror', (e) => errors.push(e.message));
    await page.addInitScript((fresh) => {
      const old = { taught: true, arcadeSkip: true, opened: 'all', campaign: {}, won: ['water', 'gold'], 'opened-new': ['arcade', 'custom', 'collection:monet'], step: 3, paintbox: ['glue', 'block', 'solo'], gallery: { irises: 'gold', 'wheat-field-with-cypresses': 'patched' } };
      for (const [k, v] of Object.entries({ settings: { lessons: false }, ...(fresh ? { taught: true } : old) })) localStorage.setItem('paintlock.' + k, JSON.stringify(v));
    }, fresh);
    await page.goto(`/?look=${look}${query}`);
    await page.waitForFunction(() => '__game' in window);
    await page.evaluate(() => document.fonts.ready);
    return page;
  };
  /** Reads the screen as it stands, and each part of a card in parts. */
  const read = async (page: Page, where: string, must: string[] = []) => {
    await settled(page);
    if (must.length) { // on a phone a tip lies over the score for a few seconds, and a slow computer gets one of its own: it is read, then put away
      if (await page.locator('#tipbox').isVisible()) for (const f of await faint(page, `${where}, with a tip`)) found.add(f);
      await page.addStyleTag({ content: '#tipbox { display: none !important; }' });
    }
    const tabs = await page.locator('#card [data-to-view]:visible').evaluateAll((bs) => bs.map((b) => (b as HTMLElement).dataset.toView!));
    if (!tabs.length) for (const f of await faint(page, where, must)) found.add(f);
    for (const t of tabs) { await page.click(`#card [data-to-view="${t}"]`); for (const f of await faint(page, `${where}, ${t}`)) found.add(f); }
    if (tabs.length) await page.click(`#card [data-to-view="${tabs[0]}"]`);
    if (process.env.LOOKS_SHOTS) await page.screenshot({ path: `${process.env.LOOKS_SHOTS}/${look}-${size.replace(/\W+/g, '-')}-${where.replace(/\W+/g, '-')}.png` });
  };
  const home = async (page: Page) => {
    for (let i = 0; i < 4 && await page.locator('#overlay').isVisible(); i++) { const shut = page.locator('#card > .page-head .shut'); await (await shut.count() ? shut : page.locator('#card #home')).first().click(); }
  };

  // the menu: a new player's, with its closed ways, then one with something to show, and every page it opens
  let page = await open('', true);
  await read(page, 'a new player’s menu');
  await page.context().close();
  page = await open('');
  await read(page, 'the menu');
  for (const [where, clicks] of [['your progress', ['#ledger']], ['the paintbox', ['#ledger', '#book']], ['the collections', ['#ledger', '#to-board']], ['the gallery', ['#hall']], ['a label', ['#hall', '[data-label]']], ['the looks', ['#looks']], ['the settings', ['#prefs']], ['the news', ['#patches']], ['the daily', ['#daily']], ['custom', ['#custom']], ['with a friend', ['#duo']]] as const) {
    for (const c of clicks) await page.click(c);
    await read(page, where);
    await home(page);
  }
  await page.click('#menu [data-guide]');
  for (const tab of await page.locator('#guide [data-page]').all()) { await tab.click(); await read(page, `the guide, ${await tab.textContent()}`); }
  await page.context().close();

  // a campaign: its steps, the doors, the table, the pause, the result and the shop
  page = await open('&seed=12');
  await page.click('#campaign');
  for (const step of await page.locator('#card [data-to]:visible').evaluateAll((bs) => [...new Set(bs.map((b) => (b as HTMLElement).dataset.to!))].sort((a, b) => +(b === 'how') - +(a === 'how')))) { await page.click(`#card [data-to="${step}"]`); await read(page, `the new campaign, ${step}`); }
  await page.context().close();
  page = await open('&seed=12&auto=campaign&curios=glue,hot,solo&boosters=ice,knife');
  await page.waitForSelector('[data-door="0"]');
  await read(page, 'the doors');
  await page.click('[data-door="0"]');
  await started(page);
  await page.waitForTimeout(3500); // the opening banner has gone
  await read(page, 'the table', TABLE);
  await slam(page); // a placement, to read how it was counted (v0.123)
  await page.waitForTimeout(1800);
  await page.click('#ticket');
  await read(page, 'how a placement was counted', ['Multiplier', 'points']);
  await page.click('#receipt [data-close]');
  if (size === 'a phone') { // tapped, the small painting opens large, with its name
    await page.click('#reference');
    await read(page, 'the painting, large', [await page.evaluate(() => { const c = (window as any).__game.camp.c; return c.art[c.canvas.art].title.slice(0, 12); })]);
    await page.mouse.click(206, 400); // a plain press closes it; page.click would press again
    await expect(page.locator('#reference')).not.toHaveClass(/big/);
  }
  // a brief running, met and missed, as src/main.ts writes them; kept in sight, for none is really running
  await page.addStyleTag({ content: '#brief { visibility: visible !important; }' });
  for (const [state, html, word] of [['', '<b class="tag">Brief</b><span class="ask">Place 5 pieces at once</span><span class="got">2 of 5 · 20s</span><span class="left"><i></i></span>', 'Place 5'], ['met', '<b class="tag">Brief met</b><span class="ask">+200 points, +5 seconds</span>', '+200'], ['missed', '<b class="tag">Brief missed</b><span class="ask">It cost nothing</span>', 'It cost']] as const) {
    await page.evaluate(([state, html]) => { document.body.classList.add('briefs'); const b = document.getElementById('brief')!; b.className = state; b.innerHTML = html; }, [state, html] as const);
    for (const f of await faint(page, `a brief ${state}`, [word])) found.add(f);
  }
  await page.evaluate(() => { document.body.classList.remove('briefs'); document.getElementById('brief')!.innerHTML = ''; });
  await page.click('#pause');
  await read(page, 'the pause');
  await page.click('#go');
  await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
  await slam(page);
  await page.waitForSelector('#cash:visible');
  await page.waitForTimeout(2600); // its banner has gone
  await read(page, 'the goal reached', ['Hang it now']);
  await hang(page);
  await page.waitForSelector('#card .result #go', { timeout: 40_000 });
  await read(page, 'the result');
  await page.evaluate(() => { (window as any).__game.camp.c.run.coins = 40; });
  await page.click('#go');
  await page.waitForSelector('#slots', { state: 'attached' });
  await read(page, 'the shop');
  await page.click('[data-shelf] >> nth=0');
  await read(page, 'the shop, a shelf open');
  // a won campaign, celebrated on the gallery wall (v0.124)
  await page.evaluate(() => { const { camp } = (window as any).__game, c = camp.c; c.gallery = c.art.slice(20, 29).map((a: { id: string }, i: number) => ({ id: a.id, score: 4000, gold: i % 4 !== 1, met: true, best: 900 + i, flow: 9 })); c.index = 9; c.score = 50_000; c.phase = 'choice'; camp.go(); });
  await page.click('[data-door="0"]');
  await started(page);
  await page.evaluate(() => { (window as any).__game.round.spec.target = 1; });
  await slam(page);
  await hang(page);
  await page.waitForSelector('.gala.told .hung.up:nth-child(10)', { timeout: 60_000 });
  await page.waitForTimeout(5000); // the last of its sparks
  await read(page, 'the celebration', ['Campaign']);
  await page.context().close();

  // a campaign lost, a boss, Arcade's picks, two players
  page = await open('&seed=9&time=1&curios=glue,hot,solo&auto=campaign');
  await page.click('[data-door="0"]');
  await started(page);
  await slam(page);
  await page.waitForSelector('#card > .over', { timeout: 40_000 });
  await read(page, 'the campaign over');
  await page.context().close();
  page = await open('&auto=custom&board=4x5&levels=2&secs=90&goal=99999&seed=3&boss=crows');
  await started(page);
  await page.waitForTimeout(3500);
  await read(page, 'a boss', TABLE);
  await page.context().close();
  page = await open('&seed=12&painting=4&curios=face-eye,tree-eye&auto=campaign');
  await page.waitForSelector('[data-door="0"]');
  await read(page, 'a boss’s doors, with Eyes', ['Goal']);
  await page.context().close();
  page = await open('&seed=4&target=1&auto=1');
  await started(page);
  await slam(page);
  await page.click('#cash');
  await page.waitForSelector('[data-pick]');
  await read(page, 'Arcade’s picks');
  await page.context().close();
  page = await open('&auto=duo&seed=7&acts=halves,relay,sweep');
  await page.waitForSelector('.duo-plan');
  await read(page, 'the doors for two');
  await page.click('[data-door="0"]');
  await page.waitForSelector('#lesson-ok');
  await read(page, 'a lesson');
  await readAll(page);
  await started(page);
  await page.waitForTimeout(3500);
  await read(page, 'the table for two', TABLE);
  await page.context().close();

  // the tutorial's coach
  page = await open('');
  await page.click('#menu [data-guide]');
  const tab = await page.evaluate(() => document.querySelector('#guide [data-try="1"]')!.closest('[role=tabpanel]')!.id.replace(/^page-/, ''));
  await page.click(`#guide [data-page="${tab}"]`);
  await page.locator('#guide [data-try="1"]').first().click();
  await started(page);
  await page.waitForTimeout(700);
  await read(page, 'the coach');
  await page.click('#skip');
  await read(page, 'the rules in short');
  await page.context().close();

  return { found: [...found], errors };
}

for (const look of LOOKS) for (const size of Object.keys(SIZES) as (keyof typeof SIZES)[]) {
  test(`the words can be read in the ${look} look on ${size}`, async ({ browser }) => {
    // the colours are the same in every browser: Safari, slower, walks through the default look and the dark one
    test.skip(test.info().project.name === 'safari' && look !== 'monet' && look !== 'vangogh');
    test.slow(test.info().project.name === 'safari');
    const { found, errors } = await walk(browser, look, size);
    if (found.length) console.log(found.join('\n'));
    expect(found).toEqual([]);
    expect(errors).toEqual([]);
  });
}
