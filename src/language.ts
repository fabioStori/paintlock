// The drop-down that chooses the game's language: on the menu, and beside the title of the settings opened from it. Only there
// may the language change, as the page starts again in it. A list of the device's own lies, unseen, over what is shown, so a
// phone opens the list it always opens, and a narrow screen can show two letters while the list has the whole names.
import { lang, LANGS, setLang, tr, type Lang } from './i18n';

const GLOBE = '<svg class="globe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="8.5"/><path d="M3.5 12h17M12 3.5c5 5 5 12 0 17M12 3.5c-5 5-5 12 0 17"/></svg>';
const ARROW = '<svg class="arrow" viewBox="0 0 12 8" aria-hidden="true"><path d="M1.5 1.5 6 6l4.5-4.5"/></svg>';

export const languageHtml = (): string => {
  const now = LANGS.find(([id]) => id === lang)!;
  return `<span class="lang-pick">${GLOBE}<span class="long" aria-hidden="true">${now[3]}</span><span class="brief" aria-hidden="true">${now[0].toUpperCase()}</span>${ARROW}<select data-lang aria-label="${tr`Language`}" title="${tr`Language`}">${LANGS.map(([id, name, locale]) => `<option value="${id}" lang="${locale}"${id === lang ? ' selected' : ''}>${name}</option>`).join('')}</select></span>`;
};

/** Makes the list of languageHtml work. */
export function bindLanguage(root: HTMLElement): void {
  const list = root.querySelector<HTMLSelectElement>('[data-lang]');
  if (!list) return;
  list.onchange = () => setLang(list.value as Lang);
  // on a closed list some browsers choose at once by an arrow or a letter, and the page would start again: here those keys open the list
  list.onkeydown = (e) => {
    if (e.ctrlKey || e.altKey || e.metaKey || !('showPicker' in list) || !/^(Arrow.*|Home|End|Page.*|[^ ])$/.test(e.key)) return;
    e.preventDefault();
    try { list.showPicker(); } catch { /* it stays closed; Space opens it */ }
  };
}
