import { describe, expect, it } from 'vitest';
import { chordName } from '../theory/chords';
import { key } from '../theory/keys';
import { type Grid, barAt, barOf, bpmOf, fitTaps, onsets, retap, shift, snap, span } from './bars';
import { loudNotes, noteStrengths } from './clues';
import { chordsOver, copyBars, fromRec, likelyKeys, newSong, otherTime, outside, partAt, readChord, regrid, setGuess, slide, splitBar, toRec, withBass, withChord } from './model';
import { readChart, readToken } from './paste';
import { renderLoop } from './stretch';
import { POP, SR, band, centsOff, hz } from './testBand';

const { x, beat, lead } = band(8, 112, POP), bar = beat * 4;
const C = (s: string) => readChord(s)!;

describe('slowing a loop', () => {
  for (const rate of [1, 0.75, 0.5]) it(`at ${rate * 100}% keeps its pitch, its length and its beats`, () => {
    const [y] = renderLoop([x], SR, lead, lead + 4 * bar, { rate, lift: false });
    expect(y.length / SR).toBeCloseTo((4 * bar) / rate, 3);
    POP.forEach(([b], i) => expect(Math.abs(centsOff(y, (i * bar + 0.1) / rate, 0.8, hz(b)))).toBeLessThanOrEqual(4));
    const clicks = Float32Array.from(x); for (let b = 0; b < 32; b++) for (let i = 0; i < 200; i++) clicks[Math.floor((lead + b * beat) * SR) + i] += 3 * Math.exp(-i / 30) * (i % 2 ? 1 : -1);
    const [c] = renderLoop([clicks], SR, lead, lead + 4 * bar, { rate, lift: false });
    for (let b = 1; b < 16; b++) { const at = Math.floor((b * beat * SR) / rate); let bi = 0, bv = 0; for (let i = -3000; i < 3000; i++) { const v = Math.abs((c[at + i] ?? 0) - (c[at + i - 1] ?? 0)); if (v > bv) { bv = v; bi = i; } } expect(Math.abs(bi / SR), `beat ${b}`).toBeLessThan(0.025); }
  });
  it('lifts the bass exactly an octave, at any speed', () => {
    for (const rate of [1, 0.75, 0.5]) { const [y] = renderLoop([x], SR, lead, lead + 4 * bar, { rate, lift: true }); POP.forEach(([b], i) => expect(Math.abs(centsOff(y, (i * bar + 0.1) / rate, 0.8, hz(b + 12)))).toBeLessThanOrEqual(6)); }
  });
  it('repeats without a click, and beat 1 keeps its attack', () => {
    const hum = new Float32Array(SR * 4); for (let i = 0; i < hum.length; i++) hum[i] = 0.5 * Math.sin((2 * Math.PI * 97.3 * i) / SR);
    for (const rate of [1, 0.75, 0.5]) { const [y] = renderLoop([hum], SR, 0.61, 2.37, { rate, lift: false }); expect(Math.abs(y[0] - y[y.length - 1])).toBeLessThan(0.02); }
    const [y] = renderLoop([x], SR, lead, lead + bar, { rate: 1, lift: false }), a = Math.round(lead * SR);
    for (let i = 0; i < 400; i++) expect(y[i]).toBeCloseTo(x[a + i], 5);
  });
  it('gives both sides of a stereo song the same timing, and survives the very start and end of a file', () => {
    const [l, r] = renderLoop([x, x.map((v) => v * 0.5)], SR, lead, lead + bar, { rate: 0.5, lift: false });
    for (let i = 0; i < l.length; i += 997) expect(r[i]).toBeCloseTo(l[i] * 0.5, 5);
    expect(renderLoop([x], SR, 0, 1, { rate: 0.5, lift: true })[0].every(Number.isFinite)).toBe(true);
    expect(renderLoop([x], SR, x.length / SR - 1, x.length / SR + 0.5, { rate: 0.75, lift: true })[0].every(Number.isFinite)).toBe(true);
  });
});

describe('finding the bars', () => {
  let s = 3; const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }, g = () => Math.sqrt(-2 * Math.log(rnd() || 1e-9)) * Math.cos(2 * Math.PI * rnd());
  it('four uneven taps land close to the drums, nine times in ten', () => {
    const on = onsets(x, SR), off: number[] = [];
    for (let t = 0; t < 200; t++) { const late = 0.02 * g(), f = snap(on, fitTaps([0, 1, 2, 3].map((i) => lead + i * bar + late + 0.03 * g()))!, 4); off.push(Math.max(Math.abs(f.at - lead), Math.abs(f.at + 3 * f.len - lead - 3 * bar))); }
    expect(off.sort((a, b) => a - b)[180]).toBeLessThan(0.02);
  });
  it('a missed tap is a gap, not a longer bar, and silence keeps the taps', () => {
    expect(fitTaps([1, 3, 7, 9])!.len).toBeCloseTo(2, 5); expect(fitTaps([1])).toBeNull(); expect(fitTaps([1, 1.1, 1.2])).toBeNull();
    expect(snap(new Float32Array(2000), { at: 1, len: 2 }, 4)).toEqual({ at: 1, len: 2 });
  });
  it('counts bars both ways from the first tap, and follows a take that drifts', () => {
    const gr: Grid = { marks: [{ at: 10, len: 2, bar: 0 }], beats: 4 };
    expect(barAt(gr, -3)).toBe(4); expect(barOf(gr, 9.9)).toBe(-1); expect(barOf(gr, 10)).toBe(0); expect(span(gr, 31)).toEqual([-5, 10]); expect(bpmOf(gr, 0)).toBe(120);
    const r = retap(gr, { at: 30.6, len: 2.1 });
    expect(barAt(r, 0)).toBe(10); expect(barAt(r, 10)).toBeCloseTo(30.6); expect(barAt(r, 5)).toBeCloseTo(20.3); expect(barAt(r, 11)).toBeCloseTo(32.7);
    expect(barAt(shift(r, 0.5), 10)).toBeCloseTo(31.1);
  });
});

