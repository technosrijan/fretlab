import type { Chord } from '../../../theory/chords';
import { type Key } from '../../../theory/keys';
import { SEMIS, tonicMidi } from './degrees';
import { tokenChord } from './progressions';

/** In your head: think of a note, a chord or a bass line before you hear it, then compare. */
export type ThinkKind = 'note' | 'chord' | 'line';
export interface ThinkLevel { name: string; kind: ThinkKind; pool: string[] }
const SCALE = ['1', '2', '3', '4', '5', '6', '7'];
export const THINK_LEVELS: ThinkLevel[] = [
  { name: 'The 1, 3 and 5', kind: 'note', pool: ['1', '3', '5'] },
  { name: 'The whole scale', kind: 'note', pool: SCALE },
  { name: 'Chords', kind: 'chord', pool: ['ii7', 'iii7', 'IV', 'V7', 'vi7'] },
  { name: 'A bass line', kind: 'line', pool: SCALE },
];
/** Two answers instead of three makes a lucky round likelier, so chords ask for nine of ten. */
export const thinkBar = (level: number) => (THINK_LEVELS[level - 1].kind === 'chord' ? 0.9 : 0.8);

export type Side = 'lower' | 'same' | 'higher';
interface Base { key: Key; level: number; home: number }
export interface NoteThink extends Base { kind: 'note'; degree: string; target: number; probe: number; probeDegree: string; answer: Side }
export interface ChordThink extends Base { kind: 'chord'; token: string; chord: Chord; heard: Chord; heardToken: string; answer: 'same' | 'other' }
export interface LineThink extends Base { kind: 'line'; degrees: string[]; midis: number[]; heard: number[]; heardDegrees: string[]; answer: number }
export type ThinkQuestion = NoteThink | ChordThink | LineThink;

/** Scale step above home (0 = home, 7 = the octave) to semitones. */
const semis = (step: number) => 12 * Math.floor(step / 7) + SEMIS[SCALE[((step % 7) + 7) % 7]];
const degAt = (step: number) => SCALE[((step % 7) + 7) % 7];
/** Low home for bass lines: the lowest tonic a guitar in standard tuning has. */
export const lowHome = (k: Key) => 40 + ((((tonicMidi(k) - 40) % 12) + 12) % 12);

type Pick = (pool: string[], previous?: string) => string;
export function makeThink(level: number, k: Key, rnd: () => number, pick: Pick, previous?: string): ThinkQuestion {
  const L = THINK_LEVELS[level - 1];
  const any = <T,>(xs: T[]): T => xs[Math.floor(rnd() * xs.length)];
  if (L.kind === 'note') {
    const home = tonicMidi(k);
    const degree = pick(L.pool, previous);
    // "think 1" means the next home up: the one just heard would be no work
    const step = degree === '1' ? 7 : SCALE.indexOf(degree);
    // level 1 is a comparison you can feel (a third or a fourth away), level 2 closes in to the neighbouring notes
    const gaps = level === 1 ? [2, 3] : [1, 2];
    const lower = gaps.map((x) => step - x).filter((s) => s >= 0), higher = gaps.map((x) => step + x);
    const answer = any<Side>(['lower', 'same', 'higher']);
    const at = answer === 'same' ? step : any(answer === 'lower' ? (lower.length ? lower : [step - 1]) : higher);
    return { kind: 'note', key: k, level, home, degree, target: home + semis(step), probe: home + semis(at), probeDegree: degAt(at), answer };
  }
  if (L.kind === 'chord') {
    const token = pick(L.pool, previous);
    const same = rnd() < 0.5;
    const heardToken = same ? token : any(['I', ...L.pool].filter((t) => t !== token));
    return { kind: 'chord', key: k, level, home: tonicMidi(k), token, chord: tokenChord(k, token), heardToken, heard: tokenChord(k, heardToken), answer: same ? 'same' : 'other' };
  }
  const home = lowHome(k);
  const steps: number[] = [];
  while (steps.length < 4) { const s = Math.floor(rnd() * 7); if (s !== steps[steps.length - 1]) steps.push(s); }
  const at = Math.floor(rnd() * 4);
  // the changed note moves by a step or two and never lands on its neighbour, so the line still walks
  const near = [-2, -1, 1, 2].map((d) => steps[at] + d).filter((s) => s >= 0 && s < 7 && s !== steps[at - 1] && s !== steps[at + 1]);
  const swapped = near.length ? near : [0, 1, 2, 3, 4, 5, 6].filter((s) => s !== steps[at] && s !== steps[at - 1] && s !== steps[at + 1]);
  const heardSteps = steps.slice(); heardSteps[at] = any(swapped);
  return {
    kind: 'line', key: k, level, home, degrees: steps.map(degAt), midis: steps.map((s) => home + semis(s)),
    heardDegrees: heardSteps.map(degAt), heard: heardSteps.map((s) => home + semis(s)), answer: at,
  };
}

/** Silence to think in, and time to answer once it has sounded. Short enough that working it out by counting does not fit. */
export const THINK_S: Record<ThinkKind, number> = { note: 2.6, chord: 3, line: 5 };
export const ANSWER_S: Record<ThinkKind, number> = { note: 5, chord: 5, line: 6 };
export const HOME_S = 1.1;
export const LINE_GAP = 0.65;
export const soundsFor = (kind: ThinkKind) => (kind === 'line' ? 4 * LINE_GAP : 0);

/** Where a question is, from the audio clock: home sounding, silence, the sound, time up. */
export interface Timing { quiet: number; sound: number; end: number }
export const timingFor = (kind: ThinkKind, at: number): Timing => {
  const quiet = at + HOME_S, sound = quiet + THINK_S[kind];
  return { quiet, sound, end: sound + soundsFor(kind) + ANSWER_S[kind] };
};
export const stageAt = (t: Timing, now: number): 'home' | 'think' | 'answer' | 'late' =>
  now < t.quiet ? 'home' : now < t.sound ? 'think' : now < t.end ? 'answer' : 'late';

/** Frets for a handful of notes in one hand position, with home under the first finger or the second. */
export interface Spot { string: number; fret: number }
export function onePosition(midis: number[], home: number, tuning: readonly number[]): { base: number; spots: Spot[] } | null {
  const tries: { base: number; spots: Spot[]; cost: number }[] = [];
  for (let base = 0; base <= 10; base++) {
    const spots = midis.map((m) => { const s = tuning.findIndex((o) => m - o >= base && m - o <= base + 4); return s < 0 ? null : { string: s, fret: m - tuning[s] }; });
    if (spots.some((x) => !x)) continue;
    const h = tuning.findIndex((o) => home - o >= base && home - o <= base + 4);
    if (h < 0) continue;
    const hf = home - tuning[h];
    tries.push({ base, spots: spots as Spot[], cost: Math.abs(hf - base - 1) + (base === 0 ? 1 : 0) + base * 0.1 });
  }
  return tries.sort((a, b) => a.cost - b.cost)[0] ?? null;
}
