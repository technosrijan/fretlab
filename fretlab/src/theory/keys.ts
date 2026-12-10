import { type Note, note, parseNote } from './pitch';
import { type ScaleName, scaleNotes } from './scales';

export type Mode = 'major' | 'minor';
export interface Key { tonic: Note; mode: Mode }

export const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
export const MINOR_KEYS = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'];
const EXTRA_MAJOR = ['C#', 'Gb', 'Cb'];
const EXTRA_MINOR = ['D#', 'A#', 'Ab'];

export const key = (tonic: string, mode: Mode): Key => ({ tonic: parseNote(tonic), mode });
export const pickerKeys = (): Key[] => [
  ...MAJOR_KEYS.map((t) => key(t, 'major')),
  ...MINOR_KEYS.map((t) => key(t, 'minor')),
];
/** Picker keys plus the six that only tests and the parser use. */
export const allKeys = (): Key[] => [
  ...pickerKeys(),
  ...EXTRA_MAJOR.map((t) => key(t, 'major')),
  ...EXTRA_MINOR.map((t) => key(t, 'minor')),
];

export const keyScaleName = (k: Key): ScaleName => (k.mode === 'major' ? 'major' : 'minor');
export const keyNotes = (k: Key, scale: ScaleName = keyScaleName(k)): Note[] => scaleNotes(k.tonic, scale);
export const keyName = (k: Key) => `${k.tonic.letter}${['♭♭', '♭', '', '♯', '♯♯'][k.tonic.acc + 2]} ${k.mode}`;
export const tonicOf = (k: Key): Note => k.tonic;
export { note };
