// The tutorial is learned by playing, in any order, and never waits for a button. A bot plays each of its paintings over
// many seeds, never pressing Show me, and must always reach the end; and the coach never speaks of what isn't on screen.
import { describe, expect, it } from 'vitest';
import { Round, type GameEvent } from '../src/core/round';
import { bossOf, gentle } from '../src/core/items';
import { Lessons, LESSONS, MARKS, NO_STROKES, PATIENCE, SCENES, TITLES, line, marked, need, nudge, partners, parts, plan, tend, words, type LessonId, type Seen } from '../src/core/teach';
import { ACT_BOSS, ACT_STRENGTH, PARTS } from '../src/tutorial';
import type { Cluster } from '../src/core/clusters';

/** A tiny seeded random. */
const rng = (seed: number) => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };

/** A painting of the tutorial as the game sets it out; another seed only changes how the bot plays. */
const boardOf = (part: number) => { const { seed, order, bonus } = SCENES[part]!, { rows, cols } = PARTS[part]!; return { rows, cols, seed, ...(order ? { order } : {}), ...(bonus ? { bonus } : {}) }; };
function round(part: number): Round {
  const p = PARTS[part]!, crows = bossOf(ACT_BOSS)!;
  const r = new Round({
    board: boardOf(part), time: p.time || 60, target: p.target, curios: [], boss: null, memo: {},
    ...(part === 2 ? { rules: gentle(crows, ACT_STRENGTH), by: crows.by } : {}), ...(part < 2 ? { start: { strokeEvery: NO_STROKES } } : {}),
  });
  r.running = true;
  return r;
}
const drop = (r: Round, c: Cluster, x: number, y: number): GameEvent[] => { r.table.move(c, x, y); return r.drop(c); };

interface Outcome { done: boolean; timeUp: boolean; moves: number; redeals: number; fetched: number; /** Marks given, not earned. */ given: number; whole: boolean }
/**
 * Plays one painting of the tutorial as a player would, now on the step, now anywhere: places, joins, parks, wrong drops,
 * pauses. What the coach does for the table (a mark, a new board, the next board after a finished painting) is done
 * here too. Show me is never pressed.
 */
function play(part: number, seed: number, careful: number): Outcome {
  const rand = rng(seed), pick = <T>(xs: readonly T[]): T | undefined => xs[Math.floor(rand() * xs.length)];
  const p = PARTS[part]!, L = new Lessons(part);
  const r = round(part), scene = SCENES[part]!;
  let supplies = part === 2 ? 1 : 0, redeals = 0, fetched = 0, given = 0;
  const redeal = () => { expect(r.complete, 'a painting is never taken away unfinished').toBe(true); redeals++; r.loadBoard(boardOf(part)); r.running = true; };
  const end = (done: boolean, timeUp: boolean, moves: number): Outcome => ({ done, timeUp, moves, redeals, fetched, given, whole: r.complete });
  for (let moves = 0; moves < 600; moves++) {
    L.look(r, supplies);
    if (L.done) return end(true, false, moves);
    if (r.over) return end(false, true, moves);
    const id = L.id!;
    tend(r, part, id);
    const needs = need(r, id, supplies, scene);
    if (needs === 'mark') { expect(r.grant(MARKS[id]![0]!), 'a mark can be given').not.toBeNull(); given++; }
    else if (needs === 'fetch') {
      fetched++;
      const before = r.loose().filter((c) => c.members.length > 1).length;
      r.fetch(plan(r, id, scene)!.cells);
      expect(need(r, id, supplies, scene), 'what was missing is on the table').toBe('ok');
      expect(r.loose().filter((c) => c.members.length > 1).length, 'joined pieces are left alone').toBe(before);
    }
    else if (needs === 'wait' && r.complete) redeal();
    const loose = r.loose(), events: GameEvent[] = [];
    const home = (c: Cluster | undefined) => { if (c) events.push(...drop(r, c, 0, 0)); };
    const join = (c: Cluster | undefined, within?: ReadonlySet<number>) => { const to = c && pick(partners(r, c, within)); if (c && to) events.push(...drop(r, c, to.x, to.y)); };
    if (rand() < careful) { // the step, as the coach shows it
      const kinds = MARKS[id];
      if (needs === 'rest') home(loose[0]);
      else if (id === 'supply') { const e = r.use('knife'); if (e) { supplies = 0; L.used(); events.push(...e); } }
      else if (kinds) home(marked(r, kinds) ?? undefined);
      else if (id === 'join') join(pick(loose.filter((c) => partners(r, c).length)));
      else if (id === 'palette') { const j = loose.find((c) => c.members.length > 1); if (j) home(j); else join(pick(loose.filter((c) => partners(r, c).length))); }
      else if (id === 'block' || id === 'five') { const b = plan(r, id, scene), cs = b && !b.boxed.length ? parts(r, b) : []; if (cs.length === 1) home(cs[0]); else if (cs.length) join(pick(cs), new Set(b!.cells)); }
      else home(scene.first?.[id]?.map((q) => loose.find((c) => c.members.length === 1 && c.members[0] === q)).find(Boolean) ?? pick(loose));
    } else { // anything at all
      const c = pick(loose), what = rand();
      if (!c) { /* nothing loose */ }
      else if (what < 0.25) home(c);
      else if (what < 0.45) join(c);
      else if (what < 0.6) events.push(...drop(r, c, -1 - rand() * 2, rand() * 2)); // parked, or dropped in a wrong place
      else if (what < 0.75) events.push(...drop(r, c, Math.floor(rand() * 3) - 1, Math.floor(rand() * 3) - 1)); // a near miss
      else if (what < 0.8 && supplies) { const e = r.use('knife'); if (e) { supplies = 0; L.used(); events.push(...e); } }
    }
    if (!p.time) r.clock = 1000; // no clock: the game sets it to 1 every frame
    events.push(...r.tick(rand() < 0.1 ? 5 : 0.4)); // now and then a long think
    L.see(events);
    if (events.some((e) => e.type === 'painting') && !L.done) redeal(); // the tutorial's paintings never run out
  }
  return end(false, false, 600);
}

