// What the tutorial teaches, and what the player has shown they know. Nothing here waits for an order: any event at any
// time teaches what it shows, and the step shown is always the first lesson not yet learned. Pure, so a bot can play it.
import { num, tr } from '../i18n';
import type { Cluster } from './clusters';
import type { GameEvent, Round, Special } from './round';

export type LessonId = 'place' | 'join' | 'palette' | 'quick' | 'finish' | 'block' | 'splash' | 'fits' | 'stroke' | 'five' | 'swatch' | 'supply' | 'goal';

/** The lessons of each of the tutorial's three paintings, in the order they are shown. */
export const LESSONS: readonly (readonly LessonId[])[] = [
  ['place', 'join', 'palette', 'quick', 'finish'],
  // each bonus piece is earned, then set off; played as shown, the last one finishes the painting, and 'finish' goes by unseen
  ['block', 'splash', 'fits', 'stroke', 'five', 'swatch', 'finish'],
  ['supply', 'goal'],
];
/**
 * How each painting is set out, by hand, so that every step can be shown on the table and is the same for everyone: how it
 * is cut and laid (the seed), the order its pieces come out, where a mark lands, and the pieces a step points at first.
 * Pieces are numbered from the top left, row by row.
 */
export interface Scene { seed: number; order?: readonly number[]; bonus?: Partial<Record<Special, readonly number[]>>; first?: Partial<Record<LessonId, readonly number[]>> }
export const SCENES: readonly Scene[] = [
  { seed: 11, order: [0, 5, 10, 3, 6, 9, 2, 11, 1, 4, 7, 8], first: { place: [0] } },
  // 4 rows of 6. The block fills the top left corner; the Splash beside it paints in 3; four fits below; the Stroke paints
  // in the right-hand column; five make a U at the foot; the Swatch paints in the last two, and the painting is finished.
  { seed: 7, order: [0, 7, 1, 6, 2, 12, 18, 13, 19, 5, 14, 20, 21, 22, 16, 4, 10, 15, 3, 8, 9, 11, 17, 23],
    bonus: { bomb: [2], col: [5, 11, 17, 23], prism: [15, 10, 4] }, first: { block: [0, 1, 6, 7], fits: [12, 18, 13, 19], five: [14, 20, 21, 22, 16] } },
  { seed: 5 },
];
/** Fits that earn a Stroke, as everywhere in the game. Until its step, and after it, the tutorial gives none. */
export const STROKE_FITS = 4, NO_STROKES = 1000;
/** Sets the table's rules for the step shown: Strokes are earned only while the step is about earning one. */
export function tend(r: Round, part: number, id: LessonId | null): void { if (part < 2) r.strokesEvery(id === 'fits' ? STROKE_FITS : NO_STROKES); }
/** The bonus piece each lesson is about, if any. */
export const MARKS: Partial<Record<LessonId, readonly Special[]>> = { splash: ['bomb'], stroke: ['row', 'col'], swatch: ['prism'] };

/** What one event shows the player knows. `known` is what was known before it. */
export function learned(e: GameEvent, known: ReadonlySet<LessonId>): LessonId[] {
  const out: LessonId[] = [];
  // Quick: two fits in a row, fast. The first fit of a painting is always fast, so it counts once pieces have been placed together.
  const quick = 'grade' in e && !!e.grade && known.has('palette');
  if (e.type === 'join') { out.push('join'); if (quick) out.push('quick'); }
  else if (e.type === 'slam') {
    out.push('place');
    if (e.size >= 2) out.push('join', 'palette'); // placing joined pieces shows the join as well
    if (quick) out.push('quick');
    if (e.size >= 5) out.push('five');
    // only a mark on a piece placed by hand: one set off by another bonus piece has shown nothing
    const lead = e.pieces.slice(0, e.size);
    for (const [id, kinds] of Object.entries(MARKS) as [LessonId, readonly Special[]][]) if (e.blasts.some((b) => kinds.includes(b.kind) && lead.includes(b.piece))) out.push(id);
  } else if (e.type === 'special') out.push(e.kind === 'bomb' ? 'block' : e.kind === 'prism' ? 'five' : 'fits');
  else if (e.type === 'painting') out.push('finish');
  else if (e.type === 'target') out.push('goal');
  return out;
}

