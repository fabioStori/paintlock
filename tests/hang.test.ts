// v0.124: after the goal the player hangs the painting when they like, or paints on; and what came with it.
import { readFileSync } from 'node:fs';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { BOLD, Campaign, END_PAY, HOOK, TUTORIAL_ART, type Art } from '../src/core/campaign';
import { makeLayout } from '../src/core/layout';
import { Round, type GameEvent, type RoundSpec } from '../src/core/round';
import { Run } from '../src/core/run';
import { toolState } from '../src/core/tool-state';

const art = JSON.parse(readFileSync('public/puzzles/puzzles.json', 'utf8')) as Art[];
const kind = <T extends GameEvent['type']>(events: GameEvent[], type: T) => events.find((e) => e.type === type) as Extract<GameEvent, { type: T }> | undefined;
const make = (over: Partial<RoundSpec> = {}) => {
  const l = makeLayout(3, 4), cells = [[0, 1, 4, 5], [2, 3, 6, 7], [8, 9, 10, 11]];
  const r = new Round({ board: { rows: 3, cols: 4, seed: 5, layout: l }, time: 0, target: 1, settle: 'ask', curios: [], boss: null, memo: {}, levels: cells.map((c, i) => ({ cells: c, time: 40, ...(i < 2 ? { pace: 100 } : {}) })), ...over });
  r.running = true;
  return r;
};
const place = (r: Round, p: number, x = 0.1, y = 0) => { const c = r.table.clusterOf(p); r.table.move(c, x, y); return r.drop(c); };
const clear = (r: Round) => { let out: GameEvent[] = []; while (!r.between && !r.over) out = place(r, r.loose()[0]!.members[0]!); return out; };
const finish = (r: Round) => { clear(r); while (!r.over) { r.nextLevel(); clear(r); } };

describe('after the goal', () => {
  it('the painting goes on until the player hangs it, and hanging pays the time left', () => {
    const r = make(), out = place(r, 0);
    expect(kind(out, 'target')).toBeTruthy();
    expect(kind(out, 'settled')).toBeUndefined();
    expect([r.over, r.hangable]).toEqual([false, true]);
    expect(kind(r.hang(), 'settled')!.pieces).toHaveLength(11);
    expect([r.over, r.hangable, r.painted, r.secondsLeft, r.patched.length]).toEqual([true, false, false, 120, 0]);
    expect(r.hang()).toEqual([]);
  });

  it('cannot be hung before the goal, nor while a level is changing', () => {
    const r = make({ target: 1e9 });
    place(r, 0);
    expect([r.hangable, r.hang()]).toEqual([false, []]);
    const later = make();
    clear(later);
    expect([later.between, later.hang()]).toEqual([true, []]);
    later.nextLevel();
    expect(kind(later.hang(), 'settled')).toBeTruthy();
  });

  it('painting it to the end by hand is known, and never pays less time than hanging it at once', () => {
    const r = make();
    place(r, 0); r.tick(12);
    finish(r);
    expect([r.over, r.painted, r.leftOut.length, r.settled]).toEqual([true, true, 0, false]);
    expect(r.secondsLeft).toBeGreaterThanOrEqual(120);
  });

  it('a clock that runs out greys nothing: the missing pieces place themselves, but it is not painted to the end', () => {
    const r = make();
    place(r, 0);
    const e = kind(r.tick(60), 'level')!;
    expect(e).toMatchObject({ eased: true, missing: 3 });
    expect(kind(r.patch(), 'patch')).toMatchObject({ eased: true });
    expect([r.patched.length, r.leftOut.length]).toEqual([0, 3]);
    r.nextLevel();
    finish(r);
    expect([r.over, r.painted, r.patched.length]).toEqual([true, false, 0]);
  });

  it('pieces grey before the goal stay grey, and later mistakes do not count', () => {
    const r = make({ target: 1e6 });
    place(r, 0); r.tick(60); r.patch(); r.nextLevel();
    r.score = 1e6;
    place(r, 2);
    const was = r.faults;
    expect(kind(place(r, 6, 1, 0), 'mistake')).toBeTruthy();
    expect([r.patched.length, r.faults, r.mistakes]).toEqual([3, was, was + 1]);
  });

  it('is picked up again where it was: still to hang, or won and only to be hung', () => {
    const r = make();
    clear(r);
    const next = make({ resume: structuredClone(r.nextPoint()) });
    expect([next.level, next.hangable, next.finished, next.leftOut.length]).toEqual([1, true, false, 0]);
    expect(next.settleUp()).toEqual([]); // the player still chooses
    next.running = true;
    expect(kind(next.hang(), 'settled')).toBeTruthy();
    const won = make({ resume: structuredClone(next.resumePoint()) });
    expect([won.finished, won.targetHit]).toEqual([true, true]);
    expect(kind(won.settleUp(), 'settled')).toMatchObject({ paid: 0 });
    expect(won.score).toBe(next.score);
    expect(won.settleUp()).toEqual([]);
  });

  it('a commission asks for the player’s own hand', () => {
    const r = make();
    (r as unknown as { commission: Set<number> }).commission = new Set([0, 1]);
    place(r, 0);
    r.hang();
    expect([r.commissionDone, r.commissionKept]).toEqual([false, false]);
  });

  it('a mistake with its pieces after the goal does not lose a commission, and the best placement is kept in a save', () => {
    const r = make();
    (r as unknown as { commission: Set<number> }).commission = new Set([1, 4]);
    place(r, 0);
    expect(r.commissionOpen).toBe(true);
    expect(kind(place(r, 4, 1, 0), 'mistake')).toBeTruthy();
    expect([r.spoiled, r.commissionOpen]).toEqual([false, true]);
    clear(r);
    expect([r.commissionKept, r.commissionOpen]).toEqual([true, false]);
    const next = make({ resume: structuredClone(r.nextPoint()) });
    expect([next.bestSlam, next.bestCombo, next.bestCount]).toEqual([r.bestSlam, r.bestCombo, r.bestCount]);
    expect(next.bestSlam).toBeGreaterThan(0);
  });

  it('two players still have it done for them at once', () => {
    const r = make({ settle: true });
    expect(kind(place(r, 0), 'settled')).toBeTruthy();
    expect(r.hangable).toBe(false);
  });
});

