// A card with several picture lessons shows them one at a time (v0.115), so it fits the screen instead of scrolling.
// The card's main button reads Next until the last one, then does what it always did; Previous walks back.
import { tr } from './i18n';

/** Pages the `.lesson`s of a card: one in sight, a count, and the main button leading through them. */
export function pageLessons(card: HTMLElement, main: HTMLButtonElement): void {
  const pages = [...card.querySelectorAll<HTMLElement>(':scope > .lesson')];
  if (pages.length < 2) return;
  const box = document.createElement('div'), nav = document.createElement('div'), last = main.textContent ?? '';
  box.className = 'lesson-pages';
  pages[0]!.before(box);
  box.append(...pages);
  nav.className = 'lesson-nav';
  nav.innerHTML = `<button type="button" class="quiet" data-page="-1" aria-label="${tr`The lesson before`}">${tr`Previous`}</button><span aria-live="polite"></span>`;
  main.before(nav); // Previous and the count sit on the main button's line
  let at = 0;
  const show = (i: number) => {
    at = Math.max(0, Math.min(pages.length - 1, i));
    pages.forEach((p, j) => { p.hidden = j !== at; });
    nav.querySelector('span')!.textContent = tr`${at + 1} of ${pages.length}`;
    const back = nav.querySelector<HTMLButtonElement>('[data-page="-1"]')!;
    back.disabled = at === 0;
    back.style.visibility = at === 0 ? 'hidden' : '';
    main.textContent = at < pages.length - 1 ? tr`Next‹button›` : last;
  };
  nav.addEventListener('click', (e) => { const b = (e.target as Element).closest<HTMLElement>('[data-page]'); if (b) show(at + Number(b.dataset.page)); });
  // call it once the main button has its handler: only the last page lets the press through to it
  const own = main.onclick;
  main.onclick = (e) => { if (at < pages.length - 1) { show(at + 1); main.focus({ preventScroll: true }); } else own?.call(main, e); };
  show(0);
}
