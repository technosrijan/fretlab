import { describe, expect, it } from 'vitest';
import { DegreeMatcher, SequenceMatcher, centsFrom, gradeOf, type MatchEvent } from './degreeMatch';

/** Feed a steady pitch (midi float) from t0 for `dur` seconds at 60 fps. */
function sing(m: DegreeMatcher | SequenceMatcher, midi: number | null, t0: number, dur: number): MatchEvent[] {
  const ev: MatchEvent[] = [];
  for (let t = t0; t <= t0 + dur + 1e-9; t += 1 / 60) ev.push(...m.push({ t, midi }));
  return ev;
}
const G = 7;   // pitch class of G

describe('cents', () => {
  it('measures from the nearest octave', () => {
    expect(centsFrom(67, G)).toBeCloseTo(0, 5); expect(centsFrom(55, G)).toBeCloseTo(0, 5); expect(centsFrom(79.2, G)).toBeCloseTo(20, 5);
    expect(centsFrom(66.5, G)).toBeCloseTo(-50, 5); expect(Math.abs(centsFrom(61, G))).toBeCloseTo(600, 5);
  });
  it('grades', () => { expect(gradeOf(8)).toBe('dead-on'); expect(gradeOf(10)).toBe('dead-on'); expect(gradeOf(15)).toBe('close'); expect(gradeOf(20)).toBe('close'); expect(gradeOf(30)).toBe('in'); });
});
describe('hit', () => {
  it('a steady dead-on note hits after 400 ms', () => {
    const m = new DegreeMatcher(G);
    const ev = sing(m, 67.03, 0, 0.5);
    const hit = ev.find((e) => e.kind === 'hit');
    expect(hit).toBeTruthy(); expect(hit && hit.kind === 'hit' && hit.grade).toBe('dead-on');
  });
  it('does not hit before 400 ms', () => {
    const m = new DegreeMatcher(G);
    expect(sing(m, 67, 0, 0.3).some((e) => e.kind === 'hit')).toBe(false);
    expect(m.progress).toBeGreaterThan(0.6); expect(m.progress).toBeLessThan(1);
  });
  it('is octave-agnostic', () => {
    for (const midi of [43, 55, 67, 79]) { const m = new DegreeMatcher(G); expect(sing(m, midi + 0.1, 0, 0.5).some((e) => e.kind === 'hit'), `${midi}`).toBe(true); }
  });
  it('grades by mean deviation', () => {
    const close = new DegreeMatcher(G); const e1 = sing(close, 67.15, 0, 0.5).find((e) => e.kind === 'hit');
    expect(e1 && e1.kind === 'hit' && e1.grade).toBe('close');
    const inn = new DegreeMatcher(G); const e2 = sing(inn, 67.3, 0, 0.5).find((e) => e.kind === 'hit');
    expect(e2 && e2.kind === 'hit' && e2.grade).toBe('in');
  });
});
describe('near miss', () => {
  it('45 cents off never hits', () => {
    const m = new DegreeMatcher(G);
    expect(sing(m, 67.45, 0, 2).some((e) => e.kind === 'hit')).toBe(false);
  });
  it('36 cents off never hits; 34 does', () => {
    expect(sing(new DegreeMatcher(G), 67.36, 0, 1).some((e) => e.kind === 'hit')).toBe(false);
    expect(sing(new DegreeMatcher(G), 67.34, 0, 1).some((e) => e.kind === 'hit')).toBe(true);
  });
});
describe('wrong degree', () => {
  it('holding F (aim for G) says go higher and counts one miss; window stays open', () => {
    const m = new DegreeMatcher(G);
    const ev = sing(m, 65, 0, 0.6);
    const w = ev.filter((e) => e.kind === 'wrong');
    expect(w.length).toBe(1); expect(w[0]).toMatchObject({ pc: 5, direction: 'higher' });
    expect(m.misses).toBe(1); expect(m.done).toBe(false);
    expect(sing(m, 67, 1, 0.5).some((e) => e.kind === 'hit')).toBe(true);
  });
  it('holding A (aim for G) says go lower', () => {
    const w = sing(new DegreeMatcher(G), 69, 0, 0.6).find((e) => e.kind === 'wrong');
    expect(w).toMatchObject({ pc: 9, direction: 'lower' });
  });
  it('a brief pass over another degree does not count', () => {
    const m = new DegreeMatcher(G);
    expect(sing(m, 65, 0, 0.2).some((e) => e.kind === 'wrong')).toBe(false);
  });
  it('a pitch between degrees is neither wrong nor a hit', () => {
    const m = new DegreeMatcher(G);
    expect(sing(m, 66.5, 0, 1).length).toBe(0);
  });
});
describe('gap tolerance', () => {
  it('a dropout of up to 80 ms between good frames is tolerated', () => {
    const m = new DegreeMatcher(G);
    const ev = [...sing(m, 67, 0, 0.2), ...sing(m, null, 0.2 + 1 / 60, 0.035), ...sing(m, 67, 0.2 + 4 / 60, 0.3)];
    expect(ev.some((e) => e.kind === 'hit')).toBe(true);
  });
  it('a 120 ms dropout restarts the hold', () => {
    const m = new DegreeMatcher(G);
    const ev = [...sing(m, 67, 0, 0.3), ...sing(m, null, 0.3 + 1 / 60, 0.12), ...sing(m, 67, 0.45, 0.2)];
    expect(ev.some((e) => e.kind === 'hit')).toBe(false);
  });
});
describe('sequence', () => {
  it('chord tones 1 3 5 7 of G: G B D F♯ in order', () => {
    const s = new SequenceMatcher([7, 11, 2, 6]);
    let t = 0;
    for (const midi of [67, 71, 62, 66]) { sing(s, midi, t, 0.5); t += 0.6; }
    expect(s.done).toBe(true); expect(s.results.length).toBe(4);
  });
  it('out-of-order notes do not advance', () => {
    const s = new SequenceMatcher([7, 11]);
    sing(s, 71, 0, 0.8);
    expect(s.index).toBe(0);
  });
});