describe('what a painting pays', () => {
  const won = (c: Campaign, painted: boolean, pick = 0) => {
    const x = c.choices()[pick]!; c.choose(x);
    const l = c.layout(x), r = new Round({ board: { rows: l.rows, cols: l.cols, seed: c.boardSeed, layout: l }, time: 0, target: x.goal, curios: [], boss: null, memo: {}, settle: 'ask', levels: c.levels(x, Array.from({ length: l.rows * l.cols }, (_, i) => i * 997)) });
    r.score = x.goal; r.targetHit = true; r.painted = painted;
    return c.finish(r);
  };
  it('more when it is painted to the end by hand', () => {
    const hung = won(new Campaign(3, art), false), painted = won(new Campaign(3, art), true);
    expect([hung.pay.end, painted.pay.end]).toEqual([0, END_PAY]);
    expect(painted.pay.total - hung.pay.total).toBe(END_PAY);
  });
  it('more for a bold canvas, whose goal is higher; bosses and the last painting have none', () => {
    let bold = 0;
    for (let seed = 1; seed <= 12; seed++) {
      const c = new Campaign(seed, art);
      for (let i = 0; i < 10; i++) {
        const pair = c.choices(), at = pair.findIndex((x) => x.bold);
        if (at >= 0) {
          bold++;
          expect([c.boss(), c.last, i > 0, pair[at]!.special ?? false]).toEqual([null, false, true, false]);
          expect(pair[at]!.goal / pair[1 - at]!.goal).toBeCloseTo(BOLD.goal, 1);
        }
        const o = won(c, false, Math.max(0, at));
        expect(o.pay.bold).toBe(at >= 0 ? BOLD.coins : 0);
        if (i < 9) c.leaveShop();
      }
    }
    expect(bold).toBeGreaterThan(12);
  });
});

