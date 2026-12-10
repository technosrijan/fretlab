import { type Chord, chord, chordName, chordString, diatonic } from '../../theory/chords';
import { type Key, key } from '../../theory/keys';
import { type Analysis, analyze } from '../../theory/analyze';
import { degreeOf, numeral, numeralText } from '../../theory/numerals';
import { type Note, interval, pc, transpose } from '../../theory/pitch';
import { parseChord, parseNumeral, parseProgression } from '../../theory/parse';
import { spellPc } from '../../theory/spelling';
import type { Slot } from '../../state/lab';

export const MAX_SLOTS = 16;
export const MAX_UNDO = 50;

/* ---------- history ---------- */
export class History<T> {
  private past: T[] = [];
  private future: T[] = [];
  constructor(private max = MAX_UNDO) {}
  push(prev: T) { this.past.push(prev); if (this.past.length > this.max) this.past.shift(); this.future = []; }
  undo(cur: T): T | undefined { const p = this.past.pop(); if (p === undefined) return undefined; this.future.push(cur); return p; }
  redo(cur: T): T | undefined { const n = this.future.pop(); if (n === undefined) return undefined; this.past.push(cur); return n; }
  get canUndo() { return this.past.length > 0; }
  get canRedo() { return this.future.length > 0; }
  clear() { this.past = []; this.future = []; }
}

/* ---------- presets ---------- */
export interface Preset { name: string; mode: 'major' | 'minor'; numerals: string; note?: string }
/** `*n` on a token = n bars on one slot (beats); `xn` repeats it as n separate bars. */
export const PRESETS: Preset[] = [
  { name: 'Pop', mode: 'major', numerals: 'I V vi IV' },
  { name: 'Doo-wop', mode: 'major', numerals: 'I vi IV V' },
  { name: 'Jazz ii–V–I', mode: 'major', numerals: 'ii7 V7 Imaj7*2' },
  { name: 'Turnaround', mode: 'major', numerals: 'Imaj7 vi7 ii7 V7' },
  { name: 'Royal road', mode: 'major', numerals: 'IVmaj7 V7 iii7 vi7' },
  { name: 'Canon', mode: 'major', numerals: 'I V vi iii IV I IV V' },
  { name: 'Mixolydian rock', mode: 'major', numerals: 'I bVII IV I' },
  { name: 'Borrowed iv', mode: 'major', numerals: 'I IV iv I' },
  { name: 'Backdoor', mode: 'major', numerals: 'iv7 bVII7 Imaj7' },
  { name: 'Secondary chain', mode: 'major', numerals: 'Imaj7 V7/ii ii7 V7' },
  { name: '12-bar blues', mode: 'major', numerals: 'I7x4 IV7x2 I7x2 V7 IV7 I7 V7', note: 'Blues uses dominant 7ths on I and IV by convention; the analyzer labels them V7/IV and borrowed IV7.' },
  { name: 'Minor ii–V–i', mode: 'minor', numerals: 'iiø7 V7 i7*2' },
  { name: 'Aeolian descent', mode: 'minor', numerals: 'i VII VI VII' },
  { name: 'Andalusian', mode: 'minor', numerals: 'i VII VI V' },
  { name: 'Epic minor', mode: 'minor', numerals: 'i VI III VII' },
];

/** Expand a numeral string in a key. Returns slots; unparseable tokens are skipped (presets are tested to have none). */
export function slotsFromNumerals(text: string, k: Key): Slot[] {
  const out: Slot[] = [];
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    const m = /^(.*?)(?:\*(\d)|x(\d+))?$/.exec(tok)!;
    const bars = m[2] ? Number(m[2]) : 1;
    const reps = m[3] ? Number(m[3]) : 1;
    const r = parseNumeral(m[1], k);
    if (!('chord' in r)) continue;
    for (let i = 0; i < reps; i++) out.push({ chord: r.chord, beats: Math.min(16, 4 * bars) });
  }
  return out;
}
export const loadPreset = (p: Preset, tonic: Note): { key: Key; slots: Slot[] } => {
  const k: Key = { tonic, mode: p.mode };
  return { key: k, slots: slotsFromNumerals(p.numerals, k) };
};

