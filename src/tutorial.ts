// The tutorial, played like the first act of a campaign: three paintings. The first teaches placing, joining and fitting
// fast; the second the bonus pieces; then the shop, and the start of an act, with a clock, a goal and its boss's rule.
// Players learn by doing: each step is one thing to do, with its target on the table and one short line. Anything done
// at any time counts (src/core/teach.ts), and no button has to be pressed. Each painting is set out by hand (SCENES), the
// same for everyone; whatever the player does with it, the pieces a step needs are brought out, on the same painting.
import { dec, num as whole, tr } from './i18n';
import type { Cluster } from './core/clusters';
import { GRADES, type GameEvent, type Grade, type Round } from './core/round';
import { Lessons, LESSONS, line, MARKS, marked, need, nudge, partners, parts, plan, SCENES, STROKE_FITS, tend, TITLES, type LessonId, type Need, type Nudge, type Plan, type Scene } from './core/teach';
import { touch } from './device';
import type { TableView } from './view/table';

export interface Part { title: string; /** For the title's tutorial menu. */ about: string; art: string; rows: number; cols: number; /** Seconds on the clock; 0 for none. */ time: number; target: number; lessons: readonly LessonId[] }

/** The three paintings. The third is the start of an act whose boss is the Crows. */
export const PARTS: readonly Part[] = [
  { title: tr`First strokes`, about: tr`Placing, joining, and fitting fast`, art: 'water-pitcher', rows: 3, cols: 4, time: 0, target: Infinity, lessons: LESSONS[0]! },
  { title: tr`Bonus pieces`, about: tr`The Splash, the Stroke and the Swatch`, art: 'sunflowers', rows: 4, cols: 6, time: 0, target: Infinity, lessons: LESSONS[1]! },
  { title: tr`An act begins`, about: tr`The shop, then a painting with a rule, a clock and a goal`, art: 'wheat-field', rows: 4, cols: 5, time: 120, target: 1000, lessons: LESSONS[2]! },
];
/** The act the third painting begins, and the strength of its rule there: a practice painting's. */
export const ACT_BOSS = 'crows', ACT_STRENGTH = 0.5;

/** The names of the speed bonus, as the guide gives them. */
export const GRADE_NAMES: Record<Exclude<Grade, ''>, string> = { masterstroke: tr`Masterstroke`, brilliant: tr`Brilliant`, quick: tr`Quick` };
/** The speed bonus in a line: names, times and paint. */
export const speedLine = (): string => GRADES.map(([s, g, paint]) => `${tr`<b>${GRADE_NAMES[g as Exclude<Grade, ''>]}</b> within ${s}s, +${paint} paint`}`).reverse().join('; ');

const num = (v: number) => (Number.isInteger(v) ? whole(v) : dec(v));
/** Seconds with nothing done before the hand shows the step again. */
export const IDLE = 20;
/** The same, on steps that are hard to guess from the table alone: joining several pieces, and using a supply. */
export const IDLE_HARD = 6;

export interface TutorHost {
  /** Every step of this painting is done. */
  done: () => void;
  /** Uses the first supply held, for Show me. */
  supply: () => void;
  /** Supplies held. */
  supplies: () => number;
}
const $ = (id: string) => document.getElementById(id)!;
const replay = (el: Element | null, cls: string) => { if (!el) return; el.classList.remove(cls); void (el as HTMLElement).offsetWidth; el.classList.add(cls); };

export class Tutor {
  done = false;
  readonly part: number;
  /** What the player has shown they know. */
  private readonly lessons: Lessons;
  get known(): ReadonlySet<LessonId> { return this.lessons.known; }
  /** A word after a slip, or praise, under the step's line, and until when. */
  private note = '';
  /** The note is about a slip: worth more, for its few seconds, than the line. */
  private slipped = false;
  private notes = 0;
  private waiting = false; // for a bonus mark, or pieces from the box
  /** Lessons whose hand has been shown. */
  private readonly shown = new Set<LessonId>();
  /** When the player last did anything. */
  private last = performance.now();
  private readonly idle: number;
  private readonly hand: HTMLElement;
  private handGoing: Animation | null = null;
  private readonly view: TableView;
  private readonly round: Round;
  private readonly host: TutorHost;
  private readonly scene: Scene;
  private readonly touched = () => { this.last = performance.now(); this.stopHand(); };

