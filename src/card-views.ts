// A card with more to say than the screen holds shows one part at a time (v0.118): a row of tabs, and under it the part chosen,
// so the result, the shop and a campaign's last card fit instead of scrolling. A larger screen shows every part at once, and
// takes to the tabs only when they would not fit. A result's painting is hung as large as the room left for it.
import { tr } from './i18n';

export interface View { id: string; name: string; html: string }
/** The parts of a card. An empty one is left out, and its tab with it. */
export function viewsHtml(kind: string, label: string, views: readonly View[], first?: string): string {
  const list = views.filter((v) => v.html.trim()), at = list.find((v) => v.id === first)?.id ?? list[0]?.id ?? '';
  return `<div class="views" data-kind="${kind}" data-at="${at}" ><div class="view-tabs" role="group" aria-label="${label}"${list.length < 2 ? ' hidden' : ''}>${list.map((v) => `<button type="button" class="tab" data-to-view="${v.id}" aria-pressed="${v.id === at}">${v.name}</button>`).join('')}</div>
    <div class="view-stack">${list.map((v) => `<div class="view" data-view="${v.id}">${v.html}</div>`).join('')}</div></div>`;
}

/** The part last looked at, so a shop drawn again after a purchase stays on it. */
let kept = '';
/** The tool or supply whose words are open, in a shop too small to show them all. */
let told = '';
/** A new card begins on its first part. */
export function freshViews(): void { kept = ''; told = ''; }

const card = (): HTMLElement => document.getElementById('card')!;
const small = (): boolean => document.body.classList.contains('phone') || document.body.classList.contains('short');
const over = (e: HTMLElement): number => e.scrollHeight - e.clientHeight;

/** Shows one part of the card. */
function turn(box: HTMLElement, id: string): void {
  if (!box.querySelector(`[data-view="${id}"]`)) return;
  box.dataset.at = id;
  for (const v of box.querySelectorAll<HTMLElement>('.view')) v.classList.toggle('on', v.dataset.view === id);
  for (const b of box.querySelectorAll<HTMLElement>('[data-to-view]')) {
    b.setAttribute('aria-pressed', String(b.dataset.toView === id));
    if (b.dataset.toView === id) b.classList.add('seen');
    tellDot(b);
  }
}
/** The dot, in words, for those who hear the screen. */
function tellDot(b: HTMLElement): void {
  if (b.matches('.waits:not(.seen)')) b.setAttribute('aria-label', tr`${b.textContent}, something to see`);
  else b.removeAttribute('aria-label');
}
/** Turns to the part a thing is in, as the shop's tour does before it points at it. */
export function reveal(e: Element | null): void {
  const view = e?.closest<HTMLElement>('.view'), box = view?.closest<HTMLElement>('.views');
  if (!view || !box || !card().classList.contains('paged')) return;
  kept = view.dataset.view!;
  turn(box, kept);
}

/** What a tool or supply says goes back to its place in the row. */
function putBack(box: HTMLElement): void {
  const tell = box.querySelector<HTMLElement>('.slot-tell'), about = tell?.querySelector<HTMLElement>('.about');
  if (about) box.querySelector(`[data-slot-id="${tell!.dataset.of}"]`)?.append(about);
  for (const s of box.querySelectorAll<HTMLElement>('.supply[data-slot-id]')) s.removeAttribute('tabindex');
  tell?.remove();
}
/** On a small screen the shop's tools and supplies are pictures in a row, and one panel under them tells about the one pressed. */
function tellSlot(box: HTMLElement): void {
  const view = box.querySelector<HTMLElement>('[data-view="mine"]');
  if (!view) return;
  const slots = [...view.querySelectorAll<HTMLElement>('[data-slot-id]')], it = slots.find((s) => s.dataset.slotId === told) ?? slots[0];
  const tell = document.createElement('div');
  tell.className = 'slot-tell';
  tell.setAttribute('aria-live', 'polite');
  for (const s of slots) { s.classList.toggle('told', s === it); s.tabIndex = 0; if (!s.hasAttribute('aria-label')) s.setAttribute('aria-label', s.querySelector('b')?.textContent?.trim() ?? ''); }
  if (it) {
    tell.dataset.of = it.dataset.slotId!;
    tell.append(it.querySelector('.about')!);
  } else tell.innerHTML = `<p>${tr`Nothing here yet. What you buy is kept here.`}</p>`;
  view.append(tell);
}

/** Hangs a result's painting as large as the room left for it, never smaller than `least`. True when the card then fits. */
function hangTo(least: number): boolean {
  const c = card(), art = c.querySelector<HTMLElement>('.result-art'), img = art?.querySelector<HTMLImageElement>('.hung img');
  if (!art || !img) return over(c) <= 1;
  img.style.maxHeight = '';
  const pad = getComputedStyle(c), room = c.clientHeight - parseFloat(pad.paddingTop) - parseFloat(pad.paddingBottom);
  // stacked, the painting gives up what the whole card is over; side by side, only its own column's excess
  const excess = getComputedStyle(art).display === 'contents' ? over(c) : over(c) > 1 ? art.offsetHeight - room : 0;
  if (excess > 0 && img.complete) img.style.maxHeight = `${Math.max(least, Math.floor(parseFloat(getComputedStyle(img).height) - excess))}px`;
  return over(c) <= 1;
}