/** The lesson to show: the first of the painting's not yet learned, or null when all are. */
export const current = (part: number, known: ReadonlySet<LessonId>): LessonId | null => LESSONS[part]!.find((id) => !known.has(id)) ?? null;

/** Fits on the quick step before it is let go anyway: a slow hand is never stuck there. */
export const PATIENCE = 6;

/** What one painting of the tutorial has taught so far. The coach on screen and the test bot both run on this. */
export class Lessons {
  readonly known = new Set<LessonId>();
  readonly part: number;
  /** Fits made on the quick step without being quick. */
  private slow = 0;
  constructor(part: number) { this.part = part; }
  /** The lesson shown, or null once all are learned. */
  get id(): LessonId | null { return current(this.part, this.known); }
  get done(): boolean { return this.id === null; }
  /** Learns from what just happened. Returns what was newly learned. */
  see(events: readonly GameEvent[]): LessonId[] {
    const out: LessonId[] = [];
    /** A painting finished counts once everything else is learned: before that it is set out again, so none is ever left unfinished. */
    const early = (id: LessonId) => id === 'finish' && LESSONS[this.part]!.some((l) => l !== 'finish' && !this.known.has(l));
    const add = (id: LessonId) => { if (!this.known.has(id) && !early(id)) { this.known.add(id); out.push(id); } };
    for (const e of events) {
      const was = this.id;
      for (const id of learned(e, this.known)) add(id);
      if (was === 'quick' && !this.known.has('quick') && (e.type === 'join' || e.type === 'slam') && ++this.slow >= PATIENCE) add('quick');
      if (e.type === 'target' && this.part === 2) for (const id of LESSONS[2]!) add(id); // the goal ends it, whatever is left
    }
    return out;
  }
  /** Learns from the table as it is: a joined cluster shows a join; with no supply held there is nothing to use. */
  look(r: Round, supplies: number): void {
    if (r.loose().some((c) => c.members.length > 1)) this.known.add('join');
    if (this.id === 'supply' && supplies === 0) this.known.add('supply');
  }
  /** A supply was used. */
  used(): void { this.known.add('supply'); }
}

// ---- what the table offers: a step is never shown without a way to do it

