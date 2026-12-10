import { type Chord, chord, chordName, chordPcs, chordTones, diatonic } from './chords';
import { identify } from './identify';
import { type Key, keyName, keyNotes } from './keys';
import { type Fn, type NumeralParts, degreeOf, functionOf, numeral, numeralText, ROMAN } from './numerals';
import { type Note, display, pc, sameNote } from './pitch';
import { DOMINANT_FAMILY, qualityOf } from './qualities';
import { type ScaleName, scaleNotes } from './scales';

export type Status =
  | 'diatonic' | 'diatonic-color' | 'secondary' | 'neapolitan' | 'tritone-sub'
  | 'borrowed' | 'passing-dim' | 'chromatic-mediant' | 'outside';

export interface Fix { text: string; chord: Chord; moves: string }
export interface Analysis {
  chord: Chord;
  status: Status;
  numeral: NumeralParts;
  label: string;
  fn: Fn;
  outline: boolean;          // secondary dominants and tritone subs draw as outline
  source?: string;           // 'harmonic minor' | 'melodic minor' | borrowed mode name
  tag?: string;              // N for Neapolitan
  resolves: boolean | null;  // for secondary / tritone-sub chords; null = unknown (no next chord)
  expected?: Chord;
  explanation: string;
  fixes: Fix[];
}

const accName = (n: Note) => display(n);
const coreTones = (c: Chord) => chordTones(c).filter((_, i) => qualityOf(c.quality).intervals[i].num <= 7);
const extTones = (c: Chord) => chordTones(c).filter((_, i) => qualityOf(c.quality).intervals[i].num > 7);
const inSet = (n: Note, set: Note[]) => set.some((s) => sameNote(s, n));

/** Scales a key accepts as "its own". */
function keyScales(k: Key): { name: ScaleName; label?: string }[] {
  return k.mode === 'major'
    ? [{ name: 'major' }]
    : [{ name: 'minor' }, { name: 'harmonicMinor', label: 'harmonic minor' }, { name: 'melodicMinor', label: 'melodic minor' }];
}

function diatonicSource(k: Key, c: Chord): { source?: string } | null {
  let core: Note[];
  try { core = coreTones(c); } catch { return null; } // unspellable chords are never diatonic
  for (const s of keyScales(k)) {
    const notes = scaleNotes(k.tonic, s.name);
    if (core.every((n) => inSet(n, notes))) return { source: s.label };
  }
  return null;
}
export const isDiatonic = (k: Key, c: Chord) => diatonicSource(k, c) !== null;

const BORROW_MAJOR: { name: ScaleName; text: (t: string) => string }[] = [
  { name: 'minor', text: (t) => `${t} minor` },
  { name: 'dorian', text: (t) => `${t} Dorian` },
  { name: 'mixolydian', text: (t) => `${t} Mixolydian` },
  { name: 'phrygian', text: (t) => `${t} Phrygian` },
  { name: 'lydian', text: (t) => `${t} Lydian` },
  { name: 'harmonicMinor', text: (t) => `${t} harmonic minor` },
  { name: 'melodicMinor', text: (t) => `${t} melodic minor` },
];
const BORROW_MINOR: typeof BORROW_MAJOR = [
  { name: 'major', text: (t) => `${t} major` },
  { name: 'dorian', text: (t) => `${t} Dorian` },
  { name: 'phrygian', text: (t) => `${t} Phrygian` },
];

function borrowedFrom(k: Key, notes: Note[]): string | null {
  const t = accName(k.tonic);
  for (const m of k.mode === 'major' ? BORROW_MAJOR : BORROW_MINOR) {
    const sc = scaleNotes(k.tonic, m.name);
    if (notes.every((n) => inSet(n, sc))) return m.text(t);
  }
  return null;
}

/** Roots a secondary dominant may target: diatonic major/minor chords except I and the diminished ones. */
function secondaryTargets(k: Key): Chord[] {
  const tri = diatonic(k, 3);
  const idx = k.mode === 'major' ? [1, 2, 3, 4, 5] : [2, 3, 4, 5, 6];
  return idx.map((i) => tri[i].chord).filter((c) => c.quality === 'maj' || c.quality === 'min');
}

const targetRoman = (k: Key, c: Chord) => numeral(k, c).roman;

