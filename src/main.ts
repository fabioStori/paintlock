import { dec, inOurWords, tr } from './i18n';
import 'pixi.js/unsafe-eval'; // lets the page forbid code built from text
import { Application, UPDATE_PRIORITY } from 'pixi.js';
import { music, onTrack, trackLine, trackNow } from './audio/music';
import { sounds, unlockAudio } from './audio/sounds';
import { CampaignUi, sitting, type Begin, type Host, type Mode, type ShopOptions } from './campaign-ui';
import { levelWords, adviceFor, arcadeIntroHtml, picksHtml, bookHtml, esc, pageHtml, galleryHtml, labelHtml, boardHtml, looksHtml, nextOpenHtml, nextStepsHtml, chooseHtml, chooseRowHtml, num, patchesHtml, plural, routeHtml, shopHtml, textOf, tipHtml, type Service } from './cards';
import { difficultyOf, stepName } from './core/difficulty';
import { budget } from './core/paintbox';
import { nearestPreset } from './core/progress';
import { ACT_BOSS, ACT_STRENGTH, PARTS, Tutor } from './tutorial';
import { NO_STROKES, SCENES } from './core/teach';
import { tour, type Stop } from './tour';
import { CustomUi } from './custom-ui';
import { DuoUi } from './duo-ui';
import { bindKeys, keysHtml } from './keys';
import { fromQuery } from './core/custom';
import { settling } from './levels';
import { toolState } from './core/tool-state';
import { Count, fitSum } from './count';
import { countedHtml, fmtMult, receiptHtml } from './receipt';
import { sortable } from './drag';
import { phone, say, short, touch, watch } from './device';
import { pageLessons } from './card-pager';
import { arrangeNow, freshViews, startCardViews } from './card-views';
import { CROSS, pips, tile } from './icons';
import { bindGuide, guideHtml, readyHtml, turnTo, type Page } from './guide';
import { END_PAY, STANDARD, START_BOOSTERS, type Art } from './core/campaign';
import { dayKey, dayNumber } from './core/daily';
import { booster, bossOf, curio, gentle, veilKind, type BossRules, type Eye, type ShelfId } from './core/items';
import { briefText, Round, type BoardSpec, type Counted, type GameEvent } from './core/round';
import { BOOSTER_SLOTS, CURIO_SLOTS, Run, type Offer, type Pick } from './core/run';
import * as ask from './params';
import { VERSION } from './patches';
import { markSeen, rulesHtml } from './lessons';
import { bindLanguage, languageHtml } from './language';
import { bindSettings, readSettings, settingsHtml, startSettings } from './settings';
import { quality, resolutionFor } from './view/quality';
import { startPad } from './pad';
import { ARCADE_SKIP, BEST, dropOldName, newsRead, newsToRead, openedList, sealed, canKeep, feats, noteFeat, seedTold, choiceWaiting, deeds, openedNow, FURTHEST, framed, freshlyOpened, ladderClimbed, opened, openNow, topStep, dailyLog, firstTip, gallery, keepLook, keepMine, keptOpen, LOG, openPresets, paintbox, pastCampaigns, playRecord, progress, store, stored, TAUGHT, tried, wardrobe, wonIn } from './store';
import { CHOOSABLE, isOpened, nextToOpen, OPENINGS } from './core/opens';
import { bindChoice } from './opens-ui';
import { Menu, type MenuWay } from './menu';
import { MOST_POINTS } from './core/paintbox';
import { TOP_STEP } from './core/difficulty';
import { Fx, warmSparks } from './view/fx';
import { FRAME_ORDER, FRAMES, isLook, LOOKS, paletteFrom, unlocked, wear, type Mine, type Worn } from './view/looks';
import { loadImage, overpainted, preparePicture, type Picture } from './view/picture';
import { earlierCount, overpaints } from './core/earlier';
import { EYE_COLORS, TableView } from './view/table';
import { startCursor, useHand } from './view/cursor';
import { startLessonPager } from './lesson-pager';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
const EXPLAINED = 'paintlock.explained', EXPLAIN_FOR = 3;
/** Coins to try the shop with, in the tutorial. */
const TUTOR_COINS = 10;
/** The same shelves in its shop for everyone: tools for joining, just learned, and supplies. */
const TUTOR_SEED = 8;
const base = import.meta.env.BASE_URL;
const randomSeed = () => ask.whole('seed', 0, 2 ** 31 - 1) ?? Math.floor(Math.random() * 2 ** 31);

