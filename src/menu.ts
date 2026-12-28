// The home menu: the one way in to every part of the game, over the look's painting.
// The painting on the easel fills the hero, half painted and half still its underdrawing; the campaign is the big button.
// Then the other ways to play, your progress, and a quiet row for the rest. One grid exactly the screen's size: nothing scrolls.
// (16 Dec 2026: the museum around it was put away to focus on the core game; it is kept on the feature/museum branch.)
import { lang, LANGS, setLang, tr } from './i18n';
import '@fontsource/cormorant-garamond/latin-600.css';
import '@fontsource/cormorant-garamond/latin-700.css';
import '@fontsource/cormorant-garamond/latin-700-italic.css';
import '@fontsource/eb-garamond/latin-400.css';
import type { Art } from './core/campaign';
import { sounds, unlockAudio } from './audio/sounds';
import { WAY_ICONS } from './icons';
import { paintSharp, wornKey } from './view/looks';

/** What the menu's buttons open. */
export type MenuWay = 'campaign' | 'daily' | 'arcade' | 'duo' | 'custom' | 'ledger' | 'hall' | 'looks' | 'patches' | 'prefs' | 'guide';

export interface MenuFacts {
  /** The painting on the easel, if any. */
  art: Art | undefined;
  base: string;
  /** The painting a saved campaign is at: "3 of 10"; empty when there is none. */
  campaign: string;
  /** What is best or running in each, or nothing yet. */
  daily: string;
  arcade: string;
  /** The line under the progress button: "Paintbox 4 of 30 · Step 2 of 8". */
  progress: string;
  hung: number;
  of: number;
  /** Ways still closed, with what opens each, in a few words. */
  closed: Partial<Record<'daily' | 'arcade' | 'custom', string>>;
  /** Ways opened and not yet tried. */
  fresh: readonly string[];
  /** The patch notes have something this player should read: News is marked. */
  news?: boolean;
}

export interface MenuHost {
  facts: () => MenuFacts;
  go: (way: MenuWay) => void;
}

const ICON = {
  play: '<svg viewBox="0 0 24 24" class="fill"><path d="M8 5l11 7-11 7z"/></svg>',
  ...WAY_ICONS,
  duo: '<svg viewBox="0 0 24 24"><circle cx="8" cy="9" r="3"/><circle cx="16" cy="9" r="3"/><path d="M3 19c1-3 3-4 5-4s4 1 5 4M11 19c1-3 3-4 5-4s4 1 5 4"/></svg>',
  progress: '<svg viewBox="0 0 24 24"><path d="M4 20h16M6 20v-5M10 20V11M14 20V8M18 20V4"/></svg>',
  lang: '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/></svg>',
} as const;

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export function menuHtml(f: MenuFacts): string {
  const going = !!f.campaign, other = LANGS.find(([id]) => id !== lang)!;
  const pic = f.art ? `${f.base}${f.art.file}` : '';
  const way = (id: string, icon: keyof typeof ICON, name: string, sub: string, cls = '') => {
    // a way still closed is a plain line on how it opens, not a button (v0.107)
    const shut = f.closed[id as keyof MenuFacts['closed']];
    if (shut) return `<div class="home-way closed" id="${id}-closed" role="note">${ICON[icon]}<span><b>${name}</b><small>${esc(shut)}</small></span></div>`;
    const fresh = f.fresh.includes(id) ? `<i class="home-new">${tr`New`}</i>` : '';
    return `<button class="home-way${cls}" id="${id}">${ICON[icon]}<span><b>${name}${fresh}</b><small>${esc(sub)}</small></span></button>`;
  };
  return `<div class="home-top"><div><h1 class="home-title">${tr`Paintlock`}</h1><p class="home-sub">${tr`${f.hung} of ${f.of} paintings hung`}</p></div>
      <div class="home-corner"><button class="quiet home-lang" id="lang" lang="${other[2]}" title="${other[1]}" aria-label="${other[1]}">${ICON.lang}<span class="long">${other[3]}</span><span class="brief" aria-hidden="true">${other[0].toUpperCase()}</span></button><button class="quiet home-news" id="patches">${tr`News`}${f.news ? `<i class="home-new">${tr`New`}</i>` : ''}</button></div></div>
    <section class="home-hero" aria-label="${tr`The campaign`}">
      <div class="home-canvas">${pic ? `<div class="home-art"><img src="${pic}" alt="" draggable="false"><img class="under" src="${pic}" alt="" draggable="false"></div>` : ''}</div>
      <div class="home-foot"><div><span class="home-kicker">${esc(going ? tr`Campaign · painting ${f.campaign}` : tr`Campaign · ten paintings`)}</span>
        ${f.art ? `<h2>${tr`On the easel: ${esc(f.art.title)}${f.art.artist ? ` <span>· ${esc(f.art.artist)}</span>` : ''}`}</h2>` : ''}</div>
        <button class="big-btn home-go" id="campaign">${ICON.play}${going ? tr`Continue the campaign` : tr`Start the campaign`}</button></div>
    </section>
    <nav class="home-ways" aria-label="${tr`Ways to play`}">
      ${way('daily', 'daily', tr`Daily`, f.daily || tr`A painting a day`)}
      ${way('arcade', 'arcade', tr`Arcade`, f.arcade || tr`Quick rounds`)}
      ${way('duo', 'duo', tr`With a friend`, tr`Two players`)}
      ${way('custom', 'custom', tr`Custom`, tr`Your own rules`)}
    </nav>
    ${way('ledger', 'progress', tr`Your progress`, f.progress, ' home-visit')}
    <div class="home-more">
      <button class="quiet" id="hall">${tr`Gallery`}</button>
      <button class="quiet" id="looks">${tr`Looks`}</button>
      <button class="quiet" data-guide>${tr`Guide`}</button>
      <button class="quiet" id="prefs">${tr`Settings`}</button>
    </div>`;
}

