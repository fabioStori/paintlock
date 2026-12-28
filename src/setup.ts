// The start of a campaign, in steps (v0.114): which paintings, which painter, a seal, how hard. Each step fits the screen and never scrolls:
// pictures to pick from, and one panel that tells about the one looked at. Closed things can be looked at too: the panel says how they open.
import { tr } from './i18n';
import { STANDARD, type Art, type Campaign } from './core/campaign';
import { COLLECTIONS, collection, EXHIBITION, EXHIBITION_OPENS, exhibitionOpen, paintingsIn, themedWon, type Collection } from './core/collections';
import { DIFFICULTIES, RULE_NAMES, ruleValue, STEP_ADDS, stepName, STEPS, TOP_STEP } from './core/difficulty';
import { booster, curio, shelfOf, SHELVES, shelvesOf } from './core/items';
import { counted, deedSoFar, missing, NO_FEATS, STARTS, type Feats, type Start, type StartId } from './core/starts';
import { sealOf, traitOf } from './core/traits';
import { esc, lower, list, routeHtml, rulesText, sealMark, textOf } from './cards';
import { CROSS, tile } from './icons';
import { choiceRules, notesOf, type BeginWith, type Choice, type Frame } from './store';

export type StepId = 'paintings' | 'painter' | 'seal' | 'difficulty';
/** The steps in order, each with its question. */
export const SETUP_STEPS: readonly (readonly [StepId, string, string])[] = [
  ['paintings', tr`Paintings`, tr`What will you paint?`],
  ['painter', tr`Painter`, tr`How do you begin?`],
  ['seal', tr`Seal`, tr`Which seal will you carry?`],
  ['difficulty', tr`Difficulty`, tr`How hard will it be?`],
];
/** What the setup needs to know: the presets open, the tools kept, those opened since last time, and the points for Custom (false: nothing to pack yet). */
export interface Begins { open: readonly StartId[]; owned: readonly string[]; fresh?: readonly StartId[]; points?: number | false; /** Collections won, for the seals and the Exhibition. */ won?: readonly string[]; /** The highest step of the ladder open. */ top?: number; /** The highest step won with each way of beginning. */ best?: Record<string, number>; /** Collections not yet open (v0.109). */ closed?: readonly string[]; /** Collections opened by a choice and not yet played: marked New. */ newly?: readonly string[]; /** Whether a campaign's shop can offer a tool now (its school open). */ canKeep?: (tool: string) => boolean; /** What has been done, for the presets' deeds. */ feats?: Feats }

const LEVEL_CHOICES: readonly (readonly [number, string, string])[] = [[3, tr`3 levels`, tr`The usual: the painting a part at a time.`], [2, tr`2 levels`, tr`The first two parts together on a clock 10% shorter, then the last. Goals 10% lower.`], [1, tr`1 level`, tr`The whole painting on one clock, 20% shorter. Goals 35% lower.`]];
const ALL = [...COLLECTIONS, EXHIBITION];
const NEW = ` <i class="new-mark">${tr`New`}</i>`;

/** One picture to pick: chosen, open, or closed (it can still be looked at). */
const pickHtml = (key: string, id: string, name: string, pic: string, on: boolean, shut: boolean, seen: boolean, fresh = false): string =>
  `<button class="setup-pick${shut ? ' closed' : ''}${seen ? ' seen' : ''}" data-${key}="${id}" aria-pressed="${on}" aria-label="${esc(name)}${shut ? tr`, not open yet` : fresh ? tr`, new` : ''}" title="${esc(name)}">${pic}<b>${esc(name)}</b>${fresh ? '<i class="new-dot" aria-hidden="true"></i>' : ''}</button>`;
const panel = (kicker: string, name: string, body: string, pic = ''): string => `<section class="setup-tell" aria-live="polite">${pic}<div><span class="kicker">${kicker}</span><h3>${name}</h3>${body}</div></section>`;
const opens = (how: string): string => `<p class="opens">${tr`<b>Opens:</b> ${how}`}</p>`;

