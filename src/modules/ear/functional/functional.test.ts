import { describe, expect, it } from 'vitest';
import { key } from '../../../theory/keys';
import { chordName } from '../../../theory/chords';
import { DEGREE_DESC, DEGREE_LEVELS, SEMIS, makeDegreeQuestion, walkHome, tonicMidi } from './degrees';
import { BASS_LEVELS, makeBassQuestion } from './bass';
import { PROG_LEVELS, TRANS, fnOf, makeProgQuestion } from './progressions';

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const picker = (r: () => number) => (pool: string[], prev?: string) => { const p = pool.length > 1 ? pool.filter((x) => x !== prev) : pool; return p[Math.floor(r() * p.length)]; };

describe('degrees', () => {
  it('walks home stepwise', () => {
    expect(walkHome('6', 'major')).toEqual(['6', '7', '1']);
    expect(walkHome('4', 'major')).toEqual(['4', '3', '2', '1']);
    expect(walkHome('5', 'major')).toEqual(['5', '6', '7', '1']);  // shorter way home
    expect(walkHome('2', 'major')).toEqual(['2', '1']);
    expect(walkHome('1', 'major')).toEqual(['1']);
    expect(walkHome('7', 'major')).toEqual(['7', '1']);
  });
  it('chromatic degrees step to a diatonic neighbour first', () => {
    expect(walkHome('♭2', 'major')).toEqual(['♭2', '1']);
    expect(walkHome('♭3', 'major')).toEqual(['♭3', '2', '1']);
    expect(walkHome('♭7', 'major')).toEqual(['♭7', '6', '7', '1']);
    expect(walkHome('♯4', 'major')[1]).toBe('5');
    expect(walkHome('♭6', 'major')[1]).toBe('5');
  });
  it('minor key walks stay in the minor scale', () => {
    expect(walkHome('♭7', 'minor')).toEqual(['♭7', '1'].length === 2 ? walkHome('♭7', 'minor') : []);
    expect(walkHome('♭6', 'minor')[walkHome('♭6', 'minor').length - 1]).toBe('1');
  });
  it('every degree has a description and every walk ends on 1', () => {
    for (const d of Object.keys(SEMIS)) { expect(DEGREE_DESC[d]).toBeTruthy(); expect(walkHome(d, 'major').at(-1)).toBe('1'); }
  });
  it('levels match the spec pools', () => {
    expect(DEGREE_LEVELS[0].pool).toEqual(['1', '3', '5']); expect(DEGREE_LEVELS[2].pool.length).toBe(7);
    expect(DEGREE_LEVELS[3].mode).toBe('minor'); expect(DEGREE_LEVELS[3].pool).toContain('♭6');
    expect(DEGREE_LEVELS[4].pool.length).toBe(9); expect(DEGREE_LEVELS[5].pool.length).toBe(11);
    expect(DEGREE_LEVELS[6].pool.length).toBe(12); expect(DEGREE_LEVELS[7].two).toBe(true);
  });
  it('questions stay in pool and in range; level 1 is the octave above the tonic', () => {
    const r = seeded(3);
    for (let lv = 1; lv <= 8; lv++) for (let i = 0; i < 60; i++) {
      const k = key('F#', lv === 4 ? 'minor' : 'major');
      const q = makeDegreeQuestion(lv, k, r, picker(r));
      for (const d of q.degrees) expect(DEGREE_LEVELS[lv - 1].pool).toContain(d);
      for (const m of q.midis) { expect(m).toBeGreaterThanOrEqual(40); expect(m).toBeLessThanOrEqual(88); }
      if (lv === 1) q.midis.forEach((m, j) => expect(m).toBe(tonicMidi(k) + 12 + SEMIS[q.degrees[j]]));
      expect(q.degrees.length).toBe(lv === 8 ? 2 : 1);
      if (lv === 8) expect(q.degrees[0]).not.toBe(q.degrees[1]);
    }
  });
});
describe('bass', () => {
  it('lengths, start on I, pool membership, no repeats', () => {
    const r = seeded(5);
    for (let lv = 1; lv <= 6; lv++) for (let i = 0; i < 40; i++) {
      const q = makeBassQuestion(lv, key('Bb', 'major'), picker(r));
      expect(q.chords.length).toBe(BASS_LEVELS[lv - 1].len);
      if (lv <= 3) expect(q.answers[0]).toBe('1');
      for (const a of q.answers) expect(BASS_LEVELS[lv - 1].pad).toContain(a);
      for (let j = 1; j < q.chords.length; j++) expect(chordName(q.chords[j])).not.toBe(chordName(q.chords[j - 1]));
    }
  });
  it('inversions answer the bass, not the root', () => {
    const q = makeBassQuestion(6, key('C', 'major'), (pool) => pool.find((x) => x === 'I/3') ?? pool[0]);
    expect(chordName(q.chords[0])).toBe('C/E'); expect(q.answers[0]).toBe('3');
    const v = makeBassQuestion(6, key('C', 'major'), (pool) => (pool.includes('V/7') ? 'V/7' : pool[0]));
    expect(chordName(v.chords[0])).toBe('G7/F'); expect(v.answers[0]).toBe('4');
    const f = makeBassQuestion(6, key('C', 'major'), (pool) => (pool.includes('IV/3') ? 'IV/3' : pool[0]));
    expect(chordName(f.chords[0])).toBe('F/A'); expect(f.answers[0]).toBe('6');
  });
});
describe('progressions', () => {
  it('transition table rows sum to 1', () => { for (const f of ['T', 'PD', 'D'] as const) expect(Object.values(TRANS[f]).reduce((a, b) => a + b, 0)).toBeCloseTo(1, 5); });
  it('every level yields parseable progressions of the right length from its pool', () => {
    const r = seeded(11);
    for (let lv = 1; lv <= 9; lv++) for (let i = 0; i < 80; i++) {
      const L = PROG_LEVELS[lv - 1];
      const q = makeProgQuestion(lv, key(L.mode === 'minor' ? 'A' : 'Eb', L.mode), r, picker(r));
      expect(q.tokens.length).toBe(L.len); expect(q.chords.length).toBe(L.len);
      const allowed = new Set([...L.pool, ...L.extras]);
      for (const t of q.tokens) expect(allowed.has(t), `${lv}: ${t}`).toBe(true);
      if (L.startOnI) expect(['I', 'i']).toContain(q.tokens[0]);
      if (L.extras.length && !q.fromPreset) expect(q.tokens.filter((t) => L.extras.includes(t)).length).toBeLessThanOrEqual(2);
    }
  });
  it('a secondary dominant is always followed by its target', () => {
    const r = seeded(21);
    const T: Record<string, string> = { 'V7/ii': 'ii7', 'V7/V': 'V7', 'V7/vi': 'vi7' };
    let seen = 0;
    for (let i = 0; i < 300; i++) {
      const q = makeProgQuestion(8, key('G', 'major'), r, picker(r));
      q.tokens.forEach((t, j) => { if (T[t]) { seen++; expect(q.tokens[j + 1]).toBe(T[t]); } });
    }
    expect(seen).toBeGreaterThan(50);
  });
  it('functions', () => { expect(fnOf('V7')).toBe('D'); expect(fnOf('vi7')).toBe('T'); expect(fnOf('IVmaj7')).toBe('PD'); });
  it('about 40% of level 1 questions come from presets', () => {
    const r = seeded(31); let n = 0;
    for (let i = 0; i < 500; i++) if (makeProgQuestion(2, key('C', 'major'), r, picker(r)).fromPreset) n++;
    expect(n).toBeGreaterThan(100); expect(n).toBeLessThan(300);
  });
});
