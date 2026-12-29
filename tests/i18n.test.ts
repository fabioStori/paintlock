// Every phrase of the game has its Portuguese, and each translation fits the phrase it stands for.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { BOOSTERS, CURIOS, EYES, PAIRS } from '../src/core/items';
import { PRESETS, rulesKept, rulesSaid } from '../src/core/difficulty';
import { fill, pickLang } from '../src/i18n';
import pt from '../src/i18n/pt';
import { pageWords, phrases, tracks, unmarked } from './phrases';

const said = phrases(), keys = new Set([...said.map((p) => p.key), ...pageWords(), ...tracks()]);
const all = (s: string, re: RegExp) => (s.match(re) ?? []).sort().join(' ');

describe('Portuguese', () => {
  it('has every phrase of the game', () => {
    expect(said.length).toBeGreaterThan(2000);
    const missing = [...said.filter((p) => pt[p.key] === undefined).map((p) => `${p.file}:${p.line} ${p.key}`), ...[...pageWords(), ...tracks()].filter((k) => pt[k] === undefined)];
    expect(missing).toEqual([]);
  });

  it('misses no words written straight into the page', () => {
    expect(unmarked()).toEqual([]);
  });

  it('has nothing left over from phrases that are gone', () => {
    expect(Object.keys(pt).filter((k) => !keys.has(k))).toEqual([]);
  });

  it('keeps every value, tag, level and coin of a phrase', () => {
    const wrong = Object.entries(pt).filter(([k, v]) =>
      !v.trim() || all(k, /\{\d+\}/g) !== all(v, /\{\d+\}/g) || all(k, /<\/?[a-z]+[^>]*>/g) !== all(v, /<\/?[a-z]+[^>]*>/g)
      || /^\s*/.exec(k)![0] !== /^\s*/.exec(v)![0] || /\s*$/.exec(k)![0] !== /\s*$/.exec(v)![0]
      || (/\w\|\w/.test(k) && !/[{]/.test(k) && v.split('|').length !== 2) || (k.match(/\n/g) ?? []).length !== (v.match(/\n/g) ?? []).length);
    expect(wrong).toEqual([]);
  });

  it('says a tool or a supply at each of its three levels, in the campaign and in Arcade', () => {
    for (const x of [...CURIOS, ...EYES, ...PAIRS, ...BOOSTERS]) {
      const v = pt[x.text]!;
      expect(v, x.text).toBeTruthy();
      expect((v.match(/\{\}/g) ?? []).length, v).toBeLessThanOrEqual(1);
      for (const [, levels] of v.matchAll(/\{([^}]+)\}/g)) expect(levels!.split('|').length, v).toBe(3);
      for (const [, words] of v.matchAll(/\[([^\]]+)\]/g)) expect(words!.split('|').length, v).toBe(2);
      // the numbers of the English are all there, but for a count now said in words
      const n = (s: string) => new Set((s.replace(/\{([^}]*)\}/g, ' $1 ').match(/\d+/g) ?? []));
      for (const k of n(x.text)) if (k !== '1') expect(n(v).has(k), `${k} in ${v}`).toBe(true);
    }
  });

  it('writes the numbers of a phrase in it, but for those said in words', () => {
    // ids and addresses aside, a digit in the English is in the Portuguese too
    const lost = Object.entries(pt).filter(([k, v]) => {
      const n = (s: string) => (s.replace(/\{\d+\}/g, '').match(/\d+/g) ?? []);
      return n(k).some((d) => d.length < 4 && !n(v).includes(d)) && !/\{[^}]*\|/.test(k) && !/[12]\d00s|1400s|century/.test(k);
    });
    expect(lost.map(([k]) => k)).toEqual([]);
  });

  it('leaves no English word in the styles that cannot be changed', () => {
    const words = ['style', 'shop', 'kit', 'menu', 'phone', 'setup', 'book', 'page', 'views', 'looks', 'gala'].flatMap((f) => readFileSync(`src/${f}.css`, 'utf8').match(/content: ?['"][^'"]*[A-Za-z]{3}[^'"]*['"]/g) ?? []);
    expect(words).toEqual(["content: 'Start'", "content: 'Back'"]); // the names on a controller's own buttons
  });

  it('has the title and both facts of every painting', () => {
    const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as { id: string; date: string; facts?: string[] }[];
    const labels = JSON.parse(readFileSync('public/puzzles/pt-BR.json', 'utf8')) as Record<string, { title: string; date?: string; facts: string[] }>;
    expect(Object.keys(labels).sort()).toEqual(art.map((a) => a.id).sort());
    for (const a of art) {
      expect(labels[a.id]!.title, a.id).toBeTruthy();
      expect(labels[a.id]!.facts.length, a.id).toBe(a.facts?.length ?? 0);
      expect(labels[a.id]!.date ?? a.date, a.id).not.toMatch(/\b(ca\.|or|early|late|probably|by)\b/);
    }
  });
});

describe('Choosing a language', () => {
  it('follows the address, then the choice kept, then the browser', () => {
    expect(pickLang('pt', 'en', ['en-US'])).toBe('pt');
    expect(pickLang(null, 'en', ['pt-BR'])).toBe('en');
    expect(pickLang(null, null, ['de', 'pt-PT', 'en'])).toBe('pt');
    expect(pickLang(null, null, ['en-GB', 'pt-BR'])).toBe('en');
    expect(pickLang('xx', 'yy', ['ja'])).toBe('en');
  });

  it('puts the values where the translation wants them', () => {
    expect(fill('{1} de {0}, {1}', ['a', 'b'])).toBe('b de a, b');
    expect(fill('{0} e {3}', ['a'])).toBe('a e {3}');
  });
});

describe('What is kept and sent', () => {
  it('keeps the rules of a past campaign as data, and still reads the words kept before', () => {
    expect(rulesKept(3, PRESETS.studio)).toBe('step 3');
    expect(rulesKept(null, PRESETS.sunday)).toBe('sunday');
    expect(rulesSaid('step 3')).toBe('Step 3');
    expect(rulesSaid('step 0, friend')).toBe('Step 0 · Studio Painter, with a friend');
    expect(rulesSaid('master, two')).toBe('Old Master, for two');
    expect(rulesSaid('Step 4 · Old Master, with a friend')).toBe('Step 4 · Old Master, with a friend');
    expect(rulesSaid('Sunday Painter')).toBe('Sunday Painter');
  });
});
