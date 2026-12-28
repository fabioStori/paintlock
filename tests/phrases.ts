// Finds every phrase the game may show: tr`…`, tr('…') and plural(n, 'one', 'many'), in the order they stand in the source.
import { readdirSync, readFileSync } from 'node:fs';
import { parseAst } from 'rolldown/parseAst';

export interface Phrase { file: string; line: number; key: string; /** The code of each slot. */ slots: string[] }

type Node = { type: string; start: number; end: number } & Record<string, any>;
export function sources(dir = 'src'): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => e.isDirectory() ? sources(`${dir}/${e.name}`) : e.name.endsWith('.ts') ? [`${dir}/${e.name}`] : []).filter((f) => !/i18n\/pt|patches\.ts/.test(f));
}

export function phrases(files = sources()): Phrase[] {
  const out: Phrase[] = [];
  for (const file of files) {
    const code = readFileSync(file, 'utf8').replace(/^\uFEFF/, ' ');
    const add = (n: Node, key: string, slots: string[] = []) => { out.push({ file, line: code.slice(0, n.start).split('\n').length, key, slots }); };
    const walk = (n: any): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'TaggedTemplateExpression' && n.tag.name === 'tr') {
        const q: Node = n.quasi;
        add(n as Node, q.quasis.map((x: any, i: number) => (i ? `{${i - 1}}` : '') + x.value.cooked).join(''), q.expressions.map((x: Node) => code.slice(x.start, x.end)));
      }
      if (n.type === 'CallExpression') {
        const a = n.arguments;
        if (n.callee.name === 'tr' && typeof a[0]?.value === 'string') add(n, a[0].value);
        if (n.callee.name === 'plural' && typeof a[1]?.value === 'string') add(n, `${a[1].value}|${a[2]?.value ?? `${a[1].value}s`}`);
      }
      for (const k in n) if (k !== 'type' && n[k] && typeof n[k] === 'object') walk(n[k]);
    };
    walk(parseAst(code, { lang: 'ts' }).body);
  }
  return out;
}

/** English a player would see that never went through tr: words between tags, labels, and the little words that join a list. Names printed on keys and in addresses stay. */
export function unmarked(files = sources()): string[] {
  const out: string[] = [];
  for (const file of files) {
    const code = readFileSync(file, 'utf8').replace(/^\uFEFF/, ' ');
    const say = (n: Node, s: string) => {
      const seen = [...[...s.matchAll(/ (?:aria-label|title|alt|placeholder)="([^"]*)/g)].map((m) => m[1]!), ...[...s.matchAll(/>([^<>]*)(?=<)/g)].map((m) => m[1]!), .../^ (or|and|of|by|with|to) $/.test(s) ? [s] : []];
      for (const x of seen) if (/[A-Za-z]{2}/.test(x) && !/=$|^(Esc|Back|Start)$/.test(x)) out.push(`${file}:${code.slice(0, n.start).split('\n').length} ${x.trim()}`);
    };
    const walk = (n: any): void => {
      if (!n || typeof n !== 'object') return;
      if (Array.isArray(n)) { n.forEach(walk); return; }
      if (n.type === 'TaggedTemplateExpression' && n.tag.name === 'tr') { walk(n.quasi.expressions); return; }
      if (n.type === 'CallExpression' && (n.callee.name === 'tr' || n.callee.name === 'plural')) { walk(n.arguments.slice(0, 1).filter((a: any) => a.type !== 'Literal')); return; }
      if (n.type === 'TemplateLiteral') { say(n, n.quasis.map((q: any) => q.value.cooked).join('\0')); walk(n.expressions); return; }
      if (n.type === 'Literal') { if (typeof n.value === 'string') say(n, n.value); return; }
      for (const k in n) if (k !== 'type' && n[k] && typeof n[k] === 'object') walk(n[k]);
    };
    walk(parseAst(code, { lang: 'ts' }).body);
  }
  return out;
}

/** The titles of the music. */
export const tracks = (): string[] => (JSON.parse(readFileSync('public/music/music.json', 'utf8')) as { title: string }[]).map((t) => t.title);
/** The words written in index.html, which src/i18n changes in place. */
export function pageWords(): string[] {
  const html = readFileSync('index.html', 'utf8').replace(/^[\s\S]*<body[^>]*>/, '').replace(/<!--[\s\S]*?-->|<script[\s\S]*?<\/script>/g, '');
  const said = [...html.replace(/<[^>]*>/g, '\n').split('\n'), ...[...html.matchAll(/ (?:title|aria-label|alt)="([^"]*)"/g)].map((m) => m[1]!)];
  return [...new Set(said.map((s) => s.trim()).filter((s) => /[A-Za-z]{2}/.test(s)))];
}
