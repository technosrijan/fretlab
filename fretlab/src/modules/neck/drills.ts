import { type Voicing, positionsOf } from '../../guitar/fretboard';
import { drop2, shells } from '../../guitar/voicings';
import { TUNING } from '../../guitar/tuning';
import { type Chord, chord, chordName } from '../../theory/chords';
import { type Key, key, keyNotes } from '../../theory/keys';
import { numeral, numeralText } from '../../theory/numerals';
import { display, parseNote, pc } from '../../theory/pitch';
import { diatonic } from '../../theory/chords';
import { qualityOf } from '../../theory/qualities';

export interface Pos { string: number; fret: number }
export type DrillId = 'note' | 'degree' | 'shell' | 'morph' | 'interval' | 'drop2';
export const DRILL_IDS: DrillId[] = ['note', 'degree', 'shell', 'morph', 'interval', 'drop2'];
export const DRILL_NAME: Record<DrillId, string> = {
  note: 'Note finder', degree: 'Degree finder', shell: 'Shell builder', morph: 'Quality morph', interval: 'Interval map', drop2: 'Drop-2 inversions',
};
export const DRILL_LEN = 10;
export const MAX_MISSES = 3;

/** Degree label → semitones above the tonic. */
export const DEG_SEMIS: Record<string, number> = { '1': 0, '♭2': 1, '2': 2, '♭3': 3, '3': 4, '4': 5, '♯4': 6, '♭5': 6, '5': 7, '♭6': 8, '6': 9, '♭7': 10, '7': 11 };
const LEVELS_DEG: string[][] = [['1', '5', '3'], ['1', '2', '3', '4', '5', '6', '7'], ['♭2', '♭3', '♯4', '♭6', '♭7']];
const MAJOR_KEYS = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const NATURAL = ['C', 'D', 'E', 'F', 'G', 'A', 'B'];

export type Rng = () => number;
export interface Prompt {
  drill: DrillId;
  itemId: string;
  text: string;
  kind: 'find-all' | 'build';
  /** find-all: every position that must be tapped. build: unused. */
  all: Pos[];
  /** build: acceptable exact sets (one per equivalent voicing). */
  alternatives: Pos[][];
  needed: number;
  given: Pos[];                       // notes shown to the user (source shell, root marker)
  givenLabels?: Record<string, string>;
  key?: Key;
  chord?: Chord;
  explain: string;                    // one calm sentence shown after the answer
  playVoicing?: Voicing;              // sounded on a wrong answer
}

const posKey = (p: Pos) => `${p.string}:${p.fret}`;
export const samePos = (a: Pos, b: Pos) => a.string === b.string && a.fret === b.fret;
const pick = <T,>(a: T[], r: Rng) => a[Math.floor(r() * a.length) % a.length];

// ---------- find-all ----------
export interface FindState { hit: Set<string>; misses: number; wrong: Pos[]; done: boolean; ok: boolean }
export const newFindState = (): FindState => ({ hit: new Set(), misses: 0, wrong: [], done: false, ok: false });
export function tapFind(p: Prompt, s: FindState, pos: Pos): 'hit' | 'miss' | 'dup' | 'ended' {
  if (s.done) return 'ended';
  if (s.hit.has(posKey(pos))) return 'dup';
  if (p.all.some((a) => samePos(a, pos))) {
    s.hit.add(posKey(pos));
    if (s.hit.size === p.all.length) { s.done = true; s.ok = s.misses === 0; }
    return 'hit';
  }
  s.misses++; s.wrong.push(pos);
  if (s.misses >= MAX_MISSES) { s.done = true; s.ok = false; }
  return 'miss';
}

// ---------- build ----------
export interface BuildState { taps: Pos[]; done: boolean; ok: boolean }
export const newBuildState = (): BuildState => ({ taps: [], done: false, ok: false });
/** One note per string: tapping another fret on the same string replaces it; tapping the same fret removes it. */
export function toggleTap(taps: Pos[], pos: Pos): Pos[] {
  const same = taps.find((t) => t.string === pos.string);
  if (same && same.fret === pos.fret) return taps.filter((t) => t.string !== pos.string);
  return [...taps.filter((t) => t.string !== pos.string), pos];
}
const setEq = (a: Pos[], b: Pos[]) => a.length === b.length && a.every((x) => b.some((y) => samePos(x, y)));
export function checkBuild(p: Prompt, taps: Pos[]): { ok: boolean; correct: Pos[] } {
  const hit = p.alternatives.find((alt) => setEq(alt, taps));
  if (hit) return { ok: true, correct: hit };
  // for feedback show the alternative sharing the most notes with the user's taps
  const best = [...p.alternatives].sort((a, b) => a.filter((x) => taps.some((t) => samePos(t, x))).length < b.filter((x) => taps.some((t) => samePos(t, x))).length ? 1 : -1)[0];
  return { ok: false, correct: best ?? [] };
}

// ---------- prompt generators ----------
const fretsOf = (v: Voicing): Pos[] => v.frets.flatMap((f, s) => (f === null ? [] : [{ string: s, fret: f }]));