describe('the paintings set out by hand', () => {
  it('lay out the same table every time', () => {
    for (const part of [0, 1, 2]) {
      const [a, b] = [round(part), round(part)].map((r) => r.loose().map((c) => [c.members[0], c.x, c.y]));
      expect(a).toEqual(b);
    }
  });
  it('order names every piece once', () => {
    SCENES.forEach((s, i) => { if (s.order) expect([...s.order].sort((a, b) => a - b)).toEqual(Array.from({ length: PARTS[i]!.rows * PARTS[i]!.cols }, (_, k) => k)); });
  });
  it('offer the first step of each painting at once, with nothing to fetch', () => {
    for (const part of [0, 1, 2]) expect(need(round(part), LESSONS[part]![0]!, 1, SCENES[part])).toBe('ok');
    expect(plan(round(1), 'block', SCENES[1])!.cells.sort((a, b) => a - b)).toEqual([0, 1, 6, 7]);
  });
  it('painting 2, played as shown: each bonus piece is earned, then set off, and the painting ends finished', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const o = play(1, seed, 1);
      expect(o, `seed ${seed}`).toMatchObject({ done: true, redeals: 0, fetched: 0, given: 0, whole: true });
    }
  });
  it('a Stroke comes only on its own step', () => {
    const r = round(1);
    tend(r, 1, 'block');
    for (const p of [0, 7, 1]) expect(drop(r, r.table.clusterOf(p), 0, 0).some((e) => e.type === 'special')).toBe(false);
    tend(r, 1, 'fits');
    expect(r.fitsMade).toBe(0);
    const marks = [2, 12, 18, 13].map((p) => drop(r, r.table.clusterOf(p), 0, 0).filter((e) => e.type === 'special').length);
    expect(marks).toEqual([0, 0, 0, 1]);
  });
  it('a block broken by placing one of its pieces: another is brought out, on the same painting', () => {
    const r = round(1), board = r.board;
    for (const p of [0, 12]) drop(r, r.table.clusterOf(p), 0, 0);
    expect(need(r, 'block', 0, SCENES[1])).toBe('fetch');
    const e = r.fetch(plan(r, 'block', SCENES[1])!.cells);
    expect(e[0]).toMatchObject({ type: 'fetched' });
    expect(need(r, 'block', 0, SCENES[1])).toBe('ok');
    expect(r.board).toBe(board);
    expect(r.loose().length).toBeLessThanOrEqual(8);
  });
});