  constructor(view: TableView, round: Round, part: number, host: TutorHost) {
    this.view = view;
    this.round = round;
    this.part = part;
    this.lessons = new Lessons(part);
    this.host = host;
    this.scene = SCENES[part]!;
    $('coach-next').onclick = () => { this.show(); };
    document.body.classList.add('coached');
    document.body.dataset.part = String(part + 1);
    this.hand = document.getElementById('hand') ?? document.body.appendChild(Object.assign(document.createElement('div'), { id: 'hand', ariaHidden: 'true' }));
    this.hand.hidden = true;
    addEventListener('pointerdown', this.touched, true);
    addEventListener('keydown', this.touched, true);
    this.idle = window.setInterval(() => this.tick(), 250);
    this.refresh();
  }
  /** The lesson shown. Null once all are learned. */
  get id(): LessonId | null { return this.lessons.id; }

  /** Reacts to what the player just did. */
  see(events: GameEvent[]): void {
    if (this.done || (events.length && events.every((e) => e.type === 'fetched'))) return; // brought out for the step: nothing the player did
    const before = this.id, outline = this.outlined();
    let slip: Nudge | null = null, praise = '';
    this.last = performance.now();
    for (const e of events) {
      if (e.type === 'mistake' && !e.forgiven && !e.forgery) slip = this.stray(e.piece) ? 'other' : before === 'fits' ? 'count' : 'miss';
      else if (e.type === 'twin') slip = this.stray(e.piece) ? 'other' : 'miss'; // a look-alike's place costs nothing, but it is not the one asked for
      else if (e.type === 'taken') slip = 'crow';
      else if (e.type === 'slam') {
        replay(document.getElementById('ticket'), 'taught'); // the score card shows how it counted
        if (this.part === 0) praise = `${tr`<b>+${num(e.gained)}</b>: ${num(e.chips)} paint × ${num(e.mult)}.`}`;
        const kinds = before ? MARKS[before] : undefined;
        if (kinds && !e.blasts.some((b) => kinds.includes(b.kind))) slip = 'mark';
        else if ((before === 'block' && e.size < 4) || (before === 'five' && e.size < 5)) slip = 'early'; // placed before all were joined
      }
      if (this.lessons.see([e]).includes('quick') && 'grade' in e && e.grade) praise = `${e.grade === 'masterstroke' ? tr`That was a <b>Masterstroke</b>!` : tr`That was <b>${GRADE_NAMES[e.grade as Exclude<Grade, ''>]}</b>!`}`;
    }
    if (!events.length && before && this.drags(before)) slip = 'park';
    if (this.complete()) return;
    const said = slip ? nudge(slip, { outline }) : null;
    if (said) this.say(said, 4, true);
    else if (praise) this.say(praise, 3);
    else if (events.length) this.note = ''; // a good move clears the last slip
    if (this.id !== before) { replay($('coach'), 'yes'); this.stopHand(); }
    else if (slip === 'miss' || slip === 'other' || slip === 'count' || slip === 'park' || slip === 'mark' || slip === 'early') this.view.after(0.4, () => this.showHand());
    else if (before && this.plan(before) && events.some((e) => e.type === 'join')) this.view.after(0.5, () => { if (this.id === before) this.showHand(); }); // the next join
    this.refresh();
  }
  /** A supply was used. */
  used(): void { if (this.done) return; this.lessons.used(); if (!this.complete()) this.refresh(); }

  /** A new board is out. Loading it dropped whatever was waited for. */
  fresh(): void { this.waiting = false; this.note = ''; this.refresh(); }