describe('the chart', () => {
  const d0 = newSong('x').data, am = key('A', 'minor');
  it('new bar lines keep every guess at its moment', () => {
    const g: Grid = { marks: [{ at: 10, len: 2, bar: 0 }], beats: 4 }; let d: typeof d0 = { ...d0, grid: g, parts: { 4: 'Chorus' } };
    d = { ...setGuess(d, 3, 0, withChord(C('Am'))), parts: d.parts };
    const n = regrid(d, { marks: [{ at: 6.05, len: 2, bar: 0 }], beats: 4 });
    expect(Object.keys(n.bars)).toEqual(['5']); expect(n.parts).toEqual({ 6: 'Chorus' });
    expect(Object.keys(slide(d, -1).bars)).toEqual(['2']);
  });
  it('a bar splits in two and back, and a new bass keeps the chord over it', () => {
    let d = setGuess(d0, 0, 0, withChord(C('C'))); d = splitBar(d, 0); d = setGuess(d, 0, 1, withChord(C('G')));
    expect(d.bars[0].map((g) => g.chord)).toEqual(['C', 'G']); expect(splitBar(d, 0).bars[0].map((g) => g.chord)).toEqual(['C']);
    expect(withBass({ bass: 0, chord: 'C', mark: 'sure' }, 4, null)).toEqual({ bass: 4, chord: 'C/E' }); expect(withBass({ bass: 4, chord: 'C/E' }, 0, null).chord).toBe('C');
    expect(Object.keys(setGuess(setGuess(d0, 2, 0, { bass: 1 }), 2, 0, {}).bars)).toEqual([]);
  });
  it('a copied part still needs the ear, keeps what was there, and shows where two times differ', () => {
    let d = setGuess(setGuess(d0, 0, 0, { ...withChord(C('Am')), mark: 'sure' }), 1, 0, { ...withChord(C('F')), mark: 'sure' });
    d = setGuess(d, 9, 0, withChord(C('Dm'))); d = copyBars(d, 0, 8, 2);
    expect(d.bars[8]).toEqual([{ bass: 9, chord: 'Am' }]); expect(d.bars[9][0].chord).toBe('Dm');
    expect(otherTime(d, 9)).toEqual({ bar: 1, guess: d.bars[1] }); expect(otherTime(d, 1)?.bar).toBe(9); expect(otherTime(d, 8)).toBeNull();
    expect(partAt({ ...d0, parts: { 0: 'Verse', 8: 'Chorus' } }, 7)).toBe('Verse');
  });
  it('offers the key’s own chords that hold the bass note first, the ones built on it before the rest', () => {
    const o = chordsOver(4, key('C', 'major')), n = o.inKey.map(chordName);
    expect(n.slice(0, 2)).toEqual(['Em', 'Em7']); expect(n).toContain('C/E'); expect(n).toContain('Am/E'); expect(n).not.toContain('G'); expect(o.other.map(chordName)).toContain('E7');
    expect(chordsOver(4, am).inKey.map(chordName)).toContain('E7');   // a minor key's own V7
    for (let b = 0; b < 12; b++) for (const k of [null, am, key('F#', 'major')]) { const all = chordsOver(b, k); expect(all.inKey.length + all.other.length).toBeGreaterThan(5); expect(new Set([...all.inKey, ...all.other].map(chordName)).size).toBe(all.inKey.length + all.other.length); }
    expect(outside(am, C('D'))).toBe(false); expect(outside(am, C('Bb'))).toBe(true); expect(outside(null, C('Bb'))).toBe(false);
  });
  it('is kept with Lab’s progressions, reads back the same, and shrugs off a damaged one', () => {
    const s = newSong('Opener', { key: 'A minor', grid: { marks: [{ at: 1, len: 2, bar: 0 }], beats: 4 } }); s.data = setGuess(splitBar(setGuess(s.data, 0, 0, withChord(C('Am'))), 0), 0, 1, withChord(C('F')));
    const r = JSON.parse(JSON.stringify(toRec(s))); expect(r.slots).toEqual(['Am|2', 'F|2']); expect(fromRec(r)).toEqual(s);
    expect(fromRec({ ...r, song: undefined })).toBeNull();
    const bad = fromRec({ ...r, name: 5, song: { key: 'H dur', bars: { a: 1, 3: [{ chord: 'what', bass: 40 }] }, grid: { marks: [{ at: 'x' }] }, links: 4, count: -3 } } as never)!;
    expect(bad.data).toMatchObject({ key: null, grid: null, links: [], count: 1, bars: { 3: [{}] } });
  });
});

