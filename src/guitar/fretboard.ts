import { MAX_FRET, TUNING, midiAt } from './tuning';

/** 'rooted' is the playback family: the chord's bass at the bottom and every tone that names the chord above it. */
export type Family = 'shell' | 'drop2' | 'drop3' | 'triad' | 'caged' | 'rooted';

export interface Voicing {
  frets: (number | null)[];       // index 0 = string 6
  intervals: (string | null)[];   // degree label per sounding string ("1", "♭3", "♭7")
  rootString: number;             // index into TUNING
  family: Family;
  inversion: number;              // 0..3, by the note in the bass: 0 root, 1 third, 2 fifth, 3 seventh
  span: number;                   // max − min of fretted notes (open strings excluded)
  stretch?: boolean;              // span 5, CAGED barre forms only
  variant?: string;               // e.g. 'add♭5', 'C-shape'
}

export interface SoundingNote { string: number; fret: number; midi: number; interval: string }

/** Sounding notes low to high, each tagged with its string (the neck uses this to vibrate the right string). */
export function toMidi(v: Voicing): SoundingNote[] {
  const out: SoundingNote[] = [];
  v.frets.forEach((f, s) => {
    if (f !== null) out.push({ string: s, fret: f, midi: midiAt(s, f), interval: v.intervals[s] ?? '' });
  });
  return out.sort((a, b) => a.midi - b.midi);
}

export function positionsOf(pcValue: number, opts: { minFret?: number; maxFret?: number } = {}): { string: number; fret: number }[] {
  const lo = opts.minFret ?? 0;
  const hi = opts.maxFret ?? MAX_FRET;
  const out: { string: number; fret: number }[] = [];
  for (let s = 0; s < 6; s++) {
    for (let f = lo; f <= hi; f++) if ((TUNING[s] + f) % 12 === ((pcValue % 12) + 12) % 12) out.push({ string: s, fret: f });
  }
  return out;
}

export const spanOf = (frets: (number | null)[]): number => {
  const fretted = frets.filter((f): f is number => f !== null && f > 0);
  return fretted.length ? Math.max(...fretted) - Math.min(...fretted) : 0;
};
/** Lowest fretted position (0 for open-only chords): used to rank and window voicings. */
export const lowFret = (v: Voicing): number => {
  const fretted = v.frets.filter((f): f is number => f !== null && f > 0);
  return fretted.length ? Math.min(...fretted) : 0;
};
export const stringsOf = (v: Voicing) => v.frets.map((f, i) => (f === null ? -1 : i)).filter((i) => i >= 0);
export const fretString = (v: Voicing) => v.frets.map((f) => (f === null ? 'x' : f > 9 ? `(${f})` : String(f))).join('');
