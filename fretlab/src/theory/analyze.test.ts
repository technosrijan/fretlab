import { describe, expect, it } from 'vitest';
import { analyze, analyzeChord } from './analyze';
import { chordName, chordString } from './chords';
import { key } from './keys';
import { numeralText } from './numerals';
import { parseChord } from './parse';

const C = key('C', 'major');
const G = key('G', 'major');
const ch = (s: string) => {
  const r = parseChord(s);
  if (!('chord' in r)) throw new Error(`parse ${s}: ${r.error.message}`);
  return r.chord;
};
const run = (k: ReturnType<typeof key>, s: string) => analyze(k, s.split(/\s+/).map(ch));

describe('analyzer table (C major)', () => {
  it('1 diatonic: Dm7 is ii7', () => {
    const a = run(C, 'Dm7')[0];
    expect(a.status).toBe('diatonic');
    expect(a.label).toBe('ii7');
    expect(a.fn).toBe('PD');
  });
  it('1b diatonic-color: G7b9 is V7 with b9', () => {
    const a = run(C, 'G7b9')[0];
    expect(a.status).toBe('diatonic-color');
    expect(a.label).toBe('V7♭9'.replace('♭9', '♭9'));
    expect(a.explanation).toContain('A♭');
    expect(a.explanation).toContain('C minor');
  });
  it('2 secondary: A7 -> Dm7 resolves; A7 -> F does not', () => {
    const ok = run(C, 'A7 Dm7')[0];
    expect(ok.status).toBe('secondary');
    expect(ok.label).toBe('V7/ii');
    expect(ok.resolves).toBe(true);
    expect(ok.explanation).toBe('A7 is V7 of ii. Its C♯ pulls up to D.');
    const bad = run(C, 'A7 F')[0];
    expect(bad.resolves).toBe(false);
    expect(bad.explanation).toBe('A7 is V7/ii, but it goes to F here. Expected Dm.');
  });
  it('2 secondary leading-tone chord: C#dim7 -> Dm7 is vii°7/ii', () => {
    const a = run(C, 'C C#dim7 Dm7')[1];
    expect(a.status).toBe('secondary');
    expect(a.label).toBe('vii°7/ii');
  });
  it('3 neapolitan: Db is N', () => {
    const a = run(C, 'Db')[0];
    expect(a.status).toBe('neapolitan');
    expect(a.tag).toBe('N');
  });
  it('4 tritone sub: Gb7 -> F is subV7/IV; Db7 -> C is subV7', () => {
    const a = run(C, 'Gb7 F')[0];
    expect(a.status).toBe('tritone-sub');
    expect(a.label).toBe('subV7/IV');
    expect(run(C, 'Db7 C')[0].label).toBe('subV7');
  });
  it('5 borrowed: Bb, Fm, Abmaj7', () => {
    const bb = run(C, 'Bb')[0];
    expect([bb.status, bb.label, bb.explanation]).toEqual(['borrowed', '♭VII', 'B♭ is ♭VII, borrowed from C minor.']);
    const fm = run(C, 'Fm')[0];
    expect([fm.status, fm.label]).toEqual(['borrowed', 'iv']);
    const ab = run(C, 'Abmaj7')[0];
    expect([ab.status, ab.label]).toEqual(['borrowed', '♭VImaj7']);
  });
  it('6 passing dim: A -> Bbdim7 -> Bm7b5', () => {
    const a = run(C, 'Am Bbdim7 Bm7b5')[1];
    expect(a.status).toBe('passing-dim');
  });
  it('8 outside: F#m', () => {
    const a = run(C, 'F#m')[0];
    expect(a.status).toBe('outside');
    expect(a.explanation).toBe("F♯ and C♯ aren't in C major, and this chord doesn't fit a common borrowing.");
  });
});

describe('numerals and minor-key cases', () => {
  const A = key('A', 'minor');
  const n = (k: typeof C, s: string) => numeralText(analyzeChord(k, ch(s)).numeral);
  it('major key', () => {
    expect(n(C, 'Bb')).toBe('♭VII');
    expect(n(C, 'Fm')).toBe('iv');
    expect(n(C, 'Bm7b5')).toBe('viiø7');
    expect(n(C, 'Cmaj7')).toBe('Imaj7');
    expect(n(C, 'G7')).toBe('V7');
    expect(n(C, 'Bdim')).toBe('vii°');
  });
  it('minor key', () => {
    expect(n(A, 'Em7')).toBe('v7');
    expect(n(A, 'E7')).toBe('V7');
    expect(n(A, 'G#dim7')).toBe('vii°7');
    expect(analyzeChord(A, ch('G#dim7')).source).toBe('harmonic minor');
    expect(n(A, 'G7')).toBe('VII7');
    expect(n(A, 'D')).toBe('IV');
    expect(n(key('G', 'minor'), 'Bb')).toBe('III');
    expect(n(key('G', 'minor'), 'F')).toBe('VII');
  });
  it('Picardy third is borrowed from the parallel major', () => {
    const a = analyzeChord(key('C', 'minor'), ch('C'));
    expect(a.status).toBe('borrowed');
    expect(a.explanation).toContain('Picardy');
  });
  it('V/V in minor', () => {
    const a = analyzeChord(A, ch('B7'), undefined, ch('Em'));
    expect(a.label).toBe('V7/v');
    expect(a.resolves).toBe(true);
  });
});

describe('fixes and acceptance cases', () => {
  it('G7 in G major: Gmaj7 first', () => {
    const a = run(G, 'Gmaj7 G7 Am7')[1];
    expect(a.status).toBe('secondary');
    expect(a.label).toBe('V7/IV');
    expect(a.resolves).toBe(false);
    expect(a.explanation).toBe('G7 is V7/IV, but it goes to Am7 here. Expected C.');
    expect(a.fixes.map((f) => f.text)).toContain('Use Gmaj7');
    expect(a.fixes.find((f) => f.text === 'Use Gmaj7')!.moves).toBe('F♮ → F♯');
  });
  it('G7 -> C in G major resolves', () => {
    const a = run(G, 'G7 C')[0];
    expect([a.label, a.resolves]).toEqual(['V7/IV', true]);
  });
  it('F in G major is bVII borrowed from G minor', () => {
    const a = run(G, 'F')[0];
    expect([a.status, a.label, a.source]).toEqual(['borrowed', '♭VII', 'G minor']);
  });
  it('F#m in C: F first, Dm/F second', () => {
    const f = run(C, 'F#m')[0].fixes.map((x) => chordName(x.chord));
    expect(f[0]).toBe('F');
    expect(f[1]).toBe('Dm/F');
  });
  it('round-trips chord strings', () => {
    expect(chordString(ch('Bbm7b5/Gb'))).toBe('Bbm7b5/Gb');
  });
});