async function main(): Promise<void> {
  const app = new Application();
  // Light graphics draw without smooth edges; that is chosen here, so a change to it waits for a reload.
  await app.init({ backgroundAlpha: 0, resizeTo: window, antialias: readSettings().graphics !== 'light', autoDensity: true, resolution: Math.min(2, devicePixelRatio), preference: 'webgl' });
  $('stage').append(app.canvas);
  warmSparks(app.renderer); // under the menu, before anything is played
  opened(); // the first time v0.107 or later runs: players from before keep every way to play open
  dropOldName();
  seedTold(); // the first time v0.110 or later runs: presets a deed opened already are not news
  const fx = new Fx($('words')), view = new TableView(app, fx);
  const art = (await (await fetch(`${base}puzzles/puzzles.json`)).json()) as Art[];
  await inOurWords(art, base);

  let run = new Run(1, art.length), round: Round | null = null, info = art[0]!, runScore = 0, mode: Mode = 'arcade';
  let playing = false, paused = false, shownScore = 0, lastSecond = 0;
  /** How the last brief ended, shown in its card for a moment. */
  let briefEnd: { html: string; cls: string; until: number } | null = null, shownBrief = '';
  /** The tutorial and the first few paintings are counted slower, to be followed. */
  let explaining = false;
  const count = new Count(() => fx.reduced);
  let chipsAt = 0; // when the tools last showed how they stand
  let clockless = false, noteOf = () => '', aimOf = () => '', rulesOf = () => '';
  let tutor: Tutor | null = null; // set during the tutorial's paintings
  const eyesOff = new Set<Eye>();

  // ---- the look, and the room it leaves for the table

  /** The table fills what the plaque, the cards and the column beside it leave free. */
  function fit(): void {
    placeCoach();
    if (phone()) {
      const box = (id: string) => $(id).getBoundingClientRect(), bar = Math.max(box('reference').bottom, box('clock-box').bottom, box('plate').bottom), bottom = Math.min(box('chain').top, box('ticket').top);
      document.body.style.setProperty('--bar', `${Math.round(bar)}px`);
      document.body.style.setProperty('--low', `${Math.round(innerHeight - bottom)}px`);
      const top = bar + (document.body.classList.contains('briefs') ? $('brief').offsetHeight + 4 : 0);
      view.insets = { left: 0, right: 0, top, bottom: innerHeight - bottom };
      view.resetCamera();
      return;
    }
    const chain = $('chain'), low = [...(tutor ? [$('coach')] : [$('curios'), $('boosters')]), ...(getComputedStyle(chain).position === 'fixed' ? [chain] : [])].map((e) => e.getBoundingClientRect().top);
    const under = $('plaque').getBoundingClientRect().bottom;
    document.body.style.setProperty('--under', `${Math.round(under + 6)}px`);
    view.insets = { left: $('curios').getBoundingClientRect().left, right: innerWidth - $('boosters').getBoundingClientRect().right, top: document.body.classList.contains('briefs') ? under + 8 + $('brief').offsetHeight : under + 2, bottom: innerHeight - Math.min(...low) + 4 };
    view.resetCamera();
  }
  /** In the tutorial's last painting the tools and supplies are shown: the steps sit above them. */
  function placeCoach(): void {
    const c = $('coach');
    c.style.bottom = '';
    if (tutor?.part !== 2 || phone()) return; // on a phone they have rows of their own
    const tops = [$('curios'), $('boosters')].filter((e) => e.childElementCount).map((e) => e.getBoundingClientRect().top);
    if (tops.length) c.style.bottom = `${Math.round(innerHeight - Math.min(...tops) + 2)}px`;
  }
  function dress(id: Worn): void {
    view.look = wear(id, wardrobe().mine);
    fit();
  }
  $('links').innerHTML = Array.from({ length: 20 }, (_, i) => `<i style="--n:${i}"></i>`).join('');
  drawCards();
  const asked = ask.text('look');
  dress(isLook(asked) || asked === 'mine' ? asked : wardrobe().look);
  watch(() => { view.shape(phone(), short()); fit(); });
  view.shape(phone(), short());
  fit();
  app.renderer.on('resize', fit);
  app.renderer.on('resize', squeeze);
  document.fonts.addEventListener('loadingdone', fit);

  // ---- boards

  let next: Promise<{ info: Art; img: HTMLImageElement }> | null = null;
  const drawPainting = () => {
    const p = art[run.nextPicture()]!;
    return loadImage(base + p.file).then((img) => ({ info: p, img }));
  };
  /** The following painting is always loaded ahead, so a new board never waits on the network. */
  async function takeBoard(): Promise<{ board: BoardSpec; picture: Picture; info: Art }> {
    const got = await (next ?? drawPainting());
    next = drawPainting();
    const { rows, cols } = run.plan(), picture = preparePicture(got.img, rows, cols);
    return { board: { rows, cols, seed: randomSeed(), looks: picture.looks, ...(mode === 'arcade' ? { cut: run.cut() } : {}) }, picture, info: got.info };
  }
  const sketch = () => [0.5, 0.36, 0.24][Math.min(2, Math.floor(run.index / 3))]!;
  /** The reference shows the same crop and colours as the board. */
  function showLid(i: Art, picture: Picture, rules: BossRules = {}): void {
    info = i;
    const c = document.createElement('canvas'), w = 720, g = c.getContext('2d')!;
    c.width = w;
    c.height = Math.round((w * picture.canvas.height) / picture.canvas.width);
    const kind = veilKind(rules, round?.board.seed ?? 0);
    if (kind === 'planes') { // a boss breaks it into blocks of colour, about two to a piece's width; gently, smaller ones
      const small = document.createElement('canvas'), across = Math.max(6, Math.round(((round?.board.cols ?? 6) * 2) / (rules.strength ?? 1)));
      small.width = across;
      small.height = Math.max(4, Math.round((across * c.height) / w));
      small.getContext('2d')!.drawImage(picture.canvas, 0, 0, small.width, small.height);
      g.imageSmoothingEnabled = false;
      g.drawImage(small, 0, 0, w, c.height);
    } else g.drawImage(picture.canvas, 0, 0, w, c.height);
    $('lid').classList.toggle('fog', kind === 'fog');
    $('lid').style.setProperty('--fog', String(rules.strength ?? 1));
    $<HTMLImageElement>('lid').src = c.toDataURL('image/jpeg', 0.9);
    $('lid-title').textContent = `${i.title}, ${i.artist}`;
    $<HTMLImageElement>('lid').alt = tr`The finished painting: ${i.title}`;
  }

  // What plays: under the painting, and in the pause card.
  onTrack(() => {
    const t = trackNow(), el = $('track');
    el.textContent = trackLine(t);
    el.title = t ? `${t.composer}: ${t.title}${t.performer ? tr`, played by ${t.performer}` : ''}` : '';
  });

  let starting = false; // a double click must not start two rounds
  function once(job: () => Promise<void>): void {
    if (starting) return;
    starting = true;
    void job().finally(() => { starting = false; });
  }
  function begin(b: Begin): void {
    tutor?.finish();
    tutor = null;
    document.body.classList.remove('title');
    menu.close(); // a round begun from anywhere (the guide's Try it, a link) leaves the menu
    $('card').onclick = null;
    ({ round, run } = b);
    shownScore = round.score;
    lastSecond = 0;
    $('round-name').textContent = b.name;
    noteOf = b.note;
    aimOf = b.aim;
    rulesOf = b.rules ?? (() => '');
    $('plate').classList.toggle('has-rules', !!rulesOf());
    clockless = view.clockless = !!b.clockless;
    $('hud').classList.toggle('boss', b.boss);
    $('target').textContent = Number.isFinite(round.spec.target) ? num(round.spec.target) : tr`None`;
    // Pentimento: the reference and the underdrawing show an earlier version in places; the pieces stay as the painting is.
    const before = round.rules.earlier ? overpainted(b.picture, round.board.cols, overpaints(round.layout.cells, round.board.rows, round.board.cols, earlierCount(round.rules.strength), round.board.seed, round.board.looks)) : null;
    showLid(b.info, before ? { ...b.picture, canvas: before.canvas } : b.picture, round.rules);
    explaining = mode === 'practice' || stored<number>(EXPLAINED, 0) < EXPLAIN_FOR;
    if (explaining && mode !== 'practice') store(EXPLAINED, stored<number>(EXPLAINED, 0) + 1);
    count.stop();
    briefEnd = null;
    shownBrief = '';
    // A painting with briefs keeps room for their card under the score.
    document.body.classList.toggle('briefs', !!round.spec.briefs);
    $('cash').innerHTML = `${mode === 'arcade' ? tr`Sign it` : tr`Hang it now`} <kbd>${tr`Space`}</kbd>`;
    $('cash').classList.toggle('hang', mode !== 'arcade');
    wantsHung = hangTold = hungFresh = false;
    drawCards();
    drawLevels();
    closeCard();
    hideTip();
    fit();
    view.load(round, before ? { ...b.picture, sketch: before.sketch } : b.picture, b.sketch);
    syncEyes();
    view.blocked = false;
    playing = true;
    music.play(b.info.music ?? b.info.id);
    if (round.help > 1 && round.active.size > 0) view.after(1.2, () => tip('twins', tr`Some pieces <b>look alike</b>. Hold one and their places are outlined; a drop on the wrong one of them costs nothing.`));
    const r0 = round;
    if (r0.forgeries) view.after(1.6, () => tip('forgeries', tr`Some pieces are <b>fakes</b>, a little off in colour. They never join. Drop one in the <b>bin for fakes</b> for paint and time; placing one is a mistake.`));
    else if (r0.sleeping.length) view.after(1.6, () => tip('living', tr`While you hold a piece, parts of the painting show a coloured outline. Finish one and it <b>comes alive</b>, helping you for the rest of the level.`));
    else if (r0.commission.size) view.after(1.6, () => tip('commission', tr`While you hold a piece, the <b>commission</b> shows a gold outline. Place all of it yourself, with no mistakes, for the patron’s prize.`));
    if (ownedEyes().length) view.after(3, () => tip('eyes', `${tr`An <b>Eye</b> lights up pieces and the places they go. ${say(tr`Press <kbd>E</kbd>`, tr`Tap it`)} to turn it off and on.`}`));
  }
  const startRound = () => once(async () => {
    mode = 'arcade';
    const plan = run.plan(), got = await takeBoard();
    const r = new Round({ board: got.board, time: ask.whole('time', 1, 9999) ?? plan.time + run.extra, target: ask.whole('target', 1, 1e9) ?? plan.target, curios: run.curios, polish: run.polish, boss: null, memo: run.memo });
    run.extra = 0;
    const name = tr`Round ${run.index + 1}`;
    begin({
      round: r, run, info: got.info, picture: got.picture, sketch: sketch(), boss: false, name,
      note: () => tr`${plan.rows * plan.cols} pieces`,
      rules: () => '',
      aim: () => (`<p>${tr`<b>Round ${run.index + 1}.</b> ${num(r.score)} of ${num(r.spec.target)} points so far. ${r.targetHit ? tr`The round is won: finish the painting for its bonus, or sign it.` : tr`Run out of time or finish the painting short of the goal, and the run ends.`}`}</p>`),
    });
    banner(name, tr`Reach ${num(r.spec.target)} in this painting\nThe clock starts with your first piece`, 2.4, true);
  });

  async function nextBoard(): Promise<void> {
    const r = round!, got = tutor && scene ? scene : await takeBoard(); // the tutorial keeps its painting
    if (r !== round || r.over) return;
    r.loadBoard(got.board);
    showLid(got.info, got.picture);
    view.load(r, got.picture, sketch());
    view.blocked = false;
    tutor?.fresh();
    view.after(0.35, () => { if (!r.over) r.running = true; });
  }

  /** On the first move the painting flies from the canvas into its frame, which shows where to find it. */
  view.onPreviewEnd = () => {
    const lid = $<HTMLImageElement>('lid'), to = lid.getBoundingClientRect(), from = view.canvasRect;
    if (fx.reduced || !to.width) return;
    const img = lid.cloneNode() as HTMLImageElement;
    img.removeAttribute('id');
    img.alt = '';
    img.className = 'flying';
    Object.assign(img.style, { left: `${from.x}px`, top: `${from.y}px`, width: `${from.w}px`, height: `${from.h}px` });
    document.body.append(img);
    img.animate([{ opacity: 0.9 }, { transform: `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${to.width / from.w}, ${to.height / from.h})`, opacity: 0.9 }], { duration: 380, easing: 'cubic-bezier(.5,0,.2,1)' })
      .onfinish = () => { img.remove(); replay(lid, 'landed'); };
  };
  $('ticket').onclick = () => openReceipt('last');
  view.onSlam = (e, lead) => {
    const lands = count.play(e, explaining), to = $('chips').getBoundingClientRect();
    if (lands) for (const p of lead.slice(0, 6)) fx.fly('+10', view.screen(p, true), { x: to.x + to.width / 2, y: to.y + to.height / 2 }, count.flight);
    return lands;
  };
  view.onGrab = () => { if (view.duo) return; if (round && !round.running && !round.over && !round.between && !view.blocked) { round.running = true; $('banner').hidden = true; } };
  view.onEvents = (events) => {
    const closing = events.some((e) => e.type === 'level' || e.type === 'end');
    // deeds that open presets (v0.110): any real play counts, never the tutorial
    // (a painting hung with no mistakes is noted on its result card)
    if (mode !== 'practice') for (const e of events) {
      if (e.type === 'slam' && (mode !== 'duo' || e.by === undefined || e.by === duo.session?.me)) noteFeat('group', e.size); // for two, only your own
      else if (e.type === 'level' && e.missing === 0) noteFeat('spare', e.seconds);
      else if (e.type === 'settled' && !hungFresh) noteFeat('spare', e.seconds); // the level that reaches the goal
    }
    for (const e of events) {
      if (e.type === 'slam') {
        // the score waits for the count, but never where the placement ends something: that is told at once
        if (count.counting && !events.some((x) => x.type === 'target' || x.type === 'level' || x.type === 'end' || x.type === 'settled' || x.type === 'painting')) count.owed += e.gained;
        if (explaining && mode !== 'practice') tip('counted', say(tr`Click <b>the two numbers</b> to see how a placement was counted, step by step. The clock waits.`, tr`Tap <b>the two numbers</b> to see how a placement was counted, step by step. The clock waits.`), true);
      } else if (e.type === 'join') { replay($('chips'), 'pop'); replay($('mult'), 'pop'); }
      else if (e.type === 'mistake') {
        if (e.forgery) { replay($('flash'), 'on'); tip('forgery', tr`That was a <b>fake</b>: it is marked now. Drop it in the <b>bin for fakes</b>.`); }
        else if (!e.forgiven) { replay($('flash'), 'on'); tip('mistake', tr`A wrong place costs the palette, half the flow and time. <b>Not sure? Drop it on clear table</b>, which is free.`); }
      } else if (e.type === 'unmasked' || e.type === 'alive') { replay($('chips'), 'pop'); }
      else if (e.type === 'special') tip('special', tr`A <b>bonus piece</b>! Place the piece with the mark to set it off.`);
      else if (e.type === 'target') {
        if (mode !== 'arcade' && closing) continue; // told with the level, or as it completes itself
        sounds.target();
        if (mode === 'arcade') { $('cash').hidden = false; banner(tr`Goal reached!`, tr`Finish the painting for its bonus, or sign it`, 1.4, true); }
        else banner(tr`Goal reached!`, mode === 'practice' ? tr`In a campaign, you could hang the painting now` : !round!.asks ? tr`Keep going for a better score` : mode === 'campaign' && round!.commissionOpen ? tr`Hang it now, or finish the commission` : mode === 'campaign' && !phone() ? tr`Hang it now, or paint to the end for $${END_PAY} more` : tr`Hang it now, or paint on`, 2.2, true);
      }
      else if (e.type === 'painting') finishPainting(e);
      else if (e.type === 'settled') settling(host, e);
      else if (e.type === 'level') { if (mode === 'duo') duo.onLevel(e); else (mode === 'custom' ? own : camp).onLevel(e); }
      else if (e.type === 'end') { if (mode === 'custom') own.onEnd(); else if (mode === 'campaign') camp.onEnd(); else if (mode === 'duo') duo.onEnd(); else if (mode === 'practice') tutorTime(round!); else endRound(e.won); }
      else if (e.type === 'gift') {
        if (!run.gain(e.id)) continue;
        drawCards();
        replay(document.querySelector(`#boosters [data-slot="${run.boosters.indexOf(e.id)}"]`), 'pop');
        tip('gift', tr`A <b>free supply</b> turned up. Use it before it is lost with the painting.`);
      } else if (e.type === 'brief') {
        const until = performance.now() + 1800;
        if (e.state === 'done') { sounds.special(); briefEnd = { html: `<b class="tag">${tr`Brief met`}</b><span class="ask">${tr`+${num(e.points)} points, +${e.seconds} seconds`}</span>`, cls: 'met', until }; }
        else if (e.state === 'failed') briefEnd = { html: `<b class="tag">${tr`Brief missed`}</b><span class="ask">${e.seconds < 0 ? tr`−${-e.seconds} seconds` : tr`It cost nothing`}</span>`, cls: 'missed', until };
        else if (e.state === 'new') tip('brief', tr`A <b>brief</b>: a small side goal, in the card under the score. Meet it before its bar runs out, for points and 5 more seconds.`);
      } else if (e.type === 'patch' && e.swept) tip('sweep', tr`The <b>varnish line</b> dries what it passes: places still empty behind it go grey.`);
    }
    tutor?.see(events);
  };

  function finishPainting(e: Extract<GameEvent, { type: 'painting' }>): void {
    const r = round!;
    r.running = false; // no clock while the painting is admired
    view.blocked = true;
    view.after(0.75, () => {
      sounds.complete();
      view.reveal();
      banner(e.flawless ? tr`Flawless!` : tr`Finished!`, `+${num(e.bonus)}\n${info.title}\n${info.artist}`, 1.4);
    });
    view.after(2.2, () => { if (r.over) return; if (mode === 'arcade') { r.close(); endRound(r.targetHit, true); } else void nextBoard(); }); // in Arcade, one painting a round
  }

  /** Nothing can be moved any more. */
  function stop(): void {
    playing = false;
    paused = false;
    view.blocked = true;
    view.release();
    hideTip();
    $('cash').hidden = true;
  }
  function endRound(won: boolean, short = false): void {
    const r = round!;
    stop();
    runScore += r.score;
    store(LOG, [...stored<object[]>(LOG, []).slice(-199), { round: run.index + 1, won, score: r.score, target: r.spec.target, secondsLeft: Math.round(r.clock), slams: r.slams, mistakes: r.mistakes, paintings: r.paintings, bestCombo: r.bestCombo, bestSlam: r.bestSlam, curios: [...run.curios], ...view.pace.report() }]);
    if (!won) { sounds.lose(); banner(short ? tr`Finished short` : tr`Time!`, '', 1); }
    const wait = r.complete && !short ? 2.3 : 1.1;
    view.after(wait, () => (won ? arcadePick(r) : defeat(r)));
  }

  // ---- heads-up display

  let bannerTimer = 0;
  function banner(text: string, note: string, seconds: number, aside = false): void {
    const b = $('banner');
    b.hidden = true;
    b.classList.toggle('aside', aside); // during play, stays off the canvas
    b.textContent = text;
    if (note) b.append(Object.assign(document.createElement('small'), { textContent: note }));
    void b.offsetWidth; // restart the animation
    b.hidden = false;
    clearTimeout(bannerTimer);
    bannerTimer = window.setTimeout(() => { b.hidden = true; }, seconds * 1000);
  }
  // Things worth knowing, each told once, when it first matters.
  let tipTimer = 0, tipAt = -Infinity;
  /** The player asked to hang the painting while a level was changing: it is done as soon as it can be. And: the way to hang it was told, which goes before other tips. */
  let wantsHung = false, hangTold = false;
  /** It was hung as a level had only just been dealt: its whole clock is no deed. */
  let hungFresh = false;
  /** Seconds of quiet before a tip that can wait: two in a row are not read. */
  const QUIET = 20;
  /** `calm`: nothing is lost if it comes later. */
  function tip(id: string, html: string, calm = false): void {
    if (tutor || !playing || !$('tipbox').hidden || (calm && performance.now() - tipAt < QUIET * 1000) || (round?.hangable && !hangTold) || !firstTip(id)) return;
    tipAt = performance.now() + 7000;
    const box = $('tipbox');
    box.innerHTML = html;
    box.hidden = false;
    placeTip(box, id);
    tipTimer = window.setTimeout(hideTip, 7000);
  }
  /** Never over the pieces, nor over the painting being copied (v0.124): on an upright phone over the two numbers and the tools, or
   *  beside the painting where the two numbers are what it is about; elsewhere in the side column, where nothing else stands or else over the painting's name. */
  function placeTip(box: HTMLElement, id = ''): void {
    box.removeAttribute('style');
    const ref = $('reference').getBoundingClientRect();
    if (phone()) {
      if (id !== 'counted' || !$('cash').hidden) { Object.assign(box.style, { top: `${$('ticket').getBoundingClientRect().top}px`, maxHeight: 'none' }); return; }
      const left = ref.left < innerWidth / 2 ? ref.right + 6 : 8, right = ref.left < innerWidth / 2 ? 8 : innerWidth - ref.left + 6;
      Object.assign(box.style, { left: `${left}px`, right: `${right}px`, padding: '5px 9px' });
      if (box.scrollHeight > box.clientHeight + 1) box.removeAttribute('style'); // too much for the room beside it, in large words: the whole bar
      return;
    }
    const col = $('ticket').getBoundingClientRect(), used = ['ticket', 'gauges', 'chain', 'brief', 'cash'].map((id) => $(id)).filter((e) => e.offsetParent !== null && !e.classList.contains('idle')).map((e) => e.getBoundingClientRect());
    Object.assign(box.style, { left: `${col.left}px`, width: `${col.width}px`, translate: 'none', maxWidth: 'none', top: '0' });
    const h = box.offsetHeight, foot = $('tools').getBoundingClientRect().top, under = Math.max(...used.map((r) => r.bottom)) + 8, plate = $('plate').getBoundingClientRect();
    if (under + h > foot - 4 && ref.height && plate.top >= ref.bottom - 2) box.style.minHeight = `${plate.height}px`; // over the painting's name, all of it
    box.style.top = `${under + h <= foot - 4 ? under : ref.height && plate.top >= ref.bottom - 2 ? plate.top : Math.max(8, Math.min(foot, $('cash').hidden ? foot : $('cash').getBoundingClientRect().top) - 6 - h)}px`; // and never over Hang it now
  }
  function hideTip(): void { clearTimeout(tipTimer); $('tipbox').hidden = true; }
  function replay(el: Element | null, cls: string): void {
    if (!el) return;
    el.classList.remove(cls);
    void (el as HTMLElement).offsetWidth;
    el.classList.add(cls);
  }
  function setText(id: string, text: string): void { const el = $(id); if (el.textContent !== text) el.textContent = text; }

  /** Hang it now: there from the moment the goal is reached, until the painting is hung. */
  function hudHang(r: Round): void {
    if (mode === 'arcade' || mode === 'practice' || mode === 'duo') return;
    const can = playing && r.hangable, b = $('cash');
    if (b.hidden === can) { b.hidden = !can; b.classList.remove('asked'); hideTip(); } // a tip placed before it came would cover it
    if (!can) return;
    if (wantsHung && !view.blocked && !r.between && !paused) cashIn();
    else if (!hangTold && r.running && !view.blocked && $('banner').hidden) {
      hangTold = true;
      if (mode === 'campaign' && r.commissionOpen) tip('hang-patron', tr`<b>The goal is safe.</b> Paint on for the <b>commission</b> and <b>$${END_PAY}</b> more, or <b>hang it now</b> without them.`);
      else tip('hang', mode === 'campaign' ? tr`<b>Nothing can be lost now.</b> Paint to the end for <b>$${END_PAY}</b> more, or <b>hang it now</b> and the rest places itself.` : tr`<b>Nothing can be lost now.</b> Paint on for a higher score, or <b>hang it now</b> and the rest places itself.`);
    }
  }
  /** Each tool shows whether it is at rest, and how far it has come. */
  function hudChips(): void {
    chipsAt = performance.now();
    const r = round, live = !!r && playing && !r.over;
    for (const chip of $('curios').children as HTMLCollectionOf<HTMLElement>) {
      const id = chip.dataset.id!, s = live ? toolState(r, id, run.level(id)) : null, key = s ? `${s.on}|${s.note}|${s.why}` : '';
      if ((chip.dataset.state ?? '') === key) continue;
      chip.dataset.state = key;
      chip.classList.toggle('rest', !!s && !s.on);
      const mark = chip.querySelector<HTMLElement>('.state')!, now = chip.querySelector<HTMLElement>('.now')!;
      mark.textContent = s?.note ?? '';
      now.textContent = s ? levelWords(s.why, mode === 'campaign' || mode === 'duo' || mode === 'custom') : '';
    }
  }

  let shownLinks = '', shownHeat = -1;
  function hud(dt: number): void {
    const r = round;
    if (!r) return;
    const ahead = view.forecast;
    hudHang(r);
    if (performance.now() - chipsAt > 160) hudChips();
    if (ahead && !count.counting) count.stop(); // the next piece is in hand: the numbers tell about it
    const told = r.score - count.owed;
    shownScore = Math.abs(told - shownScore) < 1 ? told : shownScore + (told - shownScore) * (1 - Math.exp(-dt * 9));
    setText('score', num(shownScore));
    // Without a goal the bar follows the painting.
    const share = Number.isFinite(r.spec.target) ? shownScore / r.spec.target : r.layout.cells.filter((p) => r.table.clusterOf(p).locked).length / r.layout.cells.length;
    $('progress').style.transform = `scaleX(${Math.min(1, share)})`;
    if (ahead) tip('ahead', tr`The number by the piece you hold is what <b>placing it now</b> scores. It falls as the speed bonus drains. A blue <b>+paint</b> on a loose piece is what joining it adds to the palette.`, true);
    if (!count.on) {
      setText('chips-name', ahead ? tr`Paint` : tr`Palette`); // held, all the paint it would score; at rest, what waits on the palette
      setText('chips', num(ahead ? Math.round(ahead.chips) : r.pot));
      setText('mult', fmtMult(ahead ? ahead.mult : r.mult));
      setText('formula-note', ahead ? tr`Place now: ${num(ahead.gained)}` : tr`Place pieces to score`);
    }
    $('ticket').classList.toggle('ahead', !!ahead && !count.on);
    if ($('ticket').classList.contains('told') !== !!r.lastCount) $('ticket').classList.toggle('told', !!r.lastCount);
    fitSum();
    setText('clock', clockless && r.frozen <= 0 ? '∞' : r.frozen > 0 ? `❄ ${dec(r.frozen, true)}` : r.clock < 10 ? dec(r.clock, true) : String(Math.ceil(r.clock)));
    $('clock-box').classList.toggle('low', !clockless && r.running && r.clock < 10 && r.frozen <= 0);
    if (!clockless && r.running && r.clock < 15 && run.boosters.length && !r.spec.bare) tip('booster', `${tr`Short of time? Use a <b>supply</b>: ${say(tr`click it, or press <kbd>1</kbd>`, tr`tap it`)}.`}`);
    $('clock-box').classList.toggle('ice', r.frozen > 0);
    const sec = Math.ceil(r.clock);
    music.rush(playing && !paused && !clockless && r.running && r.clock < 10 && r.frozen <= 0);
    if (sec !== lastSecond) {
      if (!clockless && r.running && sec <= 10 && r.frozen <= 0) sounds.clock();
      $('clock-box').style.setProperty('--left', String(clockless ? 1 : Math.min(1, sec / ((r.spec.levels?.[r.level]?.time ?? r.spec.time) + r.mods.time))));
    }
    lastSecond = sec;
    setText('combo', String(r.combo));
    const links = `${r.combo},${r.cap}`;
    if (links !== shownLinks) {
      shownLinks = links;
      $('links').classList.toggle('capped', r.cap < 20);
      [...$('links').children].forEach((e, i) => { e.className = `${i < r.combo ? 'on' : ''} ${i >= r.cap ? 'over' : ''}`; });
    }
    $('heat').style.transform = `scaleX(${Math.max(0.004, r.heat)})`; // always drawn, or its first appearance stalls the GPU mid-placement
    setText('coins', String(run.coins));
    const heat = playing ? Math.round(Math.min(1, r.combo / 12) * 10) / 10 : 0;
    if (heat !== shownHeat) { shownHeat = heat; $('glow').style.setProperty('--heat', String(heat)); }
    const b = r.brief;
    setText('round-note', noteOf());
    const end = !b && briefEnd && performance.now() < briefEnd.until ? briefEnd : null, card = $('brief');
    const said = b ? `<b class="tag">${tr`Brief`}</b><span class="ask">${briefText(b)}</span><span class="got">${b.kind === 'clean' ? '' : tr`${b.got} of ${b.need} · `}${Math.ceil(b.left)}s</span><span class="left"><i></i></span>` : end?.html ?? '';
    if (said !== shownBrief) { shownBrief = said; card.innerHTML = said; card.className = b ? '' : end?.cls ?? ''; }
    if (b) card.querySelector<HTMLElement>('.left i')!.style.transform = `scaleX(${Math.max(0.004, b.left / b.time)})`;
    card.classList.toggle('idle', (!b && !end) || r.over);
  }
  /** Which level is in play, and the scores that keep pace. */
  function drawLevels(): void {
    const n = round?.spec.levels?.length ?? 0;
    $('levels').hidden = n < 2;
    $('round-note').textContent = noteOf();
    $('levels').innerHTML = Array.from({ length: n }, (_, i) => `<i class="${round!.settled || i < round!.level ? 'past' : i === round!.level ? 'now' : ''}"></i>`).join('');
    $('levels').title = n ? tr`Level ${round!.level + 1} of ${n}` : '';
    for (const u of document.querySelectorAll('#plaque u')) u.remove();
    for (const l of round?.spec.levels ?? []) if (l.pace) $('progress').insertAdjacentHTML('afterend', `<u style="left:${Math.min(100, (l.pace / round!.spec.target) * 100)}%"></u>`);
    $('purse').hidden = mode === 'custom' || mode === 'practice' || mode === 'arcade';
  }

  function drawCards(): void {
    // Only what is held: room left over is shown in the shop.
    $('curios').innerHTML = run.curios.map((id) => {
      const c = curio(id);
      const level = run.level(c.id), tip = `<span class="tip"><b class="who">${esc(c.name)} ${level > 1 ? pips(level) : ''}</b>${textOf(c, mode !== 'arcade', level)}${c.eye ? say(' (E)', '') : ''}<b class="now"></b></span>`;
      const body = `<span class="icon">${tile(c.id, level)}</span><i class="state"></i><span class="name">${esc(c.name)}</span>${tip}`;
      return c.eye ? `<button class="chip eye" data-id="${c.id}" data-eye="${c.eye}" aria-pressed="${!eyesOff.has(c.eye)}" style="--eye:#${EYE_COLORS[c.eye].toString(16)}">${body}</button>` : `<div class="chip" tabindex="0" data-id="${c.id}">${body}</div>`;
    }).join('');
    const bare = !!round?.spec.bare && !round.over; // a Master copy (v0.111): supplies wait for the next painting
    $('boosters').innerHTML = run.boosters.map((id, i) => {
      const b = booster(id), level = run.grade(id);
      return `<button class="chip${bare ? ' shut' : ''}" data-slot="${i}"${bare ? ' aria-disabled="true"' : ''}><span class="icon">${tile(b.id, level)}</span><span class="name">${esc(b.name)} <kbd>${i + 1}</kbd></span><span class="tip"><b class="who">${esc(b.name)} ${level > 1 ? pips(level) : ''}</b>${textOf(b, mode !== 'arcade', level)}</span></button>`;
    }).join('');
    if (mode === 'duo') duo.session?.decorate();
    hudChips();
    squeeze();
  }
  /** Names make way when the tools would run under the supplies. */
  function squeeze(): void {
    const on = document.body.classList, edge = (id: string, side: 'left' | 'right', at: 'first' | 'last') => $(id)[`${at}ElementChild`]?.getBoundingClientRect()[side] ?? 0;
    on.remove('tight');
    if (!on.contains('phone') && !on.contains('short')) on.toggle('tight', edge('curios', 'right', 'last') > edge('boosters', 'left', 'first') - 6);
  }
  const ownedEyes = () => run.curios.flatMap((id) => curio(id).eye ?? []);
  function syncEyes(): void { if (round) view.setEyes(ownedEyes().filter((s) => !eyesOff.has(s))); }
  function flipEyes(list: Eye[]): void {
    if (!list.length) return;
    const off = list.some((s) => !eyesOff.has(s));
    for (const s of list) if (off) eyesOff.add(s); else eyesOff.delete(s);
    drawCards();
    syncEyes();
  }
  $('curios').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-eye]');
    if (b && !held) flipEyes([b.dataset.eye as Eye]);
  };
  function useBooster(i: number): void {
    const id = run.boosters[i];
    if (!id || !round || !playing || paused || view.blocked) return;
    unlockAudio();
    if (round.spec.bare) { sounds.deny(); tip('bare', tr`No supplies on a <b>Master copy</b>: they wait for the next painting.`); return; }
    const s = mode === 'duo' ? duo.session : null;
    if (s) { // a supply takes both hands: the same one, pressed by each within about a second
      s.act(['u', s.me, id]);
      tip('duet', `${tr`Supplies take <b>both of you</b>: ${esc(s.names[1 - s.me]!)} presses the same one within about a second.`}`);
      return;
    }
    const got = run.takeSupply(i)!; // before the effect, since it may end the round
    if (view.apply(() => round!.use(id, got.level))) { sounds.boost(); tutor?.used(); }
    else { run.putBack(i, got); sounds.deny(); }
    drawCards();
  }
  $('boosters').onclick = (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-slot]');
    if (b && !held) { useBooster(+b.dataset.slot!); (document.activeElement as HTMLElement | null)?.blur(); }
  };
  // A finger cannot hover: tapping a tool, or holding any card, shows what it does until the next touch.
  let held = false, holdTimer = 0, wasBig = false;
  $('reference').onclick = () => { if (!wasBig && phone()) $('reference').classList.add('big'); };
  addEventListener('pointerdown', (e) => {
    view.hurry();
    clearTimeout(holdTimer);
    held = false;
    for (const c of document.querySelectorAll('.chip.peek')) c.classList.remove('peek');
    const t = e.target as HTMLElement;
    wasBig = $('reference').classList.contains('big');
    $('reference').classList.remove('big');
    const chip = e.pointerType === 'mouse' ? null : t.closest<HTMLElement>('.chip');
    if (!chip) return;
    const show = () => chip.classList.add('peek');
    if (chip.matches('div')) show(); else holdTimer = window.setTimeout(() => { held = true; show(); }, 320);
  }, true);
  for (const type of ['pointerup', 'pointercancel']) addEventListener(type, () => { clearTimeout(holdTimer); }, true);
  // Holding a finger down must not open the browser's menu over the table.
  addEventListener('contextmenu', (e) => { if (touch() && !(e.target as HTMLElement).closest('input, select, a, #guide')) e.preventDefault(); });

  function cashIn(): void {
    if (round?.hangable && playing && !paused) {
      wantsHung = view.blocked || round.between; // between two levels it waits a moment
      $('cash').classList.toggle('asked', wantsHung);
      if (wantsHung) return;
      hideTip();
      hungFresh = !round.running;
      view.release();
      view.apply(() => round!.hang());
      return;
    }
    if (round && playing && !paused && !view.blocked) for (const e of round.cashIn()) if (e.type === 'end') endRound(e.won);
  }
  $('cash').onclick = cashIn;

  // ---- title, shop, results

  function card(html: string, solid = false): void {
    menu.cover(true);
    $('card').classList.remove('loading');
    $('card').removeAttribute('role');
    freshViews();
    $('card').innerHTML = html;
    $('card').onclick = null;
    $('overlay').classList.toggle('solid', solid);
    $('overlay').hidden = false;
    const c = $('card');
    c.scrollTop = 0;
    c.style.animation = 'none';
    void c.offsetWidth;
    c.style.animation = '';
    music.hush(true);
  }
  startCardViews(); // the result, the shop and a campaign's last card: one part at a time where the screen is too small for all (v0.118)
  // The fade over a card's pinned buttons shows only when there is more to scroll to (v0.116): otherwise it would veil the last line.
  {
    const c = $('card'), fits = () => c.classList.toggle('scrolls', c.scrollHeight > c.clientHeight + 1);
    new ResizeObserver(fits).observe(c);
    new MutationObserver(fits).observe(c, { childList: true, subtree: true, attributes: true, attributeFilter: ['hidden', 'open'] });
    c.addEventListener('load', fits, true);
    addEventListener('resize', fits);
  }
  function closeCard(): void { menu.cover(false); $('card').classList.remove('loading'); $('card').removeAttribute('role'); $('overlay').hidden = true; music.hush(false); }

  /** What the menu's buttons do. */
  function go(m: MenuWay): void {
    if (m === 'guide') { openGuide(); return; }
    if (m === 'prefs') { prefs(); return; }
    if (m === 'ledger') { ledger(); return; }
    if (m === 'hall') { hall(); return; }
    if (m === 'looks') { looks(); return; }
    if (m === 'patches') { newsRead(); document.querySelector('#patches .home-new')?.remove(); patches(); return; }
    if ((m === 'daily' || m === 'arcade' || m === 'custom') && !isOpened(m, opened())) return; // closed: not a button, but a key could still ask
    tried(m);
    menu.close();
    if (m === 'campaign') startCampaign();
    else if (m === 'arcade') taught('arcade', stored(ARCADE_SKIP, false) ? newRun : arcadeIntro);
    else if (m === 'custom') { unlockAudio(); own.form(); }
    else if (m === 'duo') { unlockAudio(); duo.setup(); }
    else if (m === 'daily') { unlockAudio(); own.dailyForm(); }
  }
  const menu = new Menu({
    go,
    facts: () => {
      const hung = gallery(), save = camp.saved(), best = stored(BEST, 0), day = dailyLog(dayKey(new Date()));
      const top = topStep();
      return {
        art: art.find((a) => !hung[a.id]) ?? art[0], base,
        campaign: save ? tr`${save.nextUp + 1} of ${STANDARD.length}` : '',
        daily: day.streak ? tr`${plural(day.streak, 'day')} in a row` : day.best ? tr`Best ${num(day.best)}` : '',
        arcade: best ? tr`Best ${num(best)}` : '',
        progress: tr`Paintbox ${budget(progress())} of ${MOST_POINTS} · ${ladderClimbed() ? tr`Ladder climbed` : tr`Step ${top} of ${TOP_STEP}`}`,
        hung: Object.keys(hung).length, of: art.length,
        closed: Object.fromEntries(OPENINGS.filter((o) => !isOpened(o.id, opened())).map((o) => [o.id, o.short])), fresh: freshlyOpened(), news: newsToRead(),
      };
    },
  });

  const host: Host = {
    view, art, base, card, banner, begin, stop, shop, drawLevels, title, once,
    join: () => { unlockAudio(); duo.setup(); },
    show: (r, m) => { mode = m; run = r; drawCards(); fit(); },
  };
  const camp = new CampaignUi(host), own = new CustomUi(host);
  const duo = new DuoUi({ ...host, drawCards, pause: (on) => (on ? pause(true) : resume(true)), campaign: () => startCampaign() });

  /** Where the tutorial leads. */
  let onward: 'title' | 'campaign' | 'arcade' = 'title';
  /** The tutorial's painting, set out by hand: the same pieces in the same places each time. */
  let scene: { board: BoardSpec; picture: Picture; info: Art } | null = null;
  const sceneArt = new Map<number, Promise<{ info: Art; img: HTMLImageElement }>>();
  /** The picture of one of the tutorial's paintings, loaded once. */
  function artOf(part: number): Promise<{ info: Art; img: HTMLImageElement }> {
    const info = art.find((a) => a.id === PARTS[part]!.art) ?? art[0]!, had = sceneArt.get(part) ?? loadImage(base + info.file).then((img) => ({ info, img }));
    sceneArt.set(part, had);
    had.catch(() => sceneArt.delete(part)); // tried again next time
    return had;
  }
  /** The tutorial, from one of its three paintings. The third begins with the shop. */
  function practice(then: typeof onward, part = 0): void {
    if (starting) return;
    onward = then;
    unlockAudio();
    run = new Run(TUTOR_SEED, art.length);
    run.boosters = [];
    if (part === 2) tutorShop(); else lesson(part);
  }
  /** Counts the starts and ends of the tutorial's paintings, so that one ended while it loads never begins. */
  let turn = 0;
  /** One painting of the tutorial. */
  const lesson = (part: number) => once(async () => {
    mode = 'practice';
    const mine = ++turn, p = PARTS[part]!, clock = p.time > 0, { info, img } = await artOf(part);
    if (mine !== turn) return; // End tutorial was pressed while the picture loaded
    const picture = preparePicture(img, p.rows, p.cols), { seed, order, bonus } = SCENES[part]!;
    const got = scene = { info, picture, board: { rows: p.rows, cols: p.cols, seed, looks: picture.looks, ...(order ? { order } : {}), ...(bonus ? { bonus } : {}) } };
    if (part + 1 < PARTS.length) void artOf(part + 1).catch(() => {}); // the next one is ready when it is needed
    if (part === 2 && !run.boosters.length) run.gain('knife'); // a supply to try
    const crows = bossOf(ACT_BOSS)!, rules = part === 2 ? gentle(crows, ACT_STRENGTH) : undefined;
    const r = new Round({ board: got.board, time: (p.time || 60) + run.extra, target: p.target, curios: run.curios, polish: run.polish, boss: null, memo: run.memo,
      ...(rules ? { rules, by: crows.by } : {}), ...(part < 2 ? { start: { strokeEvery: NO_STROKES } } : {}) }); // Strokes wait for their own step
    run.extra = 0;
    begin({
      round: r, run, info: got.info, picture: got.picture, sketch: 0.5, boss: false, clockless: !clock, name: p.title,
      note: () => tr`Tutorial, ${part + 1} of ${PARTS.length}`,
      rules: () => (rules ? rulesHtml(rules, crows.by) : ''),
      aim: () => (clock ? `<p>${tr`${num(r.score)} of ${num(r.spec.target)} points so far.`}</p>` : `<p>${tr`Nothing is timed here.`}</p>`),
    });
    tutor = new Tutor(view, r, part, { done: () => lessonDone(part), supply: () => useBooster(0), supplies: () => run.boosters.filter(Boolean).length });
    drawLevels();
    fit(); // no banner: the plate names the painting, the coach says what to do, and nothing covers the pieces
    $('banner').hidden = true;
  });
  function lessonDone(part: number): void {
    halt();
    if (part === 0) { firstTip('mistake'); view.after(2.6, () => lesson(1)); }
    else if (part === 1) { markSeen(['splash', 'swatch']); firstTip('special'); view.after(2.8, tutorShop); } // the finished painting is shown first
    else { firstTip('booster'); view.after(1.6, ready); } // supplies were taught
  }
  /** The shop, one part at a time, the first time it opens. */
  const shopStops = (): Stop[] => [
    { at: '.shop .zone.sale', html: `${tr`Each painting pays <b>coins</b>; here are <b>$${TUTOR_COINS}</b>. Open <b>one of the two shelves</b>, and the other goes away.`}` },
    { at: '.shop .zone.mine', html: tr`<b>Tools</b> are always on, and work from left to right.` },
    { at: '.shop .zone.bench', html: tr`<b>Supplies</b> work once, when you use them in play. Here are two to start.` },
    { at: '#go', html: tr`Buy what you like, then go on to the <b>next painting</b>.` },
  ];
  /** Between the second painting and the third: the shop, with coins to try it. */
  function tutorShop(): void {
    let toured = stored(TAUGHT, false); // walked through by itself the first time; How it works shows it again
    mode = 'practice';
    run.coins = TUTOR_COINS;
    run.boosters = [...START_BOOSTERS];
    run.openShop();
    sounds.cash();
    shop({
      campaign: true, title: tr`The shop`, button: tr`Next painting`,
      rows: '',
      next: () => `<p>${tr`Next: <b>painting 3 of ${PARTS.length}</b>, the start of an act, with a clock and a goal.`}</p>`,
      counter: () => [sitting(run, tr`in the next painting`)], serve: () => run.buySitting(),
      gift: () => [], rerollCost: () => run.rerollCost, open: (id) => run.open(id), reroll: () => { run.reroll(); },
      drawn: () => {
        $('quit').textContent = tr`End tutorial`; // nothing to save
        $('quit').onclick = ready;
        const again = $('card').querySelector<HTMLElement>('.foot-row [data-guide]'); // in the guide's place, so that all of the shop fits a small phone
        if (again) { again.removeAttribute('data-guide'); again.id = 'tour-again'; again.textContent = tr`How it works`; again.onclick = (e) => { e.stopPropagation(); tour(shopStops()); }; }
        if (!toured) { toured = true; setTimeout(() => { if (document.getElementById('slots')) tour(shopStops()); }, 350); } // once the card has landed
      },
      leave: actCard,
    });
  }
  /** How a campaign is built, with the Crows for an example. */
  function actCard(): void {
    const crows = bossOf(ACT_BOSS)!, rules = gentle(crows, ACT_STRENGTH);
    document.body.classList.add('title');
    card(`<h2>${tr`Acts and bosses`}</h2><p>${tr`Each act of a campaign ends with a <b>boss</b> and its rule. The paintings before it practise the rule, gently. This act’s boss is <b>${esc(crows.name)}</b>:`}</p><div class="lesson-pages">${rulesHtml(rules, crows.by)}</div>
      <div class="row"><button class="quiet" id="end-tutorial">${tr`End tutorial`}</button><button class="big-btn" id="lesson-ok">${tr`Play it`}</button></div>`);
    const ok = $('lesson-ok');
    ok.focus();
    $('end-tutorial').onclick = ready;
    ok.onclick = () => { sounds.pick(); lesson(2); };
    pageLessons($('card'), ok as HTMLButtonElement);
  }
  /** The third painting's clock ran out before its goal. */
  function tutorTime(r: Round): void {
    halt();
    sounds.lose();
    card(`<h2>${tr`Time!`}</h2><p>${tr`${num(r.score)} of ${num(r.spec.target)} points. In a campaign, a missed goal ends it. Here you can try again.`}</p>
      <div class="row"><button class="quiet" id="on">${tr`End tutorial`}</button><button class="big-btn" id="again">${tr`Try again`}</button></div>`);
    $('again').onclick = () => lesson(2);
    $('on').onclick = ready;
    $('again').focus();
  }
  /** The tutorial is over, finished or not. */
  function halt(): void {
    if (round) round.over = true;
    stop();
    tutor?.finish();
    tutor = null;
    scene = null;
  }
  function ready(): void {
    turn++;
    store(TAUGHT, true);
    card(readyHtml({ title: tr`To the menu`, campaign: tr`Start the campaign`, arcade: tr`Start playing` }[onward], onward !== 'title'));
    $('go').onclick = { title, campaign: newCampaign, arcade: () => (stored(ARCADE_SKIP, false) ? newRun() : arcadeIntro()) }[onward];
    if (onward !== 'title') $('home').onclick = title;
    $('go').focus();
  }
  $('skip').onclick = () => {
    if (starting || !tutor) return;
    halt();
    ready();
  };
  /** Play teaches anyone who has never played here. */
  function taught(then: 'campaign' | 'arcade', go: () => void): void { if (stored(TAUGHT, false) || stored<object[]>(LOG, []).length) go(); else practice(then); }

  function newRun(): void {
    if (starting) return;
    unlockAudio();
    run = new Run(randomSeed(), art.length);
    run.index = (ask.whole('round', 1, 99) ?? 1) - 1;
    run.curios = ask.curiosAsked(CURIO_SLOTS) ?? run.curios;
    run.stockSupplies(ask.boostersAsked(BOOSTER_SLOTS) ?? run.boosters, BOOSTER_SLOTS);
    runScore = 0;
    next = null;
    startRound();
  }
  /** How Arcade works, before a run, unless the player asked to go straight in. */
  function arcadeIntro(): void {
    document.body.classList.add('title');
    card(arcadeIntroHtml(stored(BEST, 0), stored(FURTHEST, 0), stored(ARCADE_SKIP, false)));
    $('home').onclick = title;
    $<HTMLInputElement>('straight').onchange = (e) => store(ARCADE_SKIP, (e.target as HTMLInputElement).checked);
    $('start').onclick = newRun;
    $('start').focus();
  }
  function newCampaign(): void { unlockAudio(); mode = 'campaign'; camp.fresh(randomSeed(), true); }
  /** The easel: the saved campaign goes on, or a new one begins, after the tutorial for anyone new. */
  function startCampaign(): void {
    if (camp.saved()) { unlockAudio(); camp.resume(); } else taught('campaign', newCampaign);
  }
  /** A button that ends something asks for a second press. */
  function twice(b: HTMLElement, act: () => void): void {
    let since = 0; // a double-click is not a second thought
    b.onclick = () => { if (b.dataset.sure) { if (performance.now() - since > 400) act(); return; } since = performance.now(); b.dataset.sure = '1'; b.textContent = tr`End it? Press again`; sounds.pick(); };
  }
  /** Your progress: where the campaign stands, and the next step on each track (the paintbox, the gallery, the collections, the ladder). */
  function ledger(): void {
    const save = camp.saved(), owned = paintbox();
    const steps = nextStepsHtml(nearestPreset(owned, openPresets(keptOpen(), owned).map((s) => s.id), canKeep, feats()), budget(progress()), [Object.keys(gallery()).length, art.length], wonIn(), topStep(), ladderClimbed(), nextOpenHtml(nextToOpen(deeds(), opened())) + (choiceWaiting() ? '' : chooseRowHtml(false, ...closedCounts())), choiceWaiting() ? chooseRowHtml(true, 0, 0) : '');
    const where = save ? tr`Painting ${save.nextUp + 1} of ${STANDARD.length}, ${save.step !== null ? stepName(save.step) : difficultyOf(save.rules).name}` : tr`${STANDARD.length} paintings, 3 bosses, saved as you go`;
    // a page like the others (v0.116): its close at the top, the campaign's buttons pinned at its foot
    card(pageHtml(tr`Your progress`, { id: 'home', label: tr`Close` }, `<section class="camp-panel" aria-label="${tr`Campaign`}">${routeHtml(save)}<p${save ? '' : ' class="camp-blurb"'}>${where}</p>${steps}</section>`, { body: 'progress-page', foot: `<div class="row page-foot">${save ? `<button class="quiet" id="end-campaign">${tr`End campaign`}</button>` : ''}<button class="big-btn" id="ledger-go">${save ? tr`Continue the campaign` : tr`Start the campaign`}</button></div>` }));
    $('home').onclick = title;
    $('ledger-go').onclick = startCampaign;
    if (save) twice($('end-campaign'), () => { unlockAudio(); camp.end(true); });
    document.getElementById('book')?.addEventListener('click', () => {
      card(bookHtml(owned, openPresets(keptOpen(), owned).map((s) => s.id), budget(progress()), feats()));
      $('home').onclick = ledger;
      $('home').focus({ preventScroll: true });
    });
    document.getElementById('to-hall')?.addEventListener('click', () => hall('all', ledger));
    document.getElementById('to-board')?.addEventListener('click', () => {
      card(boardHtml(art, gallery(), wonIn()));
      $('back').onclick = ledger;
      $('back').focus({ preventScroll: true });
    });
    document.getElementById('choose-open')?.addEventListener('click', () => {
      const o = choiceWaiting();
      if (!o) { ledger(); return; }
      card(`${chooseHtml(o, art, base, gallery(), 'h2')}<div class="row"><button class="quiet" id="back">${tr`Back`}</button></div>`);
      bindChoice($('card'), art, base);
      $('back').onclick = ledger;
      $('card').querySelector<HTMLElement>('[data-open-pick]:not([disabled])')?.focus({ preventScroll: true });
    });
    $('ledger-go').focus({ preventScroll: true });
  }
  /** Collections, schools and kinds of canvas still closed, to be opened by choice. */
  function closedCounts(): [number, number, number] {
    const o = openedList(), shut = CHOOSABLE.filter((c) => !isOpened(c.id, o));
    return [shut.filter((c) => c.kind === 'collection').length, shut.filter((c) => c.kind === 'school').length, shut.filter((c) => c.kind === 'canvas').length];
  }
  /** The notices by the door: the patch notes, a copy of the play log to send, and the credits. */
  function patches(): void {
    card(patchesHtml());
    $('log').onclick = async () => {
      const log = JSON.stringify(playRecord(VERSION));
      $('log').textContent = await navigator.clipboard.writeText(log).then(() => tr`Copied. Paste it in a message`, () => tr`This browser blocked copying`);
    };
    $('home').onclick = title;
    $('home').focus({ preventScroll: true });
  }
  function prefs(): void {
    // the second player's keys only where there are keys: a phone has none to press (v0.116)
    const keys = matchMedia('(any-pointer: fine)').matches ? `<details class="how"><summary>${tr`Keys for the second player, in a game for two`}</summary>${keysHtml()}</details>` : '';
    card(pageHtml(tr`Settings`, { id: 'home', label: tr`Close` }, settingsHtml() + keys, { head: languageHtml(), body: 'prefs-page' }));
    bindSettings($('card'));
    bindLanguage($('card'));
    bindKeys($('card'));
    $('home').onclick = title;
    $('card').querySelector<HTMLElement>('.settings input')?.focus();
  }

  /** The start of the game: the menu, the way in to everything. */
  function title(): void {
    duo.end();
    halt();
    mode = 'arcade';
    document.body.classList.add('title');
    $('banner').hidden = true;
    closeCard();
    // nothing of the last card stays behind to answer to its buttons' names
    $('card').innerHTML = '';
    openNow(); // anything earned away from the campaign's cards opens here, marked New on the menu
    menu.open();
    music.play('title');
    music.hush(false);
  }
  /** The gallery card: every painting hung, by collection. */
  function hall(shown = 'all', back?: () => void): void {
    const hung = gallery();
    card(galleryHtml(art, hung, base, pastCampaigns(), shown, wonIn(), framed(), sealed()), !!back);
    $('home').onclick = back ?? title;
    $('record').onclick = () => {
      const url = URL.createObjectURL(new Blob([JSON.stringify(playRecord(VERSION), null, 2)], { type: 'application/json' }));
      const a = document.createElement('a');
      a.href = url;
      a.download = `paintlock-play-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(url), 10000);
    };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-room]')) b.onclick = () => {
      const at = scroller().scrollTop, id = b.dataset.room!;
      hall(id, back);
      scroller().scrollTop = at;
      $('card').querySelector<HTMLElement>(`[data-room="${id}"]`)?.focus({ preventScroll: true });
    };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-label]')) b.onclick = () => showLabel(b.dataset.label!, shown, scroller().scrollTop, back);
    $('home').focus({ preventScroll: true });
  }
  /** What scrolls on the card: the body of a page (v0.116), or the card itself. */
  const scroller = (): HTMLElement => $('card').querySelector<HTMLElement>(':scope > .page-body') ?? $('card');
  function showLabel(id: string, shown: string, at: number, home?: () => void): void {
    const hung = gallery(), a = art.find((x) => x.id === id);
    if (!a || !hung[id]) { hall(shown, home); return; }
    const back = () => { hall(shown, home); scroller().scrollTop = at; $('card').querySelector<HTMLElement>('[data-label="' + id + '"]')?.focus({ preventScroll: true }); };
    const draw = () => {
      card(labelHtml(a, hung[id]!, base, framed()[id], sealed()[id] ?? null), !!home);
      $('card').scrollTop = 0;
      $('back').onclick = back;
      $('back').focus({ preventScroll: true });
    };
    draw();
  }
  function looks(keepScroll = false): void {
    const w = wardrobe(), hung = gallery(), at = scroller().scrollTop, draft = w.mine;
    const walls = art.filter((a) => hung[a.id]).map((a) => ({ id: a.id, name: `${a.title}, ${a.artist}`, src: base + a.file }));
    const golds = art.filter((a) => hung[a.id] === 'gold').length;
    card(looksHtml(w.bosses, (document.body.dataset.worn ?? w.look) as Worn, draft, walls, golds));
    if (keepScroll) scroller().scrollTop = at;
    $('home').onclick = title;
    // The studio: every change is worn at once.
    const put = (m: Mine) => { keepMine(m); dress('mine'); sounds.special(); looks(true); };
    const owned = unlocked(w.bosses), frames = FRAME_ORDER.filter((id) => FRAMES[id].golds <= golds);
    const colours = async (from: string): Promise<string[]> => (isLook(from) ? [...LOOKS[from].palette] : paletteFrom(await loadImage(walls.find((x) => x.id === from)!.src)));
    const seed = () => 1 + Math.floor(Math.random() * 1e9);
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-brush]')) b.onclick = () => put({ ...draft, brush: b.dataset.brush as Mine['brush'] });
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-colors]')) b.onclick = async () => { const from = b.dataset.colors!; put({ ...draft, from, colors: await colours(from) }); };
    for (const b of $('card').querySelectorAll<HTMLElement>('[data-frame]')) b.onclick = () => put({ ...draft, frame: b.dataset.frame as Mine['frame'] });
    $('repaint').onclick = () => put({ ...draft, seed: seed() });
    $('surprise').onclick = async () => {
      const pick = <T,>(xs: readonly T[]): T => xs[Math.floor(Math.random() * xs.length)]!, from = pick([...owned, ...walls.map((x) => x.id)]);
      put({ brush: pick(owned), from, colors: await colours(from), frame: pick(frames), seed: seed() });
    };
  }
  $('card').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-wear]');
    if (!b) return;
    const id = b.dataset.wear as Worn;
    keepLook(id);
    dress(id);
    sounds.special();
    if ($('card').querySelector('.studio')) looks(true);
    else if (b.classList.contains('lookcard')) for (const x of $('card').querySelectorAll<HTMLElement>('.lookcard')) x.setAttribute('aria-pressed', String(x === b));
    else { b.textContent = tr`On!`; (b as HTMLButtonElement).disabled = true; }
  });

  function shop(o: ShopOptions): () => void {
    let first = true;
    /** Where a tool moved by the arrow keys goes, so the focus goes with it. */
    let follow = '';
    /** Where the focus belongs once the shop is drawn anew: the first of these that can take it. */
    const places = (): string[] => {
      const e = document.activeElement as HTMLElement | null, tool = follow;
      follow = '';
      if (!e || !$('card').contains(e)) return [];
      const rest = ['[data-buy]', '.tab[aria-pressed="true"]', '#go'];
      if (tool) return [tool, ...rest];
      if (e.id) return [`#${e.id}`, ...rest];
      const k = ['buy', 'shelf', 'sell', 'polish', 'take', 'counter', 'to-view', 'slot-id'].find((x) => e.hasAttribute(`data-${x}`));
      if (!k) return [];
      const v = e.getAttribute(`data-${k}`)!, i = +(v.split(',')[1] ?? 0);
      if (k === 'sell') return ['.told', ...(v.startsWith('curio') ? [`[data-tool="${i}"]`, `[data-tool="${i - 1}"]`] : []), ...rest]; // never on to another Sell
      return [`[data-${k}="${v}"]`, ...(k === 'polish' ? [`[data-slot-id="tool-${v}"]`] : []), ...rest];
    };
    const draw = () => {
      if (!first && !document.getElementById('slots')) return; // the shop was left
      const back = first ? [] : places();
      const html = shopHtml(run, { counter: o.counter(), title: o.title, rows: o.rows, next: o.next(), button: o.button, rerollCost: o.rerollCost(), gift: o.gift(), campaign: o.campaign });
      if (first) { card(html); $('card').onclick = pick; } else $('card').innerHTML = html;
      first = false;
      $('reroll').onclick = () => { if (o.ask) { o.ask('reroll', ''); return; } o.reroll(); sounds.pick(); o.changed?.(); draw(); };
      $('go').onclick = () => { if (!starting) o.leave(); };
      if (o.quit) $('quit').onclick = o.quit;
      sortable($('slots'), '[data-tool]', '.grab', (from, to, keys) => {
        if (keys) follow = `[data-tool="${to}"]`;
        if (o.ask) { o.ask('move', `${from},${to}`); return; }
        run.moveCurio(from, to);
        sounds.pick();
        o.changed?.();
        draw();
      });
      drawCards();
      o.drawn?.();
      arrangeNow();
      for (const q of back) {
        const e = document.querySelector<HTMLElement>(`#card ${q}:not([disabled])`);
        e?.focus({ preventScroll: true });
        if (e && document.activeElement === e) break;
      }
    };
    const pick = (e: MouseEvent) => {
      const t = e.target as HTMLElement, get = (k: string) => t.closest<HTMLElement>(`[data-${k}]`)?.dataset[k];
      const buy = get('buy'), shelf = get('shelf') as ShelfId | undefined, sell = get('sell'), polish = get('polish'), take = get('take'), counter = get('counter') as Service['id'] | undefined;
      if (o.ask) { // a shared shop: the one who keeps it decides
        const asked = ([['buy', buy], ['shelf', shelf], ['take', take], ['sell', sell], ['polish', polish], ['counter', counter]] as const).find(([, v]) => v !== undefined);
        if (asked) o.ask(asked[0], asked[1]!);
        return;
      }
      if (buy) { if (!run.buy(run.offers[+buy] as Offer)) return; sounds.cash(); }
      else if (shelf) { if (!o.open(shelf)) return; sounds.pick(); }
      else if (take) { if (!o.take?.(take)) return; sounds.special(); }
      else if (sell) { const [k, i] = sell.split(','); run.sell(k as 'curio' | 'booster', +i!); sounds.pick(); }
      else if (polish) { if (!run.polishUp(polish)) return; sounds.special(); }
      else if (counter) { if (!o.serve(counter)) return; sounds.cash(); }
      else return;
      o.changed?.();
      draw();
      if (polish) replay(document.querySelector(`[data-tool="${run.curios.indexOf(polish)}"] .tile`), 'pop');
    };
    draw();
    return draw;
  }
  /** Keys 1 to 4 on the pick card. */
  let pickKey: ((n: number) => void) | null = null;
  /** Between Arcade rounds: pick one of four, and the next round starts at once. */
  function arcadePick(r: Round): void {
    const picks = run.offerPicks();
    sounds.target();
    card(picksHtml(run, picks, { score: r.score, target: r.spec.target, total: runScore }));
    const go = (p?: Pick) => {
      if (starting || (p && !run.take(p))) return;
      pickKey = null;
      if (p) sounds.special();
      run.index++;
      startRound();
    };
    pickKey = (n) => { if (picks[n]) go(picks[n]); };
    $('card').onclick = (e) => { const b = (e.target as HTMLElement).closest<HTMLElement>('[data-pick]'); if (b) go(picks[+b.dataset.pick!]); };
    if (picks.length) document.querySelector<HTMLElement>('[data-pick="0"]')!.focus();
    else { $('go').onclick = () => go(); $('go').focus(); }
    drawCards();
  }

  function saveBest(): string {
    const best = stored(BEST, 0), reached = run.index + 1;
    if (reached > stored(FURTHEST, 0)) store(FURTHEST, reached);
    if (runScore <= best) return tr`Best run: ${num(best)}`;
    store(BEST, runScore);
    return tr`New best run!`;
  }
  function defeat(r: Round): void {
    const advice = adviceFor(r, run);
    card(`<h2>${tr`${num(r.spec.target - r.score)} short`}</h2><p>${tr`${esc($('round-name').textContent ?? '')}: ${num(r.score)} of ${num(r.spec.target)}. ${r.complete ? tr`The painting was finished short of the goal.` : tr`The clock ran out.`}`}</p>
      ${countedHtml(r.bestCount, 'best')}<p>${tr`Longest flow ${r.bestCombo} · Mistakes ${r.mistakes}`}</p><p>${tr`Run total ${num(runScore)}. ${saveBest()}`}</p>${advice ? tipHtml(advice) : ''}
      <div class="row"><button class="quiet" id="home">${tr`Menu`}</button><button class="big-btn" id="go">${tr`Go again <kbd>Enter</kbd>`}</button></div>`);
    $('go').onclick = newRun;
    $('home').onclick = title;
    $('go').focus();
  }

  // ---- settings and keys

  keptOpen(); // presets opened before v0.47 are noted before anything new is done
  /** Light graphics, on or off: the drawing resolution changes at once, piece sizes from the next board. */
  let slowSeen = false; // Auto saw slow frames this visit
  const drawLight = (on: boolean) => {
    quality.light = fx.light = on;
    const res = resolutionFor(on, devicePixelRatio);
    if (app.renderer.resolution !== res) { app.renderer.resize(app.screen.width, app.screen.height, res); fit(); }
  };
  startCursor();
  startLessonPager();
  startSettings((still) => { fx.reduced = still; document.body.classList.toggle('calm', still); }, () => { view.restyle(); dispatchEvent(new Event('resize')); }, (g) => { quality.mode = g; drawLight(g === 'light' || (g === 'auto' && slowSeen)); }, (c) => useHand(c === 'hand'));
  /** Auto: frames stayed slow, so Light is on for the rest of the visit. */
  const slowFrames = () => {
    if (quality.mode !== 'auto' || quality.light) return;
    slowSeen = true;
    drawLight(true);
    tip('light', tr`The game was running slowly here, so it now draws <b>Light</b> graphics. Settings can change it.`);
  };
  /** The column's settings: during a painting they open on the pause card, so the clock stops (16 Dec 2026); between paintings, beside the column. */
  const panel = $('settings-panel'), gear = $('settings');
  const showPanel = (open: boolean) => {
    panel.hidden = !open;
    gear.setAttribute('aria-expanded', String(open));
    if (!open) return;
    panel.innerHTML = `<h3>${tr`Settings`}</h3>${settingsHtml()}`;
    bindSettings(panel);
    panel.querySelector('input')?.focus();
  };
  gear.onclick = () => {
    if (playing && !paused && round && !round.over) { gear.blur(); pause(false, false, true); return; }
    showPanel(panel.hasAttribute('hidden'));
  };
  addEventListener('pointerdown', (e) => { if (!panel.hidden && !panel.contains(e.target as Node) && !gear.contains(e.target as Node)) showPanel(false); }, true);
  panel.onkeydown = (e) => { e.stopPropagation(); if (e.key === 'Escape') { showPanel(false); gear.focus(); } };
  /** The pause card's fold, named for what it holds: the collection's way, the rules in pictures, or both. */
  const foldName = (html: string): string => {
    const way = html.includes('class="way-line'), pictures = html.includes('class="lesson');
    return way && pictures ? tr`This painting’s way and rules` : way ? tr`This painting’s way` : tr`This painting’s rules, in pictures`;
  };
  /** `quiet`: the other player paused, so it is not sent back. */
  /** `rules`: opened from the name plate, to read the painting's rules in pictures. `prefs`: opened from the settings, which show at once. */
  function pause(quiet = false, rules = false, prefs = false): void {
    if (!playing || paused) return;
    paused = true;
    view.release();
    hideTip(); // a tip left over the pause card reads as part of it
    const s = mode === 'duo' ? duo.session : null;
    if (s && !quiet) s.send({ t: 'pause', on: true });
    const leave = mode === 'campaign' ? tr`Save and quit` : s ? (s.guest ? tr`Leave` : s.link ? tr`Save and leave` : tr`Save and quit`) : tr`Quit`;
    const drawPause = () => {
      card(`<h2>${tr`Paused`}</h2>${s && quiet ? `<p>${tr`${esc(s.names[1 - s.me]!)} paused the game`}</p>` : ''}${aimOf()}${countedHtml(round?.lastCount, 'last')}${rulesOf() ? `<details class="how lessons"${rules ? ' open' : ''}><summary>${foldName(rulesOf())}</summary>${rulesOf()}</details>` : ''}${s ? duo.pauseHtml() : ''}${trackLine() ? `<p class="small track-line">${esc(trackLine())}</p>` : ''}<div class="row"><button class="quiet" id="quit">${leave}</button>${mode === 'campaign' ? `<button class="quiet" id="end-campaign" title="${tr`Ends this campaign for good. What you hung stays in the gallery`}">${tr`End campaign`}</button><button class="quiet" id="friend-next" aria-pressed="${camp.friendNext}" title="${tr`A second player joins this campaign once this painting is done`}">${tr`A friend joins next`}</button>` : ''}<button class="quiet" id="pause-prefs">${tr`Settings`}</button><button class="quiet" data-guide>${tr`Guide`}</button><button class="big-btn" id="go">${tr`Resume`}</button></div>`, true); // opaque, so pausing gives no free look
      $('go').onclick = () => resume();
      $('pause-prefs').onclick = () => { sounds.pick(); drawPrefs(); };
      $('quit').onclick = mode === 'campaign' ? camp.quit : s ? () => duo.leave() : title;
      const end = document.getElementById('end-campaign');
      if (end) twice(end, () => camp.end());
      const friend = document.getElementById('friend-next');
      if (friend) friend.onclick = () => { camp.friendNext = !camp.friendNext; friend.setAttribute('aria-pressed', String(camp.friendNext)); sounds.pick(); };
      if (s) duo.bindPause($('card'));
      $('go').focus();
    };
    /** The settings, on the pause card: the close returns to it, Resume to the painting. */
    const drawPrefs = () => {
      card(pageHtml(tr`Settings`, { id: 'prefs-back', label: tr`Back to the pause card` }, settingsHtml(), { sub: `<p class="prefs-paused page-sub">${tr`Paused while you change these.`}</p>`, body: 'prefs-page', foot: `<div class="row page-foot"><button class="big-btn" id="go">${tr`Resume`}</button></div>` }), true);
      bindSettings($('card'));
      $('prefs-back').onclick = drawPause;
      $('go').onclick = () => resume();
      $('card').querySelector<HTMLElement>('input')?.focus({ preventScroll: true });
    };
    if (prefs) drawPrefs(); else drawPause();
  }
  function resume(quiet = false): void {
    if (!paused) return;
    paused = false;
    receipt.close(); // the other player may resume while it is read
    closeCard();
    if (mode === 'duo' && !quiet) duo.session?.send({ t: 'pause', on: false });
  }
  $('pause').onclick = () => { $('pause').blur(); pause(); };
  $('plate').onclick = () => { if (rulesOf()) pause(false, true); };
  // The guide stops the clock, and hides the table so that reading gives no free look.
  const guide = $<HTMLDialogElement>('guide');
  guide.innerHTML = guideHtml(art);
  bindGuide(guide);
  let guideStopped = false;
  function openGuide(): void {
    if (starting || guide.open) return;
    if (mode === 'duo') pause(); // two clocks: the game waits on the pause card for both
    guideStopped = playing && !paused;
    if (guideStopped) { paused = true; view.release(); }
    const here: Record<Mode, Page> = { arcade: 'arcade', campaign: 'campaign', custom: 'custom', practice: 'basics', duo: 'duo' };
    guide.classList.toggle('can-try', !playing && document.body.classList.contains('title') && $('overlay').hidden === true); // Try it: from the menu only
    turnTo(guide, document.querySelector('#card .form') ? 'custom' : document.body.classList.contains('title') && mode !== 'campaign' ? 'basics' : here[mode]);
    guide.showModal();
    music.hush(true);
  }
  guide.addEventListener('close', () => { music.hush(!$('overlay').hidden && !document.body.classList.contains('title')); if (guideStopped) paused = false; guideStopped = false; });
  guide.onclick = (e) => {
    const t = e.target as HTMLElement, page = t.closest<HTMLElement>('[data-page]')?.dataset.page;
    const tryIt = t.closest<HTMLElement>('[data-try]')?.dataset.try;
    if (page) turnTo(guide, page as Page);
    else if (tryIt !== undefined) { if (guide.classList.contains('can-try')) { guide.close(); practice('title', +tryIt); } }
    else if (t.closest('[data-close]')) guide.close();
  };
  guide.onkeydown = (e) => {
    const by = e.key === 'ArrowRight' ? 1 : e.key === 'ArrowLeft' ? -1 : 0, tabs = [...guide.querySelectorAll<HTMLElement>('[data-page]')];
    if (!by) return;
    const to = tabs[(tabs.findIndex((b) => b.getAttribute('aria-selected') === 'true') + by + tabs.length) % tabs.length]!;
    turnTo(guide, to.dataset.page as Page);
    to.focus();
  };
  // How a placement was counted, step by step: over the table (which it stops and hides, as the guide does), the pause card or a result.
  const receipt = $<HTMLDialogElement>('receipt');
  let receiptStopped = false;
  function openReceipt(which: 'last' | 'best'): void {
    const c: Counted | null | undefined = which === 'best' ? round?.bestCount : round?.lastCount;
    if (!c || starting || guide.open || receipt.open) return;
    if (mode === 'duo') pause();
    receiptStopped = playing && !paused;
    if (receiptStopped) { paused = true; view.release(); hideTip(); }
    receipt.innerHTML = receiptHtml(c, which);
    receipt.showModal();
    music.hush(true);
  }
  receipt.addEventListener('close', () => { music.hush(!$('overlay').hidden && !document.body.classList.contains('title')); if (receiptStopped) paused = false; receiptStopped = false; });
  receipt.onclick = (e) => { if (e.target === receipt || (e.target as HTMLElement).closest('[data-close]')) receipt.close(); };
  $('help').onclick = () => { $('help').blur(); openGuide(); };
  $('card').addEventListener('click', (e) => {
    const t = e.target as HTMLElement, counted = t.closest<HTMLElement>('[data-counted]');
    if (t.closest('[data-guide]')) openGuide(); else if (counted) openReceipt(counted.dataset.counted as 'last' | 'best');
  });
  document.addEventListener('visibilitychange', () => { if (document.hidden) { pause(); if (mode === 'campaign') camp.checkpoint(); } });
  addEventListener('pagehide', () => { if (mode === 'campaign') camp.checkpoint(); });
  addEventListener('keydown', (e) => {
    const s = mode === 'duo' ? duo.session : null;
    if (s) { // two players: the second hand's keys, Escape and the guide; the one-player keys rest
      if ((e.target as HTMLElement).closest?.('input, select, textarea') && e.key !== 'Escape') return;
      if (guide.open || receipt.open) return;
      if (s.keys && !paused && $('overlay').hidden && s.keys.key(e.code, true, e.repeat)) { e.preventDefault(); return; }
      if (e.repeat) return;
      if (e.key === 'Escape') { if (paused) resume(); else pause(); } else if (e.key === 'g' || e.key === 'G') openGuide();
      return;
    }
    if (e.repeat || ((e.target as HTMLElement).closest?.('input, select') && e.key !== 'Escape')) return;
    if (receipt.open) return;
    if (e.key === 'g' || e.key === 'G') { if (guide.open) guide.close(); else openGuide(); return; }
    if (guide.open) return; // Escape closes it by itself
    view.hurry();
    if (e.key === 'Escape' || e.key === 'p') { if (paused) resume(); else pause(); }
    else if (e.key >= '1' && e.key <= '9') { if (pickKey && !$('overlay').hidden) pickKey(+e.key - 1); else useBooster(+e.key - 1); }
    else if (e.key === 'e' || e.key === 'E') flipEyes(ownedEyes());
    else if (e.key === ' ' && !$('cash').hidden && $('overlay').hidden) { e.preventDefault(); cashIn(); }
  });

  addEventListener('keyup', (e) => { if (mode === 'duo') duo.session?.keys?.key(e.code, false); });
  startPad({
    view,
    live: () => !!round && playing && !paused && !view.blocked && !round.over && !guide.open && !receipt.open && $('overlay').hidden && !(mode === 'duo' && duo.session),
    pause: () => pause(), paused: () => paused, resume: () => resume(),
    supplies: () => (mode === 'duo' ? 0 : run.boosters.length), useSupply: (i) => { view.hurry(); useBooster(i); },
    flipEyes: () => flipEyes(ownedEyes()),
    sign: () => { if (!$('cash').hidden) cashIn(); },
  });

  app.ticker.add((t) => {
    const dt = t.deltaMS / 1000, elapsed = Math.min(0.25, t.elapsedMS / 1000);
    if (!paused) {
      // Keep gameplay clocks tied to wall time on slow screens; cap catch-up to avoid a jump after a stall.
      if (round && playing && !(mode === 'duo' && duo.session)) { const events = (clockless && (round.clock = 1), round.tick(elapsed)); if (events.length) { view.react(events); view.onEvents(events); } }
      view.pace.tick();
      // Auto graphics watches real frame spacing; Pixi caps deltaMS at 100 ms for simulation.
      if (round && playing && view.pace.frame(t.elapsedMS / 1000)) slowFrames();
      // Once play is stopped, card and reveal timers should follow real time on slow screens too.
      view.update(playing ? dt : elapsed);
      count.update(elapsed); // in real time: slow frames never draw it out
    }
    if (mode === 'duo') duo.session?.frame(paused ? 0 : dt, !paused && !!round && playing);
    hud(dt);
  });

  // the menu covers the play table completely: the table stops drawing behind it, and starts again on leaving.
  // Only the drawing stops: the clocks and a friend's connection (a join card can sit over the menu) keep running.
  let drawing = true;
  new MutationObserver(() => {
    const covered = document.body.classList.contains('in-menu');
    if (covered === !drawing) return;
    drawing = !covered;
    if (covered) app.ticker.remove(app.render, app); else app.ticker.add(app.render, app, UPDATE_PRIORITY.LOW);
  }).observe(document.body, { attributes: true, attributeFilter: ['class'] });
  title();
  Object.assign(window, { __game: { view, camp, own, duo, quality, music, get round() { return round; }, get run() { return run; },
    /** Textures held by the renderer: flat from board to board when nothing is left behind. */
    get textures() { return (app.renderer.texture as { managedTextures?: readonly unknown[] }).managedTextures?.filter(Boolean).length ?? -1; }, get resolution() { return app.renderer.resolution; } } });
  const auto = ask.text('auto');
  // A link still goes where it says, closed or not: it is someone's invitation (v0.107). What it opens counts as tried.
  if (ask.daily) tried('daily'); else if (auto === 'custom' || ask.custom) tried('custom'); else if (ask.has('auto') && !['campaign', 'duo'].includes(auto ?? '') && !ask.has('join')) tried('arcade');
  if (ask.daily) {
    const asked = ask.text('day'), day = asked && dayNumber(asked) !== null ? asked : undefined;
    if (auto === 'daily') own.playDaily(day); else own.dailyForm(day);
  } else if (auto === 'custom') own.play(fromQuery(ask.params));
  else if (ask.custom) own.form(fromQuery(ask.params));
  else if (auto === 'campaign') { unlockAudio(); camp.fresh(randomSeed()); }
  else if (auto === 'duo') { unlockAudio(); duo.oneComputer(); }
  else if (ask.has('join')) duo.joinCard(undefined, ask.text('join') ?? '');
  else if (ask.has('auto')) newRun();
}

void main().catch((e: unknown) => { // the loading screen says so, rather than turning forever
  const t = document.getElementById('loading-text');
  if (t) t.textContent = tr`The game could not start in this browser. Try reloading the page.`;
  document.querySelector('#card.loading .loader')?.remove();
  throw e;
});
