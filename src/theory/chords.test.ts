import { describe, expect, it } from 'vitest';
import { allKeys, key, keyNotes, pickerKeys } from './keys';
import { display, pc } from './pitch';
import { SCALE_SEMIS, type ScaleName, scaleNotes } from './scales';
import { chordName, diatonic } from './chords';

const names = (k: ReturnType<typeof key>, size: 3 | 4) => diatonic(k, size).map((d) => chordName(d.chord));

describe('scale spelling', () => {
  it('uses every letter exactly once in all 30 keys and all 9 scales', () => {
    for (const k of allKeys()) {
      for (const s of Object.keys(SCALE_SEMIS) as ScaleName[]) {
        const n = scaleNotes(k.tonic, s);
        expect(new Set(n.map((x) => x.letter)).size).toBe(7);
        expect(n.map(pc)).toEqual(SCALE_SEMIS[s].map((x) => (pc(k.tonic) + x) % 12));
      }
    }
  });
  it('spells F# and Gb major correctly', () => {
    expect(keyNotes(key('F#', 'major')).map(display)).toEqual(['F♯', 'G♯', 'A♯', 'B', 'C♯', 'D♯', 'E♯']);
    expect(keyNotes(key('Gb', 'major')).map(display)).toEqual(['G♭', 'A♭', 'B♭', 'C♭', 'D♭', 'E♭', 'F']);
  });
  it('offers 24 picker keys and 30 total', () => {
    expect(pickerKeys().length).toBe(24);
    expect(allKeys().length).toBe(30);
  });
});

describe('diatonic sevenths', () => {
  it('G major', () => expect(names(key('G', 'major'), 4)).toEqual(['Gmaj7', 'Am7', 'Bm7', 'Cmaj7', 'D7', 'Em7', 'F♯m7♭5']));
  it('F# major', () => expect(names(key('F#', 'major'), 4)).toEqual(['F♯maj7', 'G♯m7', 'A♯m7', 'Bmaj7', 'C♯7', 'D♯m7', 'E♯m7♭5']));
  it('Db major', () => expect(names(key('Db', 'major'), 4)).toEqual(['D♭maj7', 'E♭m7', 'Fm7', 'G♭maj7', 'A♭7', 'B♭m7', 'Cm7♭5']));
  it('A minor with alternates', () => {
    const d = diatonic(key('A', 'minor'), 4);
    expect(d.map((x) => chordName(x.chord))).toEqual(['Am7', 'Bm7♭5', 'Cmaj7', 'Dm7', 'Em7', 'Fmaj7', 'G7']);
    expect(chordName(d[4].alt!)).toBe('E7');
    expect(chordName(d[6].alt!)).toBe('G♯°7');
  });
  it('Eb minor with alternates', () => {
    const d = diatonic(key('Eb', 'minor'), 4);
    expect(d.map((x) => chordName(x.chord))).toEqual(['E♭m7', 'Fm7♭5', 'G♭maj7', 'A♭m7', 'B♭m7', 'C♭maj7', 'D♭7']);
    expect(chordName(d[4].alt!)).toBe('B♭7');
    expect(chordName(d[6].alt!)).toBe('D°7');
  });
  it('C major triads', () => expect(names(key('C', 'major'), 3)).toEqual(['C', 'Dm', 'Em', 'F', 'G', 'Am', 'B°']));
  it('every key transposes consistently (property)', () => {
    const base = diatonic(key('C', 'major'), 4).map((d) => d.chord.quality);
    for (const k of allKeys().filter((x) => x.mode === 'major')) {
      expect(diatonic(k, 4).map((d) => d.chord.quality)).toEqual(base);
    }
    const minBase = diatonic(key('A', 'minor'), 4).map((d) => d.chord.quality);
    for (const k of allKeys().filter((x) => x.mode === 'minor')) {
      expect(diatonic(k, 4).map((d) => d.chord.quality)).toEqual(minBase);
    }
  });
});