/** Loose clusters beside this one that it can be joined to. */
export function partners(r: Round, c: Cluster, within?: ReadonlySet<number>): Cluster[] {
  const out = new Set<Cluster>();
  for (const p of c.members) for (const q of r.table.neighbours(p)) {
    const to = r.table.clusterOf(q);
    if (to === c || to.locked || r.hidden(q) || (within && !within.has(q))) continue;
    out.add(to);
  }
  return [...out];
}
/** Pieces to join before they are placed together: all of them, and those still in the box. */
export interface Plan { cells: number[]; boxed: number[] }
const open = (r: Round, p: number): boolean => !r.table.clusterOf(p).locked;
const planOf = (r: Round, cells: readonly number[]): Plan => ({ cells: [...cells], boxed: cells.filter((p) => !r.isLoose(p)) });
/** All of these can still be placed, and no group on the table reaches outside them. */
const whole = (r: Round, cells: readonly number[]): boolean => cells.every((p) => open(r, p) && r.table.clusterOf(p).members.every((q) => cells.includes(q)));
/** The 2×2 block to build: the one that needs least from the box, then the closest to done, then the scene's own. */
function blockPlan(r: Round, first?: readonly number[]): Plan | null {
  const { cols, rows } = r.board;
  let best: Plan | null = null, least = Infinity;
  for (let y = 0; y < rows - 1; y++) for (let x = 0; x < cols - 1; x++) {
    const cells = [y * cols + x, y * cols + x + 1, (y + 1) * cols + x, (y + 1) * cols + x + 1];
    if (!whole(r, cells)) continue;
    const plan = planOf(r, cells), cost = plan.boxed.length * 10 + new Set(cells.map((p) => r.table.clusterOf(p))).size - (first?.every((p) => cells.includes(p)) ? 0.5 : 0);
    if (cost < least) { best = plan; least = cost; }
  }
  return best;
}
/** Five pieces to place at once: a group that large already, the scene's own, or the largest group grown with its neighbours. */
function fivePlan(r: Round, first?: readonly number[]): Plan | null {
  const loose = [...r.loose()].sort((a, b) => b.members.length - a.members.length), top = loose[0];
  if (!top) return null;
  if (top.members.length >= 5) return planOf(r, top.members);
  if (first && whole(r, first)) return planOf(r, first);
  let best: Plan | null = null;
  for (const c of loose) {
    if (best && c.members.length === 1 && top.members.length > 1) break; // the group already begun goes on
    const cells = [...c.members];
    while (cells.length < 5) {
      const near = [...new Set(cells.flatMap((p) => r.table.neighbours(p)))].filter((q) => !cells.includes(q) && open(r, q)), next = near.find((q) => r.isLoose(q)) ?? near[0];
      if (next === undefined) break;
      cells.push(...r.table.clusterOf(next).members);
    }
    if (cells.length < 5) continue;
    const plan = planOf(r, cells);
    if (!best || plan.boxed.length < best.boxed.length) best = plan;
  }
  return best;
}
/** The pieces the step joins before placing them, if it is about that. */
export const plan = (r: Round, id: LessonId, scene?: Scene): Plan | null => (id === 'block' ? blockPlan(r, scene?.first?.block) : id === 'five' ? fivePlan(r, scene?.first?.five) : null);
/** The groups on the table that a plan's pieces lie in. */
export const parts = (r: Round, p: Plan): Cluster[] => [...new Set(p.cells.map((q) => r.table.clusterOf(q)))];
/** A loose cluster with one of these marks. */
export const marked = (r: Round, kinds: readonly Special[]): Cluster | null => r.loose().find((c) => c.members.some((p) => kinds.includes(r.specials.get(p)!))) ?? null;

/** What the table needs before the lesson can be done. */
export type Need = 'ok' | 'mark' | 'fetch' | 'rest' | 'wait';
/**
 * Can the lesson be done on the table as it is? 'mark': a bonus piece must be given; 'fetch': pieces it needs are still in
 * the box; 'rest': too little is left, so the rest is placed first and the painting is then set out again, never before; 'wait': the painting is finished and the next board is on its way.
 */
export function need(r: Round, id: LessonId, supplies: number, scene?: Scene): Need {
  const loose = r.loose();
  if (id === 'supply') return supplies > 0 ? 'ok' : 'wait';
  if (!loose.length) return 'wait';
  const kinds = MARKS[id];
  if (kinds) return marked(r, kinds) ? 'ok' : loose.some((c) => c.members.some((p) => kinds.some((k) => r.gain(k, p) > 0))) ? 'mark' : 'rest';
  const pair = () => loose.some((c) => partners(r, c).length > 0);
  if (id === 'join') return pair() ? 'ok' : 'rest';
  if (id === 'palette') return loose.some((c) => c.members.length > 1) || pair() ? 'ok' : 'rest';
  if (id === 'block' || id === 'five') { const p = plan(r, id, scene); return !p ? 'rest' : p.boxed.length ? 'fetch' : 'ok'; }
  return 'ok'; // place, quick, finish, fits, goal: any loose piece will do
}

// ---- what the coach says: one short line a step, and nothing that isn't on the screen