  finish(): void {
    this.done = true;
    this.view.hint = [];
    this.view.aim = null;
    this.stopHand();
    clearInterval(this.idle);
    removeEventListener('pointerdown', this.touched, true);
    removeEventListener('keydown', this.touched, true);
    document.body.classList.remove('coached');
    delete document.body.dataset.step;
    delete document.body.dataset.part;
    $('coach').hidden = true;
  }

  /** Everything learned: the painting's lessons are over. */
  private complete(): boolean {
    if (this.id) return false;
    this.finish();
    this.host.done();
    return true;
  }
  private say(html: string, seconds: number, slipped = false): void {
    this.note = html;
    this.slipped = slipped;
    const n = ++this.notes;
    this.view.after(seconds, () => { if (!this.done && n === this.notes) { this.note = ''; this.draw(); } });
  }

  // ---- where each step points

  /** Lessons done by dragging a piece somewhere. */
  private drags(id: LessonId): boolean { return id !== 'supply'; }
  /** The yellow outline is on the table. */
  private outlined(): boolean { return !this.done && !!this.aim(null); }

  /** The clearest loose neighbour to join a cluster to, on the table. */
  private partner(c: Cluster, within?: ReadonlySet<number>): { to: Cluster; cost: number } | null {
    let best: { to: Cluster; cost: number } | null = null;
    for (const to of partners(this.round, c, within)) {
      const cost = this.clutter(c, to);
      if (!best || cost < best.cost) best = { to, cost };
    }
    return best;
  }
  /** How much the spot beside the other cluster is in the way of something, or out of sight. */
  private clutter(c: Cluster, to: Cluster): number {
    const { round, view } = this, { cellPx: px, canvasRect: r, insets } = view, cols = round.layout.cols;
    const others = round.loose().filter((o) => o !== c && o !== to).flatMap((o) => o.members).map((p) => view.screen(p));
    let cost = Math.hypot(to.x - c.x, to.y - c.y) < 0.8 ? 2 : 0; // an outline under the piece itself says nothing
    for (const p of c.members) {
      const x = r.x + (to.x + (p % cols) + 0.5) * px, y = r.y + (to.y + Math.floor(p / cols) + 0.5) * px;
      const room = px * 0.75; // the whole outline in sight, its knobs too
      if (x < insets.left + room || y < insets.top + room || x > innerWidth - insets.right - room || y > innerHeight - insets.bottom - room) cost += 5;
      if (x > r.x - px / 2 && x < r.x + r.w + px / 2 && y > r.y - px / 2 && y < r.y + r.h + px / 2) cost += 3;
      cost += others.filter((o) => Math.hypot(o.x - x, o.y - y) < px * 0.9).length;
    }
    return cost;
  }
  /** Where to join: the clearest pair, starting from what is held if it will do. */
  private joinAim(mine: Cluster | null): { cluster: Cluster; x: number; y: number } | null {
    const pairs = (mine && this.partner(mine) ? [mine] : this.round.loose()).flatMap((c) => { const b = this.partner(c); return b ? [{ c, ...b }] : []; });
    const best = pairs.sort((a, b) => a.cost - b.cost)[0];
    return best ? { cluster: best.c, x: best.to.x, y: best.to.y } : null;
  }
  /** The pieces to join before placing them, on the steps about that. */
  private plan(id = this.id): Plan | null { return id ? plan(this.round, id, this.scene) : null; }
  private get needs(): Need { return this.id ? need(this.round, this.id, this.host.supplies(), this.scene) : 'ok'; }
  /** This step is about certain pieces, and that was none of them: another lay over it, or was taken for it. */
  private stray(piece: number): boolean {
    const id = this.id;
    if (!id || (!MARKS[id] && id !== 'palette' && id !== 'block' && id !== 'five')) return false;
    const c = this.round.table.clusterOf(piece), to = this.aim(c); // held, a piece that would do is what the step points at
    return !!to && to.cluster !== c;
  }

