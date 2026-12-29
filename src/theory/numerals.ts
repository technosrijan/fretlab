import { type Chord, chordTones } from './chords';
import { type Key, keyNotes } from './keys';
import { type Note, LETTERS, pc } from './pitch';
import { qualityOf } from './qualities';

export interface NumeralParts { acc: string; roman: string; upper: boolean; suffix: string; secondaryOf?: string }
export type Fn = 'T' | 'PD' | 'D' | 'B' | 'X';

export const ROMAN = ['I', 'II', 'III', 'IV', 'V', 'VI', 'VII'];

/** Upper case for a major 3rd or no 3rd (sus), lower for minor and diminished. */
export function isUpper(quality: string): boolean {
  const third = qualityOf(quality).intervals.find((iv) => iv.num === 3);
  return !third || third.semis === 4;
}

const ACC_FROM_DIFF: Record<number, string> = { [-2]: 'bb', [-1]: 'b', 0: '', 1: '#', 2: '##' };

/** Degree index (0–6) of a root relative to the key's tonic letter, and the accidental against the key's own scale. */
export function degreeOf(k: Key, root: Note): { index: number; diff: number; ref: Note } {
  const index = (LETTERS.indexOf(root.letter) - LETTERS.indexOf(k.tonic.letter) + 7) % 7;
  const ref = keyNotes(k)[index];
  let diff = (((pc(root) - pc(ref)) % 12) + 12) % 12;
  if (diff > 6) diff -= 12;
  return { index, diff, ref };
}

export function numeral(k: Key, c: Chord): NumeralParts {
  const { index, diff } = degreeOf(k, c.root);
  let d = diff;
  // Raised 7th in a minor key belongs to harmonic minor: vii°7, not ♯vii°7.
  if (k.mode === 'minor' && index === 6 && d === 1) d = 0;
  const upper = isUpper(c.quality);
  const roman = upper ? ROMAN[index] : ROMAN[index].toLowerCase();
  return { acc: ACC_FROM_DIFF[d] ?? '', roman, upper, suffix: qualityOf(c.quality).numeralSuffix };
}

const ACC_TEXT: Record<string, string> = { bb: '♭♭', b: '♭', '': '', '#': '♯', '##': '♯♯' };
/** Plain-text numeral: ♭VII, ii7, viiø7, V7/ii. */
export function numeralText(n: NumeralParts): string {
  return `${ACC_TEXT[n.acc] ?? ''}${n.roman}${n.suffix}${n.secondaryOf ? `/${n.secondaryOf}` : ''}`;
}

/** Numeral for a chord built from a token: V7/ii stays V7/ii, where the bare chord would read VI7. */
export function tokenNumeral(k: Key, token: string, c: Chord): NumeralParts {
  const n = numeral(k, c);
  const m = /^(vii[°ø]7|V7)\/([b#♭♯]?[ivIV]+)$/.exec(token);
  if (!m) return n;
  const lead = m[1] !== 'V7';
  return { ...n, acc: '', roman: lead ? 'vii' : 'V', upper: !lead, suffix: lead ? n.suffix : '7', secondaryOf: m[2].replace('b', '♭').replace('#', '♯') };
}

/** Function of a diatonic chord (spec table). */
export function functionOf(k: Key, c: Chord): Fn {
  const { index } = degreeOf(k, c.root);
  if (k.mode === 'major') return [0, 2, 5].includes(index) ? 'T' : [1, 3].includes(index) ? 'PD' : 'D';
  return [0, 2].includes(index) ? 'T' : [1, 3, 5].includes(index) ? 'PD' : 'D';
}
export { chordTones };