describe('the campaign', () => {
  it('offers two different subjects when it can', () => {
    let alike = 0, all = 0;
    for (let seed = 1; seed <= 30; seed++) { const [a, b] = new Campaign(seed, art).choices(); all++; if (art[a.art]!.subject === art[b.art]!.subject) alike++; }
    expect(alike / all).toBeLessThan(0.1);
  });
  it('a first one leaves the tutorial’s paintings out, and has no rule on its first painting', () => {
    for (const id of TUTORIAL_ART) expect(art.some((a) => a.id === id), id).toBe(true);
    const parts = readFileSync('src/tutorial.ts', 'utf8');
    expect([...parts.matchAll(/ art: '([\w-]+)'/g)].map((m) => m[1]).sort()).toEqual([...TUTORIAL_ART].sort());
    for (let seed = 1; seed <= 8; seed++) {
      const c = new Campaign(seed, art);
      c.useFirst();
      const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), art)!;
      expect(back.first).toBe(true);
      expect(back.choices()).toEqual(c.choices());
      for (const x of c.choices()) expect(TUTORIAL_ART).not.toContain(art[x.art]!.id);
      expect(c.choices().some((x) => x.bold)).toBe(false);
    }
  });
  it('a first one has no boss named after a painting left out, and a save keeps its bosses', () => {
    for (let seed = 1; seed <= 60; seed++) {
      const c = new Campaign(seed, art);
      c.useFirst();
      expect(new Set(c.bosses.map((b) => b.id)).size, `seed ${seed}`).toBe(3);
      for (const b of c.bosses) expect(TUTORIAL_ART, `seed ${seed}`).not.toContain(b.art);
      expect(Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), art)!.bosses.map((b) => b.id)).toEqual(c.bosses.map((b) => b.id));
    }
  });
  it('sells one more hook once, after the first boss, and keeps it', () => {
    const c = new Campaign(4, art);
    c.run.coins = 60;
    expect([c.hookSold, c.buyHook()]).toEqual([false, false]);
    c.index = 3; c.phase = 'shop';
    const room = c.run.toolSlots;
    expect(c.hookSold).toBe(true);
    c.run.coins = HOOK.price - 1;
    expect(c.buyHook()).toBe(false);
    c.run.coins = HOOK.price + 2;
    expect([c.buyHook(), c.run.coins, c.run.toolSlots, c.buyHook()]).toEqual([true, 2, room + 1, false]);
    const back = Campaign.fromJSON(JSON.parse(JSON.stringify(c.toJSON())), art)!;
    expect([back.hook, back.run.toolSlots, back.buyHook()]).toEqual([true, room + 1, false]);
  });
  it('new shelves are never the same two again', () => {
    for (let seed = 1; seed <= 40; seed++) {
      const run = new Run(seed);
      run.coins = 200;
      run.openShop();
      for (let i = 0; i < 6; i++) { const was = [...run.shelves].sort().join(); if (!run.reroll()) break; expect([...run.shelves].sort().join(), `seed ${seed}, time ${i}`).not.toBe(was); }
    }
  });
});

describe('a rule is told once in an act', () => {
  const kept = new Map<string, string>();
  beforeEach(() => { kept.clear(); vi.stubGlobal('localStorage', { getItem: (k: string) => kept.get(k) ?? null, setItem: (k: string, v: string) => void kept.set(k, v), removeItem: (k: string) => void kept.delete(k) }); });
  it('and again in the next, or in another campaign', async () => {
    const { atOf, beforeAt, markTold, rulesAt } = await import('../src/lessons');
    const none: ReadonlySet<never> = new Set();
    const c = new Campaign(6, art);
    c.index = 1;
    const rules = rulesAt(c, none);
    expect(atOf(c)).toBeTruthy();
    expect(rules.length).toBeGreaterThan(0);
    expect(beforeAt(c, none)).toEqual(expect.arrayContaining(rules));
    markTold(c, rules);
    for (const t of rules) expect(beforeAt(c, none)).not.toContain(t);
    c.index = 4; // the next act
    const next = rulesAt(c, none);
    expect(beforeAt(c, none)).toEqual(expect.arrayContaining(next));
    const other = new Campaign(7, art);
    other.index = 1;
    expect(beforeAt(other, none)).toEqual(expect.arrayContaining(rulesAt(other, none)));
  });
});

describe('how each tool stands', () => {
  const on = (id: string, over: Partial<RoundSpec> = {}) => { const r = make({ target: 1e9, curios: [id], ...over }); return { r, now: () => toolState(r, id) }; };
  it('First Coat counts its three placements down, then rests until the next level', () => {
    const { r, now } = on('encore');
    expect(now()).toMatchObject({ on: true, note: '3' });
    place(r, 0);
    expect(now()).toMatchObject({ on: true, note: '2' });
    place(r, 1); place(r, 4);
    expect(now()!.on).toBe(false);
    clear(r); r.nextLevel();
    expect(now()).toMatchObject({ on: true, note: '3' });
  });
  it('Clean Brush rests after a mistake, and Masking Tape once its free ones are used', () => {
    const a = on('clean');
    expect(a.now()?.on ?? true).toBe(true);
    place(a.r, 0, 1, 0);
    expect(a.now()!.on).toBe(false);
    const b = on('net');
    expect(b.now()).toMatchObject({ on: true, note: '2' });
    place(b.r, 0, 1, 0); place(b.r, 0, 1, 0);
    expect(b.now()!.on).toBe(false);
  });
  it('Varnishing Day waits for the last 20 seconds, and a tool that always works says nothing', () => {
    const { r, now } = on('varnishing');
    expect(now()!.on).toBe(false);
    r.tick(25);
    expect(now()).toBeNull();
    expect(toolState(r, 'candle')).toBeNull();
  });
});