  /** The cluster this step is about, and where it goes. Follows whatever is held, if that will do. */
  private aim = (held: Cluster | null): { cluster: Cluster; x: number; y: number } | null => {
    const id = this.id;
    if (this.done || this.view.blocked || !id || !this.drags(id)) return null;
    const loose = this.round.loose(), mine = held && !held.locked ? held : null;
    const rest = this.needs === 'rest';
    if (rest) { const c = mine ?? loose[0]; return c ? { cluster: c, x: 0, y: 0 } : null; }
    if (id === 'join') return this.joinAim(mine);
    if (id === 'palette') {
      const joined = mine && mine.members.length > 1 ? mine : loose.find((x) => x.members.length > 1);
      return joined ? { cluster: joined, x: 0, y: 0 } : this.joinAim(mine); // none left: join two first
    }
    if (id === 'block' || id === 'five') {
      const p = this.plan(id);
      if (!p || p.boxed.length) return null;
      const cs = parts(this.round, p), cells = new Set(p.cells), big = [...cs].sort((a, b) => b.members.length - a.members.length)[0]!;
      if (cs.length === 1) return { cluster: big, x: 0, y: 0 };
      // one group grows: the next piece goes to it, unless another of the pieces is already in the hand
      const from = mine && cs.includes(mine) ? [mine] : big.members.length > 1 ? cs.filter((c) => c !== big) : cs;
      const pairs = from.flatMap((c) => partners(this.round, c, cells).map((to) => ({ c, to, cost: this.clutter(c, to) + (big.members.length > 1 && to !== big && c !== big ? 20 : 0) })));
      const best = pairs.sort((a, b) => a.cost - b.cost)[0];
      return best ? { cluster: best.c, x: best.to.x, y: best.to.y } : null;
    }
    const kinds = MARKS[id];
    if (kinds) {
      const c = mine?.members.some((p) => kinds.includes(this.round.specials.get(p)!)) ? mine : marked(this.round, kinds);
      return c ? { cluster: c, x: 0, y: 0 } : null;
    }
    const first = this.scene.first?.[id]?.map((p) => loose.find((x) => x.members.length === 1 && x.members[0] === p)).find(Boolean);
    const c = mine ?? first ?? [...loose].sort((a, b) => b.members.length - a.members.length)[0];
    return c ? { cluster: c, x: 0, y: 0 } : null;
  };

  /** Any order of play is allowed, so what is shown always follows from the table as it is. */
  refresh(): void {
    if (this.done) return;
    const { round, view } = this;
    this.lessons.look(round, this.host.supplies()); // a join made by hand or by Show me; no supply to use
    if (this.complete()) return;
    tend(round, this.part, this.id);
    view.aim = this.aim;
    if (!round.complete) this.unstick();
    const to = this.aim(null);
    view.hint = to ? [...to.cluster.members] : []; // one thing glows: what to move. The outline says where
    if (to) view.raise(to.cluster);
    this.draw();
    const id = this.id!;
    if (!this.shown.has(id) && (this.aim(null) || id === 'supply')) { this.shown.add(id); view.after(0.9, () => { if (this.id === id) this.showHand(); }); }
  }

  /** The table is given what the step needs: a bonus mark, or pieces still in the box. */
  private unstick(): void {
    const { round, view } = this, id = this.id!, needs = this.needs;
    if ((needs !== 'mark' && needs !== 'fetch') || this.waiting) return;
    this.waiting = true;
    view.after(0.7, () => {
      this.waiting = false;
      if (this.done || round.complete || this.id !== id) return;
      if (view.blocked) { this.unstick(); return; } // a slow reveal can still be blocking when the check comes due
      const now = this.needs;
      if (now === 'fetch') { view.apply(() => round.fetch(this.plan(id)!.cells)); if (!this.note) this.say(nudge('fetched', { outline: true })!, 4, true); this.refresh(); return; }
      if (now === 'mark') { view.apply(() => round.grant(MARKS[id]![0]!)); this.refresh(); } // the mark is shown by the table
    });
  }

