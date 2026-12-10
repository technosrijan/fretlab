import { type Key, key as mkKey } from '../../../theory/keys';
import { pc } from '../../../theory/pitch';

export const DEGREE_DESC: Record<string, string> = {
  '1': 'Home. Everything resolves here.',
  '♭2': 'Minor second. Tense; it slides down to 1.',
  '2': 'Second. Unstable; steps down to 1 or up to 3.',
  '♭3': 'Minor third. The dark colour; it falls to 2.',
  '3': 'Major third. Bright and settled.',
  '4': 'Fourth. It wants to fall to 3.',
  '♯4': 'Sharp fourth. The tritone; it pulls up to 5.',
  '5': 'Fifth. Open and stable.',
  '♭6': 'Minor sixth. Heavy; it falls to 5.',
  '6': 'Sixth. Sweet; it leans down to 5.',
  '♭7': 'Flat seventh. Bluesy; it falls to 6.',
  '7': 'Leading tone. It pulls hard up to 1.',
};
export const ALL_DEGREES = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
export const SEMIS: Record<string, number> = Object.fromEntries(ALL_DEGREES.map((d, i) => [d, i]));
const MAJ = ['1', '2', '3', '4', '5', '6', '7'];
const MIN = ['1', '2', '♭3', '4', '5', '♭6', '♭7'];
const order = (xs: string[]) => ALL_DEGREES.filter((d) => xs.includes(d));

export interface DegreeLevel { name: string; mode: 'major' | 'minor'; pool: string[]; offsets: number[]; two: boolean }
export const DEGREE_LEVELS: DegreeLevel[] = [
  { name: 'Home, third, fifth', mode: 'major', pool: ['1', '3', '5'], offsets: [12], two: false },
  { name: 'Add 2 and 4', mode: 'major', pool: ['1', '2', '3', '4', '5'], offsets: [12], two: false },
  { name: 'The whole major scale', mode: 'major', pool: MAJ, offsets: [12], two: false },
  { name: 'Minor key', mode: 'minor', pool: MIN, offsets: [0, 12, 24], two: false },
  { name: 'Major with ♭3 and ♭7', mode: 'major', pool: order([...MAJ, '♭3', '♭7']), offsets: [0, 12, 24], two: false },
  { name: 'Add ♭6 and ♭2', mode: 'major', pool: order([...MAJ, '♭3', '♭7', '♭6', '♭2']), offsets: [0, 12, 24], two: false },
  { name: 'All twelve degrees', mode: 'major', pool: ALL_DEGREES, offsets: [-12, 0, 12, 24], two: false },
  { name: 'Two-note fragments', mode: 'major', pool: ALL_DEGREES, offsets: [-12, 0, 12, 24], two: true },
];
export const DEGREE_TOP = DEGREE_LEVELS.length;

export const MAJOR_KEY_NAMES = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
export const MINOR_KEY_NAMES = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'];
export const keyFromName = (name: string, mode: 'major' | 'minor'): Key => mkKey(name, mode);

/** MIDI of the tonic for the cadence: C3..B3. */
export const tonicMidi = (k: Key) => 48 + pc(k.tonic);

/** Diatonic neighbours a chromatic degree steps to first, from the degree descriptions. */
const FIRST_STEP: Record<string, string> = { '♭2': '1', '♭3': '2', '♯4': '5', '♭6': '5', '♭7': '6', '3': '3', '♭5': '5' };

/** Stepwise walk home: [start, ..., '1']. Diatonic degrees take the shorter way (ties down); chromatic ones step to a neighbour first. */
export function walkHome(degree: string, mode: 'major' | 'minor'): string[] {
  const scale = mode === 'major' ? MAJ : MIN;
  const path = [degree];
  let cur = degree;
  if (!scale.includes(cur)) {
    cur = FIRST_STEP[cur] ?? scale.reduce((a, b) => (Math.abs(SEMIS[b] - SEMIS[cur]) < Math.abs(SEMIS[a] - SEMIS[cur]) ? b : a));
    if (!scale.includes(cur)) cur = scale.reduce((a, b) => (Math.abs(SEMIS[b] - SEMIS[cur]) < Math.abs(SEMIS[a] - SEMIS[cur]) ? b : a));
    path.push(cur);
  }
  let i = scale.indexOf(cur);
  if (i === 0) return path;
  const down = i, up = 7 - i;
  const dir = down <= up ? -1 : 1;
  while (i !== 0) { i = (i + dir + 7) % 7; path.push(scale[i]); if (i === 0) break; }
  return path;
}

export interface DegreeQuestion { key: Key; level: number; degrees: string[]; midis: number[] }
export function makeDegreeQuestion(level: number, k: Key, rnd: () => number, pick: (pool: string[], previous?: string) => string, previous?: string): DegreeQuestion {
  const L = DEGREE_LEVELS[level - 1];
  const base = tonicMidi(k);
  const n = L.two ? 2 : 1;
  const degrees: string[] = [];
  for (let i = 0; i < n; i++) degrees.push(pick(L.pool.filter((d) => !degrees.includes(d)), previous));
  const midis = degrees.map((d) => {
    let m = base + SEMIS[d] + L.offsets[Math.floor(rnd() * L.offsets.length)];
    while (m > 88) m -= 12;
    while (m < 40) m += 12;
    return m;
  });
  return { key: k, level, degrees, midis };
}