function paintings(c: Campaign, pick: Choice, hung: Record<string, Frame>, base: string, b: Begins, seen: string): string {
  const won = b.won ?? [], ready = exhibitionOpen(won), n = Math.min(EXHIBITION_OPENS, themedWon(won).length);
  const listOf = (x: Collection): readonly Art[] => (x.id === EXHIBITION.id ? c.art : paintingsIn(x.id, c.art).map((i) => c.art[i]!));
  // each collection shows a painting of its own, one you hung if there is one: no two tiles the same picture
  const faces = new Map<string, Art>(), shown = new Set<string>();
  for (const x of [...ALL].sort((p, q) => listOf(p).length - listOf(q).length)) { // the small collections choose first
    const l = listOf(x).filter((a) => !shown.has(a.id)), one = l.find((a) => hung[a.id]) ?? l[0] ?? listOf(x)[0]!;
    faces.set(x.id, one);
    shown.add(one.id);
  }
  const face = (x: Collection) => faces.get(x.id)!;
  const shut = (x: Collection) => (x.id === EXHIBITION.id ? !ready : !!b.closed?.includes(x.id));
  const img = (x: Collection) => `<img src="${base}${face(x).file}" alt="" draggable="false">`;
  const picks = ALL.map((x) => pickHtml('theme', x.id, x.name, img(x), x.id === pick.collection, shut(x), x.id === seen, b.newly?.includes(x.id))).join('');
  const at = ALL.find((x) => x.id === seen) ?? ALL[0]!, way = traitOf(at.id), l = listOf(at), done = l.filter((a) => hung[a.id]).length;
  const told = at.id === EXHIBITION.id
    ? `<p>${tr`${esc(EXHIBITION.text)}. Each act’s boss is from its own collection, and painting 10 closes it.`}</p>${ready ? (won.includes(EXHIBITION.id) ? `<p class="count"><b class="step-won">${tr`Won`}</b></p>` : '') : opens(tr`win a campaign in ${EXHIBITION_OPENS} different collections (${n} of ${EXHIBITION_OPENS} collections won)`)}`
    : `<p>${esc(at.text)}.</p>${way ? `<p class="way"><b>${esc(way.name)}:</b> ${esc(way.text)}.</p>` : `<p class="way">${tr`The usual rules, with no way of its own.`}</p>`}${shut(at) ? opens(tr`your choice after a campaign, won or lost`) : `<p class="count">${tr`${done} of ${l.length} hung`}${at.notes ? tr` · notes ${notesOf(at)} of ${at.notes.length}` : ''}</p>`}`;
  return `<div class="picks-grid themes">${picks}</div>${panel(at.kind === 'All' ? (at.id === EXHIBITION.id ? tr`The end of the road` : tr`Every collection`) : ({ Artist: tr`By artist`, Colour: tr`By colour`, Style: tr`By style`, Subject: tr`By subject` } as Record<string, string>)[at.kind] ?? '', `${esc(at.name)}${b.newly?.includes(at.id) ? NEW : ''}`, told, img(at))}`;
}

