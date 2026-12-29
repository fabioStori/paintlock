// What happens around the levels of a painting, the same in the campaign and in custom games.
import { plural, tr } from './i18n';
import { sounds } from './audio/sounds';
import { num } from './cards';
import type { Art } from './core/campaign';
import type { LevelEnd, Round, Settled } from './core/round';
import type { Picture } from './view/picture';
import type { Flourish } from './view/finale';
import type { TableView } from './view/table';

interface Stage {
  view: TableView;
  banner: (text: string, note: string, seconds: number, aside?: boolean) => void;
  drawLevels: () => void;
}

/** After the goal: what a level begun then is told. */
export const paintOn = (): string => tr`The goal is reached: paint on, or hang it`;

/** The steps between levels that change the game. While two play, the host takes them and sends them on. */
export type Step = 'patch' | 'next' | 'run';
/** Patches the holes, deals the next level, or starts its clock. */
export function step({ view, banner, drawLevels }: Stage, r: Round, s: Step, opening: () => string): void {
  if (view.round !== r || r.over) return;
  if (s === 'patch') view.apply(() => r.patch());
  else if (s === 'next') {
    view.apply(() => r.nextLevel());
    drawLevels();
    view.blocked = false;
    banner(tr`Level ${r.level + 1} of ${r.spec.levels!.length}`, r.hangable ? paintOn() : opening(), 1.6, true);
  } else if (!r.between) r.running = true;
}

/** A level is over: says how it went, patches the holes and deals the next one. `go` takes each step. */
export function levelOver(stage: Stage, r: Round, e: LevelEnd, opening: () => string, go: (s: Step) => void = (s) => step(stage, r, s, opening)): void {
  const { view, banner } = stage;
  view.blocked = true;
  if (view.duo) view.letGo(); else view.release(); // two players' hands are let go of by the game itself
  const goal = r.spec.target;
  const notes = [
    e.eased ? tr`The goal is safe, so nothing stays grey` : e.missing ? tr`${plural(e.missing, 'piece')} left grey` : tr`Level +${num(e.bonus)}`,
    ...(e.paid ? [tr`${e.seconds} seconds left +${num(e.paid)}`] : []),
    ...(e.pace ? [tr`On pace: +$1`] : []),
    ...(Number.isFinite(goal) ? [e.goal || (r.targetHit && !r.asks) ? tr`Goal reached!` : r.targetHit ? tr`Score ${num(r.score)}` : tr`${num(r.score)} of ${num(goal)}`] : []),
  ];
  view.after(0.45, () => {
    if (e.goal) sounds.target(); else if (e.missing && !e.eased) sounds.lose(); else sounds.complete();
    banner(e.missing ? tr`Time!` : e.flawless ? tr`Flawless!` : r.spec.levels!.length > 1 ? tr`Level ${e.index + 1} done!` : tr`Finished!`, notes.join('\n'), e.last ? 1.5 : 1.9);
  });
  if (e.last) return;
  view.after(1.1, () => go('patch'));
  view.after(2.4, () => go('next'));
  view.after(3, () => go('run'));
}

/** The painting is over: the holes are patched, a painting that is won is varnished, then the result may be told. */
/** `flourish` is how the painting celebrates once it is met; gold and clean are worked out here. */
export function paintingOver({ view, banner }: Stage, r: Round, art: Art, then: () => void, flourish?: Omit<Flourish, 'gold' | 'clean'>): void {
  view.after(r.settled ? view.gliding : 1, () => {
    view.apply(() => r.patch());
    const met = Number.isFinite(r.spec.target) ? r.targetHit : !r.patched.length;
    if (!met) { view.after(0.7, then); return; }
    const varnish = () => { banner(art.title, `${art.artist}, ${art.date}`, 3, true); view.unveil(() => view.after(0.2, then), flourish && { ...flourish, gold: !r.patched.length, clean: r.faults === 0 }); };
    if (r.settled) varnish(); else view.after(0.6, varnish);
  });
}

/** The goal is reached, or the player hangs the painting after it: what is left places itself. */
export function settling({ view, banner, drawLevels }: Stage, e: Settled): void {
  const asked = !!view.round?.asks;
  drawLevels();
  if (asked) sounds.complete(); else sounds.target();
  const lines = [...(asked ? [] : [tr`The rest of the painting places itself`]), ...(e.bonus ? [tr`Level +${num(e.bonus)}`] : []), ...(e.paid && e.seconds > 1 ? [tr`${e.seconds} seconds left +${num(e.paid)}`] : [])];
  banner(asked ? tr`The rest places itself` : tr`Goal reached!`, lines.join('\n'), 3, true);
}

/** The painting as it was left, grey patches and all. */
export function snapshot(picture: Picture, r: Round): string {
  const p = picture.canvas, { rows, cols } = r.board, w = 640, h = Math.round((w * p.height) / p.width);
  const el = document.createElement('canvas'), g = el.getContext('2d')!;
  el.width = w;
  el.height = h;
  g.drawImage(p, 0, 0, w, h);
  const cell = (q: number) => [((q % cols) * w) / cols, (Math.floor(q / cols) * h) / rows, w / cols + 0.5, h / rows + 0.5] as const;
  g.fillStyle = '#9a948c';
  for (const q of r.patched) g.fillRect(...cell(q));
  for (let q = 0; q < rows * cols; q++) if (!r.layout.has(q)) g.clearRect(...cell(q));
  return el.toDataURL('image/png');
}