describe('clues', () => {
  it('names notes of the chord in made-up bars, and almost never one that isn’t there', () => {
    const Q = { '': [0, 4, 7], m: [0, 3, 7], 7: [0, 4, 7, 10], m7: [0, 3, 7, 10], maj7: [0, 4, 7, 11] }; let named = 0, all = 0, wrong = 0;
    for (const r of [0, 3, 7, 10]) for (const iv of Object.values(Q)) {
      const b = band(1, 100, [[36 + r, iv.map((i) => 48 + ((r + i) % 12))]]), l = loudNotes(noteStrengths(b.x, SR, b.lead, b.lead + 4 * b.beat), null).map((n) => (n.pc - r + 12) % 12);
      all += iv.length; named += iv.filter((i) => l.includes(i)).length; wrong += l.filter((i) => !iv.includes(i)).length;
    }
    expect(named / all).toBeGreaterThan(0.7); expect(wrong).toBeLessThanOrEqual(2);
  });
  it('says which loud notes a chord leaves out', () => {
    const s = [1, 0, 0, 0, 0.8, 0, 0, 0.7, 0, 0.9, 0, 0]; expect(loudNotes(s, C('Am'))).toEqual([{ pc: 0, inChord: true }, { pc: 9, inChord: true }, { pc: 4, inChord: true }, { pc: 7, inChord: false }]); expect(loudNotes(s, C('F/G')).find((n) => n.pc === 7)!.inChord).toBe(true);
  });
  it('stays quiet for a drum break and for silence', () => {
    let s = 5; const noise = Float32Array.from({ length: SR * 2 }, () => { s = (s * 1664525 + 1013904223) % 4294967296; return (s / 4294967296 - 0.5) * 0.3; });
    expect(loudNotes(noteStrengths(noise, SR, 0, 2), null).length).toBeLessThanOrEqual(1); expect(noteStrengths(new Float32Array(SR), SR, 0, 1)).toBeNull();
  });
});

describe('a pasted chart', () => {
  const names = (t: string) => readChart(t).bars.map((b) => b.map((g) => g.chord ?? (g.bass !== undefined ? `bass${g.bass}` : g.said ?? '-')).join(' '));
  it('keeps chords, drops lyrics, reads parts and repeats', () => {
    const c = readChart('Sunday opener\n[Verse 1]\nAm   F    C     G\nWalking down a road I know\nAm F C G x2\n\nChorus:\n| F | G | Am G | % |\nAnd I am a man\n');
    expect(c.bars.length).toBe(16); expect(c.parts).toEqual({ 0: 'Verse 1', 12: 'Chorus' }); expect(c.bars[14].map((g) => g.chord)).toEqual(['Am', 'G']); expect(c.bars[15][0].chord).toBe('G'); expect(c.unread).toEqual([]);
  });
  it('reads the ways people write chords', () => {
    expect(names('am dm F#m7b5 B♭ Cmaj7 G7sus4 D/F# E7(b9)')).toEqual(['Am', 'Dm', 'F#m7b5', 'Bb', 'Cmaj7', 'G7sus4', 'D/F#', 'E7b9']);
    expect(names('[Am]Hello from [F]here to [C/E]there')).toEqual(['Am', 'F', 'C/E']); expect(names('Dm7-G7-Cmaj7')).toEqual(['Dm7', 'G7', 'Cmaj7']);
    expect(names('| N.C. | A5 | C |')).toEqual(['-', 'bass9', 'C']);
  });
  it('marks what it changed or could not read instead of guessing quietly', () => {
    const c = readChart('| Am | Fmaj7#11 | Cxyz | G |'); expect(c.bars[1][0]).toMatchObject({ chord: 'Fmaj7', said: 'Fmaj7#11', mark: 'unsure' }); expect(c.bars[2][0]).toEqual({ said: 'Cxyz', mark: 'unsure' }); expect(c.unread).toEqual(['Cxyz']);
  });
  it('does not take words for chords', () => { for (const l of ['A day in the life', 'Am I a fool', 'Be good to me', 'I am a man', 'Go', 'dead end', 'a']) expect(readChart(l).bars.length, l).toBe(0); expect(readToken('add').chord).toBeNull(); });
  it('suggests a key', () => {
    const top = (t: string) => { const k = likelyKeys(readChart(t).chords)[0]; return `${k.tonic.letter} ${k.mode}`; };
    expect(top('C G Am F')).toBe('C major'); expect(top('Am F C G Am F E7 Am')).toBe('A minor'); expect(top('G D Em C G D G')).toBe('G major'); expect(likelyKeys([])).toEqual([]);
  });
});