const BARE = '<svg class="setup-mark" viewBox="0 0 40 40" aria-hidden="true"><path d="M13 36 20 4l7 32M12 30h16" fill="none" stroke="#8a5a2c" stroke-width="2.6" stroke-linecap="round"/><rect x="8" y="9" width="24" height="17" rx="1.5" fill="#fbf8f0" stroke="#c9962b" stroke-width="2.2"/></svg>';
const BOX = '<svg class="setup-mark" viewBox="0 0 40 40" aria-hidden="true"><rect x="5" y="14" width="30" height="19" rx="3" fill="#a9713a" stroke="#6f4520" stroke-width="2"/><path d="M15 14v-4h10v4" fill="none" stroke="#6f4520" stroke-width="2.4"/><circle cx="12.5" cy="23.5" r="3" fill="#b8323e"/><circle cx="20" cy="23.5" r="3" fill="#f2c94c"/><circle cx="27.5" cy="23.5" r="3" fill="#2f5a8a"/></svg>';
/** The mark of the highest step won with a way of beginning. */
const stepWon = (b: Begins, id: string): string => (b.best?.[id] ? `<p class="count"><b class="step-won">${tr`Won to Step ${b.best[id]}`}</b></p>` : '');
/** How a closed preset opens: its tools kept, or its deed, with how far. */
function howOpens(s: Start, b: Begins): string {
  // a tool whose school is still closed (v0.109) cannot be kept yet: the school to choose first is named
  const need = missing(s, b.owned), shut = [...new Set(need.filter((id) => b.canKeep && !b.canKeep(id)).map((id) => SHELVES[shelvesOf(id)[0] ?? shelfOf(id)].name))];
  const deed = s.deed ? `${tr`; or `}${esc(lower(s.deed.text))}${counted(s) ? tr` (${deedSoFar(s, b.feats ?? NO_FEATS)} of ${s.deed.need})` : ''}` : '';
  return tr`keep ${esc(list(need.map((id) => curio(id).name)))} in your paintbox${shut.length ? shut.length > 1 ? tr`, once ${esc(list(shut))} are open` : tr`, once ${esc(list(shut))} is open` : ''}${deed}`;
}
function painter(pick: Choice, b: Begins, seen: string): string {
  const custom = b.points !== false && b.points !== undefined, pic = (s: Start) => tile(s.tools[0]!, s.polish?.[s.tools[0]!] ?? 1, false);
  const picks = [pickHtml('start', 'none', tr`Bare canvas`, BARE, pick.start === null, false, seen === 'none'),
    ...STARTS.map((s) => pickHtml('start', s.id, s.name.replace(/^(The|O|A) /, ''), pic(s), pick.start === s.id, !b.open.includes(s.id), seen === s.id, b.fresh?.includes(s.id))),
    pickHtml('start', 'custom', tr`Custom`, BOX, pick.start === 'custom', !custom, seen === 'custom')].join('');
  const s = STARTS.find((x) => x.id === seen);
  const tell = s
    ? panel(esc(s.suits), `${esc(s.name)}${b.fresh?.includes(s.id) ? NEW : ''}`, `<ul class="kit${b.open.includes(s.id) ? '' : ' names'}">${s.tools.map((id) => `<li>${tile(id, s.polish?.[id] ?? 1, false)}<span><b>${esc(curio(id).name)}</b> <span class="does">${textOf(curio(id), true, s.polish?.[id] ?? 1)}</span></span></li>`).join('')}</ul>${s.supplies ? `<p>${tr`With ${esc(list(s.supplies.map((id) => booster(id).name)))} in the supplies.`}</p>` : ''}${s.rule ? `<p class="way">${tr`<b>Its rule:</b> ${esc(s.rule)}.`}</p>` : ''}${b.open.includes(s.id) ? stepWon(b, s.id) : opens(howOpens(s, b))}`)
    : seen === 'custom'
      ? panel(tr`Your paintbox`, tr`Custom`, `<p>${tr`Pack your paintbox: spend points on tools you have kept, supplies and coins. No rule of its own.`}</p>${custom ? `<p class="count">${tr`${b.points} points to spend`}</p>${stepWon(b, 'custom')}` : opens(tr`finish a campaign, won or lost, to keep tools for it`)}`)
      : panel(tr`Nothing to begin with`, tr`Bare canvas`, `<p>${tr`No tools yet: buy them all in the shop, after each painting.`}</p>${stepWon(b, 'bare')}`);
  return `<div class="picks-grid painters">${picks}</div>${tell}`;
}

