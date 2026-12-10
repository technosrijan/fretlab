export type Letter = 'C' | 'D' | 'E' | 'F' | 'G' | 'A' | 'B';
export const LETTERS: Letter[] = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];
export const NAT: Record<Letter, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };

/** A spelled note. acc: -2 (double flat) … +2 (double sharp). */
export interface Note { letter: Letter; acc: number }
export const note = (letter: Letter, acc = 0): Note => ({ letter, acc });

/** Interval with a letter-distance number (1,2,3 … 13) and a semitone count. */
export interface Interval { num: number; semis: number; label: string }

const MAJOR_SEMIS = [0, 2, 4, 5, 7, 9, 11];

/** '1' '♭3' 'b3' '#5' 'bb7' '9' '♯9' → Interval. */
export function interval(label: string): Interval {
  const norm = label.replace(/♭/g, 'b').replace(/♯/g, '#');
  const m = /^(bb|b|#)?(\d+)$/.exec(norm);
  if (!m) throw new Error(`bad interval ${label}`);
  const num = Number(m[2]);
  const base = MAJOR_SEMIS[(num - 1) % 7] + 12 * Math.floor((num - 1) / 7);
  const shift = m[1] === 'bb' ? -2 : m[1] === 'b' ? -1 : m[1] === '#' ? 1 : 0;
  return { num, semis: base + shift, label: norm };
}

export const pc = (n: Note): number => (((NAT[n.letter] + n.acc) % 12) + 12) % 12;

/** MIDI number; octave is the letter's octave, so B♯3 = 60 and C♭4 = 59. */
export const midi = (n: Note, octave: number): number => 12 * (octave + 1) + NAT[n.letter] + n.acc;

export function transpose(n: Note, iv: Interval): Note {
  const li = LETTERS.indexOf(n.letter);
  const target = LETTERS[(li + iv.num - 1) % 7];
  const natural = ((NAT[target] - NAT[n.letter] + 12) % 12) + 12 * Math.floor((iv.num - 1) / 7);
  const acc = n.acc + iv.semis - natural;
  if (Math.abs(acc) > 2) throw new Error(`cannot spell ${n.letter}${n.acc} + ${iv.label}`);
  return { letter: target, acc };
}

export const sameNote = (a: Note, b: Note) => a.letter === b.letter && a.acc === b.acc;
export const samePc = (a: Note, b: Note) => pc(a) === pc(b);

const ACC_ASCII = ['bb', 'b', '', '#', '##'];
const ACC_TEXT = ['♭♭', '♭', '', '♯', '𝄪'];
export const accAscii = (acc: number) => ACC_ASCII[acc + 2];
/** ASCII name for logs and storage: Bb, F#. */
export const toString = (n: Note) => n.letter + accAscii(n.acc);
/** Parts for the <Acc> component. accText is the ASCII accidental ('b', '#' …). */
export const noteName = (n: Note) => ({ letter: n.letter, accText: accAscii(n.acc) });
/** Unicode display name: B♭, F♯. */
export const display = (n: Note) => n.letter + ACC_TEXT[n.acc + 2].replace('𝄪', '♯♯');

export function parseNote(s: string): Note {
  const m = /^([A-G])(bb|b|♭♭|♭|##|♯♯|#|♯)?$/.exec(s);
  if (!m) throw new Error(`bad note ${s}`);
  const a = (m[2] ?? '').replace(/♭/g, 'b').replace(/♯/g, '#');
  return { letter: m[1] as Letter, acc: a === 'bb' ? -2 : a === 'b' ? -1 : a === '##' ? 2 : a === '#' ? 1 : 0 };
}
