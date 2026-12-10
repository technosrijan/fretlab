import { type Interval, type Note, interval, transpose } from './pitch';

export type ScaleName =
  | 'major' | 'minor' | 'harmonicMinor' | 'melodicMinor'
  | 'dorian' | 'phrygian' | 'lydian' | 'mixolydian' | 'locrian';

export const SCALE_SEMIS: Record<ScaleName, number[]> = {
  major: [0, 2, 4, 5, 7, 9, 11],
  minor: [0, 2, 3, 5, 7, 8, 10],
  harmonicMinor: [0, 2, 3, 5, 7, 8, 11],
  melodicMinor: [0, 2, 3, 5, 7, 9, 11],
  dorian: [0, 2, 3, 5, 7, 9, 10],
  phrygian: [0, 1, 3, 5, 7, 8, 10],
  lydian: [0, 2, 4, 6, 7, 9, 11],
  mixolydian: [0, 2, 4, 5, 7, 9, 10],
  locrian: [0, 1, 3, 5, 6, 8, 10],
};
const MAJOR = SCALE_SEMIS.major;

/** One interval per letter: degree i is number i+1, accidental = semis − major semis. */
export function scaleIntervals(name: ScaleName): Interval[] {
  return SCALE_SEMIS[name].map((s, i) => {
    const d = s - MAJOR[i];
    const prefix = d === 0 ? '' : d === -1 ? 'b' : d === 1 ? '#' : d === -2 ? 'bb' : '##';
    return interval(`${prefix}${i + 1}`);
  });
}

export const scaleNotes = (tonic: Note, name: ScaleName): Note[] =>
  scaleIntervals(name).map((iv) => transpose(tonic, iv));