/* ---------- key change ---------- */
export function changeKey(slots: Slot[], from: Key, to: Key, keep: 'numerals' | 'chords'): Slot[] {
  if (keep === 'chords') return slots;
  const shift = (pc(to.tonic) - pc(from.tonic) + 12) % 12;
  return slots.map((s) => {
    try {
      if (from.mode === to.mode) {
        const root = spellPc(pc(s.chord.root) + shift, to);
        const bass = s.chord.bass ? spellPc(pc(s.chord.bass) + shift, to) : undefined;
        return { ...s, chord: chord(root, s.chord.quality, bass) };
      }
      const r = parseNumeral(numeralText(numeral(from, s.chord)), to);
      return 'chord' in r ? { ...s, chord: r.chord } : s;
    } catch { return s; }
  });
}

/* ---------- typed input ---------- */
export function slotsFromText(input: string, k: Key) {
  const p = parseProgression(input, k);
  return { slots: p.chords.filter((c): c is Chord => !!c).map((c) => ({ chord: c, beats: 4 })), errors: p.errors };
}

/* ---------- summary and cadence ---------- */
const GROUP = (a: Analysis): 'diatonic' | 'borrowed' | 'secondary' | 'colour' | 'outside' =>
  a.status === 'diatonic' || a.status === 'diatonic-color' ? 'diatonic'
  : a.status === 'borrowed' ? 'borrowed'
  : a.status === 'secondary' || a.status === 'tritone-sub' ? 'secondary'
  : a.status === 'outside' ? 'outside' : 'colour';

export function summaryLine(k: Key, slots: Slot[]): string {
  if (!slots.length) return '';
  const an = analyze(k, slots.map((s) => s.chord));
  const counts: Record<string, number> = {};
  for (const a of an) counts[GROUP(a)] = (counts[GROUP(a)] ?? 0) + 1;
  const order = ['diatonic', 'borrowed', 'secondary', 'colour', 'outside'];
  const parts = order.filter((g) => counts[g]).map((g) => `${counts[g]} ${g}`);
  const cad = cadence(k, slots.map((s) => s.chord));
  return parts.join(', ') + (cad ? `. ${cad}.` : '.');
}

export function cadence(k: Key, chords: Chord[]): string | null {
  if (!chords.length) return null;
  const last = chords[chords.length - 1];
  const dl = degreeOf(k, last.root);
  if (chords.length >= 2) {
    const dp = degreeOf(k, chords[chords.length - 2].root);
    const clean = dl.diff === 0 && dp.diff === 0;
    if (clean && dp.index === 4 && dl.index === 0) return 'Ends V→I, an authentic cadence';
    if (clean && dp.index === 3 && dl.index === 0) return 'Ends IV→I, a plagal cadence';
    if (clean && dp.index === 4 && dl.index === 5) return 'Ends V→vi, a deceptive cadence';
  }
  if (dl.diff === 0 && dl.index === 4) return 'Ends on V, a half cadence';
  return null;
}

/* ---------- palette ---------- */
export interface PaletteEntry { numeral: string; chord: Chord; note: string; alt?: PaletteEntry }
export interface PaletteSection { title: string; entries: PaletteEntry[] }

const num = (k: Key, text: string): Chord | null => { const r = parseNumeral(text, k); return 'chord' in r ? r.chord : null; };
const fromTonic = (k: Key, iv: string, q: string): Chord | null => { try { return chord(transpose(k.tonic, interval(iv)), q); } catch { return null; } };

function secondary(k: Key, target: string): PaletteEntry | null {
  const c = num(k, `V7/${target}`);
  if (!c) return null;
  const t = num(k, target);
  const leading = t ? (() => { try { return chord(transpose(t.root, interval('7')), 'dim7'); } catch { return null; } })() : null;
  return {
    numeral: `V7/${target}`, chord: c, note: `Dominant of ${target}; pulls toward ${t ? chordName(t) : target}.`,
    alt: leading ? { numeral: `vii°7/${target}`, chord: leading, note: `Diminished leading-tone chord into ${target}.` } : undefined,
  };
}
function tritoneSub(k: Key, target: string): PaletteEntry | null {
  const t = num(k, target);
  if (!t) return null;
  try { return { numeral: `subV7/${target}`, chord: chord(transpose(t.root, interval('b2')), '7'), note: `Tritone substitute for V7/${target}; a half step above ${chordName(t)}.` }; } catch { return null; }
}