/** The painting in the hero as big as its box allows, whole; both images the same size, one over the other. */
function fitHeroArt(root: HTMLElement): void {
  const box = root.querySelector<HTMLElement>('.home-canvas'), art = box?.querySelector<HTMLElement>('.home-art'), img = art?.querySelector('img');
  if (!box || !art || !img) return;
  const place = () => {
    if (!img.naturalWidth) return;
    const r = img.naturalWidth / img.naturalHeight, w = Math.min(box.clientWidth - 34, (box.clientHeight - 30) * r);
    // a short screen with large text: no room for the painting, so the words and the button keep it
    art.hidden = w / r < 48;
    art.style.setProperty('--w', `${Math.round(w)}px`);
    art.style.setProperty('--h', `${Math.round(w / r)}px`);
  };
  if (img.complete) place(); else img.addEventListener('load', place, { once: true });
}

const WAYS = new Set<string>(['campaign', 'daily', 'arcade', 'duo', 'custom', 'ledger', 'hall', 'looks', 'patches', 'prefs']);

export class Menu {
  private readonly host: MenuHost;
  private root: HTMLElement | null = null;
  /** The look's painting behind the menu: kept between visits, and painted again only when the screen or the look changes. */
  private readonly sky = Object.assign(document.createElement('canvas'), { className: 'menu-sky' });
  private grid!: HTMLElement;
  private skyKey = '';
  private keyed = false;
  private resizeTimer = 0;

  constructor(host: MenuHost) {
    this.host = host;
    addEventListener('keydown', () => { this.keyed = true; }, true);
    addEventListener('pointerdown', () => { this.keyed = false; }, true);
    addEventListener('resize', () => {
      if (!this.root) return;
      fitHeroArt(this.grid);
      clearTimeout(this.resizeTimer);
      this.resizeTimer = window.setTimeout(() => this.paintSky(), 200);
    });
  }

  get isOpen(): boolean { return !!this.root; }

  open(): void {
    unlockAudio();
    if (!this.root) {
      const root = document.createElement('div');
      root.id = 'menu';
      root.innerHTML = '<div class="menu-vignette" aria-hidden="true"></div><div class="menu-home"></div>';
      this.sky.setAttribute('aria-hidden', 'true');
      root.prepend(this.sky);
      document.body.append(root);
      this.root = root;
      this.grid = root.querySelector('.menu-home')!;
      this.grid.addEventListener('click', (e) => this.click(e));
    }
    document.body.classList.add('in-menu');
    this.root.inert = false;
    this.paintSky();
    this.grid.innerHTML = menuHtml(this.host.facts());
    fitHeroArt(this.grid);
    // the keys start on the campaign; a mouse or a finger is not shown a focus ring it did not ask for
    if (this.keyed) this.grid.querySelector<HTMLElement>('#campaign')?.focus({ preventScroll: true });
  }

  close(): void {
    if (!this.root) return;
    // gone, not hidden: a game has buttons of its own, and none should answer to the same name
    this.root.remove();
    this.root = null;
    document.body.classList.remove('in-menu');
  }

  /** A card over the menu: the menu takes no keys or clicks under it. */
  cover(on: boolean): void { if (this.root) this.root.inert = on; }

  private click(e: MouseEvent): void {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b || this.root?.inert) return;
    if (b.matches('[data-guide]')) { this.host.go('guide'); return; }
    if (b.id === 'lang') { setLang(lang === 'en' ? 'pt' : 'en'); return; }
    if (!WAYS.has(b.id)) return;
    sounds.pick();
    this.host.go(b.id as MenuWay);
  }

  /** The world the menu stands in: the look's painting, sharp, behind it. */
  private paintSky(): void {
    if (!this.root) return;
    const dpr = Math.min(1.5, devicePixelRatio || 1), w = Math.round(innerWidth * dpr), h = Math.round(innerHeight * dpr);
    const key = `${w}x${h}|${wornKey()}`;
    if (this.skyKey === key) return;
    this.sky.width = w; this.sky.height = h;
    paintSharp(this.sky);
    this.skyKey = key;
  }
}
