import { describe, expect, it } from 'vitest';
import { chordName, chordString } from './chords';
import { identify } from './identify';
import { key } from './keys';
import { parseChord, parseProgression } from './parse';
import { chordPcs } from './chords';

const id = (sym: string, bassSym?: string, k?: ReturnType<typeof key>) => {
  const r = parseChord(sym);
  if (!('chord' in r)) throw new Error('parse');
  const pcs = chordPcs(r.chord);
  const bass = bassSym ? chordPcs((parseChord(bassSym) as any).chord)[0] : pcs[0];
  return identify(pcs, bass, k);
};

describe('identify', () => {
  it('Cmaj7', () => expect(id('Cmaj7')[0].name).toBe('Cmaj7'));
  it('Am7 vs C6: bass decides', () => {
    expect(id('Am7', 'A')[0].name).toBe('Am7');
    expect(id('Am7', 'C')[0].name).toBe('C6');
  });
  it('Em7b5', () => expect(id('Em7b5')[0].name).toBe('Em7♭5'));
  it('G7 without the 5th', () => {
    const r = identify([7, 11, 5], 7); // G B F
    expect(r[0].name).toBe('G7');
    expect(r[0].score).toBe(105);
  });
  it('C°7 equivalents', () => {
    const r = id('Cdim7')[0];
    expect(r.name).toBe('C°7');
    expect(r.equivalents.map(chordName)).toEqual(['E♭°7', 'G♭°7', 'A°7']);
  });
  it('Caug equivalents', () => {
    const r = id('Caug')[0];
    expect(r.name).toBe('C+');
    expect(r.equivalents.map(chordName)).toEqual(['E+', 'A♭+']);
  });
  it('C/E is a slash chord', () => expect(identify([0, 4, 7], 4)[0].name).toBe('C/E'));
  it('uses key context for spelling and +5 bonus', () => {
    const r = identify([6, 9, 1], 6, key('D', 'major'));
    expect(r[0].name).toBe('F♯m');
  });
});

const SYMBOLS = [
  'C', 'Cm', 'C7', 'Cmaj7', 'Cm7', 'Cm7b5', 'Cdim', 'Cdim7', 'Caug', 'Csus2', 'Csus4', 'C6', 'Cm6', 'C9', 'Cm9',
  'Cmaj9', 'C11', 'C13', 'Cmaj13', 'C7b9', 'C7#9', 'Cadd9', 'Cm(add9)', 'Cadd11', 'Cm(maj7)', 'C7sus4',
  'F#m7', 'Bb7', 'Ebmaj7', 'Abm7b5', 'Db6', 'G#dim7', 'C/E', 'Am7/G', 'Bbmaj7/D', 'F#/A#', 'E7#9', 'Gb9', 'D+', 'A7sus4',
];
describe('parser', () => {
  it('40 symbols round-trip through parse → toString → parse', () => {
    expect(SYMBOLS.length).toBe(40);
    for (const s of SYMBOLS) {
      const a = parseChord(s);
      expect(a, s).toHaveProperty('chord');
      const str = chordString((a as any).chord);
      const b = parseChord(str);
      expect(b, str).toHaveProperty('chord');
      expect(chordString((b as any).chord)).toBe(str);
    }
  });
  it('accepts aliases and unicode', () => {
    for (const [s, name] of [['CM7', 'Cmaj7'], ['C-7', 'Cm7'], ['Cø', 'Cm7♭5'], ['C°7', 'C°7'], ['CΔ7', 'Cmaj7'], ['B♭m7', 'B♭m7'], ['F♯', 'F♯'], ['C-Δ7', 'Cm(maj7)']] as const) {
      expect(chordName((parseChord(s) as any).chord), s).toBe(name);
    }
  });
  it('10 invalid strings report the right index', () => {
    const bad: [string, number][] = [
      ['H7', 0], ['Cxyz', 1], ['C7b', 1], ['Dm7b6', 1], ['Cmaj7/', 6], ['C/H', 2], ['F#foo', 2], ['Abm13', 2], ['Bbmaj77', 2], ['E7/G#x', 3],
    ];
    for (const [s, i] of bad) {
      const r = parseChord(s);
      expect('error' in r, s).toBe(true);
      expect((r as any).error.index, s).toBe(i);
    }
  });
  const C = key('C', 'major');
  it('progressions: symbols, numerals, separators', () => {
    const r = parseProgression('Cmaj7 | A7, Dm7 - G7', C);
    expect(r.errors).toEqual([]);
    expect(r.chords.map((c) => chordName(c!))).toEqual(['Cmaj7', 'A7', 'Dm7', 'G7']);
    const n = parseProgression('I vi7 ii7 V7 bVII V7/ii', C);
    expect(n.errors).toEqual([]);
    expect(n.chords.map((c) => chordName(c!))).toEqual(['C', 'Am7', 'Dm7', 'G7', 'B♭', 'A7']);
    expect(parseProgression('ii-V-I', C).chords.map((c) => chordName(c!))).toEqual(['Dm', 'G', 'C']);
    expect(parseProgression('Dm7-G7-Cmaj7', C).chords.length).toBe(3);
  });
  it('minor-key numerals', () => {
    const r = parseProgression('i iv7 V7 VI', key('A', 'minor'));
    expect(r.chords.map((c) => chordName(c!))).toEqual(['Am', 'Dm7', 'E7', 'F']);
  });
  it('reports bad tokens with indexes', () => {
    const r = parseProgression('C Qm7 G7', C);
    expect(r.errors[0].index).toBe(2);
    expect(r.chords[1]).toBeNull();
  });
});