export function itemsFor(drill: DrillId, level: number): string[] {
  switch (drill) {
    case 'note': {
      const names = level === 1 ? NATURAL : level === 2 ? NATURAL : [...NATURAL, 'C#', 'Eb', 'F#', 'Ab', 'Bb'];
      return names.map((n) => `neck:note:${n}`);
    }
    case 'degree':
    case 'interval': return (drill === 'degree' ? LEVELS_DEG[level - 1] : level === 1 ? ['3', '♭3', '5'] : level === 2 ? ['7', '♭7'] : ['9', '11', '13']).map((d) => `neck:degree:${d}`);
    case 'shell': return (level === 1 ? ['maj7', 'm7', '7'] : level === 2 ? ['maj7', 'm7', '7', 'm7b5', 'dim7'] : ['maj7', 'm7', '7', 'm7b5', 'dim7', '6']).flatMap((q) => [`neck:shell:${q}:S5`, `neck:shell:${q}:S6`]);
    case 'morph': return (level === 1 ? ['maj7>7', '7>maj7', 'm7>7', '7>m7'] : ['maj7>m7', 'm7>maj7', 'm7>m7b5', 'maj7>m7b5']).map((m) => `neck:morph:${m}`);
    case 'drop2': return ['m7', 'maj7', '7'].flatMap((q) => [1, 2, 3].map((i) => `neck:shell:${q}:S5:inv${i}`));
  }
}

export function makePrompt(drill: DrillId, level: number, itemId: string, rng: Rng, keyChoice?: string): Prompt {
  switch (drill) {
    case 'note': return notePrompt(level, itemId);
    case 'degree': return degreePrompt(level, itemId, rng, keyChoice);
    case 'shell': return shellPrompt(level, itemId, rng, keyChoice);
    case 'morph': return morphPrompt(itemId, rng);
    case 'interval': return intervalPrompt(level, itemId, rng);
    case 'drop2': return drop2Prompt(itemId, rng);
  }
}

function notePrompt(level: number, itemId: string): Prompt {
  const name = itemId.split(':')[2];
  const p = pc(parseNote(name));
  const strings = level === 1 ? [0, 1] : [0, 1, 2, 3, 4, 5];
  const all = positionsOf(p, { minFret: 0, maxFret: 12 }).filter((x) => strings.includes(x.string));
  const where = level === 1 ? ', on the two low strings' : '';
  return { drill: 'note', itemId, kind: 'find-all', all, alternatives: [], needed: all.length, given: [], explain: `${display(parseNote(name))} sits ${all.length} times between the open strings and fret 12${where}.`, text: `Find every ${display(parseNote(name))}, frets 0–12${where}` };
}

const degreeName = (label: string) => label.replace(/^neck:degree:/, '');
function degreePrompt(_level: number, itemId: string, rng: Rng, keyChoice?: string): Prompt {
  const deg = degreeName(itemId);
  const k = key(keyChoice ?? pick(MAJOR_KEYS, rng), 'major');
  const target = (pc(k.tonic) + DEG_SEMIS[deg]) % 12;
  const lo = 1 + Math.floor(rng() * 8);
  const hi = lo + 4;
  const all = positionsOf(target, { minFret: lo, maxFret: hi });
  const kn = display(k.tonic);
  return { drill: 'degree', itemId, kind: 'find-all', all, alternatives: [], needed: all.length, given: [], key: k, explain: `${deg} in ${kn} major is ${semisName(k, DEG_SEMIS[deg])}.`, text: `Find ${deg} in ${kn} major, frets ${lo}–${hi}` };
}
function semisName(k: Key, semis: number): string {
  const n = keyNotes(k).find((x) => (pc(x) - pc(k.tonic) + 12) % 12 === semis);
  if (n) return display(n);
  return 'a chromatic note';
}

function chordForShell(qid: string, rng: Rng, keyChoice?: string): { chord: Chord; k: Key; num: string } {
  const k = key(keyChoice ?? pick(MAJOR_KEYS, rng), 'major');
  const dia = diatonic(k, 4);
  const wanted: Record<string, number[]> = { maj7: [0, 3], m7: [1, 2, 5], '7': [4], m7b5: [6] };
  const cand = wanted[qid];
  if (cand) { const d = dia[pick(cand, rng)]; return { chord: d.chord, k, num: numeralText(numeral(k, d.chord)) }; }
  // dim7 / 6 are not diatonic here: build on a random diatonic root
  const root = pick(keyNotes(k), rng);
  const c = chord(root, qid);
  return { chord: c, k, num: numeralText(numeral(k, c)) };
}

function shellPrompt(_level: number, itemId: string, rng: Rng, keyChoice?: string): Prompt {
  const [, , qid, set] = itemId.split(':');
  const { chord: c, k, num } = chordForShell(qid, rng, keyChoice);
  const rootStr = set === 'S6' ? 0 : 1;
  const all = shells(c).filter((v) => !v.variant?.includes('add') && v.rootString === rootStr);
  const alts = all.map(fretsOf);
  const here = all[0];
  return {
    drill: 'shell', itemId, kind: 'build', all: [], alternatives: alts, needed: 3, given: [], key: k, chord: c,
    text: `Build ${num} in ${display(k.tonic)}, root on string ${6 - rootStr}`,
    explain: `${num} here is ${chordName(c)}: root, ${qualityOf(c.quality).intervals.find((i) => i.num === 3)?.label.replace('b', '♭') ?? '3'} and ${qualityOf(c.quality).intervals.find((i) => i.num === 7 || i.num === 6)?.label.replace('b', '♭') ?? '5'}.`,
    playVoicing: here,
  };
}