function arrange(): void {
  const c = card(), box = c.querySelector<HTMLElement>('.views');
  if (!c.querySelector('.result') && !box) { c.classList.remove('paged'); return; }
  const lay = (paged: boolean): boolean => {
    c.classList.toggle('paged', paged && !!box);
    if (box) {
      putBack(box);
      // a result's story hangs beside the painting where there is room for both
      for (const e of c.querySelectorAll<HTMLElement>('[data-beside]')) {
        const home = small() ? box.querySelector(`[data-view="${e.dataset.beside}"]`) : c.querySelector('.result-art');
        if (home && e.parentElement !== home) home.append(e);
      }
      if (paged) tellSlot(box);
      const views = [...box.querySelectorAll<HTMLElement>('.view')].filter((v) => v.childElementCount).map((v) => v.dataset.view!);
      turn(box, [kept, box.dataset.at!].find((id) => views.includes(id)) ?? views[0]!);
    }
    return hangTo(!small() ? 130 : innerHeight > 700 ? 140 : 84);
  };
  if (small()) lay(true);
  else if (!lay(false) && box) lay(true);
  if (!box) return;
  // a result with more to tell than even so fits: its part gets the height left, and scrolls inside it
  const stack = c.querySelector<HTMLElement>('.paged > .result .view-stack, .paged .result .view-stack');
  if (stack) {
    stack.style.height = '';
    if (over(c) > 1) stack.style.height = `${Math.max(120, stack.offsetHeight - over(c))}px`;
  }
  for (const v of box.querySelectorAll<HTMLElement>('.view')) v.classList.toggle('more', over(v) > 1);
  // a dot marks a part with something new or a choice still to make, until it is seen
  for (const b of box.querySelectorAll<HTMLElement>('[data-to-view]')) {
    const v = box.querySelector(`[data-view="${b.dataset.toView}"]`);
    b.classList.toggle('waits', !!v?.querySelector('.unlock, .choose-open .stock:not(.chosen):not(:disabled), [data-choice]'));
    tellDot(b);
  }
}

let settle = (): void => {};
/** Arranges the card at once, for whoever is about to put the focus on something in it. */
export function arrangeNow(): void { settle(); }

/** Watches the card: whatever is put on it is arranged before it is seen, and again when the screen or a picture's size changes. */
export function startCardViews(): void {
  const c = card(), look = new MutationObserver(() => again());
  // a title's font can come after the card and wrap it onto another line, and not every browser says so: its size is watched
  const grown = new ResizeObserver(() => requestAnimationFrame(() => again())), titles = new Set<Element>();
  const again = () => {
    look.disconnect();
    const held = document.activeElement as HTMLElement | null;
    try { arrange(); } finally { look.observe(c, { childList: true, subtree: true }); }
    // a button moved with its panel loses the focus: it gets it back
    if (held && held !== document.activeElement && c.contains(held)) held.focus({ preventScroll: true });
    for (const e of titles) if (!e.isConnected) { grown.unobserve(e); titles.delete(e); }
    for (const e of c.querySelectorAll('.result figcaption, .result h2, .shop h2, .over h2, .over-line')) if (!titles.has(e)) { titles.add(e); grown.observe(e); }
  };
  settle = again;
  look.observe(c, { childList: true, subtree: true });
  c.addEventListener('load', (e) => { if ((e.target as Element).closest('.result, .views')) again(); }, true);
  addEventListener('resize', again);
  void document.fonts?.ready.then(again);
  document.fonts?.addEventListener('loadingdone', again);
  // a tool reached with the Tab key is told about as one pressed is
  c.addEventListener('focusin', (e) => {
    const slot = c.classList.contains('paged') ? (e.target as Element).closest<HTMLElement>('[data-slot-id]') : null;
    if (slot && slot.dataset.slotId !== told && slot.matches(':focus-visible')) { told = slot.dataset.slotId!; again(); }
  });
  c.addEventListener('click', (e) => {
    const t = e.target as Element, tab = t.closest<HTMLElement>('[data-to-view]'), box = c.querySelector<HTMLElement>('.views');
    if (!box) return;
    if (tab) { kept = tab.dataset.toView!; turn(box, kept); return; }
    const slot = c.classList.contains('paged') ? t.closest<HTMLElement>('[data-slot-id]') : null;
    if (slot && slot.dataset.slotId !== told) { told = slot.dataset.slotId!; again(); }
    if (slot && !e.detail && t === slot) into(); // pressed by a controller
  });
  // Enter on a tool or supply goes on to what can be done with it
  const into = () => (c.querySelector<HTMLElement>('.slot-tell button:not([disabled])'))?.focus({ preventScroll: true });
  c.addEventListener('keydown', (e) => {
    const slot = c.classList.contains('paged') ? (e.target as HTMLElement) : null;
    if (!slot?.matches('[data-slot-id]') || (e.key !== 'Enter' && e.key !== ' ')) return;
    e.preventDefault();
    if (slot.dataset.slotId !== told) { told = slot.dataset.slotId!; again(); }
    into();
  });
}
