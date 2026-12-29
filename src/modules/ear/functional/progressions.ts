import { type Chord, chordPcs } from '../../../theory/chords';
import { type Key } from '../../../theory/keys';
import { numeralText, tokenNumeral } from '../../../theory/numerals';
import { parseNumeral } from '../../../theory/parse';
import { PRESETS } from '../../lab/model';

export type Fn = 'T' | 'PD' | 'D';
export interface ProgLevel { name: string; mode: 'major' | 'minor'; pool: string[]; extras: string[]; len: number; startOnI: boolean; beats: 2 | 4; pad: string[] }
const L1 = ['I', 'IV', 'V'];
const SEVENTHS = ['Imaj7', 'ii7', 'IVmaj7', 'V7', 'vi7'];
const MINOR = ['i', 'iiø7', 'III', 'iv', 'v', 'V', 'VI', 'VII'];
const BORROWED = ['bVII', 'iv', 'bVI'];
const SECONDARY = ['V7/ii', 'V7/V', 'V7/vi'];
export const PROG_LEVELS: ProgLevel[] = [
  { name: 'I, IV and V', mode: 'major', pool: L1, extras: [], len: 4, startOnI: true, beats: 2, pad: L1 },
  { name: 'Add vi', mode: 'major', pool: [...L1, 'vi'], extras: [], len: 4, startOnI: true, beats: 2, pad: [...L1, 'vi'] },
  { name: 'Add ii', mode: 'major', pool: [...L1, 'vi', 'ii'], extras: [], len: 4, startOnI: true, beats: 2, pad: [...L1, 'vi', 'ii'] },
  { name: 'Seventh chords', mode: 'major', pool: SEVENTHS, extras: [], len: 4, startOnI: false, beats: 4, pad: SEVENTHS },
  { name: 'Add iii7 and viiø7', mode: 'major', pool: [...SEVENTHS, 'iii7', 'viiø7'], extras: [], len: 4, startOnI: false, beats: 4, pad: [...SEVENTHS, 'iii7', 'viiø7'] },
  { name: 'Minor key', mode: 'minor', pool: MINOR, extras: [], len: 4, startOnI: false, beats: 4, pad: MINOR },
  { name: 'One borrowed chord', mode: 'major', pool: SEVENTHS, extras: BORROWED, len: 4, startOnI: false, beats: 4, pad: [...SEVENTHS, ...BORROWED] },
  { name: 'One secondary dominant', mode: 'major', pool: SEVENTHS, extras: SECONDARY, len: 4, startOnI: false, beats: 4, pad: [...SEVENTHS, ...SECONDARY] },
  { name: 'Everything above', mode: 'major', pool: [...SEVENTHS, 'iii7', 'viiø7'], extras: [...BORROWED, ...SECONDARY], len: 6, startOnI: false, beats: 4, pad: [...SEVENTHS, 'iii7', 'viiø7', ...BORROWED, ...SECONDARY] },
];
export const PROG_TOP = PROG_LEVELS.length;

const FN: Record<string, Fn> = {
  I: 'T', Imaj7: 'T', vi: 'T', vi7: 'T', iii: 'T', iii7: 'T', i: 'T', III: 'T', VI: 'T',
  ii: 'PD', ii7: 'PD', IV: 'PD', IVmaj7: 'PD', iiø7: 'PD', iv: 'PD',
  V: 'D', V7: 'D', viiø7: 'D', v: 'D', VII: 'D',
};
export const fnOf = (t: string): Fn => FN[t] ?? 'D';
/** Row-stochastic function transition table from the spec. */
export const TRANS: Record<Fn, Record<Fn, number>> = {
  T: { T: 0.25, PD: 0.5, D: 0.25 },
  PD: { T: 0.2, PD: 0.2, D: 0.6 },
  D: { T: 0.75, PD: 0.25, D: 0 },
};
const SECONDARY_TARGET: Record<string, string> = { 'V7/ii': 'ii7', 'V7/V': 'V7', 'V7/vi': 'vi7' };

export interface ProgQuestion { key: Key; level: number; chords: Chord[]; tokens: string[]; beats: number; fromPreset?: boolean }

const normTok = (t: string) => t.replace(/\*\d$/, '').replace(/x\d+$/, '');
const presetFits = (numerals: string, pool: Set<string>, mode: string, level: number, len: number) => {
  const toks = numerals.split(/\s+/).map(normTok);
  return toks.length === len && toks.every((t) => pool.has(t)) && (PROG_LEVELS[level - 1].mode === mode);
};

export function makeProgQuestion(level: number, k: Key, rnd: () => number, pick: (cands: string[], previous?: string) => string): ProgQuestion {
  const L = PROG_LEVELS[level - 1];
  const pool = new Set([...L.pool, ...L.extras]);
  let tokens: string[] | null = null;
  let fromPreset = false;
  if (rnd() < 0.4) {
    const fits = PRESETS.filter((p) => presetFits(p.numerals, pool, p.mode, level, L.len));
    if (fits.length) { tokens = fits[Math.floor(rnd() * fits.length)].numerals.split(/\s+/).map(normTok); fromPreset = true; }
  }
  if (!tokens) {
    const t: string[] = [];
    const place = (x: string) => t.push(x);
    const byFn = (f: Fn) => L.pool.filter((x) => fnOf(x) === f);
    let cur = L.startOnI ? L.pool.find((x) => x === 'I' || x === 'i' || x === 'Imaj7')! : pick(L.pool);
    place(cur);
    // one extra (borrowed / secondary) at a random later slot, with its target following a secondary
    const extra = L.extras.length ? L.extras[Math.floor(rnd() * L.extras.length)] : null;
    const extraAt = extra ? 1 + Math.floor(rnd() * (L.len - 2)) : -1;
    while (t.length < L.len) {
      if (extra && t.length === extraAt && !t.includes(extra)) {
        const target = SECONDARY_TARGET[extra];
        if (target) { place(extra); if (t.length < L.len) place(target); continue; }
        place(extra); continue;
      }
      const r = rnd();
      const row = TRANS[fnOf(cur)];
      const f: Fn = r < row.T ? 'T' : r < row.T + row.PD ? 'PD' : 'D';
      let cands = byFn(f).filter((x) => x !== cur);
      if (!cands.length) cands = L.pool.filter((x) => x !== cur);
      cur = pick(cands, cur);
      place(cur);
    }
    tokens = t.slice(0, L.len);
  }
  const chords = tokens.map((x) => { const r = parseNumeral(x, k); if (!('chord' in r)) throw new Error(`bad numeral ${x}`); return r.chord; });
  return { key: k, level, chords, tokens, beats: L.beats, fromPreset };
}

/** Same chord in this key regardless of how the numeral is spelled. */
export const sameChord = (a: Chord, b: Chord) => a.root.letter === b.root.letter && a.root.acc === b.root.acc && a.quality === b.quality;
export const tokenChord = (k: Key, t: string): Chord => { const r = parseNumeral(t, k); if (!('chord' in r)) throw new Error(t); return r.chord; };
export const tokenText = (k: Key, t: string) => numeralText(tokenNumeral(k, t, tokenChord(k, t)));
export { chordPcs };