const SEALED = COLLECTIONS.filter((x) => sealOf(x.id));
function seals(pick: Choice, b: Begins, seen: string): string {
  const won = b.won ?? [], shut = (id: string) => !won.includes(id) || id === pick.collection, any = SEALED.some((x) => won.includes(x.id));
  const picks = [pickHtml('seal', 'none', tr`No seal`, '<span class="no-seal" aria-hidden="true"></span>', !pick.seal, false, seen === 'none'),
    ...SEALED.map((x) => pickHtml('seal', x.id, x.name, sealMark(x.id), pick.seal === x.id, shut(x.id), seen === x.id))].join('');
  const s = sealOf(seen);
  const tell = s
    ? panel(tr`The seal of`, esc(collection(seen).name), `<p class="way"><b>${esc(s.name)}:</b> ${esc(s.text)}.</p>${!won.includes(seen) ? opens(tr`win a campaign in ${esc(collection(seen).name)}`) : seen === pick.collection ? `<p>${tr`You are painting this collection: its way is already in full, so its seal rests.`}</p>` : ''}`)
    : panel(any ? tr`The campaign as it is` : tr`None yet`, tr`No seal`, `<p>${tr`Win a campaign in a collection and its seal is yours. A seal lends that collection’s way to a campaign in another, lighter: a small give and a small take.`}</p>`);
  return `<div class="picks-grid seals">${picks}</div>${tell}`;
}

function difficulty(pick: Choice, b: Begins): string {
  const rules = choiceRules(pick), top = b.top ?? 0, step = pick.step;
  const tabs = DIFFICULTIES.filter((d) => d.id !== 'master').map((d) => `<button class="tab" data-level="${d.id}" aria-pressed="${d.id === pick.difficulty}">${d.id === 'studio' ? tr`The ladder` : d.name}</button>`).join('');
  const body = pick.difficulty === 'studio'
    ? `<div class="ladder"><div class="stock step"><button data-climb="-1" ${step > 0 ? '' : 'disabled'} aria-label="${tr`A step lower`}">−</button><span><b>${stepName(step)}</b><small>${step ? tr`Adds: ${esc(STEP_ADDS[step - 1]!)}` : tr`The usual rules`}</small></span><button data-climb="1" ${step < top ? '' : 'disabled'} aria-label="${tr`A step higher`}">+</button></div><p class="count">${step === top ? (top < TOP_STEP ? tr`Win a campaign here to open Step ${top + 1}: ${esc(lower(STEP_ADDS[top]!))}` : tr`The top step`) : tr`Step ${top} is open`}</p><p class="rules">${rulesText(rules)}</p></div>`
    : pick.difficulty === 'own'
      ? `<div class="rules own" tabindex="-1">${(Object.keys(STEPS) as (keyof typeof STEPS)[]).map((k) => {
        const [least, most, by] = STEPS[k], v = rules[k];
        return `<div class="stock step"><span><b>${ruleValue(k, v)}</b><small>${RULE_NAMES[k]}</small></span><button data-rule="${k},${-by}" ${v > least ? '' : 'disabled'} aria-label="${tr`${RULE_NAMES[k]}: less`}">−</button><button data-rule="${k},${by}" ${v < most ? '' : 'disabled'} aria-label="${tr`${RULE_NAMES[k]}: more`}">+</button></div>`;
      }).join('')}</div>`
      : `<div class="easy"><p>${esc(DIFFICULTIES[0]!.text)}.</p><p class="rules">${rulesText(rules)}</p></div>`;
  return `<div class="hard"><div class="tabs" role="group" aria-label="${tr`Difficulty`}">${tabs}</div>${body}
    <div class="parts"><h4>${tr`Levels a painting`}</h4><div class="tabs" role="group" aria-label="${tr`Levels a painting`}">${LEVEL_CHOICES.map(([n, name]) => `<button class="tab" data-levels="${n}" aria-pressed="${n === pick.levels}">${name}</button>`).join('')}</div><p class="count${pick.levels === 3 ? ' usual' : ''}">${LEVEL_CHOICES.find(([n]) => n === pick.levels)![2]}</p><p class="setup-sum">${esc([chosen('paintings', pick), chosen('painter', pick), pick.seal ? tr`Seal: ${chosen('seal', pick)}` : tr`No seal`].join(' · '))}</p></div></div>`;
}