export function analyzeChord(k: Key, c: Chord, prev?: Chord, next?: Chord): Analysis {
  const num = numeral(k, c);
  const name = chordName(c);
  const base = { chord: c, numeral: num, outline: false, resolves: null as boolean | null, fixes: [] as Fix[] };
  const mk = (status: Status, fn: Fn, label: string, explanation: string, extra: Partial<Analysis> = {}): Analysis => ({
    ...base, status, fn, label, explanation, numeral: num, ...extra,
  });
  const q = qualityOf(c.quality);
  const rootPc = pc(c.root);
  const tonicPc = pc(k.tonic);

  // A chord whose tones need a triple accidental cannot be spelled: report it rather than throw.
  try { chordTones(c); } catch {
    return mk('outside', 'X', numeralText(num), `${name} has no practical spelling in ${keyName(k)}.`);
  }

  // 1 / 1b — diatonic (and diatonic with a non-diatonic extension)
  const dia = diatonicSource(k, c);
  if (dia) {
    const ext = extTones(c);
    const scale = keyScales(k).map((s) => scaleNotes(k.tonic, s.name)).flat();
    const outExt = ext.filter((n) => !inSet(n, scale));
    const fn = functionOf(k, c);
    const label = numeralText(num);
    if (outExt.length) {
      const from = borrowedFrom(k, outExt);
      const colours = outExt.map(accName).join(', ');
      return mk('diatonic-color', fn, label,
        `${name} is ${label} with a non-key extension (${colours})${from ? `, borrowed colour from ${from}` : ''}.`,
        { source: dia.source });
    }
    return mk('diatonic', fn, label, `${name} is ${label} in ${keyName(k)}${dia.source ? ` (${dia.source})` : ''}.`, { source: dia.source });
  }

  // 2 — secondary dominant / secondary leading-tone chord
  const isDomFamily = DOMINANT_FAMILY.has(c.quality);
  const isLeading = c.quality === 'dim7' || c.quality === 'm7b5';
  const picardy = k.mode === 'minor' && rootPc === tonicPc && c.quality === 'maj';
  for (const t of picardy ? [] : secondaryTargets(k)) {
    const tPc = pc(t.root);
    const hit = (isDomFamily && rootPc === (tPc + 7) % 12) || (isLeading && rootPc === (tPc + 11) % 12);
    if (!hit) continue;
    const tr = targetRoman(k, t);
    const tname = chordName(t);
    const sec: NumeralParts = isLeading
      ? { acc: '', roman: c.quality === 'dim7' ? 'vii' : 'vii', upper: false, suffix: q.numeralSuffix, secondaryOf: tr }
      : { acc: '', roman: 'V', upper: true, suffix: q.numeralSuffix, secondaryOf: tr };
    const label = numeralText(sec);
    const resolves = next ? pc(next.root) === tPc : null;
    const leading = chordTones(c).find((_, i) => q.intervals[i].num === 3) ?? c.root;
    let explanation: string;
    if (resolves === true) explanation = `${name} is ${isLeading ? 'the leading-tone chord' : `V${q.numeralSuffix}`} of ${tr}. ${isLeading ? `Its ${accName(c.root)} pulls up to ${accName(t.root)}.` : `Its ${accName(leading)} pulls up to ${accName(t.root)}.`}`;
    else if (resolves === false) explanation = `${name} is ${label}, but it goes to ${chordName(next!)} here. Expected ${tname}.`;
    else explanation = `${name} is ${label}. It expects ${tname} next.`;
    const a = mk('secondary', 'D', label, explanation, { numeral: sec, outline: true, resolves, expected: t });
    a.fixes = fixesFor(k, c, t, resolves === false);
    return a;
  }

  // 3 — Neapolitan
  if ((c.quality === 'maj' || c.quality === 'maj7') && rootPc === (tonicPc + 1) % 12) {
    const n: NumeralParts = { acc: 'b', roman: 'II', upper: true, suffix: q.numeralSuffix };
    return mk('neapolitan', 'PD', 'N', `${name} is the Neapolitan chord, ♭II.`, { numeral: n, tag: 'N' });
  }

  // 4 — tritone substitute
  if (next && ['7', '9', '13'].includes(c.quality) && rootPc === (pc(next.root) + 1) % 12 && isDiatonic(k, next)) {
    const tr = targetRoman(k, next);
    const n: NumeralParts = { acc: '', roman: 'subV', upper: true, suffix: q.numeralSuffix, secondaryOf: tr === 'I' ? undefined : tr };
    return mk('tritone-sub', 'D', numeralText(n),
      `${name} is a tritone substitute for the V${q.numeralSuffix}${tr === 'I' ? '' : ` of ${tr}`}. It slides down a semitone to ${chordName(next)}.`,
      { numeral: n, outline: true, resolves: true, expected: next });
  }

  // 5 — borrowed from a parallel mode
  const from = borrowedFrom(k, coreTones(c));
  if (from) {
    const label = numeralText(num);
    const a = mk('borrowed', 'B', label,
      picardy ? `${name} is a Picardy third: ${label} borrowed from the parallel major.` : `${name} is ${label}, borrowed from ${from}.`,
      { source: from });
    a.fixes = fixesFor(k, c, undefined, false, 'borrowed');
    return a;
  }

  // 6 — passing diminished
  if (c.quality === 'dim7' && prev && next) {
    const d1 = (rootPc - pc(prev.root) + 12) % 12;
    const d2 = (pc(next.root) - rootPc + 12) % 12;
    const up = d1 === 1 && d2 === 1;
    const down = d1 === 11 && d2 === 11;
    if (up || down) {
      return mk('passing-dim', 'D', numeralText(num), `${name} is a passing diminished chord between ${chordName(prev)} and ${chordName(next)}.`);
    }
  }

  // 7 — chromatic mediant
  if ((c.quality === 'maj' || c.quality === 'min') && [3, 4, 8, 9].includes((rootPc - tonicPc + 12) % 12)) {
    const tonicChord = diatonic(k, 3)[0].chord;
    const shared = chordPcs(c).filter((p) => chordPcs(tonicChord).includes(p));
    if (shared.length === 1) {
      return mk('chromatic-mediant', 'B', numeralText(num), `${name} is a chromatic mediant of ${keyName(k)}.`);
    }
  }

  // 8 — outside
  const scale = keyScales(k).map((s) => scaleNotes(k.tonic, s.name)).flat();
  const outs = coreTones(c).filter((n) => !inSet(n, scale));
  const outNames = [...new Set(outs.map(accName))];
  const list = outNames.length > 1 ? `${outNames.slice(0, -1).join(', ')} and ${outNames[outNames.length - 1]}` : outNames[0] ?? name;
  const a = mk('outside', 'X', numeralText(num),
    `${list} ${outNames.length > 1 ? "aren't" : "isn't"} in ${keyName(k)}, and this chord doesn't fit a common borrowing.`);
  a.fixes = fixesFor(k, c, undefined, false);
  return a;
}

