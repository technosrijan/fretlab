import { describe, expect, it } from 'vitest';
import { chord } from '../../theory/chords';
import { key } from '../../theory/keys';
import { parseNote } from '../../theory/pitch';
import { shells } from '../../guitar/voicings';
import { d, geometry, MIN_ROW } from './geometry';
import { computeMarkers, degreeLabel, noteLabel } from './markers';

const C = key('C', 'major');
const at = (ms: ReturnType<typeof computeMarkers>, s: number, f: number) => ms.find((m) => m.string === s && m.fret === f);

describe('geometry', () => {
  it('uses true fret proportions d(n) = 1 − 2^(−n/12)', () => {
    expect(d(12)).toBeCloseTo(0.5, 9);
    const g = geometry(390, 800);
    const span = g.wireY[15] - g.wireY[0];
    expect((g.wireY[12] - g.wireY[0]) / span).toBeCloseTo(d(12) / d(15), 9);
  });
  it('never makes a fret row under 44pt and gives six ≥ 50pt string columns on a 390pt phone', () => {
    const g = geometry(390, 500);
    for (let f = 1; f <= 15; f++) expect(g.rowH(f)).toBeGreaterThanOrEqual(MIN_ROW - 1e-6);
    expect(g.stringX[1] - g.stringX[0]).toBeGreaterThanOrEqual(50);
  });
  it('mirrors string order for left-handed players', () => {
    const r = geometry(390, 800); const l = geometry(390, 800, true);
    expect(l.stringX[0]).toBe(r.stringX[5]);
    expect(l.stringX[5]).toBe(r.stringX[0]);
  });
  it('hit test inverts marker positions', () => {
    const g = geometry(390, 800);
    for (const f of [1, 5, 9, 15]) expect(g.fretAt(g.noteY(f))).toBe(f);
  });
});

describe('markers', () => {
  it('no chord: scale tones, tonic as root', () => {
    const ms = computeMarkers({ key: C, show: 'notes' });
    expect(at(ms, 1, 3)!.kind).toBe('root');            // A string fret 3 = C
    expect(at(ms, 1, 3)!.label.text).toBe('C');
    expect(at(ms, 1, 1)).toBeUndefined();               // B♭ is out of key
    expect(ms.every((m) => m.kind === 'root' || m.kind === 'scale')).toBe(true);
  });
  it('chromatic adds out-of-key notes', () => {
    const ms = computeMarkers({ key: C, show: 'notes', chromatic: true });
    expect(at(ms, 1, 1)!.kind).toBe('out');
  });
  it('degree labels split accidentals', () => {
    expect(degreeLabel(C, 10)).toEqual({ acc: 'b', text: '7' });
    expect(degreeLabel(C, 0)).toEqual({ acc: '', text: '1' });
    expect(noteLabel(key('F#', 'major'), 5)).toEqual({ acc: '#', text: 'E' });  // E♯, never F
    expect(noteLabel(key('Db', 'major'), 10)).toEqual({ acc: 'b', text: 'B' });
  });
  it('chord selected: only chord tones, intervals from the chord root', () => {
    const g7 = chord(parseNote('G'), '7');
    const ms = computeMarkers({ key: C, show: 'intervals', chord: g7 });
    expect(new Set(ms.map((m) => m.pc))).toEqual(new Set([7, 11, 2, 5]));
    const root = ms.find((m) => m.kind === 'root')!;
    expect(root.label.text).toBe('1');
    const flat7 = ms.find((m) => m.pc === 5)!;
    expect(flat7.label).toEqual({ acc: 'b', text: '7' });
  });
  it('a voicing shows only its own notes', () => {
    const c = chord(parseNote('C'), 'maj7');
    const v = shells(c).find((x) => x.variant === 'S5b')!;
    const ms = computeMarkers({ key: C, show: 'degrees', chord: c, voicing: v });
    expect(ms.length).toBe(3);
    expect(ms.filter((m) => m.kind === 'root').length).toBe(1);
  });
  it('tapped frets replace the marker underneath', () => {
    const ms = computeMarkers({ key: C, show: 'notes', tapped: [{ string: 1, fret: 3 }] });
    expect(at(ms, 1, 3)!.kind).toBe('tapped');
  });
});