const MORPHS: Record<string, [string, string]> = {};
['maj7>7', '7>maj7', 'm7>7', '7>m7', 'maj7>m7', 'm7>maj7', 'm7>m7b5', 'maj7>m7b5'].forEach((m) => { const [a, b] = m.split('>'); MORPHS[m] = [a, b]; });

function morphPrompt(itemId: string, rng: Rng): Prompt {
  const m = itemId.replace('neck:morph:', '');
  const [from, to] = MORPHS[m];
  const root = parseNote(pick(['C', 'D', 'E', 'F', 'G', 'A', 'B', 'Bb', 'Eb', 'Ab'], rng));
  const a = chord(root, from), b = chord(root, to);
  const A = shells(a).filter((v) => !v.variant?.includes('add'));
  const rs = pick([0, 1], rng);
  const src = A.find((v) => v.rootString === rs) ?? A[0];
  const family = src.variant!;
  const B = shells(b).filter((v) => v.variant === family);
  const dst = B.find((v) => Math.abs((v.frets.find((f) => f !== null) ?? 0) - (src.frets.find((f) => f !== null) ?? 0)) <= 2) ?? B[0];
  const sp = fretsOf(src), dp = fretsOf(dst);
  const moved = dp.filter((x) => !sp.some((y) => samePos(x, y)));
  const nm = chordName(b);
  return {
    drill: 'morph', itemId, kind: 'build', all: [], alternatives: [moved], needed: moved.length, given: sp, chord: b,
    text: `${chordName(a)} shell shown. Make it ${nm}`,
    explain: `${chordName(a)} to ${nm}: ${moved.length === 1 ? 'one note moves' : 'two notes move'}.`, playVoicing: dst,
  };
}

function intervalPrompt(_level: number, itemId: string, rng: Rng): Prompt {
  const deg = degreeName(itemId);
  const rootPc = pick([0, 2, 4, 5, 7, 9, 11, 10, 3, 8], rng);
  const rs = pick([0, 1, 2], rng);
  const rootFret = TUNING[rs] % 12 <= rootPc ? rootPc - (TUNING[rs] % 12) : rootPc + 12 - (TUNING[rs] % 12);
  const semis = DEG_SEMIS[deg] ?? ({ '9': 2, '11': 5, '13': 9 } as Record<string, number>)[deg];
  const target = (rootPc + semis) % 12;
  // accepted: the right note within 4 frets of the root, up to three strings away
  const ok = positionsOf(target, { minFret: Math.max(0, rootFret - 4), maxFret: rootFret + 4 }).filter((x) => Math.abs(x.string - rs) <= 3 && !(x.string === rs && x.fret === rootFret));
  const rootName = display(parseNote(['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'][rootPc].replace('♭', 'b').replace('♯', '#')));
  return {
    drill: 'interval', itemId, kind: 'build', all: [], alternatives: ok.map((x) => [x]), needed: 1, given: [{ string: rs, fret: rootFret }],
    givenLabels: { [`${rs}:${rootFret}`]: '1' }, text: `Root ${rootName} shown. Tap the ${deg} nearest the root`,
    explain: `${deg} is ${semis} semitone${semis === 1 ? '' : 's'} above the root.`,
  };
}

function drop2Prompt(itemId: string, rng: Rng): Prompt {
  const parts = itemId.split(':');             // neck:shell:m7:S5:inv2 (drop-2 items reuse the shell namespace)
  const q = parts[2];
  const inv = Number(parts[4].replace('inv', ''));
  const root = parseNote(pick(['A', 'C', 'D', 'E', 'G', 'F', 'B'], rng));
  const c = chord(root, q);
  const set = pick([[2, 3, 4, 5], [1, 2, 3, 4]], rng);
  const v = drop2(c).filter((x) => x.inversion === inv && x.frets.every((f, s) => (f !== null) === set.includes(s)));
  const ord = ['root position', '1st inversion', '2nd inversion', '3rd inversion'][inv];
  const strs = set.map((s) => 6 - s).join('–');
  return { drill: 'drop2', itemId, kind: 'build', all: [], alternatives: v.map(fretsOf), needed: 4, given: [], chord: c, text: `${chordName(c)}, ${ord}, strings ${strs}`, explain: `${ord} puts ${['the root', 'the 3rd', 'the 5th', 'the 7th'][inv]} in the bass of a drop-2 voicing.`, playVoicing: v[0] };
}

/** Unlock rule: a drill run with at least 8 of 10 correct opens the next level (max 3). */
export const advances = (correct: number, total = DRILL_LEN) => correct >= Math.ceil(total * 0.8);
export const DROP2_UNLOCK = { drill: 'shell' as DrillId, level: 3 };