  /** Does the step for the player. Never needed: playing does the same. */
  private show(): void {
    const id = this.id;
    if (this.done || this.view.blocked || !id) return;
    if (id === 'supply') { this.host.supply(); return; }
    this.stopHand();
    const move = () => {
      const to = this.aim(null);
      if (!to || this.round.complete) return false;
      this.view.release();
      this.view.onGrab();
      this.view.apply(() => {
        this.round.table.move(to.cluster, to.x, to.y);
        return this.round.drop(to.cluster);
      });
      return true;
    };
    if (move() && id === 'quick' && this.id === 'quick') move(); // two in a row, at once
  }

  // ---- the hand: shows the drag, the first time, after a slip, and when nothing has been done for a while

  private tick(): void {
    if (this.done) return;
    if (!$('coach').hidden && $('coach').dataset.outline !== String(this.outlined())) this.draw(); // a board dealt, a piece taken: the line follows
    if (performance.now() - this.last < (this.id === 'block' || this.id === 'five' || this.id === 'supply' ? IDLE_HARD : IDLE) * 1000) return;
    this.last = performance.now();
    this.showHand();
  }
  private showHand(): void {
    const to = this.aim(null), id = this.id;
    if (id === 'supply') { this.tapHand(); return; } // nothing to drag: the hand taps the supply
    if (!to || !id || this.view.blocked || this.round.complete || !$('overlay').hidden || document.querySelector('dialog[open]')) return;
    const { view, round } = this, p = to.cluster.members[0]!, cols = round.layout.cols, r = view.canvasRect, px = view.cellPx;
    const from = view.screen(p), dest = { x: r.x + (to.x + (p % cols) + 0.5) * px, y: r.y + (to.y + Math.floor(p / cols) + 0.5) * px };
    if (![from.x, from.y, dest.x, dest.y].every(Number.isFinite)) return;
    this.stopHand();
    const h = this.hand, still = document.body.classList.contains('calm'), at = (q: { x: number; y: number }, s = 1) => `translate(${Math.round(q.x)}px, ${Math.round(q.y)}px) scale(${s})`;
    h.hidden = false;
    this.handGoing = still
      ? h.animate([{ transform: at(from), opacity: 0 }, { transform: at(from), opacity: 1, offset: 0.15 }, { transform: at(from), opacity: 1, offset: 0.45 }, { transform: at(dest), opacity: 1, offset: 0.55 }, { transform: at(dest), opacity: 1, offset: 0.85 }, { transform: at(dest), opacity: 0 }], { duration: 2200 })
      : h.animate([{ transform: at(from, 1.25), opacity: 0 }, { transform: at(from, 1), opacity: 1, offset: 0.18 }, { transform: at(from, 0.85), opacity: 1, offset: 0.28 }, { transform: at(dest, 0.85), opacity: 1, offset: 0.72, easing: 'ease-in-out' }, { transform: at(dest, 1.1), opacity: 1, offset: 0.82 }, { transform: at(dest, 1.1), opacity: 0 }], { duration: 1800, easing: 'ease-out' });
    h.dataset.at = id;
    this.handGoing.onfinish = () => { h.hidden = true; this.handGoing = null; };
  }
  /** The hand comes down on the first supply and taps it. */
  private tapHand(): void {
    const chip = document.querySelector<HTMLElement>('#boosters .chip');
    replay(chip, 'taught');
    if (!chip || this.view.blocked || this.round.complete || !$('overlay').hidden || document.querySelector('dialog[open]')) return;
    const r = chip.getBoundingClientRect();
    if (!r.width) return;
    this.stopHand();
    const h = this.hand, at = { x: r.left + r.width / 2, y: r.top + r.height / 2 }, still = document.body.classList.contains('calm');
    const t = (dy: number, s: number) => `translate(${Math.round(at.x)}px, ${Math.round(at.y + dy)}px) scale(${s})`;
    h.hidden = false;
    this.handGoing = still
      ? h.animate([{ transform: t(0, 1), opacity: 0 }, { transform: t(0, 1), opacity: 1, offset: 0.2 }, { transform: t(0, 1), opacity: 1, offset: 0.8 }, { transform: t(0, 1), opacity: 0 }], { duration: 1800 })
      : h.animate([{ transform: t(-50, 1.2), opacity: 0 }, { transform: t(-10, 1), opacity: 1, offset: 0.3 }, { transform: t(0, 0.75), opacity: 1, offset: 0.42 }, { transform: t(-6, 1), opacity: 1, offset: 0.54 }, { transform: t(0, 0.75), opacity: 1, offset: 0.66 }, { transform: t(-6, 1), opacity: 1, offset: 0.78 }, { transform: t(-6, 1), opacity: 0 }], { duration: 1900, easing: 'ease-out' });
    h.dataset.at = 'supply';
    this.handGoing.onfinish = () => { h.hidden = true; this.handGoing = null; };
  }
  private stopHand(): void { this.handGoing?.cancel(); this.handGoing = null; this.hand.hidden = true; }

