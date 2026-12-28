// A placement keeps the steps it was counted in, and they always add up to what it scored (v0.123).
import { describe, expect, it } from 'vitest';
import { textOf, tint } from '../src/cards';
import { CURIOS, EYES, fill, LEVELS, PAIRS } from '../src/core/items';
import { Round, type GameEvent, type RoundSpec } from '../src/core/round';
import pt from '../src/i18n/pt';
import { tile } from '../src/icons';
import { countedHtml, receiptHtml, stepAmount, stepColour } from '../src/receipt';

const TOOLS = [...CURIOS, ...EYES, ...PAIRS];
const make = (over: Partial<RoundSpec> = {}) => { const r = new Round({ board: { rows: 4, cols: 6, seed: 5, marks: { face: [0, 1, 2, 7, 8], tree: [3, 4, 9, 10] } }, time: 60, target: 1e9, curios: [], boss: null, memo: {}, ...over }); r.running = true; return r; };
type Slam = Extract<GameEvent, { type: 'slam' }>;
/** Joins every other pair of loose neighbours, then places what is loose, until the painting is done; every placement made. */
function play(r: Round): Slam[] {
  const out: Slam[] = [], keep = (es: GameEvent[]) => { for (const e of es) if (e.type === 'slam') out.push(e); };
  for (let i = 0; i < 80 && !r.over && !r.complete; i++) {
    const c = r.loose()[0];
    if (!c) break;
    const mate = i % 2 ? r.partners(c)[0] : undefined;
    if (mate) { r.table.move(c, mate.x, mate.y); keep(r.drop(c)); }
    const held = r.loose()[0];
    if (held) { r.table.move(held, 0, 0); keep(r.drop(held)); }
    r.tick(0.4);
  }
  return out;
}

