// What the cards say. Pure text: main.ts, campaign-ui.ts and custom-ui.ts wire the buttons.
import { lang, list, num, plural, tr } from './i18n';
import { ACT_ENDS, END_PAY, STANDARD, START_BOOSTERS, type Art, type Campaign, type Canvas, type CanvasKind, type Outcome, type Reward } from './core/campaign';
import { COLLECTIONS, collection, EXHIBITION, EXHIBITION_OPENS, exhibitionOpen, paintingsIn, themedWon, type Collection } from './core/collections';
import { ALL_BOSSES, BOARDS, boardName, SPLITS, type Custom } from './core/custom';
import { CUT_NAMES, CUTS, type CutStyle } from './core/cut';
import type { DailyLog } from './core/daily';
import { difficultyOf, HELP_SPARES, rulesSaid, STEP_ADDS, stepName, TOP_STEP, type Rules } from './core/difficulty';
import { BOOSTERS, booster, CURIO_SHELVES, curio, shelvesOf, fill, polishCost, practiceText, shelfOf, SHELVES, worth, type Boss, type Booster, type Curio, type ShelfId } from './core/items';
import { SHAPE_NAMES, type Layout } from './core/layout';
import { SUBJECTS, type Subject } from './core/marks';
import { budget, COINS_PER_POINT, cost, levelOf, polishPoints, MOST_COINS, MOST_POINTS, POINTS, sources, type Pack, type Progress } from './core/paintbox';
import type { Counted, Round } from './core/round';
import { arcadePlan, BOOSTER_SLOTS, CURIO_SLOTS, SHELF_SIZE, type Offer, type Pick, type Run } from './core/run';
import { viewsHtml } from './card-views';
import { say } from './device';
import { CROSS, pips, shelfIcon, tile } from './icons';
import { countedHtml } from './receipt';
import { PATCHES, VERSION } from './patches';
import { notesOf, shopSchools as schools, type Frame } from './store';
import { counted, deedSoFar, missing, NO_FEATS, STARTS, type Feats, type Start, type StartId } from './core/starts';
import { choosableOf, type Opening, type Toward } from './core/opens';
import type { OpenChoice } from './store';
import { SEAL_LETTERS, sealOf, traitOf, type Trait } from './core/traits';
import { WAY_ICONS } from './icons';
import { PAST_KEPT, type Past } from './core/progress';
import { FRAME_ORDER, FRAMES, STEP_FRAMES, LOOK_ORDER, LOOKS, miniOf, swatches, unlocked, type LookId, type Mine, type Worn } from './view/looks';

export const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);
export { list, num, plural };
/** Where there are levels, clocks run per level. */
/** A line that says "level", said of a round in Arcade. */
export const levelWords = (t: string, levels: boolean): string => (lang !== 'en' ? t.replace(/\[([^|\]]*)\|([^\]]*)\]/g, levels ? '$1' : '$2') : levels ? t : t.replace(/\blevel\b/g, 'round'));
export function textOf(x: Curio | Booster, levels: boolean, level = 1): string { return tint(plainText(x, levels, level)); }
const N = '\\d+(?:[.,]\\d+)?', PAINT = new RegExp(`\\+${N}(?=(?: more)? (?:paint|de tinta))`, 'g'), TIMES = new RegExp(`[+×]${N}(?= (?:multiplier|no multiplicador))`, 'g'), TIMES_AFTER = new RegExp(`(multiplicador )(×${N})`, 'g');
/** The amounts in a tool's words, in the colour of the number they go to: blue for paint, rose for the multiplier, solid where they multiply. */
export const tint = (html: string): string => {
  const times = (s: string): string => `<em class="amt times${s.startsWith('×') ? ' x' : ''}">${s}</em>`;
  return html.replace(PAINT, (s) => `<em class="amt paint">${s}</em>`).replace(TIMES, times).replace(TIMES_AFTER, (_, word: string, s: string) => word + times(s));
};
/** The words alone, for a title. */
function plainText(x: Curio | Booster, levels: boolean, level = 1): string {
  const t = fill(x.text, x, level);
  if (lang !== 'en') return esc(t.replace(/\[([^|\]]*)\|([^\]]*)\]/g, levels ? '$1' : '$2')); // a translation gives both words: [nível|rodada]
  return esc(levels ? t.replace(/round or level/g, 'level').replace(/\b([Ee]ach|this|a|the) round/g, '$1 level').replace('Rounds last', 'Levels last') : t.replace(/round or level/g, 'round').replace('level or painting', 'painting').replace('on each level', 'each round').replace('on this level', 'this round'));
}
const item = (id: string): Curio | Booster => curio(id) ?? booster(id);
/** A card's small drawing and its name, for use within a line. */
const named = (id: string, after = ''): string => `<span class="named">${tile(id, 1, false)}${esc(item(id).name)}${after}</span>`;
const note = (id: string, text: string): string => `<span class="named">${tile(id, 1, false)}${text}</span>`;

/** A page to look through (v0.116): its title and the close button stay at the top, and only the body scrolls, fading at its
 *  foot where there is more. The same on every page opened from the menu, so leaving one is always in the same place. */
export interface PageParts { kicker?: string; /** A small choice beside the title. */ head?: string; sub?: string; foot?: string; body?: string }
export const pageHtml = (title: string, close: { id: string; label: string }, body: string, o: PageParts = {}): string =>
  `<div class="page-head"><div class="page-title">${o.kicker ? `<p class="kicker">${o.kicker}</p>` : ''}<h2>${title}</h2></div>${o.head ?? ''}<button class="shut" id="${close.id}" aria-label="${close.label}" title="${close.label}">${CROSS}</button></div>${o.sub ?? ''}<div class="page-body${o.body ? ` ${o.body}` : ''}" tabindex="0" aria-label="${title}">${body}</div>${o.foot ?? ''}`;
const TO_PROGRESS = { id: 'home', label: tr`Back to Your progress` };

/** What a collection gathers its paintings by. */
const KINDS: Record<string, string> = { Artist: tr`Artist`, Colour: tr`Colour`, Style: tr`Style`, Subject: tr`Subject` };
/** What a painting shows, said on a covered canvas. */
const SHOWN: Record<string, string> = { Landscape: tr`Landscape`, Flowers: tr`Flowers`, Portrait: tr`Portrait`, Sea: tr`Sea`, People: tr`People`, 'Still life': tr`Still life`, City: tr`City` };
const subjectName = (a: Art): string => SHOWN[a.subject] ?? a.subject;

const SUBJECT_NAMES: Record<Subject, string> = { face: tr`faces`, tree: tr`trees or plants` };

export const lower = (s: string): string => s.charAt(0).toLowerCase() + s.slice(1);
/** A painting's prize, and what it is. */
export function prizeText(r: Reward): string {
  switch (r.kind) {
    case 'coins': return tr`${note('coin', `$${r.coins}`)} more to spend in the shop`;
    case 'booster': return tr`${named(r.id, ',')} a supply: ${lower(textOf(booster(r.id), true))}`;
    case 'reroll': return tr`${note('ticket', tr`New shelves`)} once for free in the shop`;
    case 'curios': return tr`${r.ids.map((id) => named(id)).join(tr` or `)}: one tool to take, free in the shop`;
  }
}
/** Where a prize went, once won. */
function prizeWon(o: Outcome): string {
  const r = o.reward;
  if (!r) return '';
  const where = r.kind === 'coins' ? tr`${note('coin', `$${r.coins}`)}, added to your coins`
    : r.kind === 'booster' ? `${named(r.id)}${o.noRoom ? tr`, but your supplies are full, so it is lost` : tr`, added to your supplies`}`
    : r.kind === 'reroll' ? tr`${note('ticket', tr`New shelves`)} once for free in the shop` : tr`${r.ids.map((id) => named(id)).join(tr` or `)}: take one in the shop`;
  return `<p class="prize">${tr`Prize: ${where}`}</p>`;
}

/** A canvas under a cloth: its outline, and where one corner of the cloth has slipped, a glimpse of the painting (v0.124). */
function covered(l: Layout, src: string, i: number): string {
  const { cols, rows } = l, cells = l.cells.map((p) => `M${p % cols} ${Math.floor(p / cols)}h1v1h-1z`).join(''), least = Math.min(cols, rows) * 0.52;
  // the corner with the most canvas under it: a shaped canvas may have none there
  const under = ([right, low]: readonly [boolean, boolean]) => l.cells.filter((p) => { const x = (p % cols) + 0.5, y = Math.floor(p / cols) + 0.5; return (right ? cols - x : x) + (low ? rows - y : y) < least; }).length;
  const spots = ([[true, true], [false, true], [true, false], [false, false]] as const).map((s) => [s, under(s)] as const).sort((a, b) => b[1] - a[1]), [[right, low], n] = spots[0]!;
  // a canvas in parts slips on its last part only
  let run = 0;
  while (run < cols && l.has((low ? rows - 1 : 0) * cols + (right ? cols - 1 - run : run))) run++;
  const k = run ? Math.min(least, run) : least;
  const X = right ? cols : 0, Y = low ? rows : 0, dx = right ? -k : k, dy = low ? -k : k, id = `slip-${i}`;
  const slip = n < 3 ? '' : `<g clip-path="url(#${id}-shape)"><image href="${src}" width="${cols}" height="${rows}" preserveAspectRatio="xMidYMid slice" clip-path="url(#${id})"/><path class="flap" d="M${X + dx} ${Y}L${X + dx * 0.86} ${Y + dy * 0.86}L${X} ${Y + dy}Z"/></g>`;
  return `<svg class="covered" viewBox="-.35 -.35 ${cols + 0.7} ${rows + 0.7}" aria-hidden="true"><defs><clipPath id="${id}-shape"><path d="${cells}"/></clipPath><clipPath id="${id}"><path d="M${X} ${Y}L${X + dx} ${Y}L${X} ${Y + dy}Z"/></clipPath></defs><path class="edge" d="${cells}"/><path class="cloth" d="${cells}"/><path class="fold" d="${cells}" fill="url(#cloth-fold)"/>${slip}</svg>`;
}

// ---- campaign

