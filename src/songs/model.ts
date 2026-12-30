import type { SavedProgression } from '../store/schema';
import { type Analysis, analyze, isDiatonic } from '../theory/analyze';
import { type Chord, chord, chordName, chordPcs, chordString, diatonic } from '../theory/chords';
import { type Key, key, keyName, pickerKeys } from '../theory/keys';
import { parseChord } from '../theory/parse';
import { type Note, display, pc } from '../theory/pitch';
import { spellPc } from '../theory/spelling';
import { type Grid, barAt, barEnd, barOf } from './bars';

/** What someone thinks a bar is. FretLab never says whether it is right: `mark` is their own verdict. */
export interface Guess { bass?: number; chord?: string; mark?: 'sure' | 'unsure'; said?: string }
/** One guess for a whole bar, or two when the chord changes halfway. */
export type Bar = Guess[];
export interface SongData {
  v: 1;
  key: string | null;                       // 'A minor', or null until home is found
  bars: Record<string, Bar>;
  parts: Record<string, string>;            // the bar a part starts on, and its name
  links: { a: number; b: number; len: number }[];   // "these bars repeat those"
  grid: Grid | null;
  file: { name: string; dur: number } | null;
  count: number; bpm: number;               // for a chart without a recording
}
export interface Song { id: string; name: string; updated: number; data: SongData }
export type Rec = SavedProgression & { song?: SongData };

export const newSong = (name: string, o: Partial<SongData> = {}, now = Date.now()): Song => ({
  id: `s${now}`, name, updated: now, data: { v: 1, key: null, bars: {}, parts: {}, links: [], grid: null, file: null, count: 16, bpm: 90, ...o },
});
export const songKey = (d: SongData): Key | null => { if (!d.key) return null; const [t, m] = d.key.split(' '); return key(t, m === 'minor' ? 'minor' : 'major'); };
export const keyText = (k: Key) => `${k.tonic.letter}${['bb', 'b', '', '#', '##'][k.tonic.acc + 2]} ${k.mode}`;
export const readChord = (s?: string): Chord | null => { if (!s) return null; const r = parseChord(s); return 'chord' in r ? r.chord : null; };
const order = (d: SongData) => Object.keys(d.bars).map(Number).sort((a, b) => a - b);

/* ---------- kept beside Lab's saved progressions, so backups carry charts and older versions can still read them ---------- */
export function toRec(s: Song): Rec {
  const slots = order(s.data).flatMap((b) => s.data.bars[b].flatMap((g, _, all) => (g.chord ? [`${g.chord}|${4 / all.length}`] : [])));
  return { id: s.id, name: s.name, key: s.data.key ?? 'C major', slots, bpm: s.data.bpm, pattern: 'block', voicingFamily: 'shell', updated: s.updated, song: s.data };
}
const isObj = (x: unknown): x is Record<string, unknown> => !!x && typeof x === 'object' && !Array.isArray(x);
/** A backup can hold anything, so nothing is taken on trust: what does not make sense is left out, the rest is kept. */
export function fromRec(r: Rec): Song | null {
  const d = r.song as Partial<SongData> | undefined;
  if (!isObj(d) || typeof r.id !== 'string') return null;
  const bars: SongData['bars'] = {};
  for (const [b, v] of Object.entries(isObj(d.bars) ? d.bars : {})) {
    if (!Number.isInteger(Number(b)) || !Array.isArray(v) || !v.length) continue;
    bars[b] = v.slice(0, 2).map((g) => {
      const x = isObj(g) ? (g as Guess) : {}, o: Guess = {};
      if (typeof x.bass === 'number' && x.bass >= 0 && x.bass < 12) o.bass = Math.floor(x.bass);
      if (readChord(x.chord)) o.chord = x.chord;
      if (x.mark === 'sure' || x.mark === 'unsure') o.mark = x.mark;
      if (typeof x.said === 'string') o.said = x.said.slice(0, 24);
      return o;
    });
  }
  const marks = isObj(d.grid) && Array.isArray(d.grid.marks) ? d.grid.marks.filter((m) => isObj(m) && [m.at, m.len, m.bar].every(Number.isFinite) && m.len > 0.2) : [];
  let k: string | null = null; try { k = typeof d.key === 'string' && songKey({ key: d.key } as SongData) ? d.key : null; } catch { /* not a key */ }
  return {
    id: r.id, name: typeof r.name === 'string' && r.name ? r.name : 'Untitled', updated: Number(r.updated) || 0,
    data: {
      v: 1, key: k, bars, grid: marks.length ? { marks, beats: [3, 4, 6].includes(d.grid!.beats) ? d.grid!.beats : 4 } : null,
      parts: isObj(d.parts) ? Object.fromEntries(Object.entries(d.parts).filter(([, v]) => typeof v === 'string')) as SongData['parts'] : {},
      links: Array.isArray(d.links) ? d.links.filter((l) => isObj(l) && [l.a, l.b, l.len].every(Number.isInteger)) : [],
      file: isObj(d.file) && typeof d.file.name === 'string' && Number.isFinite(d.file.dur) ? d.file : null,
      count: Math.max(1, Math.min(400, Number(d.count) || 16)), bpm: Math.max(40, Math.min(220, Number(d.bpm) || 90)),
    },
  };
}