  /** How far the step is, as small squares: the block's four, the five in a row, or the fits towards a Stroke. */
  private count(): string {
    const squares = (on: readonly boolean[], cls: string, what: string) => `<span class="${cls}" role="img" aria-label="${tr`${on.filter(Boolean).length} of ${on.length} ${what}`}">${on.map((x) => `<i class="${x ? 'on' : ''}"></i>`).join('')}</span>`;
    if (this.id === 'fits') return squares(Array.from({ length: STROKE_FITS }, (_, i) => i < this.round.fitsMade), 'quad row', tr`fits`);
    const p = this.plan();
    if (!p) return '';
    const big = parts(this.round, p).sort((a, b) => b.members.length - a.members.length)[0]!, joined = big.members.length > 1 ? big.members : [];
    if (this.id === 'block') return squares([...p.cells].sort((a, b) => a - b).map((q) => joined.includes(q)), 'quad', tr`joined`);
    return squares(Array.from({ length: 5 }, (_, i) => i < joined.length), 'quad row', tr`joined`);
  }
  private draw(): void {
    const el = $('coach'), id = this.id;
    if (!id) return;
    const lessons = LESSONS[this.part]!, at = lessons.indexOf(id), outline = this.outlined();
    el.hidden = false;
    $('coach-dots').innerHTML = lessons.map((l, i) => `<i class="${this.known.has(l) ? 'past' : i === at ? 'now' : ''}"></i>`).join('');
    $('coach-title').textContent = TITLES[id];
    $('coach-title').insertAdjacentHTML('beforeend', this.count()); // beside the title, so the line keeps its room
    $('coach-part').textContent = tr`Painting ${this.part + 1} of ${PARTS.length}: ${PARTS[this.part]!.title}`;
    const p = this.plan(), said = line(id, { outline, rest: this.needs === 'rest', ready: outline && !!p && parts(this.round, p).length === 1, joined: this.round.loose().some((c) => c.members.length > 1), desktop: !touch(), target: this.round.spec.target });
    const note = this.note && (outline || !/outline|glow|contorno|brilh/i.test(this.note)) ? this.note : ''; // said while the outline was there
    const text = $('coach-text'), what = text.parentElement!;
    el.classList.remove('noted');
    text.innerHTML = `<span>${said}</span>`;
    if (note) { // where there is no room for both, a slip's note takes the line's place for its few seconds, and praise is left out
      const tall = el.offsetHeight;
      text.insertAdjacentHTML('beforeend', `<em>${note}</em>`);
      if (el.offsetHeight > tall + 4 || what.scrollHeight > what.clientHeight + 4) { if (this.slipped) el.classList.add('noted'); else text.lastElementChild!.remove(); }
    }
    $('coach-next').textContent = tr`Show me`;
    el.dataset.outline = String(outline);
    document.body.dataset.step = id;
  }
}
