import type { NoteSpec } from '../audio/engine';
import { bassOf, earVoicings, specsFor } from '../modules/ear/functional/sound';
import { type Chord, chordPcs } from '../theory/chords';
import { type Grid, barAt, barEnd, span } from './bars';
import { type SongData, barOfChart, readChord } from './model';
import type { Cue } from './player';

/** Bar lines to work with: the marked ones, or an even count at a steady tempo for a chart without a recording. */
export const gridOf = (d: SongData): Grid => d.grid ?? { marks: [{ at: 0, len: 240 / d.bpm, bar: 0 }], beats: 4 };
/** First and last bar of the song. */
export function rangeOf(d: SongData): [number, number] {
  const keys = Object.keys(d.bars).map(Number), [a, b] = d.grid && d.file ? span(d.grid, d.file.dur) : [0, d.count - 1];
  return [Math.min(a, ...keys), Math.max(b, ...keys)];
}
/** A chord as a guitar grip with its bass lowest. A chord no grip fits is stacked plainly rather than left silent. */
export function chordSpecs(c: Chord): NoteSpec[] {
  try { return specsFor(earVoicings([c])[0]); } catch { const low = bassOf(c); return [low, ...chordPcs(c).map((p) => ({ midi: 52 + ((p - 52 % 12 + 12) % 12) }))]; }
}
export const bassSpec = (pc: number): NoteSpec => { let m = 40; while (m % 12 !== pc) m++; return { midi: m, string: 0 }; };
/** The guess as it is played over the loop: chords where there are chords, the bass note alone where that is all there is so far. */
export function guessCues(d: SongData, from: number, n: number): Cue[] {
  const g = gridOf(d), t0 = barAt(g, from), out: Cue[] = [];
  const all = Array.from({ length: n }, (_, i) => barOfChart(d, from + i)), chords = all.flat().map((x) => readChord(x.chord));
  let grips: (NoteSpec[] | null)[];
  try { const v = earVoicings(chords.filter((c): c is Chord => !!c)).map(specsFor); let k = 0; grips = chords.map((c) => (c ? v[k++] : null)); } catch { grips = chords.map((c) => (c ? chordSpecs(c) : null)); }
  let k = 0;
  all.forEach((bar, i) => {
    const a = barAt(g, from + i) - t0, len = barEnd(g, from + i) - barAt(g, from + i);
    bar.forEach((x, h) => { const specs = grips[k++] ?? (x.bass !== undefined ? [bassSpec(x.bass)] : null); if (specs) out.push({ t: a + (h * len) / bar.length, dur: len / bar.length, specs }); });
  });
  return out;
}
/** A click on every beat, for checking the bar lines by ear. */
export function clickCues(g: Grid, from: number, n: number): Cue[] {
  return Array.from({ length: n }, (_, i) => i).flatMap((i) => { const a = barAt(g, from + i), len = barEnd(g, from + i) - a; return Array.from({ length: g.beats }, (_, k) => ({ t: a - barAt(g, from) + (k * len) / g.beats, dur: 0.1, click: k ? 'beat' as const : 'one' as const })); });
}