/* ---------- the chart ---------- */
export const barOfChart = (d: SongData, b: number): Bar => d.bars[b] ?? [{}];
export function setGuess(d: SongData, b: number, half: number, g: Guess): SongData {
  const bar = barOfChart(d, b).map((x, i) => (i === half ? g : x));
  const bars = { ...d.bars }; if (bar.length === 1 && !Object.keys(bar[0]).length) delete bars[b]; else bars[b] = bar;
  return { ...d, bars };
}
/** The chord changes halfway through the bar, or it doesn't after all (the first half is kept). */
export function splitBar(d: SongData, b: number): SongData {
  const bar = barOfChart(d, b);
  return { ...d, bars: { ...d.bars, [b]: bar.length === 2 ? [bar[0]] : [bar[0], {}] } };
}
/** A new bass note keeps the chord above it: the same chord, now over that note. */
export function withBass(g: Guess, bass: number, k: Key | null): Guess {
  const c = readChord(g.chord);
  return { bass, ...(c ? { chord: chordString(pc(c.root) === bass ? chord(c.root, c.quality) : chord(c.root, c.quality, spellPc(bass, k ?? undefined))) } : {}) };
}
export const withChord = (c: Chord): Guess => ({ bass: pc(c.bass ?? c.root), chord: chordString(c) });
/** The name of the part a bar is in. */
export function partAt(d: SongData, b: number): string | null {
  let at = -Infinity, name: string | null = null;
  for (const [s, n] of Object.entries(d.parts)) if (Number(s) <= b && Number(s) > at) { at = Number(s); name = n; }
  return name;
}
export function doneCount(d: SongData) { return order(d).filter((b) => d.bars[b].every((g) => g.mark === 'sure')).length; }

/** New bar lines under the same recording: every guess stays with the moment it was made for. */
export function regrid(d: SongData, next: Grid): SongData {
  if (!d.grid) return { ...d, grid: next };
  const old = d.grid, to = (b: number) => { const t = barAt(old, b), n = barOf(next, t); return t - barAt(next, n) > (barEnd(next, n) - barAt(next, n)) / 2 ? n + 1 : n; };
  return { ...moveKeys(d, to), grid: next };
}
function moveKeys(d: SongData, to: (b: number) => number): SongData {
  const bars: SongData['bars'] = {}; for (const b of order(d)) bars[to(b)] ??= d.bars[b];
  const parts: SongData['parts'] = {}; for (const [b, n] of Object.entries(d.parts)) parts[to(Number(b))] ??= n;
  return { ...d, bars, parts, links: d.links.map((l) => ({ ...l, a: to(l.a), b: to(l.b) })) };
}
/** The whole chart one bar earlier or later under the recording. */
export const slide = (d: SongData, by: number): SongData => moveKeys(d, (b) => b + by);