/** The campaign in four lines, before the first one and whenever it is asked for. */
function how(c: Campaign): string {
  return `<div class="setup-how">${routeHtml(c)}<dl class="plain"><dt>${tr`Aim`}</dt><dd>${tr`Hang <b>${STANDARD.length} paintings</b>, one after another. Those marked ♛ are bosses.`}</dd>
    <dt>${tr`Goals`}</dt><dd>${tr`Out of time? The holes are filled in grey and you play on. But <b>miss the painting’s goal and the campaign ends.</b>`}</dd>
    <dt>${tr`Between`}</dt><dd>${tr`Spend what you earned on tools and supplies in the shop.`}</dd>
    <dt>${tr`You keep`}</dt><dd>${tr`The gallery, your looks, and <b>a tool for your paintbox</b>, one more for each boss beaten.`}</dd></dl><button class="quiet" data-guide>${tr`More in the guide`}</button></div>`;
}

/** What each step says has been chosen. */
function chosen(id: StepId, pick: Choice): string {
  if (id === 'paintings') return (ALL.find((x) => x.id === pick.collection) ?? ALL[0]!).name;
  if (id === 'painter') return pick.start === 'custom' ? tr`Custom` : STARTS.find((s) => s.id === pick.start)?.name ?? tr`Bare canvas`;
  if (id === 'seal') return pick.seal ? collection(pick.seal).name : tr`No seal`;
  return pick.difficulty === 'studio' ? tr`Step ${pick.step}` : DIFFICULTIES.find((d) => d.id === pick.difficulty)!.name;
}
/** What is looked at when a step opens: what is chosen in it. */
export const chosenKey = (at: StepId, pick: Choice): string => (at === 'paintings' ? pick.collection : at === 'painter' ? (pick.start as BeginWith) ?? 'none' : at === 'seal' ? pick.seal ?? 'none' : '');

export function setupHtml(c: Campaign, pick: Choice, hung: Record<string, Frame>, base: string, b: Begins, at: StepId | 'how', seen: string): string {
  const i = SETUP_STEPS.findIndex(([id]) => id === at), last = i === SETUP_STEPS.length - 1, go = pick.start === 'custom' ? tr`Pack your paintbox` : last ? tr`Start` : tr`Start now`;
  const body = at === 'how' ? how(c) : at === 'paintings' ? paintings(c, pick, hung, base, b, seen) : at === 'painter' ? painter(pick, b, seen) : at === 'seal' ? seals(pick, b, seen) : difficulty(pick, b);
  return `<div class="setup" data-at="${at}">
    <header><h2>${tr`New campaign`}</h2><button class="shut" id="home" aria-label="${tr`Back to the menu`}" title="${tr`Back to the menu`}">${CROSS}</button></header>
    <nav class="setup-steps" aria-label="${tr`Steps`}">${SETUP_STEPS.map(([id, name], n) => `<button data-to="${id}"${id === at ? ' aria-current="step"' : ''}><i aria-hidden="true">${n + 1}</i><span><b>${name}</b><small>${esc(chosen(id, pick))}</small></span></button>`).join('')}</nav>
    <p class="setup-ask">${at === 'how' ? tr`How a campaign works` : SETUP_STEPS[i]![2]}</p>
    <div class="setup-body">${body}</div>
    <div class="setup-foot">${i > 0 ? `<button class="quiet" data-go="-1">${tr`Back`}</button>` : at === 'how' ? '' : `<button class="quiet" data-to="how">${tr`How it works`}</button>`}<button class="${last ? 'big-btn' : 'quiet'}" id="go">${go}</button>${last ? '' : `<button class="big-btn" data-go="1">${at === 'how' ? tr`Choose` : tr`Next‹button›`}</button>`}</div></div>`;
}