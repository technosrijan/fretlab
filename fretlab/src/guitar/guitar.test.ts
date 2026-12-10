import { describe, expect, it } from 'vitest';
import { chordPcs, chordTones } from '../theory/chords';
import { parseChord } from '../theory/parse';
import { QUALITIES } from '../theory/qualities';
import { allKeys } from '../theory/keys';
import { MAJOR_KEYS } from '../theory/keys';
import { parseNote, pc } from '../theory/pitch';
import { chord } from '../theory/chords';
import { fretString, positionsOf, toMidi } from './fretboard';
import { caged, drop2, drop3, shells, triads, voicingsFor } from './voicings';
import { voiceLead } from './voiceLeading';
import { TUNING } from './tuning';

const ch = (s: string) => (parseChord(s) as any).chord;
const shellStr = (sym: string, set: string) => shells(ch(sym), [set as any]).filter((v) => !v.variant?.includes('add')).map(fretString);

describe('fretboard model', () => {
  it('tuning and positions', () => {
    expect(TUNING).toEqual([40, 45, 50, 55, 59, 64]);
    const p = positionsOf(0, { minFret: 0, maxFret: 12 });
    expect(p).toContainEqual({ string: 1, fret: 3 });
    expect(p).toContainEqual({ string: 0, fret: 8 });
    expect(p.every((x) => (TUNING[x.string] + x.fret) % 12 === 0)).toBe(true);
  });
});

describe('shells (spec examples)', () => {
  it('S6a G family', () => {
    expect(shellStr('Gmaj7', 'S6a')).toContain('3x44xx');
    expect(shellStr('G7', 'S6a')).toContain('3x34xx');
    expect(shellStr('Gm7', 'S6a')).toContain('3x33xx');
  });
  it('S6b G family', () => {
    expect(shellStr('Gmaj7', 'S6b')).toContain('324xxx');
    expect(shellStr('G7', 'S6b')).toContain('323xxx');
    expect(shellStr('Gm7', 'S6b')).toContain('313xxx');
  });
  it('S5a C family', () => {
    expect(shellStr('Cmaj7', 'S5a')).toContain('x3x45x');
    expect(shellStr('C7', 'S5a')).toContain('x3x35x');
    expect(shellStr('Cm7', 'S5a')).toContain('x3x34x');
  });
  it('S5b C family', () => {
    expect(shellStr('Cmaj7', 'S5b')).toContain('x324xx');
    expect(shellStr('C7', 'S5b')).toContain('x323xx');
    expect(shellStr('Cm7', 'S5b')).toContain('x313xx');
  });
  it('m7b5 offers an add-b5 variant', () => {
    const v = shells(ch('Cm7b5'));
    expect(v.some((x) => x.variant?.includes('add♭5'))).toBe(true);
    expect(v.find((x) => x.variant?.includes('add♭5'))!.intervals.filter(Boolean)).toContain('♭5');
  });
});

describe('CAGED', () => {
  it('C-major instances reproduce the open chords', () => {
    const got = (name: string, root: string) =>
      caged(chord(parseNote(root), 'maj')).filter((v) => v.variant === `${name}-shape`).map(fretString);
    expect(got('C', 'C')).toContain('x32010');
    expect(got('A', 'A')).toContain('x02220');
    expect(got('G', 'G')).toContain('320003');
    expect(got('E', 'E')).toContain('022100');
    expect(got('D', 'D')).toContain('xx0232');
  });
});

describe('every generated voicing is playable and spells the chord', () => {
  const roots = MAJOR_KEYS.concat(['C#', 'Gb']);
  const fams = ['shell', 'drop2', 'drop3', 'triad', 'caged'] as const;
  it('pitch classes, span, fret range, one note per string', () => {
    let count = 0;
    for (const r of roots) {
      for (const q of QUALITIES) {
        const c = chord(parseNote(r), q.id);
        const allowed = new Set(chordPcs(c));
        for (const fam of fams) {
          for (const v of voicingsFor(c, fam)) {
            count++;
            const notes = toMidi(v);
            expect(notes.length).toBeGreaterThanOrEqual(3);
            for (const n of notes) {
              expect(allowed.has(n.midi % 12), `${r}${q.id} ${fam} ${fretString(v)}`).toBe(true);
              expect(n.fret).toBeGreaterThanOrEqual(0);
              expect(n.fret).toBeLessThanOrEqual(15);
            }
            expect(v.span).toBeLessThanOrEqual(fam === 'caged' ? 5 : 4);
            // root is sounding
            expect(notes.some((n) => n.midi % 12 === pc(c.root))).toBe(true);
            // string index matches the interval array
            v.frets.forEach((f, s) => expect(f === null).toBe(v.intervals[s] === null));
          }
        }
      }
    }
    expect(count).toBeGreaterThan(1000);
  });
  it('muted strings between sounding ones only in shells and drop-3', () => {
    for (const q of ['maj7', '7', 'm7']) {
      for (const v of [...drop2(ch('C' + (q === 'maj7' ? 'maj7' : q === 'm7' ? 'm7' : '7'))), ...triads(ch('C'))]) {
        const idx = v.frets.map((f, i) => (f === null ? -1 : i)).filter((i) => i >= 0);
        expect(idx[idx.length - 1] - idx[0] + 1).toBe(idx.length);
      }
    }
    expect(drop3(ch('Cmaj7')).length).toBeGreaterThan(0);
  });
  it('drop-2 and drop-3 produce all four inversions for a 7th chord', () => {
    expect(new Set(drop2(ch('Cmaj7')).map((v) => v.inversion)).size).toBe(4);
    expect(new Set(drop3(ch('Cmaj7')).map((v) => v.inversion)).size).toBe(4);
    expect(new Set(triads(ch('C')).map((v) => v.inversion)).size).toBe(3);
  });
  it('allKeys roots all get shells for 7th chords', () => {
    for (const k of allKeys()) expect(shells(chord(k.tonic, '7')).length).toBeGreaterThan(0);
  });
  it('notes keep their chord tones', () => {
    expect(chordTones(ch('G7')).length).toBe(4);
  });
});

describe('voice leading', () => {
  it('ii-V-I in C with shells stays within 5 frets and alternates S5/S6 roots', () => {
    const prog = ['Dm7', 'G7', 'Cmaj7'].map(ch);
    const vs = voiceLead(prog, { family: 'shell', startFret: 3 }) as NonNullable<ReturnType<typeof voiceLead>[number]>[];
    expect(vs.every(Boolean)).toBe(true);
    const frets = vs.flatMap((v) => v.frets.filter((f): f is number => f !== null && f > 0));
    expect(Math.max(...frets) - Math.min(...frets)).toBeLessThanOrEqual(5);
    expect(vs.map((v) => v.rootString)).toEqual([1, 0, 1]);
  });
});