export function palette(k: Key): PaletteSection[] {
  const E = (numeralText: string, c: Chord | null, note: string): PaletteEntry | null => (c ? { numeral: numeralText, chord: c, note } : null);
  const clean = (xs: (PaletteEntry | null)[]) => xs.filter((x): x is PaletteEntry => !!x);
  if (k.mode === 'major') return [
    { title: 'Borrowed from the parallel minor', entries: clean([
      E('iv', num(k, 'iv'), 'Minor subdominant; the classic sad turn before I.'), E('iv7', num(k, 'iv7'), 'The same, with its seventh.'),
      E('♭III', num(k, 'bIII'), 'Major chord a minor third up.'), E('♭VI', num(k, 'bVI'), 'Major chord a minor sixth up.'),
      E('♭VII', num(k, 'bVII'), 'Mixolydian tint; pairs with IV.'), E('♭VII7', num(k, 'bVII7'), 'Backdoor dominant into I.'),
      E('iiø7', num(k, 'iiø7'), 'Half-diminished ii, from the minor key.'), E('v', num(k, 'v'), 'Minor dominant; modal, no leading tone.'),
      E('i', num(k, 'i'), 'The minor tonic.'),
    ]) },
    { title: 'Secondary dominants', entries: clean(['ii', 'iii', 'IV', 'V', 'vi'].map((t) => secondary(k, t))) },
    { title: 'Substitutes', entries: clean(['I', 'V', 'ii'].map((t) => tritoneSub(k, t))) },
    { title: 'Colour', entries: clean([
      E('N (♭II)', num(k, 'bII'), 'Neapolitan: a major chord a half step above the tonic.'),
      E('♯i°7', fromTonic(k, '#1', 'dim7'), 'Passing diminished between I and ii.'),
      E('♯ii°7', fromTonic(k, '#2', 'dim7'), 'Passing diminished between ii and iii.'),
      E('III', num(k, '#III') ?? fromTonic(k, '3', 'maj'), 'Chromatic mediant, major on the third.'),
      E('♭III', num(k, 'bIII'), 'Chromatic mediant, major on the flat third.'),
    ]) },
  ];
  return [
    { title: 'Borrowed from the parallel major and modes', entries: clean([
      E('IV', num(k, 'IV'), 'Dorian IV: major subdominant in a minor key.'), E('IV7', num(k, 'IV7'), 'Dorian dominant-type IV.'),
      E('ii7', num(k, 'ii7'), 'Dorian ii: minor seventh, not half-diminished.'), E('I', num(k, 'I'), 'Picardy third: the tonic made major.'),
      E('V7', num(k, 'V7'), 'Harmonic-minor dominant, with a leading tone.'),
      E('vii°7', fromTonic(k, '7', 'dim7'), 'Diminished leading-tone chord of harmonic minor.'),
    ]) },
    { title: 'Secondary dominants', entries: clean(['iv', 'V', 'VI', 'III'].map((t) => secondary(k, t))) },
    { title: 'Substitutes', entries: clean(['i', 'V'].map((t) => tritoneSub(k, t))) },
    { title: 'Colour', entries: clean([
      E('N (♭II)', num(k, 'bII'), 'Neapolitan: a major chord a half step above the tonic.'),
      E('♯iv°7', fromTonic(k, '#4', 'dim7'), 'Passing diminished into v.'),
    ]) },
  ];
}

/* ---------- storage ---------- */
export const slotString = (s: Slot) => `${chordString(s.chord)}|${s.beats}${s.family ? `|${s.family}` : ''}`;
export function slotFromString(str: string): Slot | null {
  const [c, b, f] = str.split('|');
  const r = parseChord(c);
  if (!('chord' in r)) return null;
  return { chord: r.chord, beats: Math.max(1, Math.min(16, Number(b) || 4)), family: (f as Slot['family']) || undefined };
}
export const keyString = (k: Key) => `${k.tonic.letter}${['bb', 'b', '', '#', '##'][k.tonic.acc + 2]} ${k.mode}`;
export function keyFromString(s: string): Key {
  const [t, m] = s.split(' ');
  return key(t, m === 'minor' ? 'minor' : 'major');
}

export { diatonic };
