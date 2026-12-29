// What a tool can do right now: at rest when it cannot work on this level any more, or not yet, and how far one that counts
// has come. Shown on the tool beside the table (v0.124), so a player need not keep count.
import { dec, plural, tr } from '../i18n';
import { curio, valueOf, type Eye } from './items.ts';
import type { Subject } from './marks.ts';
import type { Round } from './round.ts';

export interface ToolState {
  /** False while it is at rest. */
  on: boolean;
  /** A few characters for its corner, or none. */
  note: string;
  /** The same in words, for its description. */
  why: string;
}

/** From this flow on, Wet on Wet and Sfumato work; a placement adds a step before it is counted. */
const HOT = 8;

export function toolState(r: Round, id: string, level = 1): ToolState | null {
  const v = valueOf(curio(id), level), t = r.tally, by = (steps: readonly [number, number, number]) => steps[Math.min(3, Math.max(1, level)) - 1]!;
  const rest = (why: string, note = ''): ToolState => ({ on: false, note, why }), work = (note: string, why: string): ToolState => ({ on: true, note, why });
  const left = (test: (p: number) => boolean): number => { let n = 0; for (const p of r.active) if (!r.table.clusterOf(p).locked && test(p)) n++; return n; };
  const border = (): ToolState | null => (left((p) => r.layout.isBorder(p)) ? null : rest(tr`At rest: no border piece left on this level`));
  const shows = (s: Subject): number => { const list = r.board.marks?.[s]; return list?.length ? left((p) => list.includes(p)) : 0; };
  const eye = (e: Exclude<Eye, 'colour'>): ToolState => { const n = t.lit.get(e) ?? 0; return work(String(n), tr`Numbers left on this level: ${n}`); };
  const count = (n: number, of: number, why: string): ToolState | null => (of > 1 ? work(`${n % of}/${of}`, why) : null);
  const filled = (): ToolState | null => (r.filled.size ? null : rest(tr`At rest: no piece is painted in for you yet on this level`));
  const faces = (): ToolState => rest(tr`At rest: no piece with a face left on this level`), trees = (): ToolState => rest(tr`At rest: no piece with trees or plants left on this level`);
  switch (id) {
    case 'encore': return r.slams < 3 ? work(String(3 - r.slams), tr`${plural(3 - r.slams, 'placement')} left on this level`) : rest(tr`At rest until the next level: its first 3 placements are made`);
    case 'hot': case 'sfumato': return r.combo + 1 >= HOT ? null : rest(tr`At rest: the flow is ${r.combo}, and it works from ${HOT}`, `${r.combo}/${HOT}`);
    case 'varnishing': return r.clock <= 20 ? null : rest(tr`At rest until 20 seconds are left`, '20s');
    case 'clean': return r.mistakesThisPainting ? rest(tr`At rest until the next level: a mistake was made`) : null;
    case 'net': return t.free ? work(String(t.free), tr`${plural(t.free, 'free mistake')} left on this level`) : rest(tr`At rest until the next level: its free mistakes are used`);
    case 'thread': case 'years': { const n = r.spec.memo[id] ?? 0, most = id === 'thread' ? by([10, 14, 20]) : by([8, 12, 15]); return work(`+${dec(n)}`, tr`So far: +${dec(n)} multiplier, of at most +${most}`); }
    case 'stipple': { const n = Math.min(by([8, 12, 20]), v * (t.singles + 1)); return work(`+${dec(n)}`, tr`The next single piece: +${dec(n)} multiplier`); }
    case 'steady': return count(t.steady, v, tr`${t.steady % v} of ${v} Masterstrokes made`);
    case 'wheel': return count(t.wheel, v, tr`${t.wheel % v} of ${v} bonus pieces set off`);
    case 'fine': { const of = r.mods.strokeEvery; return count(r.fitsMade, of, tr`${r.fitsMade % of} of ${of} joins or placements made`); }
    case 'corner': return left((p) => r.layout.isCorner(p)) ? null : rest(tr`At rest: no corner piece left on this level`);
    case 'frame': case 'stretcher': case 'cartouche': case 'silhouette': return border();
    case 'edge-eye': return border() ?? eye('edge');
    case 'face-eye': return shows('face') ? eye('face') : faces();
    case 'tree-eye': return shows('tree') ? eye('tree') : trees();
    case 'colour-eye': return work(String(t.held), tr`Numbers left on this level: ${t.held}`);
    case 'portraitist': case 'society': return shows('face') ? null : faces();
    case 'pleinair': return shows('tree') ? null : trees();
    case 'gardener': return shows('tree') >= 3 ? null : shows('tree') ? rest(tr`At rest: fewer than 3 pieces with trees or plants left on this level`) : trees();
    case 'glaze': case 'fresco': return filled();
    case 'pentimento': { const n = v * r.filled.size; return filled() ?? work(`+${dec(n)}`, tr`Now: +${dec(n)} multiplier`); }
    case 'stamp': { const n = v * r.specials.size; return n ? work(`+${dec(n)}`, tr`Now: +${dec(n)} multiplier`) : rest(tr`At rest: no bonus piece waits on the table`); }
    default: return null;
  }
}