/** Candidate repairs: move each out-of-key note ±1 semitone onto a scale tone, keep diatonic results. */
export function fixesFor(k: Key, c: Chord, expected?: Chord, nonResolving = false, mode: 'out' | 'borrowed' = 'out'): Fix[] {
  const own = new Set(keyScales(k).map((s) => scaleNotes(k.tonic, s.name)).flat().map(pc));
  const tones = coreTones(c);
  const outIdx = tones.map((n, i) => (isInKey(k, n) ? -1 : i)).filter((i) => i >= 0);
  const fixes: Fix[] = [];
  if (nonResolving && expected) fixes.push({ text: `Follow with ${chordName(expected)}`, chord: expected, moves: 'resolve' });
  if (!outIdx.length) return fixes;
  const stackedDia = [...diatonic(k, 3), ...diatonic(k, 4)].flatMap((d) => (d.alt ? [d.chord, d.alt] : [d.chord]));
  type Opt = { fix: Fix; changed: number; motion: number; letterKept: number; stacked: number; triad: number; sus: number };
  const opts: Opt[] = [];
  const seen = new Set<string>();
  const choices = outIdx.map(() => [-1, 1]);
  const total = 1 << outIdx.length;
  for (let m = 0; m < total; m++) {
    const pcs = tones.map((n) => pc(n));
    let ok = true;
    let motion = 0;
    const moves: string[] = [];
    outIdx.forEach((ti, j) => {
      const d = choices[j][(m >> j) & 1];
      const np = (pc(tones[ti]) + d + 12) % 12;
      if (!own.has(np)) ok = false;
      pcs[ti] = np;
      motion += 1;
      moves.push(`${tones[ti].acc === 0 ? `${display(tones[ti])}♮` : display(tones[ti])} → ${display(spellFromKey(k, np))}`);
    });
    if (!ok) continue;
    const bassPc = pcs[0];
    const cand = identify(pcs, bassPc, k)[0];
    if (!cand || !isDiatonic(k, { ...cand.chord, bass: undefined })) continue;
    const name = chordName(cand.chord);
    if (seen.has(name)) continue;
    seen.add(name);
    const root = cand.chord.root;
    opts.push({
      fix: { text: mode === 'borrowed' ? `Make it diatonic: ${name}` : `Use ${name}`, chord: cand.chord, moves: moves.join(', ') },
      changed: outIdx.length,
      motion,
      letterKept: root.letter === c.root.letter ? 0 : 1,
      stacked: stackedDia.some((s) => pc(s.root) === pc(root) && s.quality === cand.chord.quality) ? 0 : 1,
      triad: qualityOf(cand.chord.quality).intervals.length === 3 ? 0 : 1,
      sus: qualityOf(cand.chord.quality).family === 'sus' ? 1 : 0,
    });
  }
  opts.sort((a, b) =>
    a.changed - b.changed || a.motion - b.motion || a.letterKept - b.letterKept ||
    a.stacked - b.stacked || a.triad - b.triad || a.sus - b.sus || a.fix.text.localeCompare(b.fix.text));
  return [...fixes, ...opts.slice(0, 3).map((o) => o.fix)];
}

function isInKey(k: Key, n: Note): boolean {
  return keyScales(k).some((s) => inSet(n, scaleNotes(k.tonic, s.name)) || scaleNotes(k.tonic, s.name).some((x) => pc(x) === pc(n) && sameNote(x, n)));
}
function spellFromKey(k: Key, p: number): Note {
  const hit = keyScales(k).flatMap((s) => scaleNotes(k.tonic, s.name)).find((n) => pc(n) === p);
  return hit ?? keyNotes(k)[0];
}

export function analyze(k: Key, chords: Chord[]): Analysis[] {
  return chords.map((c, i) => analyzeChord(k, c, chords[i - 1], chords[i + 1]));
}
export { chord, degreeOf, ROMAN };
