import { describe, expect, it } from 'vitest';
import { ALL, BY, CHORDS, LEVELS, PRESETS, ROOT_HI, ROOT_LO, T1, T2 } from './data';
import { defaultQData, difficulty, finishRound, midisFor, multiplier, pickChord, pickRoot, points, record, statsView, timeLimit } from './logic';

describe('data', () => {
  it('has 18 chords, 7 in tier 1, 10 levels, 13 stacks', () => {
    expect(CHORDS.length).toBe(18); expect(T1.length).toBe(7); expect(T2.length).toBe(11);
    expect(LEVELS.length).toBe(10); expect(PRESETS.length).toBe(13);
    expect(LEVELS[9].pool.length).toBe(18); expect(LEVELS[4].pool).toEqual(T1);
  });
  it('custom voicings are kept', () => {
    expect(BY.add11.v).toEqual([0, 5, 7, 16]); expect(BY.dom9.v).toEqual([0, 4, 10, 14, 19]);
    expect(BY.dom11.v).toEqual([0, 7, 10, 14, 17]); expect(BY.maj13.v).toEqual([0, 4, 11, 14, 21]); expect(BY.dom13.v).toEqual([0, 10, 14, 16, 21]);
    expect(BY.maj7.v).toEqual(BY.maj7.iv);
    expect(BY.dom13.note).toMatch(/1 · ♭7 · 9 · 3 · 13/);
  });
  it('every pool id exists', () => { for (const L of LEVELS) for (const id of [...L.pool, ...L.fresh]) expect(BY[id]).toBeDefined(); for (const p of PRESETS) for (const id of p.pool) expect(BY[id]).toBeDefined(); });
  it('formulas', () => { expect(BY.min7.formula).toBe('1 – ♭3 – 5 – ♭7'); expect(midisFor('min7', 50)).toEqual([50, 53, 57, 60]); });
});
describe('timer and scoring', () => {
  it('limit clamps to 4.5–10', () => {
    expect(timeLimit(0, 1)).toBe(10);
    expect(timeLimit(12, 1)).toBeCloseTo(7, 5);
    expect(timeLimit(50, 10)).toBeCloseTo(10 - 3 - 0.22 * 9, 5);
    expect(timeLimit(12, 100)).toBe(4.5);
  });
  it('difficulty', () => { expect(difficulty('career', 4, 5)).toBe(4); expect(difficulty('practice', 1, 18)).toBe(10); expect(difficulty('practice', 1, 2)).toBe(1); });
  it('multiplier and points', () => {
    expect(multiplier(10, 10, false, 0)).toBeCloseTo(2.2, 5);
    expect(points(5, 10, false, 3)).toBe(Math.round(100 * 1.5 * 1.4));
    expect(points(0, 10, true, 20)).toBe(200);
  });
});
describe('pick', () => {
  it('weights misses and de-weights the previous chord', () => {
    const pool = ['a', 'b', 'c']; const counts: Record<string, number> = { a: 0, b: 0, c: 0 };
    let s = 7; const rnd = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
    for (let i = 0; i < 6000; i++) counts[pickChord(pool, { b: 2 }, 'c', rnd)]++;
    expect(counts.b).toBeGreaterThan(counts.a * 3); expect(counts.c).toBeLessThan(counts.a * 0.5);
  });
  it('does not de-weight with two chords; root never repeats and stays in range', () => {
    const pool = ['a', 'b']; let a = 0;
    for (let i = 0; i < 2000; i++) if (pickChord(pool, {}, 'a') === 'a') a++;
    expect(a).toBeGreaterThan(800);
    let last = 50;
    for (let i = 0; i < 500; i++) { const r = pickRoot(last); expect(r).not.toBe(last); expect(r).toBeGreaterThanOrEqual(ROOT_LO); expect(r).toBeLessThanOrEqual(ROOT_HI); last = r; }
  });
});
describe('learning memory', () => {
  it('miss and confusion rules', () => {
    let d = defaultQData();
    d = record(d, 'maj7', false, 'dom7'); expect(d.miss.maj7).toBe(1); expect(d.conf.maj7.dom7).toBe(1);
    d = record(d, 'maj7', false, 'dom7'); d = record(d, 'maj7', false, null); d = record(d, 'maj7', false, null); expect(d.miss.maj7).toBe(3);
    expect(d.conf.maj7.dom7).toBe(2);
    d = record(d, 'maj7', true, 'maj7'); expect(d.miss.maj7).toBe(1.5);
    for (let i = 0; i < 6; i++) d = record(d, 'maj7', true, 'maj7');
    expect(d.miss.maj7).toBeUndefined();
    expect(d.stats.maj7).toEqual({ n: 11, c: 7 });
  });
  it('is pure', () => { const d = defaultQData(); record(d, 'x', false, 'y'); expect(d.stats).toEqual({}); });
});
describe('career', () => {
  it('passes at 8/10 and unlocks only from the top unlocked level', () => {
    const d = defaultQData();
    let r = finishRound(d, 1, 7, 500); expect(r.passed).toBe(false); expect(r.data.unlocked).toBe(1);
    r = finishRound(d, 1, 8, 900); expect(r.passed).toBe(true); expect(r.unlockedNow).toBe(true); expect(r.data.unlocked).toBe(2); expect(r.data.levelBest[1]).toBe(80); expect(r.data.hi.career).toBe(900);
    const r2 = finishRound({ ...r.data }, 1, 10, 100); expect(r2.unlockedNow).toBe(false); expect(r2.data.levelBest[1]).toBe(100); expect(r2.data.hi.career).toBe(900);
    const last = finishRound({ ...d, unlocked: 10 }, 10, 10, 1); expect(last.data.unlocked).toBe(10); expect(last.unlockedNow).toBe(false);
  });
});
describe('stats', () => {
  it('strong, weak, confusion', () => {
    let d = defaultQData();
    for (let i = 0; i < 4; i++) d = record(d, 'maj7', true, 'maj7');
    for (let i = 0; i < 4; i++) d = record(d, 'dom7', i < 1, 'min7');
    const v = statsView(d, ALL);
    expect(v.answered).toBe(8); expect(v.accuracy).toBeCloseTo(5 / 8, 5);
    expect(v.strong[0].id).toBe('maj7'); expect(v.weak[0].id).toBe('dom7');
    expect(v.confused[0]).toEqual({ a: 'dom7', b: 'min7', k: 3 });
  });
});