describe('the tutorial bot', () => {
  for (const [part, careful] of [[0, 0.5], [0, 0.15], [1, 0.5], [1, 0.2], [2, 0.5], [2, 0.2]] as const) {
    it(`finishes painting ${part + 1} on every seed, playing ${careful >= 0.5 ? 'half on the step' : 'mostly anywhere'}`, () => {
      const stuck: string[] = [];
      let finished = 0;
      for (let seed = 1; seed <= 220; seed++) {
        const o = play(part, seed, careful);
        if (part < 2) expect(o.whole, `seed ${seed} ends on a finished painting`).toBe(true);
        if (o.done) finished++;
        else if (!(part === 2 && o.timeUp)) stuck.push(`seed ${seed}: ${o.moves} moves`); // the third painting's clock may run out: Try again
      }
      expect(stuck).toEqual([]);
      expect(finished, 'most players finish').toBeGreaterThan(careful >= 0.5 ? 200 : 150);
    });
  }
});

describe('lessons', () => {
  it('learns in any order: placing joined pieces first teaches the join and the palette too', () => {
    const L = new Lessons(0);
    L.see([{ type: 'slam', pieces: [1, 2], size: 2, chips: 40, mult: 2, gained: 80, grade: '', blasts: [] } as unknown as GameEvent]);
    expect([...L.known].sort()).toEqual(['join', 'palette', 'place']);
    expect(L.id).toBe('quick');
  });
  it('a bonus piece set off by another one has shown nothing: its step stays', () => {
    const L = new Lessons(1), slam = (pieces: number[], blasts: object[]) => ({ type: 'slam', pieces, size: 1, chips: 1, mult: 1, gained: 1, grade: '', blasts }) as unknown as GameEvent;
    L.see([slam([2, 3, 4], [{ piece: 2, kind: 'bomb', targets: [3] }, { piece: 3, kind: 'col', targets: [4] }])]);
    expect([L.known.has('splash'), L.known.has('stroke')]).toEqual([true, false]);
    L.see([slam([5, 6], [{ piece: 5, kind: 'col', targets: [6] }])]);
    expect(L.known.has('stroke')).toBe(true);
  });
  it('lets a slow hand past the quick step', () => {
    const L = new Lessons(0);
    for (const id of ['place', 'join', 'palette'] as LessonId[]) L.known.add(id);
    for (let i = 0; i < PATIENCE; i++) L.see([{ type: 'join', grade: '' } as unknown as GameEvent]);
    expect(L.known.has('quick')).toBe(true);
  });
  it('a painting finished early does not count: it is set out again, and the last one is finished too', () => {
    for (const part of [0, 1]) for (const id of LESSONS[part]!) {
      const L = new Lessons(part);
      for (const k of LESSONS[part]!) { if (k === id) break; L.known.add(k); }
      L.see([{ type: 'painting', bonus: 0, flawless: true }]);
      expect(L.done, `${part} ${id}`).toBe(id === 'finish');
    }
  });
  it('the goal of the third painting ends it, even before a supply is used', () => {
    const L = new Lessons(2);
    L.see([{ type: 'target' }]);
    expect(L.done).toBe(true);
  });
  it('with no supply held there is nothing to learn about supplies', () => {
    const L = new Lessons(2);
    L.look(round(2), 0);
    expect(L.id).toBe('goal');
  });
});

describe('what the coach says', () => {
  const ids = Object.keys(TITLES) as LessonId[];
  const all: Seen[] = [];
  for (const outline of [false, true]) for (const joined of [false, true]) for (const desktop of [false, true]) for (const ready of [false, true]) for (const rest of [false, true]) all.push({ outline, joined, desktop, ready, rest, target: 1000 });

  it('one line a step, 12 words at most, with a word in bold', () => {
    for (const id of ids) for (const s of all) {
      const l = line(id, s);
      expect(words(l), `${id}: ${l}`).toBeLessThanOrEqual(12);
      expect(l).toMatch(/<b>[^<]+<\/b>/);
    }
  });
  it('never names an outline or a glow while none is drawn', () => {
    for (const id of ids) for (const s of all.filter((x) => !x.outline)) expect(line(id, s), id).not.toMatch(/outline|glow/i);
    for (const n of ['miss', 'other', 'count', 'fetched', 'park', 'mark', 'crow', 'early'] as const) {
      const said = nudge(n, { outline: false });
      if (said) expect(said, n).not.toMatch(/outline|glow/i);
    }
  });
  it('nudges are short too', () => {
    for (const n of ['miss', 'other', 'count', 'fetched', 'park', 'mark', 'crow', 'early'] as const) for (const outline of [false, true]) {
      const said = nudge(n, { outline });
      if (said) expect(words(said), said).toBeLessThanOrEqual(12);
    }
  });
  it('uses no words from cards games', () => {
    for (const id of ids) for (const s of all) expect(line(id, s)).not.toMatch(/\b(chips?|pot|hand|deck|poker|bet)\b/i);
  });
});