/* ---------- a part that repeats ---------- */
const same = (x: Bar, y: Bar) => x.length === y.length && x.every((g, i) => g.chord === y[i].chord && g.bass === y[i].bass);
const filled = (x: Bar) => x.some((g) => g.chord || g.bass !== undefined);
/** Copy a stretch of the chart. Bars that already have a guess are left alone unless asked. Copies still need the ear's verdict. */
export function copyBars(d: SongData, from: number, to: number, len: number, over = false): SongData {
  const bars = { ...d.bars };
  for (let i = 0; i < len; i++) { const src = d.bars[from + i]; if (!src || !filled(src) || (!over && filled(barOfChart(d, to + i)))) continue; bars[to + i] = src.map(({ mark: _, ...g }) => g); }
  return { ...d, bars, links: [...d.links.filter((l) => !(l.a === from && l.b === to)), { a: from, b: to, len }] };
}
/** The other time through, where it came out different. */
export function otherTime(d: SongData, b: number): { bar: number; guess: Bar } | null {
  for (const l of d.links) for (const [x, y] of [[l.a, l.b], [l.b, l.a]]) if (b >= x && b < x + l.len) {
    const o = d.bars[y + b - x]; if (o && filled(o) && filled(barOfChart(d, b)) && !same(o, barOfChart(d, b))) return { bar: y + b - x, guess: o };
  }
  return null;
}
export const barText = (x: Bar) => x.map((g) => { const c = readChord(g.chord); return c ? chordName(c) : g.bass !== undefined ? `bass ${display(spellPc(g.bass))}` : '?'; }).join(' then ');

/* ---------- which chords to offer over a bass note ---------- */
export interface Offer { inKey: Chord[]; other: Chord[] }
/** `name` is how the bar's own chord spells that note, so F♯m7♭5 isn't followed by a row of G♭ chords. */
export function chordsOver(bass: number, k: Key | null, name?: Note): Offer {
  const over = (c: Chord) => (pc(c.root) === bass ? c : chord(c.root, c.quality, spellPc(bass, k ?? undefined)));
  const root = (!k && name) || spellPc(bass, k ?? undefined), plain = ['maj', 'min', '7', 'm7', 'maj7', 'sus4'].map((q) => chord(root, q));
  if (!k) return { inKey: [], other: [...plain, ...[[8, 'maj'], [9, 'min'], [5, 'maj'], [5, 'min']].map(([s, q]) => chord(spellPc((bass + (s as number)) % 12), q as string, root))] };
  const own = ([3, 4] as const).flatMap((n) => diatonic(k, n).flatMap((x) => (x.alt ? [x.chord, x.alt] : [x.chord]))).filter((c) => chordPcs(c).includes(bass)).map(over);
  const rank = (c: Chord) => (c.bass ? 2 : 0) + (chordPcs(c).length > 3 ? 1 : 0);
  const seen = new Set<string>(), once = (c: Chord) => { const n = chordName(c); if (seen.has(n)) return false; seen.add(n); return true; };
  const inKey = own.sort((a, b) => rank(a) - rank(b)).filter(once);
  return { inKey, other: plain.filter((c) => once(c)) };
}
export const outside = (k: Key | null, c: Chord | null) => !!k && !!c && !isDiatonic(k, c);

/* ---------- a key for a pasted chart: only ever a suggestion ---------- */
const WORTH: Partial<Record<Analysis['status'], number>> = { diatonic: 3, 'diatonic-color': 2.5, secondary: 1, borrowed: 1 };
export function likelyKeys(chords: Chord[], n = 3): Key[] {
  if (!chords.length) return [];
  const score = (k: Key) => {
    const home = (c: Chord) => pc(c.root) === pc(k.tonic) && (chordPcs(c).includes((pc(k.tonic) + 3) % 12) ? 'minor' : 'major') === k.mode;
    return analyze(k, chords).reduce((a, x) => a + (WORTH[x.status] ?? 0), 0) / chords.length + (home(chords[0]) ? 2 / Math.sqrt(chords.length) + 0.3 : 0) + (home(chords.at(-1)!) ? 2.5 / Math.sqrt(chords.length) + 0.3 : 0);
  };
  return pickerKeys().map((k) => [k, score(k)] as const).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
}
export { keyName };
