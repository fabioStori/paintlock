// A won campaign, celebrated before its last card (v0.124): the ten paintings are hung on the gallery wall one by one, the score
// is counted up, and small rockets go off over the wall. A press anywhere hurries it. Nothing here has to be read or chosen.
import { num, tr } from './i18n';
import { sounds } from './audio/sounds';
import { esc, routeHtml } from './cards';
import type { Campaign } from './core/campaign';
import { stageWall } from './view/gallery-wall';

/** Seconds: before the first painting, between two, and the count of the score. */
const FIRST = 0.35, EACH = 0.24, COUNT = 1.1;
const SPARKS = ['#f0d27a', '#ff8f6b', '#7fd1ff', '#9be39b', '#e7a6ff', '#fff3c4'];

/** One small rocket's burst, somewhere over the wall. */
function burst(sky: HTMLElement, x: number, y: number): void {
  const color = SPARKS[Math.floor(Math.random() * SPARKS.length)]!, b = document.createElement('i');
  b.className = 'burst';
  b.style.cssText = `left:${x}%;top:${y}%;--spark:${color}`;
  b.innerHTML = Array.from({ length: 14 }, (_, k) => `<u style="--a:${Math.round((k * 360) / 14)}deg;--far:${46 + Math.round(Math.random() * 44)}px"></u>`).join('');
  sky.append(b);
  setTimeout(() => b.remove(), 1500);
}

/** Shows the wall, then calls `then` once the player goes on. */
export function celebrate(show: (html: string, solid?: boolean) => void, c: Campaign, base: string, then: () => void): void {
  const hung = c.gallery.filter((h) => h.met !== false), gold = hung.filter((h) => h.gold).length;
  const best = Math.max(0, ...c.gallery.map((h) => h.best ?? 0)), flow = Math.max(0, ...c.gallery.map((h) => h.flow ?? 0));
  const figures = hung.map((h) => { const a = c.art.find((x) => x.id === h.id); return a ? `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${base}${a.file}" alt="${esc(a.title)}"></figure>` : ''; }).join('');
  const facts = [
    [tr`In gold frames`, tr`${gold} of ${hung.length}`],
    ...(best ? [[tr`Best placement`, num(best)]] : []), ...(flow ? [[tr`Longest flow`, String(flow)]] : []),
  ] as [string, string][];
  show(`<div class="gala"><div class="sky" aria-hidden="true"></div><header><span class="kit-label">${tr`Campaign won`}</span><h2>${c.rooms.length ? tr`The Exhibition is hung!` : tr`The gallery is complete!`}</h2></header>
    <div class="gala-wall">${figures}</div>
    <p class="gala-score"><small>${tr`Campaign score`}</small><b data-to="${c.score}">0</b></p>
    <dl class="gala-facts">${facts.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join('')}</dl>${routeHtml(c)}
    <div class="row foot-row"><button class="big-btn" id="gala-on">${tr`See what you won`}</button></div></div>`);
  stageWall();
  const gala = document.querySelector<HTMLElement>('#card > .gala')!, sky = gala.querySelector<HTMLElement>('.sky')!, wall = [...gala.querySelectorAll<HTMLElement>('.gala-wall .hung')], score = gala.querySelector<HTMLElement>('.gala-score b')!, go = document.getElementById('gala-on')!;
  const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || document.body.classList.contains('calm');
  let at = 0, shown = 0, last = performance.now(), nextBurst = 0, bursts = 0, over = false;
  const total = FIRST + wall.length * EACH;
  const finish = () => {
    over = true;
    for (const f of wall) f.classList.add('up');
    gala.classList.add('told');
    score.textContent = num(c.score);
  };
  const frame = (now: number) => {
    if (!gala.isConnected) return;
    at += Math.min(0.1, (now - last) / 1000);
    last = now;
    while (!over && shown < wall.length && at >= FIRST + shown * EACH) { wall[shown]!.classList.add('up'); sounds.settle(shown + 2); shown++; }
    if (!over && at >= total) {
      if (!gala.classList.contains('told')) { gala.classList.add('told'); sounds.target(); }
      const k = Math.min(1, (at - total) / COUNT);
      score.textContent = num(c.score * (1 - (1 - k) ** 3));
      if (k === 1) finish();
    }
    if (!calm && gala.classList.contains('told') && at >= nextBurst && bursts < 9) { nextBurst = at + 0.45; bursts++; burst(sky, 8 + Math.random() * 84, 6 + Math.random() * 42); }
    if (!over || (!calm && bursts < 9)) requestAnimationFrame(frame);
  };
  if (calm) finish(); else requestAnimationFrame(frame);
  gala.onclick = (e) => { if (!(e.target as Element).closest('button') && !over) finish(); };
  go.onclick = () => { sounds.pick(); then(); };
  go.focus({ preventScroll: true });
}
