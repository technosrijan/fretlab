import { type Note, interval, parseNote, pc, transpose } from './pitch';
import type { Key } from './keys';

/** Semitones above tonic → interval label (spec table). */
const DEGREE_FROM_TONIC = ['1', 'b2', '2', 'b3', '3', '4', '#4', '5', 'b6', '6', 'b7', '7'];
const DEFAULT_NAMES = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'Gb', 'G', 'Ab', 'A', 'Bb', 'B'];

/** Spell a bare pitch class: relative to the key if given, else with the default table. */
export function spellPc(p: number, k?: Key): Note {
  const n = ((p % 12) + 12) % 12;
  if (!k) return parseNote(DEFAULT_NAMES[n]);
  const semis = (n - pc(k.tonic) + 12) % 12;
  return transpose(k.tonic, interval(DEGREE_FROM_TONIC[semis]));
}