describe('How a placement is counted', () => {
  it('keeps steps that add up to its points, whatever the tools and the boss', () => {
    let seen = 0;
    const sets = [[], ['glue', 'ribbon', 'block'], ['spark', 'star', 'undercoat', 'fine', 'primed'], ['pentimento', 'glaze', 'thread', 'gamble', 'stamp'], ['society', 'pleinair', 'portraitist', 'frame', 'corner'], ['quick', 'tesserae', 'hot', 'encore', 'solo']];
    for (const curios of sets) for (const boss of [null, 'miser']) for (const level of [1, 3]) {
      const r = make({ curios, boss, polish: Object.fromEntries(curios.map((id) => [id, level])) }), slams = play(r);
      expect(slams.length).toBeGreaterThan(2); // bonus pieces can finish a board in a few
      for (const e of slams) {
        let paint = 0, times = 1, by = 1;
        for (const s of e.steps) {
          if (s.on === 'points') by *= s.n; else if (s.on === 'paint') paint = s.op === '×' ? paint * s.n : paint + s.n; else times = s.op === '×' ? times * s.n : times + s.n;
          expect([s.paint, s.times].map((v) => +v.toFixed(6))).toEqual([paint, times].map((v) => +v.toFixed(6)));
          seen++;
        }
        expect(Math.round(paint)).toBe(e.chips);
        expect(times).toBeCloseTo(e.mult, 6);
        expect(Math.abs(Math.round(paint * times * by) - e.gained)).toBeLessThanOrEqual(1);
      }
    }
    expect(seen).toBeGreaterThan(800);
  });

  it('tells each tool on its own, as added or multiplied, in the order they work', () => {
    const told = (curios: string[]) => {
      const r = make({ curios }), c = r.loose().find((x) => r.partners(x).length)!, one = r.forecast(c)!.steps.filter((s) => s.tool);
      const mate = r.partners(c)[0]!;
      r.table.move(c, mate.x, mate.y);
      r.drop(c);
      const pair = r.table.clusterOf(c.members[0]!);
      expect(pair.members.length).toBe(2);
      return [one, r.forecast(pair)!.steps.filter((s) => s.tool)].map((l) => l.map((s) => [s.tool, s.op, s.n]));
    };
    expect(told(['glue', 'encore'])).toEqual([[['encore', '×', 1.5]], [['glue', '+', 4], ['encore', '×', 1.5]]]); // one piece: the glue does nothing
    expect(told(['encore', 'glue'])[1]).toEqual([['encore', '×', 1.5], ['glue', '+', 4]]);
  });

  it('keeps the last and the best placement, also through a save', () => {
    const r = make({ curios: ['glue'] }), slams = play(r), best = Math.max(...slams.map((e) => e.gained));
    expect([r.lastCount!.gained, r.bestCount!.gained, r.bestSlam]).toEqual([slams.at(-1)!.gained, best, best]);
    const again = make({ curios: ['glue'] });
    expect(again.restore(JSON.parse(JSON.stringify(r.snapshot())))).toBe(true);
    expect(again.bestCount).toEqual(r.bestCount);
    expect(receiptHtml(again.bestCount!, 'best')).toContain('Best placement');
    const old = JSON.parse(JSON.stringify(r.snapshot())); // a game kept before v0.123 has neither
    delete old.fields.lastCount; delete old.fields.bestCount;
    const older = make({ curios: ['glue'] });
    expect(older.restore(old)).toBe(true);
    expect([older.lastCount, older.bestCount]).toEqual([null, null]);
  });

  it('prints a sum that is true, a boss’s share and all', () => {
    const numbers = (html: string) => html.replace(/<span class="counted-(name|how)">[^<]*<\/span>/g, '').replace(/<[^>]*>/g, ' ').replace(/,/g, '');
    let shares = 0;
    for (const boss of [null, 'miser']) for (const curios of [['glue', 'encore'], ['solo', 'thread', 'gamble']]) for (const e of play(make({ curios, boss }))) {
      const said = numbers(countedHtml({ steps: e.steps, paint: e.chips, times: e.mult, gained: e.gained }, 'last')), [left, right] = said.split('=').map((x) => x.split('×').map(Number));
      if (left!.length > 2) shares++;
      expect(Math.abs(left!.reduce((a, b) => a * b, 1) - right![0]!), said).toBeLessThanOrEqual(1 + 0.005 * e.chips);
    }
    expect(shares).toBeGreaterThan(0);
  });

  it('says a step in the colour of the number it goes to', () => {
    const s = { by: 'tool', on: 'times', op: '×', n: 2.5, tool: 'ribbon', paint: 120, times: 25 } as const;
    expect([stepAmount(s), stepColour(s), stepAmount({ ...s, op: '+', n: 4 }), stepColour({ ...s, op: '+', n: 4 }), stepColour({ ...s, on: 'paint', op: '+' })]).toEqual(['×2.5', 'times x', '+4', 'times', 'paint']);
  });
});

describe('Paint is blue and the multiplier rose', () => {
  it('in every tool’s badge and words, at each level, in both languages', () => {
    for (const c of TOOLS) for (let l = 1; l <= LEVELS; l++) {
      const badge = fill(c.badge, c, l), words = fill(c.text, c, l), scores = /multiplier/.test(c.text) ? 'times' : /paint(?! by)/.test(c.text) && c.slam || /paint/.test(c.badge) ? 'paint' : null;
      if (c.gives) {
        expect(tile(c.id, l), c.id).toContain(`badge ${c.gives}${badge.startsWith('×') ? ' x' : ''}"`);
        if (c.id !== 'quick') for (const said of [textOf(c, true, l), tint(fill(pt[c.text]!, c, l))]) expect(said, `${c.id}: ${said}`).toContain(`<em class="amt ${c.gives}${badge.startsWith('×') ? ' x' : ''}">`);
      } else expect(tile(c.id, l), c.id).toMatch(/badge"/);
      if (scores && !c.eye) expect(c.gives, `${c.id}: ${words}`).toBe(scores);
    }
  });
});