/** The ten paintings: how the past ones went, where the player is, and where the bosses wait. With no campaign, all of them ahead. */
export function routeHtml(c: Campaign | null): string {
  const now = !c || c.phase === 'done' ? -1 : c.phase === 'shop' ? c.nextIndex : c.index, at = c?.index ?? -1;
  return `<ol class="route" aria-label="${tr`The campaign's paintings`}">${STANDARD.map((p, i) => {
    const h = i === now || i > at ? undefined : c?.gallery[i];
    const state = i === now ? 'now' : h ? (h.met === false ? 'missed' : h.gold ? 'gold' : 'met') : i < at ? 'met' : 'ahead';
    const say = { now: tr`you are here`, missed: tr`goal missed`, gold: tr`gold frame`, met: tr`goal reached`, ahead: tr`ahead` }[state];
    const mark = { now: String(i + 1), missed: '✗', gold: '★', met: '✓', ahead: p.boss ? '♛' : String(i + 1) }[state];
    return `<li class="${state}${p.boss ? ' boss' : ''}" title="${tr`Painting ${i + 1}${p.boss ? tr`, boss` : ''}: ${say}`}">${p.boss && state === 'now' ? '♛' : mark}</li>`;
  }).join('')}</ol>`;
}


/** A short account of a set of rules. */
export function rulesText(r: Rules): string {
  const parts = [plural(r.tools, 'tool'), r.supplies ? plural(r.supplies, 'supply', 'supplies') : tr`no supplies`];
  const kind = [r.coins !== 100 ? tr`Pay ${r.coins}%.` : '', r.helper ? tr`A piece is painted in every ${r.helper}s, never the last ${HELP_SPARES} of a level.` : '', r.gift ? tr`A loose piece is given a bonus mark every ${r.gift}s, once the last one is used.` : ''].filter(Boolean).join(' ');
  return tr`${parts.join(', ')}; tools up to level ${r.level}. Goals ${r.goal}%, clocks ${r.clock}%.${kind ? ` ${kind}` : ''} ${alikeText(r.alike)}${r.encore ? tr` Each boss comes with its encore: one more rule, or one made stronger.` : ''}${r.price ? tr` Shop prices $${r.price} higher.` : ''}${r.early ? tr` Painting 2 brings the second boss’s rule early, gently.` : ''}${r.whole ? tr` The last painting is one level, the whole canvas.` : ''}`;
}
/** What the help with look-alikes does, in a sentence or two. */
export function alikeText(help: number): string {
  return help ? tr`A piece dropped on the place of a look-alike goes back at no cost.${help > 1 ? tr` While you hold one, the places of its look-alikes are outlined.` : ''}` : tr`No help with look-alikes: a wrong place is a mistake.`;
}
/** On the pause card: the seal this campaign was begun with, and the way it lends (v0.112). */
export const sealLineHtml = (id: string): string => `<p class="way-line seal-line">${tr`${sealMark(id, true)} <b>The seal of ${esc(collection(id).name)} · ${esc(sealOf(id)!.name)}.</b> ${esc(sealOf(id)!.text)}.`}</p>`;
/** A collection's seal (v0.112): a vermilion seal with its letters, as printers and collectors marked their sheets. */
export const sealMark = (id: string, small = false): string => `<svg class="seal-mark${small ? ' small' : ''}" viewBox="0 0 40 40" aria-hidden="true"><rect x="3" y="3" width="34" height="34" rx="5" fill="#c8372d"/><rect x="7" y="7" width="26" height="26" rx="3" fill="none" stroke="#fbe9dc" stroke-width="2"/><text x="20" y="${(SEAL_LETTERS[id] ?? '').length > 1 ? 26 : 27.5}" font-size="${(SEAL_LETTERS[id] ?? '').length > 1 ? 15 : 20}" font-weight="700" fill="#fbe9dc" text-anchor="middle" font-family="Georgia, serif">${esc(SEAL_LETTERS[id] ?? '')}</text></svg>`;
/** On the pause card: the way this painting plays, from the collection it belongs to (v0.108). */
export const wayHtml = (t: Trait, from: string): string => `<p class="way-line">${tr`<b>The way of ${esc(from)} · ${esc(t.name)}.</b> ${esc(t.text)}.`}</p>`;
/** Ways to play that opened just now (v0.107), each with what it is and where it is. */
export const openedHtml = (list: readonly Opening[]): string => list.map((o) => `<div class="unlock big opened"><span class="way-mark" aria-hidden="true">${WAY_ICONS[o.id]}</span><div><b>${tr`Opens: ${esc(o.name)}`}</b><span>${tr`${esc(o.what)}. It is on the menu now.`}</span></div></div>`).join('');
/** A new kind of canvas, drawn small: a Study smaller, a Master copy with its painting, an Underpainting with pieces in. */
const canvasMark = (k: CanvasKind): string => {
  const frame = (x: number, y: number, w: number, h: number) => `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="2" fill="#f4ecd8" stroke="#c9962b" stroke-width="3"/>`;
  const body = k === 'study' ? frame(10, 10, 20, 20)
    : k === 'copy' ? frame(4, 6, 32, 28) + '<rect x="6" y="8" width="28" height="13" fill="#8db9dc"/><rect x="6" y="21" width="28" height="11" fill="#d8b27a"/><circle cx="27" cy="13" r="3" fill="#f6e27a"/>'
      : frame(4, 6, 32, 28) + '<rect x="6" y="8" width="9" height="8" fill="#d8b27a"/><rect x="24" y="16" width="9" height="8" fill="#d8b27a"/><rect x="12" y="24" width="9" height="8" fill="#d8b27a"/>';
  return `<svg viewBox="0 0 40 40" aria-hidden="true">${body}</svg>`;
};
/** After a campaign, won or lost: choose what opens next (v0.109). Tiles like the setup's collections; a chosen one says it is open. */
export function chooseHtml(o: OpenChoice, art: readonly Art[], base: string, hung: Record<string, Frame>, title: 'h2' | 'h3' = 'h3'): string {
  const tile = (id: string) => {
    const c = choosableOf(id)!, chosen = o.chosen.includes(id), shut = !chosen && o.left === 0;
    let pic: string, more: string;
    if (c.kind === 'collection') {
      const list = paintingsIn(c.key, art).map((i) => art[i]!), face = list.find((a) => hung[a.id]) ?? list[0];
      pic = face ? `<img src="${base}${face.file}" alt="" loading="lazy">` : '';
      more = `${plural(list.length, 'painting')}${traitOf(c.key) ? tr`, played its own way: ${traitOf(c.key)!.name}` : ''}`;
    } else if (c.kind === 'canvas') {
      pic = `<span class="school-mark canvas-mark">${canvasMark(c.key as CanvasKind)}</span>`;
      more = tr`Now and then, from painting 2, for one player`;
    } else {
      pic = `<span class="school-mark">${shelfIcon(c.key as ShelfId)}</span>`;
      // the tools it adds: not pairings, not already sold on a shelf that is open
      const open = schools(), fresh = SHELVES[c.key as ShelfId].ids.filter((x) => !curio(x)?.pair && !(open && shelvesOf(x).some((k) => k !== c.key && open.includes(k)))); // the school itself may be open already: just chosen
      more = tr`${plural(fresh.length, 'new tool')} for the campaign’s shop`;
    }
    return `<button class="stock theme open-pick${chosen ? ' chosen' : ''}" data-open-pick="${id}" aria-pressed="${chosen}"${shut ? ' disabled' : ''}>${pic}<span><b>${esc(c.name)}</b><small>${esc(c.text)}</small><small class="way">${esc(more)}</small>${chosen ? `<small class="count">${tr`Open now`}</small>` : ''}</span></button>`;
  };
  const many = o.ids.length - o.chosen.length > 1;
  const head = !o.left ? tr`Opened` : o.left > 1 && many ? `${tr`Choose what opens next`} <small>${tr`${o.left === 2 ? tr`two` : o.left} of these`}</small>` : `${tr`Choose what opens next`} <small>${o.chosen.length ? tr`one more` : many ? tr`one of these` : tr`this one`}</small>`;
  // a card of its own (from Your progress) titles it with its h2; on a campaign's last card it is a part, under an h3
  return `<section class="choose-open" data-title="${title}" aria-label="${tr`Choose what opens next`}"><${title}>${head}</${title}><div class="stocks">${o.ids.map(tile).join('')}</div></section>`;
}
/** A row of Your progress (v0.109): a choice still waiting, or what is left to open by choice. Empty once all is open. */
export function chooseRowHtml(waiting: boolean, collections: number, schools: number, canvases = 0): string {
  if (!waiting && !collections && !schools && !canvases) return '';
  const left = list([collections ? plural(collections, 'collection') : '', schools ? plural(schools, 'school') : '', canvases ? plural(canvases, 'kind of canvas', 'kinds of canvas') : ''].filter(Boolean));
  if (waiting) return `<li class="choose-row waiting"><button class="quiet" id="choose-open">${tr`Choose what opens next`}</button></li>`;
  return `<li class="choose-row"><b>${tr`Choose what opens next`}</b> <span>${tr`After each campaign, won or lost: ${left} still closed`}</span></li>`;
}
/** The ways still closed, nearest first, each with every way it opens and how far each is. */
export function nextOpenHtml(list: readonly Toward[]): string {
  if (!list.length) return '';
  const route = (r: Toward['routes'][number]) => `${esc(r.text)}${r.need > 1 ? ` <small>${tr`(${r.done} of ${r.need})`}</small>` : ''}`;
  // a row of the progress list, like the ladder's: a short screen keeps the nearest only
  return `<li class="next-open"><b>${tr`Next to open`}</b> <span>${list.map((t) => `<span class="next-one"><b>${esc(t.opening.name)}:</b> ${t.routes.map((r) => route(r).replace(/^./, (c) => c.toLowerCase())).join(tr`, or `)}</span>`).join('')}</span></li>`;
}
export const opensHtml = (opened: readonly Start[]): string => opened.map((s) => `<div class="unlock big">${tile(s.tools[0]!, s.polish?.[s.tools[0]!] ?? 1)}<div><b>${tr`A preset opens: ${esc(s.name)}`}</b><span>${esc(startText(s))}</span></div></div>`).join('');
const startText = (s: Start): string => [list(s.tools.map((id) => curio(id).name)), s.rule].filter(Boolean).join('. ');

/** The menu's next step on each track. */
export function nextStepsHtml(near: { start: Start; need: readonly string[]; tools?: boolean; viaDeed?: boolean; deed?: { text: string; done: number; need: number } | null } | null, points: number, hung: [number, number], wonIds: readonly string[], top = 0, climbed = false, more = '', first = ''): string {
  const won = themedWon(wonIds).length, show = wonIds.includes(EXHIBITION.id) ? tr` · The Exhibition won` : exhibitionOpen(wonIds) ? tr` · The Exhibition is open` : won ? tr` · ${won} of ${EXHIBITION_OPENS} collections won for the Exhibition` : '';
  // the nearer of its two ways, short enough for a phone: its deed (v0.110), or its tools if the shop can sell them (v0.109); the setup names both
  const deed = near?.deed ? `${esc(lower(near.deed.text))}${near.deed.need > 1 ? tr` (${near.deed.done} of ${near.deed.need})` : ''}` : '';
  const how = !near ? '' : (near.viaDeed || near.tools === false) && deed ? deed : tr`keep ${esc(list(near.need.map((id) => curio(id).name)))}`;
  const box = near ? `${esc(near.start.name)}: ${how}` : tr`Every preset is open`;
  return `<ul class="next-steps" aria-label="${tr`Your progress`}">${first}<li><button class="link" id="book" aria-label="${tr`Paintbox: see every tool`}">${tr`Paintbox`}</button> ${tr`${box} · ${points} of ${MOST_POINTS} points`}</li><li><button class="link" id="to-hall" aria-label="${tr`Gallery: see every painting hung`}">${tr`Gallery`}</button> ${tr`${hung[0]} of ${hung[1]} hung`}</li><li><button class="link" id="to-board" aria-label="${tr`Collections: see each collection`}">${tr`Collections`}</button> ${won ? tr`${won} won` : tr`none won yet`}${show}</li><li>${tr`<b>Ladder</b> ${climbed ? tr`every step won, up to Step ${TOP_STEP}` : tr`Step ${top} of ${TOP_STEP} open${top < TOP_STEP ? tr`: win there to open Step ${top + 1}` : ''}`}`}</li>${more}</ul>`;
}

const dl = (rows: readonly (readonly [string, string])[]): string => `<dl class="plain">${rows.map(([a, b]) => `<dt>${a}</dt><dd>${b}</dd>`).join('')}</dl>`;

/** What a campaign's end opened on the tracks: a step of the ladder, a collection won (told with what else is new, v0.118). */
const trackNews = (t: Tracks): string => {
  const s = t.step;
  const opened = s?.opened === 'top' ? `<div class="unlock big"><span class="mini step-mark">${TOP_STEP}</span><div><b>${tr`The ladder is climbed`}</b><span>${tr`Every step won, up to Step ${TOP_STEP}`}</span></div></div>` : s && s.opened !== null ? `<div class="unlock big"><span class="mini step-mark">${s.opened}</span><div><b>${tr`Step ${s.opened} opens`}</b><span>${esc(STEP_ADDS[s.opened - 1]!)}</span></div></div>` : '';
  return `${opened}${t.won ? `<div class="unlock big"><img class="mini" src="${t.won.img}" alt=""><div><b>${tr`Collection won: ${esc(t.won.name)}`}</b><span>${tr`The first campaign you have won with its paintings.`}${t.won.seal && sealOf(t.won.seal) ? tr` ${sealMark(t.won.seal, true)} Its seal is yours: on the Seal step of a new campaign it lends ${esc(sealOf(t.won.seal)!.name)} to a campaign in another collection, lighter.` : ''}</span></div></div>` : ''}`;
};
/** What a campaign gave, on each track. */
export interface Tracks { points: string; hung: number; /** Null when it is not known what hung before. */ fresh: number | null; freshGold: number; all: [number, number]; theme: { name: string; n: number; of: number } | null; won: { name: string; img: string; /** The collection, whose seal it gives (v0.112). */ seal?: string } | null; /** On the ladder: the step played, and the one it opened ('top' for the top step won). */ step?: { at: number; won: boolean; opened: number | 'top' | null; top: number; /** Paintings raised to a better frame this campaign. */ raised?: number } }
export function tracksHtml(t: Tracks, more: readonly (readonly [string, string])[] = []): string {
  const here = t.hung ? tr`${plural(t.hung, 'painting')} hung this campaign${t.fresh === null ? '' : t.fresh ? tr`, ${t.fresh} new to your gallery` : tr`, none new to your gallery`}${t.freshGold ? tr`, ${t.freshGold} newly in gold` : ''}. ` : tr`No painting hung this campaign. `;
  const where = tr`Your gallery: ${t.all[0]} of ${t.all[1]}${t.theme ? `; ${esc(t.theme.name)}: ${t.theme.n} of ${t.theme.of}` : ''}.`;
  const s = t.step, climbLine = s ? (s.won ? tr`Won at ${stepName(s.at)}.${s.opened === 'top' ? tr` The top step: the ladder is climbed.` : s.opened !== null ? tr` Step ${s.opened} is open.` : ''}` : tr`Played at ${stepName(s.at)}.${s.at === s.top && s.top < TOP_STEP ? tr` Win here to open Step ${s.top + 1}.` : ''}`) + (s.raised && s.at >= 1 ? tr` ${plural(s.raised, 'painting')} now in the ${STEP_FRAMES[s.at - 1]!.name} frame.` : '') : '';
  if (climbLine) more = [[tr`Ladder`, climbLine], ...more];
  return `<section class="tracks" aria-label="${tr`What this campaign gave`}">${dl([[tr`Paintbox`, t.points], [tr`Gallery`, here + where], ...more])}</section>`;
}
/** Every tool there is, each once, under the first school it belongs to. */
export const BOOK: readonly string[] = CURIO_SHELVES.flatMap((s) => SHELVES[s].ids.filter((id) => shelfOf(id) === s));
/** A tool in the book: kept, with what it does, or a blank in its school's colour. */
const page = (id: string, owned: readonly string[]): string => owned.includes(id)
  ? `<li class="kept">${tile(id)}<span><b>${esc(curio(id).name)}</b><small>${textOf(curio(id), true)}</small></span></li>`
  : `<li class="blank"><span class="tile kind-${shelfOf(id)} blank" aria-hidden="true"></span><span><b>${esc(curio(id).name)}</b><small>${tr`Not kept yet`}</small></span></li>`;
/** The tools of the book, school by school. */
export const bookToolsHtml = (owned: readonly string[]): string => CURIO_SHELVES.map((s) => {
  const ids = BOOK.filter((id) => shelfOf(id) === s), n = ids.filter((id) => owned.includes(id)).length;
  return `<h4>${esc(SHELVES[s].name)} <small>${tr`${esc(SHELVES[s].text)} · ${n} of ${ids.length}`}</small></h4><ul class="book">${ids.map((id) => page(id, owned)).join('')}</ul>`;
}).join('');
/** The paintbox as a book: every tool, kept or not, and each preset with what it still needs. */
export function bookHtml(owned: readonly string[], open: readonly StartId[], points: number, feats: Feats = NO_FEATS): string {
  const kept = BOOK.filter((id) => owned.includes(id)).length;
  const preset = (s: Start) => {
    const on = open.includes(s.id), need = missing(s, owned);
    const tiles = s.tools.map((id) => owned.includes(id) || on ? tile(id, s.polish?.[id] ?? 1) : `<span class="tile kind-${shelfOf(id)} blank" aria-hidden="true"></span>`).join('');
    const what = on ? [s.always ? tr`Open from the start` : tr`Open`, startText(s)].join('. ') : tr`Keep ${list(need.map((id) => curio(id).name))} to open it${s.deed ? `${tr`; or `}${lower(s.deed.text)}${counted(s) ? tr` (${deedSoFar(s, feats)} of ${s.deed.need})` : ''}` : ''}`;
    return `<li class="${on ? 'kept' : 'blank'}"><span class="pair">${tiles}</span><span><b>${esc(s.name)}</b><small>${esc(what)}</small></span></li>`;
  };
  return pageHtml(tr`Your paintbox`, TO_PROGRESS, `<p class="book-how">${tr`Finish a campaign, won or lost, to keep a tool, one more for each boss beaten. A preset opens once all its tools are kept, or once you do the deed it names.`}</p>
    <h3>${tr`Presets`}</h3><ul class="book presets">${STARTS.map(preset).join('')}</ul>
    <h3>${tr`Tools`} <small>${tr`each under its first school`}</small></h3>${bookToolsHtml(owned)}`, { kicker: tr`Your progress`, sub: `<p class="book-count page-sub">${tr`<b>Kept ${kept} of ${BOOK.length}</b> tools · ${points} of ${MOST_POINTS} points · ${open.length} of ${STARTS.length} presets open`}</p>` });
}

/** What goes along on a campaign, bought with points. */
export function packHtml(p: Pack, owned: readonly string[], progress: Progress, top: number, room = 1): string {
  const all = budget(progress), left = all - cost(p);
  const swap = p.boosters.length >= room ? booster(p.boosters[0]!).price : 0; // when full, the first packed makes way
  const card = (id: string, on: boolean, attr: string) => {
    const x = item(id), l = on && owned.includes(id) ? levelOf(p, id) : 1, shown = on && START_BOOSTERS.includes(id) ? 2 : l; // packed, a supply you start with goes a level higher
    return `<button class="stock kind-${shelfOf(id)}" ${attr} aria-pressed="${on}" ${!on && x.price > left + (owned.includes(id) ? 0 : swap) ? 'disabled' : ''}>${tile(id, shown)}<span><b>${esc(x.name)}</b><small>${textOf(x, true, shown)}</small></span><i class="points">${x.price + polishPoints(l, id)}</i></button>`;
  };
  const polish = (id: string) => {
    const x = curio(id), l = levelOf(p, id), up = polishCost(l, x) ?? undefined;
    return `<div class="stock step">${tile(id, l)}<span><b>${esc(x.name)} ${pips(l)}</b><small>${textOf(x, true, l)}${up !== undefined && l < top ? `<br>${tr`Level ${l + 1}: ${up} points more`}` : ''}</small></span><button data-polish="${id},-1" ${l > 1 ? '' : 'disabled'} aria-label="${tr`Less polish`}">−</button><button data-polish="${id},1" ${l < top && up !== undefined && up <= left ? '' : 'disabled'} aria-label="${tr`Polish${up !== undefined && l < top ? tr` for ${up} points` : ''}`}">+</button></div>`;
  };
  const from = sources(progress).filter((s) => s.count || s.points), next = sources(progress).filter((s) => s.next !== null && all < MOST_POINTS);
  const step = (id: string, icon: string, name: string, text: string, less: boolean, more: boolean) =>
    `<div class="stock step">${tile(icon)}<span><b>${name}</b><small>${text}</small></span><button data-step="${id},-1" ${less ? '' : 'disabled'} aria-label="${tr`Less`}">−</button><button data-step="${id},1" ${more ? '' : 'disabled'} aria-label="${tr`More`}">+</button></div>`;
  return `<h2>${tr`Pack your paintbox`}</h2>
    <p class="budget"><span>${tr`<b>${left}</b> of ${all} points left`}</span> <span class="dots" aria-hidden="true">${Array.from({ length: all }, (_, i) => `<i class="${i < left ? 'on' : ''}"></i>`).join('')}</span></p>
    <h3>${tr`Tools`} <small>${tr`yours for good`}</small></h3>
    ${owned.length ? `<div class="stocks">${owned.map((id) => card(id, p.curios.includes(id), `data-pack="${id}"`)).join('')}</div>` : `<p>${tr`Empty so far. Finish a campaign, won or lost, to keep tools here.`}</p>`}
    <details class="book-more"><summary>${tr`Kept ${BOOK.filter((id) => owned.includes(id)).length} of ${BOOK.length}: every tool, kept or not`}</summary>${bookToolsHtml(owned)}</details>
    ${p.curios.length && top > 1 ? `<h3>${tr`Polish`} <small>${tr`up to level ${top}`}</small></h3><div class="stocks">${p.curios.map(polish).join('')}</div>` : ''}
    <h3>${tr`Supplies`} <small>${tr`${room === 1 ? tr`one at most` : tr`up to ${room}`}; the Palette Knife and Hourglass you start with fill any room left, and packed go to level 2`}</small></h3>
    <div class="stocks">${BOOSTERS.map((b) => card(b.id, p.boosters.includes(b.id), `data-pack="${b.id}"`)).join('')}</div>
    <h3>${tr`Start with`}</h3>
    <div class="stocks">${step('coins', 'coin', `$${4 + p.coins * COINS_PER_POINT}`, tr`1 point for $${COINS_PER_POINT} more`, p.coins > 0, p.coins < MOST_COINS && left > 0)}</div>
    <p class="sources">${tr`<b>Your points:</b> ${[tr`${POINTS} to begin`, ...from.map((s) => `${s.name} ${s.count}, +${s.points}`)].join(' · ')}${all >= MOST_POINTS ? tr`. That is the most, ${MOST_POINTS}.` : tr`. Next point: ${next.map((s) => tr`${s.next} more ${s.next === 1 ? s.one : s.name}`).join(tr`, or `)}.`}`}</p>
    <div class="row foot-row"><button class="quiet" id="home">${tr`Menu`}</button><button class="quiet" id="none">${tr`Take nothing`}</button><button class="big-btn" id="go">${tr`Start`}</button></div>`;
}

/** The collection and the difficulty, in a line: the ladder's step by its name, as the setup and past campaigns say it (v0.118). */
export const whichText = (c: Campaign): string => [c.collection === 'all' ? '' : collection(c.collection).name, c.step !== null ? stepName(c.step) : difficultyOf(c.rules).name].filter(Boolean).map(esc).join(' · ');

/** A prize in a word or two, for the Infrared Camera's choice. */
const prizeShort = (r: Reward): string => (r.kind === 'coins' ? note('coin', `$${r.coins}`) : r.kind === 'booster' ? named(r.id) : r.kind === 'reroll' ? note('ticket', tr`New shelves`) : r.ids.map((id) => named(id)).join(tr` or `));
const samePrize = (a: Reward, b: Reward): boolean => JSON.stringify(a) === JSON.stringify(b);
/** The prize a canvas gives, with the one chosen for it if any. */
export const prizeOf = (x: Canvas, pick?: number): Reward => (pick === undefined ? x.reward : x.prizes?.[pick] ?? x.reward);

/** A new kind of canvas on a door, in a line (v0.111). */
export const KIND_LINE: Record<CanvasKind, string> = { study: tr`A Study: smaller, on shorter clocks`, copy: tr`A Master copy: no supplies, no helps`, under: tr`An Underpainting: pieces painted in for you` };
/** The canvases to choose from. Under cloths, unless an Infrared Camera shows them: in grey, in colour, then with the prize to choose too (`picks`, where the screen allows it). */
export function choiceHtml(c: Campaign, pair: readonly Canvas[], base: string, boss = c.boss(), picks: readonly (number | undefined)[] | null = null, plan: string | null = null): string {
  const needs = SUBJECTS.filter((s) => c.run.curios.some((id) => curio(id).subject === s));
  const option = (x: Canvas, i: number) => {
    const l = c.layout(x), marks = needs.length ? c.marks(x) : {}, sizes = c.levelSizes(x);
    const eyes = needs.map((s) => { const n = marks[s]?.length ?? 0; return `<span class="${n ? 'has' : 'none'}">${tile(s)} ${n ? tr`${SUBJECT_NAMES[s]} on ${plural(n, 'piece')}` : tr`no ${SUBJECT_NAMES[s]} here`}</span>`; }).join('');
    const kind = x.split === 'outside' ? tr`Outside in` : SHAPE_NAMES[x.shape], cut = x.cut && x.cut !== 'classic' ? tr`, cut in ${CUT_NAMES[x.cut].toLowerCase()}` : '';
    const a = c.art[x.art]!, sees = c.seeing, choosing = !!picks && sees >= 3 && !!x.prizes?.length && !c.last;
    const at = choosing ? picks![i] ?? x.prizes!.findIndex((r) => samePrize(r, x.reward)) : -1;
    const look = sees ? `<img class="covered seen${sees < 2 ? ' grey' : ''}" src="${base}${a.file}" alt="">` : covered(l, base + a.file, i);
    const odd = x.special ? tr`Special canvas: a harder goal, a tool for a prize` : x.kind ? KIND_LINE[x.kind] : x.bold ? tr`A bold canvas: a higher goal, and $${x.bold} more` : '';
    const door = `<button class="door ${odd ? 'special' : ''}" data-door="${i}"${x.kind ? ` data-kind="${x.kind}"` : ''}>${look}<b>${esc(sees ? a.title : subjectName(a))}</b>${odd ? `<em class="odd${x.bold ? ' bold' : ''}">${odd}</em>` : ''}<span>${tr`${kind}, ${l.cells.length} pieces`}${cut}</span>
      <small>${sizes.map((n, k) => tr`${n} in ${c.levelSecs(x)[k]}s`).join(' · ')}</small><span class="goal">${tr`Goal ${num(x.goal)}`}</span>${x.bold ? `<span class="bold-tag">${tr`Bold: $${x.bold} more`}</span>` : ''}${eyes}${c.last ? `<span class="prize"><span>${tr`Reach the goal and the campaign is won`}</span></span></button>` : `<span class="prize"><small>${choosing ? tr`Prize you chose, if you reach the goal` : tr`Prize if you reach the goal`}</small><span><i class="prize-word">${tr`Prize:`} </i>${prizeText(choosing ? prizeOf(x, at) : x.reward)}</span></span></button>`}`;
    if (!choosing) return door;
    return `<div class="door-col">${door}<div class="prize-picks" role="group" aria-label="${tr`Its prize`}">${x.prizes!.map((r, k) => `<button class="prize-pick" data-prize="${i}:${k}" aria-pressed="${k === at}">${prizeShort(r)}</button>`).join('')}</div></div>`;
  };
  return `<div class="choose"><header class="camp-head"><div><span class="kit-label">${tr`Campaign`}</span><h2>${tr`Painting ${c.index + 1} of ${STANDARD.length}`}</h2><p class="which">${whichText(c)}</p></div>${routeHtml(c)}<span class="coins">${tr`Coins <b>$${c.run.coins}</b>`}</span>
    ${aheadHtml(c, boss)}
    ${boss ? `<p class="villain">${tr`<b>Boss: ${esc(boss.name)}</b> ${esc(boss.text)}.`}${c.chainCap === undefined ? '' : tr` The flow stops at ×3 on the last level.`}</p>` : ''}
    ${plan ?? ''}<p class="rules">${tr`${plan === null ? tr`Choose a canvas.` : tr`Either of you may choose a canvas.`} Reach its goal${c.levelsAt() === 1 ? '' : tr` over its ${c.levelsAt() === 2 ? tr`two` : tr`three`} levels together`}.${c.levelsAt() < c.levelCount ? tr` The last painting is one level: the whole canvas.` : ''} <b>Miss it and the campaign ends.</b>`}</p></header>
    <div class="row doors ${pair.length > 2 ? 'three' : ''}">${pair.map(option).join('')}</div>
    <div class="row foot-row"><button class="quiet" data-guide>${tr`Guide`}</button><button class="quiet" id="quit">${tr`Save and quit`}</button></div></div>`;
}

/** Which act a painting is in, and what it practises for the boss at the act's end. */
function aheadHtml(c: Campaign, boss: Boss | null): string {
  const room = c.rooms[c.act()], act = tr`Act ${c.act() + 1} of ${ACT_ENDS.length}${room ? tr`, from ${esc(collection(room).name)}` : ''}`, ahead = c.ahead(), rules = c.rulesAt();
  if (boss) return `<p class="act at-boss">${tr`${act}: its boss`}${boss.encore ? tr`, with its encore` : ''}</p>`;
  if (!ahead) return '';
  const practice = rules && Object.keys(rules).length ? ` ${esc(practiceText(ahead, rules))}.` : '';
  return `<p class="act"><b>${act}, ${c.early() ? tr`an early taste of` : tr`ahead of`} ${esc(ahead.name)}.</b>${practice}</p>`;
}

/** The pause card's account of where things stand. */
export function standingHtml(c: Campaign, r: Round): string {
  return `<p>${tr`<b>Painting ${c.index + 1} of ${STANDARD.length}, level ${r.level + 1} of ${r.spec.levels!.length}.</b> ${r.hangable ? tr`The goal is reached: hang the painting now, or paint it to the end for $${END_PAY} more.` + (r.commissionOpen ? tr` The commission is paid only if you place all of it yourself.` : '') : r.targetHit ? tr`The goal is reached.` : tr`${num(r.score)} of ${num(r.spec.target)} points so far.`}`}</p>
    ${routeHtml(c)}${r.targetHit ? '' : `<p>${tr`Miss the goal and the campaign ends.`}</p>`}<p>${tr`Quitting saves the campaign, and this level just as it is.`}</p>`;
}

export function payRows(rows: readonly (readonly [string, number])[]): string {
  return `<div class="payout">${rows.filter(([, v]) => v).map(([t, v]) => `<span>${t}</span><b>${v < 0 ? '−' : '+'}$${Math.abs(v)}</b>`).join('')}</div>`;
}

/** A finished painting hung on the gallery wall, its name under it, and whatever hangs beside it. */
const hungArt = (a: Art, img: string, gold: boolean, beside: string): string =>
  `<div class="result-art"><figure class="hung ${gold ? 'gold' : 'patched'}"><img src="${img}" alt=""><figcaption><b>${esc(a.title)}</b><span>${[a.artist, a.date].filter(Boolean).map(esc).join(', ')}</span></figcaption></figure>${beside}</div>`;
/** Whether the goal was reached, in small capitals over the score. */
const goalLabel = (met: boolean): string => `<span class="kit-label ${met ? 'won' : 'missed'}">${met ? tr`Goal reached` : tr`Goal missed`}</span>`;
/** The score against its goal: the stroke filled as far as the score went. */
const scoreBar = (score: number, goal: number): string =>
  `<div class="score-bar" aria-hidden="true"><i style="width:${Math.max(0, Math.min(100, (score / Math.max(1, goal)) * 100)).toFixed(1)}%"></i></div><div class="score-ends"><span>${tr`Score`}</span><span>${tr`Goal ${num(goal)}`}</span></div>`;

/** What a painting's end tells besides its score: its label, a collection's note, what its patron said, and what each of a pair did. */
export interface Told { label: string; note?: string; patron?: string; pair?: string; /** The best placement, to see how it was counted. */ best?: Counted | null }
export function resultHtml(c: Campaign, o: Outcome, a: Art, goal: number, img: string, unlock: LookId | null, boss: string | null, advice: string | null, told: Told, opened = ''): string {
  const p = o.pay, head = boss ? tr`${esc(boss)} is beaten!` : o.gold ? tr`Painting finished!` : tr`Painting saved!`;
  const why = o.painted ? tr`You reached the goal of ${num(goal)} and painted it to the end.` : o.settled ? tr`You reached the goal of ${num(goal)}, so the rest of the painting placed itself and its time left is paid.` : tr`You reached the goal of ${num(goal)}.`;
  return `<div class="result">${hungArt(a, img, o.gold, '')}<div class="result-card">
    <span class="kit-label won">${tr`Goal reached`}</span><h2>${head}</h2>${viewsHtml('result', tr`The result`, [{ id: 'score', name: tr`Score`, html: `<p class="score-line"><b class="big-score">${num(o.score)}${tr`</b> points.`}</p>${scoreBar(o.score, goal)}
    <div class="result-tags">${p.total ? `<span>${note('coin', `+$${p.total}`)}</span>` : ''}<span class="hung-tag">${tr`Hung in your gallery`}${o.gold ? tr`, in gold` : ''}</span></div>${countedHtml(told.best, 'best')}${routeHtml(c)}` }, { id: 'pay', name: tr`Pay`, html: `<p class="why settled">${why}${o.gold ? '' : tr` Pieces missed when a clock ran out stay grey.`}</p>${advice ? tipHtml(advice) : ''}
    ${payRows([[boss ? tr`Boss` : tr`Painting`, p.base], [tr`On pace`, p.pace], [tr`Time left`, p.time], [tr`Nothing left grey`, p.whole], [tr`No mistakes`, p.clean], [tr`Painted to the end`, p.end], [tr`Bold canvas`, p.bold], [tr`Pay at ${c.rules.coins}%`, p.rules]])}
    ${prizeWon(o)}${told.patron ?? ''}` }, { id: 'new', name: tr`New`, html: `${unlock ? unlockHtml(unlock) : ''}${opened}${told.note ?? ''}` }, { id: 'pair', name: tr`Pair`, html: besideHtml('pair', told.pair ?? '') }, { id: 'story', name: tr`Story`, html: besideHtml('story', told.label) }])}
    <div class="row foot-row"><button class="big-btn" id="go">${tr`To the shop`}</button></div></div></div>`;
}
/** What hangs beside a painting: its label, notes and credits. Beside it where there is room, else a part of its card. */
const besideHtml = (part: string, wall: string): string => (wall ? `<div class="story" data-beside="${part}">${wall}</div>` : '');
const unlockHtml = (id: LookId): string => `<div class="unlock"><img class="mini" src="${miniOf(id)}" alt=""><div><b>${tr`New look: ${LOOKS[id].name}`}</b><span>${LOOKS[id].note}</span></div><button class="quiet" data-wear="${id}">${tr`Wear it`}</button></div>`;

/** What the label beside a painting tells. A gold frame tells the rest. */
export function wallLabel(a: Art, open: boolean): string {
  const [one, two] = a.facts ?? [];
  return one ? `<aside class="label"><b class="kicker">${tr`Did you know?`}</b><p>${esc(one)}</p>${two ? (open ? `<p>${esc(two)}</p>` : `<p class="more"><i class="gilt">${tr`</i>One more fact: hang it in gold.`}</p>`) : ''}</aside>` : '';
}
export const noteHtml = (c: Collection, n: number, text: string): string => `<aside class="label note"><b class="kicker">${tr`${esc(c.name)} · note ${n} of ${c.notes!.length}`}</b><p>${esc(text)}</p></aside>`;

export function overHtml(c: Campaign, o: Outcome, goal: number, unlock: LookId | null, base: string, keep: { from: readonly string[]; chosen: readonly string[]; n: number }, advice: string | null, label = '', tracks: Tracks | null = null, opened = '', choice = '', sunday = false, kept = false): string {
  const lost: [string, string][] = [[tr`Kept`, tr`Looks, beaten bosses, the gallery and your paintbox`], [tr`Starts over`, tr`Coins, supplies, the other tools, their polish and your place`]];
  const met = c.gallery.filter((h) => h.met !== false), gold = met.filter((h) => h.gold).length;
  const wall = `<div class="wall">${met.map((h) => { const a = c.art.find((x) => x.id === h.id)!; return `<figure class="hung ${h.gold ? 'gold' : 'patched'}"><img src="${base}${a.file}" alt="${esc(a.title)}"></figure>`; }).join('')}</div>`;
  const closing = c.rooms.length ? `<p class="callout">${tr`<b>The Exhibition is hung.</b> ${esc(list(c.rooms.map((id) => collection(id).name)))}: three collections, and their three bosses beaten. This is the end of the road. Every campaign stays open, and the paintbox and the gallery still have more to keep.`}</p>` : '';
  const box = keepHtml(keep), tools = { id: 'keep', name: keep.n > 1 && keep.from.length > 1 ? tr`Keep tools` : tr`Keep a tool`, html: keep.from.length ? box : '' }, none = keep.from.length ? '' : box;
  if (o.won) return `<div class="over"><h2>${c.rooms.length ? tr`The Exhibition is hung!` : tr`The gallery is complete!`}</h2>${routeHtml(c)}<p class="over-line">${tr`${plural(met.length, 'painting')} hung, ${gold} in gold frames. Campaign score ${num(c.score)}.`}</p>
    ${viewsHtml('over', tr`What the campaign gave`, [{ id: 'campaign', name: tr`Paintings`, html: `${closing}${wall}${label}` }, { id: 'new', name: tr`New`, html: `${tracks ? trackNews(tracks) : ''}${unlock ? unlockHtml(unlock) : ''}${opened}` }, { id: 'opens', name: tr`Opens next`, html: choice }, tools, { id: 'tracks', name: tr`Progress`, html: `${none}${tracks ? tracksHtml(tracks) : ''}` }])}<div class="row foot-row"><button class="quiet" id="home">${tr`Back to the menu`}</button><button class="big-btn" id="go">${tr`New campaign`}</button></div></div>`;
  const parts = [{ id: 'opens', name: tr`Opens next`, html: choice }, { id: 'new', name: tr`New`, html: opened }, tools, { id: 'campaign', name: tr`Campaign`, html: `${advice ? tipHtml(advice) : ''}${none}${tracks ? tracksHtml(tracks, lost) : dl(lost)}${met.length ? wall : ''}` }].filter((v) => v.html.trim());
  if (sunday) parts[0]!.html = `<button class="quiet easier" id="sunday"><b>${tr`Try again as a Sunday Painter`}</b> <span>${tr`Lower goals, longer clocks, and a helper`}</span></button>${parts[0]!.html}`; // in the part seen first, so the others keep their room
  return `<div class="over"><h2>${o.ended ? tr`Campaign ended` : tr`${num(Math.max(1, goal - o.score))} short`}</h2>${routeHtml(c)}
    <p class="over-line">${o.ended ? tr`You ended it with ${plural(met.length, 'painting')} hung, and a score of ${num(c.score)}.` : tr`${num(o.score)} of ${num(goal)}: the campaign ends at painting ${c.index + 1} of ${STANDARD.length}, with a score of ${num(c.score)}.`}${kept ? ` ${tr`You finished the painting, so it hangs in your gallery all the same, in a plain frame.`}` : ''}</p>
    ${viewsHtml('over', tr`What the campaign gave`, parts)}<div class="row foot-row"><button class="quiet" id="home">${tr`Back to the menu`}</button><button class="big-btn" id="go">${o.ended ? tr`New campaign` : tr`Try again`}</button></div></div>`;
}

/** Which tools go into the paintbox for good. */
function keepHtml(k: { from: readonly string[]; chosen: readonly string[]; n: number }): string {
  if (!k.from.length) return `<p class="callout">${tr`No new tool for the paintbox this time.`}</p>`;
  const n = Math.min(k.n, k.from.length);
  return `<div class="giftbox"${k.from.length > n ? ' data-choice' : ''}><b>${tr`Keep ${n === 1 ? tr`a tool` : tr`${n} tools`} for good`}</b><p>${tr`${n === 1 ? tr`It stays` : tr`They stay`} in your paintbox, to pack with Custom and to open presets.`}</p>
    <div class="stocks">${k.from.map((id) => `<button class="stock kind-${shelfOf(id)}" data-keep="${id}" aria-pressed="${k.chosen.includes(id)}">${tile(id)}<span><b>${esc(curio(id).name)}</b><small>${textOf(curio(id), true)}</small></span></button>`).join('')}</div><div class="opened" id="opens" aria-live="polite"></div></div>`;
}

// ---- after a missed goal

export const tipHtml = (text: string): string => `<p class="callout">${tr`<b>Tip:</b> ${text}`}</p>`;
/** The one thing that would have helped most. */
export function adviceFor(r: Round, run: Run): string | null {
  if (run.boosters.length) return tr`You still had ${plural(run.boosters.length, 'supply', 'supplies')}. Use them: ${say(tr`press <kbd>1</kbd>`, tr`tap one`)} as soon as a level turns tight.`;
  if (r.mistakes >= 4) return tr`${plural(r.mistakes, 'mistake')} cost you time, the palette and the flow. Not sure about a piece? Park it on clear table, which is free.`;
  if (r.slams >= 6 && r.joins * 2 < r.slams) return tr`Most of your placements were single pieces. Join two or three beside the canvas first: the palette and the size both raise the score.`;
  if (r.bestCombo < 8) return tr`Your longest flow was ${r.bestCombo}. Each step adds +0.5 to the multiplier, so keep fitting pieces without a pause.`;
  return null;
}

// ---- shop

/** Something sold over the counter, at any visit. */
export interface Service { id: 'sitting' | 'hook'; name: string; text: string; price: number; /** Why there is nothing more to buy. */ done: string | null }
export interface ShopView { title: string; rows: string; next: string; button: string; rerollCost: number; gift: readonly string[]; campaign: boolean; counter: readonly Service[] }

const price = (cost: number, coins: number): string => `<span class="price ${cost > coins ? 'dear' : ''}">$${cost}</span>`;
export function shopHtml(run: Run, v: ShopView): string {
  const room = run.curios.length < run.toolSlots, shown = Math.max(run.toolSlots, run.curios.length), bench = Math.max(run.supplyRoom, run.boosters.length);
  const offer = (id: string, attr: string, off: boolean, tag: string, level = 1, note = '') =>
    `<button class="offer kind-${shelfOf(id)}" ${attr} ${off ? 'disabled' : ''}>${tile(id, level)}<b>${esc(item(id).name)}${note ? ` <small class="raise">${note}</small>` : ''}</b><span class="text">${textOf(item(id), v.campaign, level)}</span>${tag}</button>`;
  const gift = v.gift.length ? `<section class="zone giftbox gift"><h3>${tr`Your prize`} <small>${tr`take one tool, free`}</small></h3><div class="row">${v.gift.map((id) => { const mine = run.curios.includes(id); return offer(id, `data-take="${id}"`, !room || mine, `<span class="price">${mine ? tr`Already yours` : room ? tr`Free` : tr`Sell one first`}</span>`); }).join('')}</div></section>` : '';
  const shelf = (id: ShelfId) => {
    const s = SHELVES[id], prices = s.ids.map((x) => item(x).price), low = Math.min(...prices), high = Math.max(...prices);
    return `<button class="offer shelf kind-${id}" data-shelf="${id}">${shelfIcon(id)}<b>${s.name}</b><span class="text">${s.text}</span><span class="price"><span>${tr`Up to ${SHELF_SIZE}<i>, </i>`}</span><span>$${low}${high > low ? `⁠–⁠${high}` : ''}</span></span></button>`;
  };
  const offers = run.offers.map((o: Offer, i) => {
    if (o.sold) return `<div class="offer sold" role="img" aria-label="${tr`${esc(item(o.id).name)}, bought`}"><span class="hook">${tile(o.id, 1, false)}</span><b>${tr`Bought`}</b></div>`;
    const full = o.kind === 'curio' ? !room : !run.canGain(o.id), mine = o.kind === 'curio' && run.curios.includes(o.id);
    if (mine) return offer(o.id, `data-buy="${i}"`, true, `<span class="price">${tr`Already yours`}</span>`);
    if (o.kind === 'booster' && run.boosters.includes(o.id)) { // a second of the same raises the one held
      const l = run.grade(o.id);
      return l >= 3 ? offer(o.id, `data-buy="${i}"`, true, `<span class="price">${tr`Yours is at level 3`}</span>`, 3) : offer(o.id, `data-buy="${i}"`, o.price > run.coins, price(o.price, run.coins), l + 1, tr`yours to level ${l + 1}`);
    }
    return offer(o.id, `data-buy="${i}"`, o.price > run.coins || full, full ? `<span class="price dear">${tr`No room`}</span>` : price(o.price, run.coins));
  }).join('');
  const head = run.shelves.length > 1 ? tr`open one of two shelves, the other goes away` : run.shelves.length ? tr`open the shelf` : run.shelf ? `${SHELVES[run.shelf].name}, ${run.shelf === 'boosters' ? tr`one use each` : tr`always on`}` : '';
  const tools = Array.from({ length: shown }, (_, i) => {
    const id = run.curios[i];
    if (!id) return `<li class="slot empty"><i class="n">${i + 1}</i><small>${tr`Room for a tool`}</small></li>`;
    const x = curio(id), level = run.level(id), up = run.polishCost(id), now = fill(x.badge, x, level), after = up !== null ? fill(x.badge, x, level + 1) : now;
    return `<li class="slot tool kind-${shelfOf(id)}" data-tool="${i}" data-slot-id="tool-${id}" tabindex="0" aria-label="${tr`${esc(x.name)}, number ${i + 1}. Arrow keys move it`}"><i class="n">${i + 1}</i><span class="grab">${tile(id, level)}</span><span class="about"><b>${esc(x.name)}</b>${pips(level)}<span class="text">${textOf(x, v.campaign, level)}</span>
      <span class="acts">${up === null ? `<em>${tr`Fully polished`}</em>` : `<button class="polish" data-polish="${id}" ${up > run.coins ? 'disabled' : ''} title="${tr`Polished: ${plainText(x, v.campaign, level + 1)}`}">${tr`Polish $${up}${after !== now ? `<small>${esc(now)} → ${esc(after)}</small>` : ''}`}</button>`}<button data-sell="curio,${i}">${tr`Sell $${worth(x, level)}`}</button></span></span></li>`;
  }).join('');
  const supplies = Array.from({ length: bench }, (_, i) => {
    const id = run.boosters[i];
    const l = id ? run.grade(id) : 1;
    return id ? `<li class="slot supply kind-boosters" data-slot-id="supply-${id}">${tile(id, l)}<span class="about"><span><b>${esc(booster(id).name)} ${l > 1 ? pips(l) : ''}</b><small>${textOf(booster(id), v.campaign, l)}</small></span><button data-sell="booster,${i}">${tr`Sell $${run.supplyWorth(id)}`}</button></span></li>` : `<li class="slot supply empty"><small>${tr`Room for a supply`}</small></li>`;
  }).join('');
  const counter = v.counter.map((s) => `<button class="stock service" data-counter="${s.id}" ${s.done !== null || s.price > run.coins ? 'disabled' : ''}>${tile(s.id)}<span><b>${s.name}</b><small>${s.text}</small></span>${s.done === null ? price(s.price, run.coins) : `<span class="price done">${s.done}</span>`}</button>`).join('');
  return `<div class="shop"><header><h2>${v.title}</h2><span class="purse" title="${tr`Your coins`}">${tile('coin')}<b>$${run.coins}</b></span></header>${v.rows}
    ${viewsHtml('shop', tr`The shop`, [{ id: 'gift', name: tr`Prize`, html: gift }, { id: 'sale', name: tr`For sale`, html: `<section class="zone sale"><div class="sale-head"><h3>${tr`For sale`} <small>${head}</small></h3><button class="quiet" id="reroll" title="${tr`Draws two new shelves`}" ${run.coins < v.rerollCost ? 'disabled' : ''}>${tr`New shelves ${v.rerollCost ? `$${v.rerollCost}` : tr`free`}`}</button></div><div class="row">${run.shelves.length ? run.shelves.map(shelf).join('') : offers}</div></section>
      <section class="zone counter"><h3>${tr`Counter`} <small>${tr`always here`}</small></h3>${counter}</section>` }, { id: 'mine', name: tr`Yours`, html: `<section class="zone mine"><h3>${tr`Your tools`} <small>${tr`always on`}<i class="spare">${tr`, worked from 1 to ${shown}`}</i>${run.curios.length > 1 ? `<i class="spare">${tr`. Drag ${say(tr`one‹tool›`, tr`a picture`)} to change the order`}</i>` : ''}</small></h3><ol class="slots" id="slots">${tools}</ol></section>
      <section class="zone bench"><h3>${tr`Your supplies`} <small>${tr`one use each`}<i class="spare">${tr`; buy the same again for a level higher`}</i></small></h3><ul class="supplies">${supplies}</ul></section>` }, { id: 'next', name: tr`Next`, html: `<div class="next">${v.next}</div>` }])}
    <div class="row foot-row"><button class="quiet" data-guide>${tr`Guide`}</button>${v.campaign ? `<button class="quiet" id="quit">${tr`Save and quit`}</button>` : ''}<button class="big-btn" id="go">${v.button}</button></div></div>`;
}

// ---- arcade

/** Between Arcade rounds: four things to pick from, one click each, and what comes next. */
export function picksHtml(run: Run, picks: readonly Pick[], won: { score: number; target: number; total: number }): string {
  const next = arcadePlan(run.index + 1);
  const what = (p: Pick) => p.upgrade ? tr`${p.kind === 'curio' ? tr`Tool` : tr`Supply`} to level ${p.level}` : p.kind === 'curio' ? tr`New tool, always on` : tr`New supply, used once`;
  const cards = picks.map((p, i) => `<button class="offer pick kind-${shelfOf(p.id)}${p.upgrade ? ' up' : ''}" data-pick="${i}"><kbd>${i + 1}</kbd>${tile(p.id, p.level)}<b>${esc(item(p.id).name)}${p.level > 1 ? ` ${pips(p.level)}` : ''}</b><span class="price">${what(p)}</span><span class="text">${textOf(item(p.id), false, p.level)}</span></button>`).join('');
  const tools = run.curios.map((id) => `<li title="${esc(curio(id).name)}">${tile(id, run.level(id))}</li>`).join('') + Array.from({ length: Math.max(0, run.toolSlots - run.curios.length) }, () => '<li class="empty"></li>').join('');
  const supplies = run.boosters.map((id) => `<li title="${esc(booster(id).name)}">${tile(id, run.grade(id))}</li>`).join('') + Array.from({ length: Math.max(0, run.supplyRoom - run.boosters.length) }, () => '<li class="empty"></li>').join('');
  return `<div class="picks"><h2>${tr`Round ${run.index + 1} won`}</h2><p class="which">${tr`${num(won.score)} of ${num(won.target)} · run total ${num(won.total)}`}</p>
    ${picks.length ? `<h3>${tr`Pick one`} <small>${say(tr`or press 1 to 4`, tr`to go on`)}</small></h3><div class="pick-row">${cards}</div>` : `<p>${tr`Everything you hold is at its top level.`}</p>`}
    <div class="held"><div><span>${tr`Tools`}</span><ul>${tools}</ul></div><div><span>${tr`Supplies`}</span><ul>${supplies}</ul></div></div>
    <p class="next">${tr`Next: <b>Round ${run.index + 2}</b>. ${next.rows * next.cols} pieces, goal ${num(next.target)}, ${next.time}s`}</p>
    <div class="row foot-row"><button class="quiet" data-guide>${tr`Guide`}</button>${picks.length ? '' : `<button class="big-btn" id="go">${tr`Next round`}</button>`}</div></div>`;
}
/** Before an Arcade run: how a round goes, what ends it and what comes between. */
export function arcadeIntroHtml(best: number, furthest: number, skip: boolean): string {
  const first = arcadePlan(0);
  return `<h2>${tr`Arcade`}</h2><p class="which">${tr`Quick rounds, one after another`}${best ? tr`. Best run ${num(best)}${furthest ? tr`, round ${furthest}` : ''}` : ''}</p>
    <dl class="plain prose"><div><dt>${tr`A round`}</dt><dd>${tr`One painting, one clock, one goal: the first has <b>${first.rows * first.cols} pieces</b> and a goal of <b>${num(first.target)}</b>. Goals rise every round, pieces every second round.`}</dd></div>
    <div><dt>${tr`Goal reached`}</dt><dd>${tr`The round is won, even if the clock then runs out. Finish the painting for its bonus, or <b>Sign it</b>${say(tr` (Space)`, '')} to go on.`}</dd></div>
    <div><dt>${tr`Between rounds`}</dt><dd>${tr`<b>Pick one of four</b>: a tool, always on, or a supply, used once. Picking one you have takes it a level higher.`}</dd></div>
    <div><dt>${tr`The end`}</dt><dd>${tr`<b>Run out of time, or finish short of the goal, and the run is over.</b> No saves, no last round: see how far you get.`}</dd></div></dl>
    <label class="check"><input type="checkbox" id="straight"${skip ? ' checked' : ''}> ${tr`Go straight to the first round next time`}</label>
    <div class="row foot-row"><button class="quiet" id="home">${tr`Menu`}</button><button class="big-btn" id="start">${tr`Start`}</button></div>`;
}

// ---- custom

export function customHtml(c: Custom, art: readonly Art[]): string {
  const opt = (value: string, name: string, on: boolean) => `<option value="${esc(value)}" ${on ? 'selected' : ''}>${esc(name)}</option>`;
  const pick = (id: string, label: string, body: string, value = '') => `<label>${label}<select name="${id}" ${value}>${body}</select></label>`;
  const write = (id: string, label: string, value: number | null, hint: string) => `<label>${label}<input name="${id}" type="number" min="0" step="1" value="${value ?? ''}" placeholder="${hint}"></label>`;
  const boards = BOARDS.includes(c.board) ? BOARDS : [c.board, ...BOARDS];
  const curios = (id: string | undefined) => `<option value="">–</option>${(Object.keys(SHELVES) as ShelfId[]).filter((s) => s !== 'boosters').map((s) => `<optgroup label="${SHELVES[s].name}">${SHELVES[s].ids.filter((x) => shelfOf(x) === s).map((x) => opt(x, curio(x).name, x === id)).join('')}</optgroup>`).join('')}`;
  const boosters = (id: string | undefined) => `<option value="">–</option>${BOOSTERS.map((b) => opt(b.id, b.name, b.id === id)).join('')}`;
  return `<h2>${tr`Custom`}</h2><p>${tr`One painting, your rules. Nothing is at stake.`}</p>
    <div class="form">
      ${pick('art', tr`Painting`, opt('', tr`Any`, !c.art) + art.map((a) => opt(a.id, a.title, a.id === c.art)).join(''))}
      ${pick('board', tr`Board`, boards.map((b) => opt(b, boardName(b), b === c.board)).join(''))}
      ${pick('levels', tr`Levels`, SPLITS.map(([id, name]) => opt(id, name, id === c.split)).join(''))}
      ${pick('cut', tr`Cut`, CUTS.map((x: CutStyle) => opt(x, CUT_NAMES[x], x === c.cut)).join(''))}
      ${pick('alike', tr`Look-alikes`, opt('2', tr`Forgiven and outlined`, c.alike === 2) + opt('1', tr`Forgiven`, c.alike === 1) + opt('0', tr`No help`, c.alike === 0))}
      ${write('secs', `${tr`Seconds a level`} <small>${tr`0: no clock`}</small>`, c.secs, '60')}
      ${write('goal', `${tr`Goal`} <small>${tr`empty: none`}</small>`, c.goal || null, tr`None`)}
      ${pick('boss', tr`Boss`, opt('', tr`None`, !c.boss) + ALL_BOSSES.map((b) => opt(b.id, `${b.name}: ${b.text}`, b.id === c.boss)).join(''))}
    </div>
    <fieldset class="form"><legend>${tr`Tools, always on`}</legend>${Array.from({ length: CURIO_SLOTS }, (_, i) => `<select name="curio" aria-label="${tr`Tool ${i + 1}`}">${curios(c.curios[i])}</select>`).join('')}</fieldset>
    <div class="form two"><fieldset class="form"><legend>${tr`Supplies, one use`}</legend>${Array.from({ length: BOOSTER_SLOTS }, (_, i) => `<select name="booster" aria-label="${tr`Supply ${i + 1}`}">${boosters(c.boosters[i])}</select>`).join('')}</fieldset>
      ${write('seed', `${tr`Seed`} <small>${tr`empty: new each time`}</small>`, c.seed, tr`Random`)}</div>
    <div class="row foot-row"><button class="quiet" id="home">${tr`Menu`}</button><button class="quiet" id="plain">${tr`Reset`}</button><button class="quiet" id="copy">${tr`Copy link`}</button><button class="big-btn" id="go">${tr`Play`}</button></div>`;
}

export function customResultHtml(r: Round, a: Art, img: string, met: boolean): string {
  const goal = Number.isFinite(r.spec.target), left = r.patched.length, gold = left === 0;
  return `<div class="result">${hungArt(a, img, gold, '')}<div class="result-card">${goal ? goalLabel(met) : ''}
    <h2>${met ? (goal ? tr`Goal reached!` : tr`Painting finished!`) : goal ? tr`${num(r.spec.target - r.score)} short` : tr`Out of time`}</h2>
    <p class="score-line"><b class="big-score">${num(r.score)}</b>${goal ? ` ${tr`of ${num(r.spec.target)}`}` : ` ${tr`points`}`}${left ? tr`. ${plural(left, 'piece')} left grey` : ''}${r.settled ? tr`. The goal was reached, so the rest of the painting placed itself` : ''}</p>${goal ? scoreBar(r.score, r.spec.target) : ''}${countedHtml(r.bestCount, 'best')}
    <p class="why">${tr`Longest flow ${r.bestCombo} · Mistakes ${r.mistakes}`}</p>
    <div class="row foot-row"><button class="quiet" id="home">${tr`Menu`}</button><button class="quiet" id="change">${tr`Change`}</button><button class="big-btn" id="go">${tr`Again`}</button></div></div></div>`;
}

// ---- gallery and looks

// ---- daily challenge

const listed = (ids: readonly string[]): string => ids.map((id) => named(id)).join(' ');
export function dailyHtml(c: Custom, a: Art, log: DailyLog, date: string): string {
  const boss = ALL_BOSSES.find((b) => b.id === c.boss), n = c.split === '1' ? 1 : 3;
  return `<h2>${tr`Daily challenge`}</h2><p class="which daily-date">${esc(date)}</p>
    <p class="daily-about">${tr`The same painting, pieces, tools and goal for everyone, today only. Play it as often as you like. Reach the goal and the painting hangs in your gallery.`}</p>
    <dl class="plain"><dt>${tr`Painting`}</dt><dd>${esc(subjectName(a))}</dd>
    <dt>${tr`Board`}</dt><dd>${boardName(c.board)}${c.cut === 'classic' ? '' : tr`, cut in ${CUT_NAMES[c.cut].toLowerCase()}`}</dd>
    <dt>${tr`Clock`}</dt><dd>${n === 1 ? tr`${c.secs}s, one level` : tr`${n} levels of ${c.secs}s${c.split === 'outside' ? tr`, border first` : ''}`}</dd>
    <dt>${tr`Goal`}</dt><dd><b>${num(c.goal)}</b></dd>
    ${boss ? `<dt>${tr`Boss`}</dt><dd><b>${esc(boss.name)}.</b> ${esc(boss.text)}</dd>` : ''}
    <dt>${tr`Tools`}</dt><dd>${listed(c.curios)}</dd><dt>${tr`Supplies`}</dt><dd>${listed(c.boosters)}</dd>
    <dt>${tr`So far`}</dt><dd>${log.best ? `${tr`Best today <b>${num(log.best)}</b>${log.met ? tr`, goal reached` : ''}.`} ` : tr`Not played yet today. `}${log.streak ? tr`Goal reached ${plural(log.streak, 'day')} in a row.${log.missed ? tr` Yesterday was missed, and is forgiven if you reach the goal today: one missed day a week is.` : ''}` : ''}</dd></dl>
    <div class="row foot-row"><button class="quiet" id="home">${tr`Menu`}</button><button class="big-btn" id="go">${tr`Play`}</button></div>`;
}
export function dailyResultHtml(r: Round, a: Art, img: string, met: boolean, log: DailyLog, date: string, best: boolean, hung = ''): string {
  const left = r.patched.length;
  return `<div class="result">${hungArt(a, img, !left, '')}<div class="result-card">${goalLabel(met)}
    <h2>${met ? tr`Goal reached!` : tr`${num(r.spec.target - r.score)} short`}</h2><p class="which">${tr`Daily challenge, ${esc(date)}`}</p>
    ${viewsHtml('result', tr`The result`, [{ id: 'score', name: tr`Score`, html: `<p class="score-line"><b class="big-score">${num(r.score)}${tr`</b> of ${num(r.spec.target)}${best ? tr`, your best today` : log.best > r.score ? tr`. Your best today is ${num(log.best)}` : ''}`}</p>${scoreBar(r.score, r.spec.target)}
    ${hung ? `<div class="result-tags"><span class="hung-tag">${hung}</span></div>` : ''}${countedHtml(r.bestCount, 'best')}<p class="why">${log.streak ? `${tr`Goal reached <b>${plural(log.streak, 'day')} in a row</b>${log.mended === log.day && log.met ? tr`, the missed day forgiven` : ''}. A new challenge comes tomorrow.`}` : tr`Reach the goal to start a row of days.`}</p>` }, { id: 'story', name: tr`Story`, html: besideHtml('story', wallLabel(a, !left)) }])}
    <div class="row foot-row"><button class="quiet" id="home">${tr`Menu`}</button><button class="quiet" id="copy">${tr`Copy result`}</button><button class="big-btn" id="go">${tr`Again`}</button></div></div></div>`;
}

/** The collections: each one, its paintings hung, and whether a campaign in it was won. */
export function boardHtml(art: readonly Art[], hung: Record<string, unknown>, won: readonly string[]): string {
  const rows = COLLECTIONS.filter((c) => c.tag).map((c) => {
    const ids = paintingsIn(c.id, art).map((i) => art[i]!.id), up = ids.filter((id) => hung[id]).length, w = won.includes(c.id);
    return `<li class="${w ? 'won' : ''}"><span class="board-name"><b>${esc(c.name)}</b><small>${esc(KINDS[c.kind] ?? c.kind)}</small></span><span class="board-bar" style="--fill:${ids.length ? up / ids.length : 0}"><i></i></span><span class="board-count">${tr`${up} of ${ids.length}`}</span><span class="board-room">${w ? tr`Won` : tr`Not won yet`}</span></li>`;
  }).join('');
  const n = themedWon(won).length;
  return pageHtml(tr`Collections`, { ...TO_PROGRESS, id: 'back' }, `<p>${tr`Choose a collection when you set up a campaign, and win it to count it here. ${n ? tr`${plural(n, 'collection')} won` : tr`None won yet`}; ${EXHIBITION_OPENS} open the Exhibition.`}</p>
    <ul class="board-list">${rows}</ul>`, { kicker: tr`Your progress` });
}
/** A hung painting, seen close, with what its label tells. */
export function labelHtml(a: Art, frame: Frame, base: string, step = 0, seal: string | null = null): string {
  const f = stepFrame(step, 1);
  return pageHtml(esc(a.title), { id: 'back', label: tr`Back to the gallery` }, `<figure class="hung close ${frame}${f.fig}"><img src="${base}${a.file}" alt=""${f.img}>${seal ? `<span class="seal-on">${sealMark(seal)}</span>` : ''}</figure><div class="label-side">${wallLabel(a, frame === 'gold')}
    ${step ? `<p class="which">${tr`In the ${STEP_FRAMES[step - 1]!.name} frame: hung at Step ${step}`}</p>` : ''}
    ${seal ? `<p class="which">${tr`With the seal of ${esc(collection(seal).name)}: hung in a campaign it lent ${esc(sealOf(seal)!.name)} to`}</p>` : ''}
    <p class="which">${tr`Hangs in: ${COLLECTIONS.filter((c) => c.tag && a.tags?.includes(c.tag)).map((c) => esc(c.name)).join(', ') || tr`The whole gallery`}`}</p></div>`, { sub: `<p class="which page-sub">${esc(a.artist)}, ${esc(a.date)}</p>`, body: 'label-page' });
}

/** Every version so far, newest first. */
export function patchesHtml(): string {
  const list = PATCHES.map((p) => `<section lang="en" class="patch${p.version === VERSION ? ' now' : ''}"><h3><b>${p.version}</b> ${esc(p.title)}<small>${p.date}</small></h3><ul>${p.notes.map((n) => `<li>${esc(n)}</li>`).join('')}</ul></section>`).join('');
  // the close button, the log and the credits stay in sight at the top; only the notes scroll (v0.114)
  return pageHtml(tr`Patch notes`, { id: 'home', label: tr`Close` }, list, { sub: `<div class="news-sub"><p>${tr`You are playing Paintlock ${VERSION}.`}${lang === 'en' ? '' : ` ${tr`The notes are written in English.`}`}</p><button class="quiet" id="log">${tr`Copy my log`}</button><a class="quiet-link" href="./licenses.txt" target="_blank" rel="noopener">${tr`Credits`}</a></div>`, body: 'patches' });
}

/** Campaigns played to their end, newest first. */
export function pastHtml(past: readonly Past[]): string {
  const months = [tr`Jan`, tr`Feb`, tr`Mar`, tr`Apr`, tr`May`, tr`Jun`, tr`Jul`, tr`Aug`, tr`Sep`, tr`Oct`, tr`Nov`, tr`Dec`];
  const day = (d: string) => { const [, m, n] = d.split('-').map(Number); return m && n ? `${n} ${months[m - 1]}` : d; };
  const begun = (b: Past['begun']) => (b === 'bare' ? tr`Bare canvas` : b === 'custom' ? tr`Custom` : STARTS.find((s) => s.id === b)!.name);
  const rows = [...past].reverse().map((p) => `<li><b>${p.won ? tr`Won` : tr`Ended at painting ${Math.min(STANDARD.length, p.reached + 1)}`}</b><span>${esc(collection(p.collection).name)} · ${esc(begun(p.begun))} · ${esc(rulesSaid(p.rules))}</span><span>${tr`Score ${num(p.score)} · ${day(p.day)}${p.tools.length ? ` · ${esc(p.tools.map((id) => curio(id).name).join(', '))}` : ''}`}</span></li>`).join('');
  return `<h3>${tr`Past campaigns`} <small>${tr`the last ${PAST_KEPT}, newest first`}</small></h3>${rows ? `<ol class="past">${rows}</ol>` : `<p>${tr`A campaign played to its end, won or lost, is listed here.`}</p>`}`;
}

/** One room of the gallery per collection: how much of it hangs, and whether a campaign there was won. */
function roomsHtml(art: readonly Art[], hung: Record<string, Frame>, shown: string, won: readonly string[]): string {
  const rooms = COLLECTIONS.map((c) => {
    const ids = paintingsIn(c.id, art), n = ids.filter((i) => hung[art[i]!.id]).length;
    return `<button class="opt room${won.includes(c.id) ? ' won' : ''}" data-room="${c.id}" aria-pressed="${c.id === shown}"><b>${esc(c.name)}</b><small>${tr`${n} of ${ids.length}${won.includes(c.id) ? tr` · Won` : ''}`}</small></button>`;
  }).join('');
  const c = collection(shown), ids = paintingsIn(c.id, art), n = ids.filter((i) => hung[art[i]!.id]).length;
  const state = won.includes(c.id) ? tr`Campaign won here` : tr`No campaign won here yet`;
  return `<div class="rooms" role="group" aria-label="${tr`Collections`}">${rooms}</div>
    <p class="which room-line">${tr`<b>${esc(c.name)}</b>: ${esc(c.text)}. ${n} of ${ids.length} hung · ${state}.`}</p>`;
}
/** A painting on the wall in the frame of the best step it was hung at. */
const stepFrame = (step: number | undefined, scale: number): { fig: string; img: string } => {
  const f = step ? STEP_FRAMES[step - 1] : undefined;
  return f ? { fig: ` framed" style="padding:${Math.round(f.rings[0]![0] * scale)}px`, img: ` style="${frameCss(f.rings, scale)}"` } : { fig: '', img: '' };
};
export function galleryHtml(art: readonly Art[], hung: Record<string, Frame>, base: string, past: readonly Past[] = [], shown = 'all', won: readonly string[] = [], steps: Record<string, number> = {}, seals: Record<string, string> = {}): string {
  const told = COLLECTIONS.filter((c) => c.notes && notesOf(c)), all = COLLECTIONS.filter((c) => c.notes).length;
  const notes = `<h3>${tr`Notes`} <small>${tr`beat bosses in themed campaigns to read more`}</small></h3>${told.length ? told.map((c) => `<details class="label note"><summary>${tr`<b>${esc(c.name)}</b> ${notesOf(c)} of ${c.notes!.length}`}</summary>${c.notes!.slice(0, notesOf(c)).map((x) => `<p>${esc(x)}</p>`).join('')}</details>`).join('') : `<p>${tr`${all} themed campaigns have three notes each to find.`}</p>`}`;
  const n = art.filter((a) => hung[a.id]).length, gold = art.filter((a) => hung[a.id] === 'gold').length, framedN = art.filter((a) => hung[a.id] && steps[a.id]).length;
  const room = paintingsIn(shown, art).map((i) => art[i]!), themed = won.filter((id) => collection(id).tag).length;
  const wall = room.map((a) => {
    if (!hung[a.id]) return '<figure class="hung empty"><span>?</span></figure>';
    const f = stepFrame(steps[a.id], 0.5);
    return `<button class="plainbtn" data-label="${a.id}"><figure class="hung ${hung[a.id]}${f.fig}"><img src="${base}${a.file}" alt="" loading="lazy"${f.img}>${seals[a.id] ? `<span class="seal-on">${sealMark(seals[a.id]!, true)}</span>` : ''}<figcaption>${esc(a.title)}, ${esc(a.artist)}</figcaption></figure></button>`;
  }).join('');
  return pageHtml(tr`Gallery`, { id: 'home', label: tr`Close` }, `<p>${tr`Reach a goal in the campaign, or finish a painting, to hang it; leave no piece grey for gold. Pick a collection to see its room; open a hung painting to read its label.`}</p>
    ${roomsHtml(art, hung, shown, won)}
    <div class="wall">${wall}</div>
    ${notes}${pastHtml(past)}<div class="row"><button class="quiet" id="record" title="${tr`A file of the campaigns and paintings played here, to send to whoever runs a playtest`}">${tr`Save play record`}</button></div>`, { sub: `<p class="page-sub">${tr`${n} of ${art.length} paintings hung, ${gold} in gold frames${framedN ? tr`, ${framedN} in frames of the ladder` : ''}${themed ? tr`, ${plural(themed, 'collection')} won` : ''}.`}</p>` });
}

/** A frame drawn in CSS the way the table draws it: rings, outer first. */
const frameCss = (rings: readonly [number, number][], scale: number): string => `box-shadow:${[...rings].reverse().map(([grow, c]) => `0 0 0 ${Math.max(1, Math.round(grow * scale))}px #${c.toString(16).padStart(6, '0')}`).join(',')}`;

export interface Hung { id: string; name: string; src: string }
export function looksHtml(bosses: number, worn: Worn, mine: Mine, hung: readonly Hung[], golds: number): string {
  const have = unlocked(bosses), mineLook = LOOKS[mine.brush];
  const cards = LOOK_ORDER.map((id, i) => {
    const l = LOOKS[id], ok = have.includes(id);
    return `<button class="lookcard" data-wear="${id}" ${ok ? '' : 'disabled'} aria-pressed="${id === worn}"><img class="mini" src="${miniOf(id)}" alt=""><b>${l.name}</b><small class="by">${tr`after ${l.artist}`}</small><small>${ok ? (id === worn ? tr`In use` : l.note) : tr`Defeat ${plural(i - bosses, 'more boss', 'more bosses')}`}</small></button>`;
  }).join('');
  const opt = (attr: string, value: string, on: boolean, body: string, off = '', cls = 'opt', title = off) => `<button class="${cls}" data-${attr}="${value}" aria-pressed="${on}" ${off ? 'disabled' : ''} ${title ? `title="${title}"` : ''}>${body}</button>`;
  const brushes = have.map((id) => opt('brush', id, mine.brush === id, `<b>${LOOKS[id].short}</b>`)).join('');
  const palettes = have.map((id) => opt('colors', id, mine.from === id, `${swatches(LOOKS[id].palette)}<small>${LOOKS[id].name}</small>`)).join('');
  const borrowed = hung.map((a) => opt('colors', a.id, mine.from === a.id, `<img src="${a.src}" alt="${esc(a.name)}" loading="lazy">`, '', 'opt thumb', esc(a.name))).join('');
  const frames = FRAME_ORDER.map((id) => { const f = FRAMES[id], short = f.golds - golds; return opt('frame', id, mine.frame === id, f.name, short > 0 ? tr`Hang ${plural(short, 'more painting')} in gold` : ''); }).join('');
  const rings = FRAMES[mine.frame].rings ?? mineLook.table.frame;
  return pageHtml(tr`Looks`, { id: 'home', label: tr`Close` }, `<div class="row looks">${cards}</div>
    <section class="studio" aria-label="${tr`Studio`}">
      <h3>${tr`Studio`} <small>${tr`mix a look of your own. It is worn as you change it`}</small></h3>
      <div class="studio-body">
        <figure class="easel"><img id="studio-view" src="${miniOf(mine.brush, mine.colors, mine.seed)}" alt="${tr`Your look`}" style="${frameCss(rings, 0.32)}" ${worn === 'mine' ? 'class="worn"' : ''}>
          <figcaption>${swatches(mine.colors)}<span>${worn === 'mine' ? tr`In use` : `<button class="link" data-wear="mine">${tr`Wear it`}</button>`}</span></figcaption></figure>
        <div class="knobs">
          <div class="knob"><label>${tr`Brushwork`}</label><div class="opts">${brushes}</div></div>
          <div class="knob"><label>${tr`Colours`} <small>${tr`from a look, or from any painting you have hung`}</small></label><div class="opts">${palettes}</div>${borrowed ? `<div class="opts borrowed">${borrowed}</div>` : `<small class="hint">${tr`Hang paintings in the campaign to borrow their colours.`}</small>`}</div>
          <div class="knob"><label>${tr`Frame`} <small>${tr`${plural(golds, 'painting')} hung in gold`}</small></label><div class="opts">${frames}</div></div>
          <div class="row"><button class="quiet" id="repaint">${tr`Paint it again`}</button><button class="quiet" id="surprise">${tr`Surprise me`}</button></div>
        </div>
      </div>
    </section>`, { sub: `<p class="page-sub">${tr`Each boss you defeat in the campaign hands you the next look.`}</p>` });
}
