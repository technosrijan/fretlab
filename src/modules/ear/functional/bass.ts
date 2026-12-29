import { type Chord, chord } from '../../../theory/chords';
import { type Key, key as mkKey } from '../../../theory/keys';
import { numeralText, numeral } from '../../../theory/numerals';
import { parseNumeral } from '../../../theory/parse';
import { pc, transpose, interval } from '../../../theory/pitch';
import { ALL_DEGREES } from './degrees';

export interface BassLevel { name: string; pool: string[]; len: number; startOnI: boolean; inversions?: boolean; pad: string[] }
const T3 = ['I', 'IV', 'V'];
export const BASS_LEVELS: BassLevel[] = [
  { name: 'I, IV and V', pool: T3, len: 3, startOnI: true, pad: ['1', '4', '5'] },
  { name: 'Add vi', pool: [...T3, 'vi'], len: 4, startOnI: true, pad: ['1', '4', '5', '6'] },
  { name: 'Add ii and iii', pool: [...T3, 'vi', 'ii', 'iii'], len: 4, startOnI: true, pad: ['1', '2', '3', '4', '5', '6'] },
  { name: 'Seventh chords', pool: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7'], len: 4, startOnI: false, pad: ['1', '2', '3', '4', '5', '6'] },
  { name: 'Borrowed ♭VII and ♭VI', pool: ['Imaj7', 'ii7', 'iii7', 'IVmaj7', 'V7', 'vi7', 'bVII', 'bVI'], len: 4, startOnI: false, pad: ['1', '2', '3', '4', '5', '6', '♭6', '♭7'] },
  { name: 'Inversions', pool: ['I', 'IV', 'V', 'I/3', 'V/7', 'IV/3'], len: 4, startOnI: false, inversions: true, pad: ['1', '3', '4', '5', '6'] },
];
export const BASS_TOP = BASS_LEVELS.length;

export interface BassQuestion { key: Key; level: number; chords: Chord[]; numerals: string[]; answers: string[] }

const DEG_LABEL = (k: Key, c: Chord): string => {
  const n = c.bass ?? c.root;
  const s = (pc(n) - pc(k.tonic) + 12) % 12;
  return ALL_DEGREES[s];
};
export const bassDegree = (k: Key, c: Chord) => DEG_LABEL(k, c);

function build(k: Key, token: string): Chord {
  const [head, inv] = token.split('/');
  const r = parseNumeral(head, k);
  if (!('chord' in r)) throw new Error(`bad numeral ${token}`);
  if (!inv) return r.chord;
  // /3 puts the third in the bass; /7 is a dominant seventh with its flat seventh in the bass
  if (inv === '3') return chord(r.chord.root, r.chord.quality, transpose(r.chord.root, interval(r.chord.quality === 'min' ? 'b3' : '3')));
  return chord(r.chord.root, '7', transpose(r.chord.root, interval('b7')));
}

const C = mkKey('C', 'major');
/** The degree a pool token puts in the bass: V/7 is V7 over its own seventh, which is the 4 of the key. */
export const tokenDegree = (token: string): string => bassDegree(C, build(C, token));

export function makeBassQuestion(level: number, k: Key, pick: (pool: string[], previous?: string) => string): BassQuestion {
  const L = BASS_LEVELS[level - 1];
  const tokens: string[] = [];
  const seventh = (t: string) => t.replace(/\/.*/, '');
  const first = L.startOnI ? L.pool.find((t) => t === 'I' || t === 'Imaj7')! : pick(L.pool);
  tokens.push(first);
  while (tokens.length < L.len) {
    let t = pick(L.pool, tokens[tokens.length - 1]);
    // same chord twice running is dull; for inversions, same root with a new bass is also skipped
    let guard = 0;
    while (seventh(t) === seventh(tokens[tokens.length - 1]) && guard++ < 20) t = pick(L.pool, tokens[tokens.length - 1]);
    tokens.push(t);
  }
  const chords = tokens.map((t) => build(k, t));
  // a chord over another bass note reads as chord / bass degree: I/3, V7/4, IV/6
  return { key: k, level, chords, numerals: chords.map((c) => numeralText(numeral(k, c)) + (c.bass ? `/${DEG_LABEL(k, c)}` : '')), answers: chords.map((c) => DEG_LABEL(k, c)) };
}
