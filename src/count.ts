// Counts a placement aloud (v0.123): its paint, its multiplier and each tool in turn, on the two numbers beside the table,
// then its points. It never holds up play: a second placement ends the first one's count at once.
import { num, tr } from './i18n';
import { sounds } from './audio/sounds';
import type { GameEvent, Step } from './core/round';
import { factors, fmtMult, stepAmount, stepColour, stepName } from './receipt';

type Slam = Extract<GameEvent, { type: 'slam' }>;
/** Seconds: the pieces' paint flying over, a step, a tool's step, and the most a whole count may take. */
const FLIGHT = 0.22, STEP = 0.05, TOOL = 0.11, MOST = 0.85;
/** How long the finished sum stays before the numbers go back to the palette and the flow. */
const REST = 0.7;
/** The first games are counted slower, to be followed. */
const SLOWER = 1.8;

const $ = (id: string): HTMLElement => document.getElementById(id)!;
/** Long numbers and longer words are written smaller, as much as the card asks: 1,480 × 10.5 fits every look, language and size of text.
 *  Measured only when their length, the screen or the look changes. */
export function fitSum(): void {
  const box = $('ticket'), sum = $('formula'), body = document.body, long = (id: string) => $(id).textContent!.replace(/\d/g, '0');
  const key = [long('chips'), long('mult'), long('chips-name'), long('mult-name'), innerWidth, innerHeight, document.documentElement.style.getPropertyValue('--ts'), body.dataset.look, body.classList.contains('coached'), document.fonts.status].join('|');
  if (key === fitted) return;
  fitted = key;
  const all = [...sum.querySelectorAll<HTMLElement>('b, small')];
  for (const e of all) e.style.fontSize = e.style.paddingInline = '';
  const s = getComputedStyle(box), room = box.clientWidth - parseFloat(s.paddingLeft) - parseFloat(s.paddingRight);
  if (room <= 0) { fitted = ''; return; } // not on the screen yet
  const first = sum.firstElementChild as HTMLElement, last = sum.lastElementChild as HTMLElement, over = () => last.offsetLeft + last.offsetWidth - first.offsetLeft > room;
  if (!over()) return;
  const was = all.map((e) => { const c = getComputedStyle(e); return { e, size: parseFloat(c.fontSize), pad: parseFloat(c.paddingLeft), name: e.tagName === 'SMALL' }; });
  for (let k = 0.95; k > 0.4; k -= 0.05) {
    for (const { e, size, pad, name } of was) { e.style.fontSize = `${name ? Math.min(size, Math.max(10, size * k)) : size * k}px`; if (pad) e.style.paddingInline = `${pad * k}px`; }
    if (!over()) return;
  }
}
let fitted = '';
const put = (e: HTMLElement, text: string): void => { if (e.textContent !== text) e.textContent = text; };

export class Count {
  private steps: { s: Step; at: number }[] = [];
  private next = 0;
  private time = 0;
  private lands = 0;
  private slam: Slam | null = null;
  private landed = false;
  /** Seconds the pieces’ paint takes to fly over. */
  flight = FLIGHT;
  /** Points placed but not yet counted: the score waits for them. */
  owed = 0;

  private readonly still: () => boolean;
  /** `still`: Less motion, where the sum is there at once. */
  constructor(still: () => boolean) { this.still = still; }

  /** While it counts, and for a moment after, the two numbers are its own. */
  get on(): boolean { return !!this.slam; }
  /** Still adding up. */
  get counting(): boolean { return !!this.slam && !this.landed; }

  /** Begins to count, and tells in how many seconds the points land. */
  play(e: Slam, slow: boolean): number {
    this.stop();
    this.slam = e;
    this.landed = false;
    this.next = 0;
    this.time = 0;
    let at = 0;
    this.steps = e.steps.map((s) => ({ s, at: (at = s.by === 'palette' ? 0 : s.by === 'pieces' ? FLIGHT : at + (s.tool ? TOOL : STEP)) }));
    at += STEP;
    const pace = Math.min(1, MOST / at) * (slow ? SLOWER : 1);
    for (const s of this.steps) s.at *= pace;
    this.flight = FLIGHT * pace;
    this.lands = at * pace;
    const flow = e.steps.find((s) => s.by === 'flow');
    put($('chips-name'), tr`Paint`);
    put($('chips'), '0');
    put($('mult'), fmtMult(1 + Math.max(0, (flow?.count ?? 1) - 1) * 0.5)); // the flow as it was: this placement adds its step
    put($('formula-note'), '');
    if (this.still()) this.lands = 0;
    this.update(0);
    return this.lands;
  }

  update(dt: number): void {
    const e = this.slam;
    if (!e) return;
    this.time += dt;
    while (this.next < this.steps.length && (this.still() || this.time >= this.steps[this.next]!.at)) this.show(this.steps[this.next++]!.s);
    if (!this.landed && this.time >= this.lands) this.land();
    if (this.landed && this.time >= this.lands + REST) this.slam = null;
  }

  /** Ends the count at once: the score has all its points. */
  stop(): void {
    this.slam = null;
    this.owed = 0;
  }

  private land(): void {
    const e = this.slam!;
    this.landed = true;
    this.owed = 0;
    put($('chips'), num(e.chips));
    put($('mult'), fmtMult(e.mult));
    put($('formula-note'), `${factors(e.steps)} = ${num(e.gained)}`.trim());
  }

  private show(s: Step): void {
    if (s.on !== 'points') {
      const e = $(s.on === 'paint' ? 'chips' : 'mult');
      put(e, s.on === 'paint' ? num(s.paint) : fmtMult(s.times));
      if (!this.still()) e.animate([{ transform: 'scale(1)' }, { transform: 'scale(1.16)', offset: 0.4 }, { transform: 'scale(1)' }], 140);
    }
    put($('formula-note'), `${stepName(s)} ${stepAmount(s)}`);
    if (!s.tool) return;
    // the tool jumps, with what it gave this time
    const chip = document.querySelector<HTMLElement>(`#curios [data-id="${s.tool}"]`);
    if (!chip) return;
    if (!this.still()) {
      sounds.tick(this.next);
      chip.animate([{ transform: 'none' }, { transform: 'translateY(-7px) rotate(-4deg) scale(1.12)', offset: 0.3 }, { transform: 'rotate(3deg) scale(1.05)', offset: 0.65 }, { transform: 'none' }], 320);
    }
    const gave = document.createElement('span');
    gave.className = `gave amt ${stepColour(s)}`;
    gave.textContent = stepAmount(s);
    gave.addEventListener('animationend', () => gave.remove());
    chip.querySelector('.gave')?.remove();
    chip.append(gave);
  }
}