/** What is on the screen as the line is chosen. */
export interface Seen {
  /** The yellow outline of where the glowing piece goes is drawn. */
  outline: boolean;
  /** A joined cluster is loose on the table. */
  joined: boolean;
  /** Too little is left for the step: the painting is finished first, then set out again. */
  rest?: boolean;
  /** The pieces to join before placing are all joined. */
  ready: boolean;
  /** A mouse and keys, rather than touch. */
  desktop: boolean;
  /** The painting's goal. */
  target: number;
}
export const TITLES: Record<LessonId, string> = {
  place: tr`Place a piece`, join: tr`Join two pieces`, palette: tr`Place them together`, quick: tr`Be quick`, finish: tr`Finish the painting`,
  block: tr`Earn a Splash`, splash: tr`Set off the Splash`, fits: tr`Earn a Stroke`, stroke: tr`Set off the Stroke`, five: tr`Earn a Swatch`, swatch: tr`Set off the Swatch`, supply: tr`Use a supply`, goal: tr`Reach the goal`,
};
/** The line for a lesson: at most 12 words, the word that matters in bold. */
export function line(id: LessonId, s: Seen): string {
  if (s.rest) return tr`Place the <b>rest</b>. The painting then starts again.`;
  switch (id) {
    case 'place': return s.outline ? tr`Drag the <b>glowing</b> piece onto its outline.` : tr`Drag a piece to its <b>place</b> on the canvas.`;
    case 'join': return s.outline ? tr`Drag the glowing piece to the outline. The two <b>join</b>.` : tr`<b>Join</b> two neighbouring pieces off the canvas.`;
    case 'palette':
      if (!s.joined) return s.outline ? tr`First <b>join</b> two: the glowing piece goes on the outline.` : tr`First <b>join</b> two neighbouring pieces off the canvas.`;
      return tr`Place the <b>joined</b> pieces: they score together.`;
    case 'quick': return tr`Fit two pieces <b>fast</b>, one right after the other.`;
    case 'finish': return tr`Place the <b>rest</b>. Not sure? Clear table costs nothing.`;
    case 'block':
      if (s.ready) return tr`Now place the whole <b>block</b> on the canvas.`;
      return s.outline ? tr`Before placing, join a <b>2×2 block</b>. Follow the glow.` : tr`Before placing, join four pieces into a <b>2×2 block</b>.`;
    case 'splash': return s.outline ? tr`Place the piece with the <b>star</b>: its neighbours paint in.` : tr`A <b>Splash</b> is coming: four joined in a block earn one.`;
    case 'fits': return tr`<b>Four fits</b> earn a Stroke: join or place any pieces.`;
    case 'stroke': return s.outline ? tr`Place the piece with the <b>arrow</b>: its line paints in.` : tr`A <b>Stroke</b> is coming: it paints a whole line.`;
    case 'five':
      if (s.ready) return tr`Now place all <b>five</b> at once.`;
      return s.outline ? tr`Before placing, join <b>five</b>. Follow the glow.` : tr`Before placing, join <b>five</b> pieces off the canvas.`;
    case 'swatch': return s.outline ? tr`Place the <b>rainbow</b> piece: its look-alikes paint in.` : tr`A <b>Swatch</b> is coming: it paints in look-alikes.`;
    case 'supply': return s.desktop ? tr`Click one of your <b>supplies</b>, or press its number.` : tr`Tap one of your <b>supplies</b>.`;
    case 'goal': return `${tr`Reach <b>${num(s.target)}</b> points before the clock runs out.`}`;
  }
}
export type Nudge = 'miss' | 'other' | 'count' | 'fetched' | 'park' | 'mark' | 'crow' | 'early';
/** A word after a slip, under the step's line. Null: better said with nothing. */
export function nudge(n: Nudge, s: Pick<Seen, 'outline'>): string | null {
  if (n === 'early') return tr`That fit, but too few at once. <b>Join</b> them all first.`;
  if (n === 'count') return tr`Not there. A wrong place starts the <b>count</b> again.`;
  if (n === 'fetched') return tr`The pieces you <b>need</b> are out of the box.`;
  if (n === 'other') return s.outline ? tr`That was another piece. Take the <b>glowing</b> one.` : tr`Not there. Not sure? Clear table costs nothing.`;
  if (n === 'crow') return tr`A crow took a loose piece. <b>Joined</b> pieces are safe.`;
  if (n === 'miss') return s.outline ? tr`Not there: drop it right on the <b>outline</b>.` : tr`Not there. Not sure? Clear table costs nothing.`;
  if (n === 'park') return s.outline ? tr`Parked, which is free. The <b>outline</b> shows where.` : null;
  return s.outline ? tr`Good one. The piece with the <b>mark</b> sets it off.` : null;
}
/** Words in a line, without its markup. */
export const words = (html: string): number => html.replace(/<[^>]+>/g, '').split(/\s+/).filter(Boolean).length;
