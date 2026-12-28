// How a placement was counted, one line for each step (v0.123): what added or multiplied, by how much, and the sum so far.
// The table counts it aloud in the same steps (count.ts). Paint is blue and the multiplier rose wherever they are told.
import { dec, decimal, num, plural, tr } from './i18n';
import { curio } from './core/items';
import type { Counted, Step } from './core/round';
import { esc } from './cards';
import { CROSS, tile } from './icons';

/** A multiplier: 2.5, or 1,250 once it is large. */
export const fmtMult = (v: number): string => (v >= 100 ? num(v) : dec(v));

/** To the hundredth, where it is read rather than watched: 253 × 28.75 is what makes 7,274, not 253 × 28.8. */
const exact = (v: number): string => (v >= 1000 ? num(v) : decimal(Math.round(v * 100) / 100));

/** What a step is called. */
export function stepName(s: Step): string {
  const n = s.count ?? 0;
  switch (s.by) {
    case 'palette': return tr`Palette`;
    case 'pieces': return plural(n, 'piece');
    case 'edges': return plural(n, 'side touching', 'sides touching');
    case 'speed': return tr`Speed`;
    case 'gold': return tr`Gold pieces`;
    case 'leaves': return tr`Greenery`;
    case 'painted': return tr`Painted in for you`;
    case 'flow': return tr`Flow of ${n}`;
    case 'group': return tr`Group of ${n}`;
    case 'bonus': return plural(n, 'bonus piece');
    case 'figures': return tr`Figures`;
    case 'solo': return tr`Single piece, by the boss’s rule`;
    case 'own': return tr`Your own corners`;
    case 'tool': return curio(s.tool!).name;
  }
}
/** What a step adds or multiplies: +10, −2 or ×2.5. */
export const stepAmount = (s: Step): string => `${s.op === '×' ? '×' : s.n < 0 ? '−' : '+'}${s.on === 'paint' ? num(Math.abs(s.n)) : exact(Math.abs(s.n))}`;
/** Its colour: blue for paint, rose for the multiplier, plain for the points themselves, and solid where it multiplies. */
export const stepColour = (s: Step): string => `${s.on}${s.op === '×' ? ' x' : ''}`;
/** What the points themselves were multiplied by, by a boss's rule or a side of one's own: " × 0". */
export const factors = (steps: readonly Step[]): string => steps.filter((s) => s.on === 'points').map((s) => ` × ${exact(s.n)}`).join('');

/** paint × multiplier = points, in the colours of the two numbers beside the table. */
const sum = (c: Counted): string => {
  const paint = num(c.paint), times = exact(c.times), points = num(c.gained), more = factors(c.steps);
  return `<span class="sum-of${paint.length + times.length + points.length + more.length > 14 ? ' long' : ''}"><b class="swatch paint">${paint}</b><i>×</i><b class="swatch times">${times}</b>${more ? `<i>${more.trim()}</i>` : ''}<i>=</i><b class="sum-points">${points}</b></span>`;
};

/** A placement in one line, on the pause card and the results. Pressed, it opens step by step. */
export const countedHtml = (c: Counted | null | undefined, which: 'last' | 'best'): string =>
  c ? `<button type="button" class="counted" data-counted="${which}"><span class="counted-name">${which === 'best' ? tr`Best placement` : tr`Last placement`}</span>${sum(c)}<span class="counted-how">${tr`See how`}</span></button>` : '';

/** The placement step by step: the paint, then the multiplier, then the points. */
export function receiptHtml(c: Counted, which: 'last' | 'best'): string {
  const row = (s: Step): string => `<li><span class="from">${s.tool ? tile(s.tool, 1, false) : ''}</span><span class="what">${esc(stepName(s))}</span><em class="amt ${stepColour(s)}">${stepAmount(s)}</em>${s.on === 'points' ? '<span></span>' : `<b>${s.on === 'paint' ? num(s.paint) : exact(s.times)}</b>`}</li>`;
  const part = (on: Step['on'], name: string, from: string): string => `<section><h3><span>${name}</span><b>${from}</b></h3><ol>${c.steps.filter((s) => s.on === on).map(row).join('')}</ol></section>`;
  const after = c.steps.filter((s) => s.on === 'points');
  return `<div class="receipt-head"><h2>${which === 'best' ? tr`Best placement` : tr`Last placement`}</h2><button type="button" class="shut" data-close aria-label="${tr`Close`}" title="${tr`Close`}" autofocus>${CROSS}</button></div>
    <div class="receipt" tabindex="0" aria-label="${tr`How it was counted`}">${part('paint', tr`Paint`, '0')}${part('times', tr`Multiplier`, '1')}</div>
    ${after.length ? `<ol class="receipt-after">${after.map(row).join('')}</ol>` : ''}<p class="receipt-sum">${sum(c)} ${tr`points`}</p>`;
}
