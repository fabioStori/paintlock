// The game's languages. English is written where it is used; the other languages are looked up from it:
//   tr`Reach ${goal} over ${n} levels`   is looked up as   'Reach {0} over {1} levels'
//   tr(item.name)                        looks up words kept as data
// A phrase with no translation is shown in English; tests/i18n.test.ts fails for each one, so none is forgotten.
// Two devices send each other data, never sentences, so each may show its own language.

/** Each language: its id, its own name, the browser's name for it, and a short name for a small button. */
export const LANGS = [['en', 'English', 'en', 'English'], ['pt', 'Português (Brasil)', 'pt-BR', 'Português']] as const;
export type Lang = (typeof LANGS)[number][0];

const KEY = 'paintlock.lang';
const known = (v: unknown): Lang | null => LANGS.find(([id]) => id === v)?.[0] ?? null;

/** The language to show: asked for in the address, else the one chosen, else the first of the browser's own that the game has. */
export function pickLang(asked: string | null, kept: string | null, wants: readonly string[]): Lang {
  const a = known(asked) ?? known(kept);
  if (a) return a;
  for (const w of wants) { const l = known(w.toLowerCase().split('-')[0]); if (l) return l; }
  return 'en';
}

const asked = globalThis.location ? new URLSearchParams(location.search).get('lang') : null;
const keptLang = (): string | null => { try { return globalThis.localStorage?.getItem(KEY) ?? null; } catch { return null; } };
export const lang: Lang = pickLang(asked, keptLang(), globalThis.document ? navigator.languages ?? [] : []);
/** Its name for the browser: how it writes numbers, breaks words and reads aloud. */
export const LOCALE = LANGS.find(([id]) => id === lang)![2];
if (globalThis.document) document.documentElement.lang = LOCALE;

/** The words of the language shown. They load before the game does, and only when they are needed. */
const words: Readonly<Record<string, string>> = lang === 'en' ? {} : (await import('./pt').catch(() => ({ default: {} }))).default; // did not load: the game goes on in English

/** The words written in index.html: the page is there before the game, so they are changed in place. */
if (lang !== 'en' && globalThis.document) {
  const walk = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  while (walk.nextNode()) { const n = walk.currentNode as Text, s = n.data.trim(); if (words[s]) n.data = n.data.replace(s, words[s]!); }
  for (const a of ['title', 'aria-label', 'alt']) for (const el of document.body.querySelectorAll(`[${a}]`)) { const s = words[el.getAttribute(a)!]; if (s) el.setAttribute(a, s); }
}

/** A word with two meanings says which at its end, 'Round‹cut›', so each can be translated; it is never shown. */
const plain = (s: string): string => s.replace(/‹[^›]*›$/, '');
/** Phrases already looked up: some are shown many times a second. */
const found = new WeakMap<TemplateStringsArray, string>();
/** Fills {0}, {1}… with the values. */
export const fill = (s: string, values: readonly unknown[]): string => s.replace(/\{(\d+)\}/g, (all, i: string) => (+i in values ? String(values[+i]) : all));

export function tr(phrase: string): string;
export function tr(parts: TemplateStringsArray, ...values: unknown[]): string;
export function tr(phrase: string | TemplateStringsArray, ...values: unknown[]): string {
  if (typeof phrase === 'string') return words[phrase] ?? plain(phrase);
  let said = found.get(phrase);
  if (said === undefined) {
    const key = phrase.reduce((all, part, i) => `${all}{${i - 1}}${part}`);
    found.set(phrase, said = words[key] ?? plain(key));
  }
  return values.length ? fill(said, values) : said;
}

/** The few words the styles write, each a variable with its English beside it: content: var(--say-on, 'Always on'). */
if (lang !== 'en' && globalThis.document) for (const [name, said] of [['on', tr`Always on`], ['once', tr`One use`], ['seen', tr`The Eyes can see it`]] as const) document.documentElement.style.setProperty(`--say-${name}`, `'${said}'`);

/** A whole number as the language writes it: 12,500 or 12.500. */
export const num = (v: number): string => Math.round(v).toLocaleString(LOCALE);
/** A count and its word: "1 day", "3 days". Looked up as 'day|days'. */
export const plural = (n: number, one: string, many = `${one}s`): string => {
  const [a, b] = (words[`${one}|${many}`] ?? `${one}|${many}`).split('|');
  return `${n} ${n === 1 ? a : b}`;
};
/** A number to the tenth: 1.5 or 1,5. `always`: 2.0 too, for a clock that counts down. */
export const dec = (v: number, always = false): string => (always ? v.toFixed(1) : String(Math.round(v * 10) / 10)).replace('.', lang === 'pt' ? ',' : '.');
/** A number just as it is: 0.25 or 0,25. */
export const decimal = (v: number): string => String(v).replace('.', lang === 'pt' ? ',' : '.');
/** "a, b and c". */
export const list = (xs: readonly string[]): string => (xs.length > 1 ? tr`${xs.slice(0, -1).join(', ')} and ${xs[xs.length - 1]}` : xs.join(''));

/** A day written "27 December 2026", as the language writes it. */
export const dayName = (day: string): string => (lang === 'en' ? day : new Date(`${day} UTC`).toLocaleDateString(LOCALE, { timeZone: 'UTC', day: 'numeric', month: 'long', year: 'numeric' }));

/** Puts the paintings' titles, dates and labels in the language shown. Without the file they stay in English. */
export async function inOurWords(art: { id: string }[], base: string): Promise<void> {
  if (lang === 'en') return;
  const said = await fetch(`${base}puzzles/${LOCALE}.json`).then((r) => r.json() as Promise<Record<string, object>>).catch(() => ({} as Record<string, object>));
  for (const a of art) Object.assign(a, said[a.id]);
}

/** Keeps the language and starts the page again in it, on the menu. Only offered there, where nothing is lost by it. */
export function setLang(to: Lang): void {
  if (to === lang) return;
  try { localStorage.setItem(KEY, to); } catch { /* a private window: this visit only, by the address */ }
  const url = new URL(location.href);
  for (const k of ['mode', 'auto', 'join']) url.searchParams.delete(k); // a link that opened the daily or a friend's game has done its work
  if (keptLang() === to) url.searchParams.delete('lang'); else url.searchParams.set('lang', to);
  location.replace(url);
}
