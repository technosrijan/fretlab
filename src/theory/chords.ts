import {
  type Note, accAscii, display, pc, sameNote, transpose, toString as noteStr,
} from './pitch';
import { type Key, keyNotes } from './keys';
import { type Quality, QUALITIES, qualityOf } from './qualities';
import type { ScaleName } from './scales';

export interface Chord { root: Note; quality: string; bass?: Note }

export const chord = (root: Note, quality: string, bass?: Note): Chord => ({ root, quality, bass });

/** Spelled chord tones, root first, in catalog order. */
export function chordTones(c: Chord): Note[] {
  return qualityOf(c.quality).intervals.map((iv) => transpose(c.root, iv));
}
/** Pitch classes straight from semitones, so it works even when a root cannot be spelled. */
export const chordPcs = (c: Chord): number[] => qualityOf(c.quality).intervals.map((iv) => (pc(c.root) + iv.semis) % 12);

/** Display name with unicode accidentals: F♯m7♭5, C/E. */
export function chordName(c: Chord): string {
  const base = display(c.root) + qualityOf(c.quality).symbol;
  return c.bass && !sameNote(c.bass, c.root) ? `${base}/${display(c.bass)}` : base;
}
/** ASCII form for logs, storage and parse round-trips: F#m7b5, C/E. */
export function chordString(c: Chord): string {
  const sym = qualityOf(c.quality).symbol.replace(/♭/g, 'b').replace(/♯/g, '#').replace('°', 'dim').replace('ø', 'm7b5');
  const base = noteStr(c.root) + sym;
  return c.bass && !sameNote(c.bass, c.root) ? `${base}/${noteStr(c.bass)}` : base;
}

const TRIADS = ['maj', 'min', 'dim', 'aug'];
const SEVENTHS = ['maj7', 'm7', '7', 'm7b5', 'dim7', 'mMaj7'];

function qualityFromSemis(rootPc: number, notes: Note[], size: 3 | 4): string {
  const semis = notes.map((n) => (pc(n) - rootPc + 12) % 12).slice(0, size);
  const pool = size === 3 ? TRIADS : SEVENTHS;
  for (const id of pool) {
    const q = qualityOf(id);
    if (q.intervals.length === size && q.intervals.every((iv, i) => iv.semis % 12 === semis[i])) return id;
  }
  // e.g. augmented-major seventh (harmonic minor III): fall back to the triad.
  return size === 4 ? qualityFromSemis(rootPc, notes, 3) : 'maj';
}

export interface DiatonicChord { degree: number; chord: Chord; alt?: Chord }

/** Stack thirds on every degree. Minor keys also carry harmonic-minor alternates on degrees 5 and 7. */
export function diatonic(k: Key, size: 3 | 4): DiatonicChord[] {
  const build = (scale: Note[], i: number): Chord => {
    const notes = [0, 2, 4, 6].map((j) => scale[(i + j) % 7]);
    return chord(scale[i], qualityFromSemis(pc(scale[i]), notes, size));
  };
  const base = keyNotes(k);
  const harmonic = k.mode === 'minor' ? keyNotes(k, 'harmonicMinor') : null;
  return base.map((_, i) => {
    const c = build(base, i);
    if (harmonic && (i === 4 || i === 6)) {
      const alt = build(harmonic, i);
      return { degree: i + 1, chord: c, alt: chordName(alt) === chordName(c) ? undefined : alt };
    }
    return { degree: i + 1, chord: c };
  });
}

export const allQualityIds = () => QUALITIES.map((x) => x.id);
export const qualityObj = (c: Chord): Quality => qualityOf(c.quality);
export { accAscii };
export type { ScaleName };
