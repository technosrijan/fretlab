import { type Chord, chordTones } from '../theory/chords';
import { pc } from '../theory/pitch';
import { qualityOf } from '../theory/qualities';
import { type Family, type Voicing, lowFret, spanOf } from './fretboard';
import { MAX_FRET, TUNING } from './tuning';

const flat = (label: string) => label.replace(/b/g, '♭').replace(/#/g, '♯');

/** Interval pieces of a chord: label, semitones above root (0–11) and letter number. */
export interface Piece { label: string; semis: number; num: number }
export function pieces(c: Chord): Piece[] {
  return qualityOf(c.quality).intervals.map((iv) => ({ label: flat(iv.label), semis: iv.semis % 12, num: iv.num }));
}
const rootPc = (c: Chord) => pc(c.root);

/** Place a fixed shape (offsets above its lowest note) on consecutive or chosen strings, every playable position. */
export function placeShape(
  strings: number[], offsets: number[], labels: string[], lowestPc: number,
  base: Pick<Voicing, 'family' | 'inversion' | 'rootString'>, rootOffset: number, maxSpan = 4,
): Voicing[] {
  const out: Voicing[] = [];
  const s0 = strings[0];
  for (let f0 = 0; f0 <= MAX_FRET; f0++) {
    const low = TUNING[s0] + f0;
    if (low % 12 !== lowestPc) continue;
    const frets: (number | null)[] = Array(6).fill(null);
    const intervals: (string | null)[] = Array(6).fill(null);
    let ok = true;
    strings.forEach((s, i) => {
      const f = low + offsets[i] - TUNING[s];
      if (f < 0 || f > MAX_FRET) ok = false;
      frets[s] = f;
      intervals[s] = labels[i];
    });
    if (!ok) continue;
    const span = spanOf(frets);
    if (span > maxSpan) continue;
    void rootOffset;
    out.push({ ...base, frets, intervals, span });
  }
  return out;
}

const bySort = (a: Voicing, b: Voicing) => lowFret(a) - lowFret(b) || a.frets.join().localeCompare(b.frets.join());

// ---------- Shells ----------
export const SHELL_SETS = {
  S6a: { root: 0, strings: [0, 2, 3], order: ['R', '7', '3'] },
  S6b: { root: 0, strings: [0, 1, 2], order: ['R', '3', '7'] },
  S5a: { root: 1, strings: [1, 3, 4], order: ['R', '7', '3'] },
  S5b: { root: 1, strings: [1, 2, 3], order: ['R', '3', '7'] },
} as const;
export type ShellSet = keyof typeof SHELL_SETS;

/** Which chord piece plays the "3rd" and "7th" role in a shell. */
function shellRoles(c: Chord): { third: Piece; seventh: Piece } | null {
  const ps = pieces(c);
  const third = ps.find((p) => p.num === 3) ?? ps.find((p) => p.num === 4) ?? ps.find((p) => p.num === 2);
  if (!third) return null;
  const seventh = ps.find((p) => p.num === 7) ?? ps.find((p) => p.num === 6) ?? ps.find((p) => p.num === 5);
  if (!seventh) return null;
  return { third, seventh };
}

export function shells(c: Chord, sets: ShellSet[] = ['S6a', 'S6b', 'S5a', 'S5b']): Voicing[] {
  const roles = shellRoles(c);
  if (!roles) return [];
  const rp = rootPc(c);
  const out: Voicing[] = [];
  for (const name of sets) {
    const set = SHELL_SETS[name];
    const rootString = set.root;
    for (let r = 0; r <= 12; r++) {
      const rootMidi = TUNING[rootString] + r;
      if (rootMidi % 12 !== rp) continue;
      const frets: (number | null)[] = Array(6).fill(null);
      const intervals: (string | null)[] = Array(6).fill(null);
      let ok = true;
      set.strings.forEach((s, i) => {
        const role = set.order[i];
        if (role === 'R') { frets[s] = r; intervals[s] = '1'; return; }
        const piece = role === '3' ? roles.third : roles.seventh;
        let found: number | null = null;
        for (let k = -1; k <= 3; k++) {
          const f = rootMidi + piece.semis + 12 * k - TUNING[s];
          if (f >= r - 2 && f <= r + 3 && f >= 0 && f <= MAX_FRET) { found = f; break; }
        }
        if (found === null) ok = false;
        else { frets[s] = found; intervals[s] = piece.label; }
      });
      if (!ok) continue;
      const span = spanOf(frets);
      if (span > 4) continue;
      out.push({ frets, intervals, rootString, family: 'shell', inversion: 0, span, variant: name });
      // m7♭5 and °7: the shell alone could be another chord, so offer an "add ♭5" variant on the next string up.
      if (c.quality === 'm7b5' || c.quality === 'dim7') {
        const top = Math.max(...set.strings);
        const s = top + 1;
        const b5 = pieces(c).find((p) => p.num === 5);
        if (s <= 5 && b5) {
          for (let k = -1; k <= 3; k++) {
            const f = rootMidi + b5.semis + 12 * k - TUNING[s];
            if (f >= r - 2 && f <= r + 3 && f >= 0 && f <= MAX_FRET) {
              const f2 = [...frets]; const i2 = [...intervals];
              f2[s] = f; i2[s] = b5.label;
              const span2 = spanOf(f2);
              if (span2 <= 4) out.push({ frets: f2, intervals: i2, rootString, family: 'shell', inversion: 0, span: span2, variant: `${name} add♭5` });
              break;
            }
          }
        }
      }
    }
  }
  return out.sort(bySort);
}

// ---------- Close-position inversions, drop-2, drop-3, triads ----------
/** The four-note core (root, 3rd, 5th, 7th or 6th) used by drop voicings. */
function fourNotes(c: Chord): Piece[] | null {
  const ps = pieces(c);
  const third = ps.find((p) => p.num === 3 || p.num === 4 || p.num === 2);
  const fifth = ps.find((p) => p.num === 5);
  const seventh = ps.find((p) => p.num === 7) ?? ps.find((p) => p.num === 6);
  const root = ps.find((p) => p.num === 1)!;
  if (!third || !fifth || !seventh) return null;
  return [root, third, fifth, seventh];
}
function triadNotes(c: Chord): Piece[] | null {
  const ps = pieces(c);
  const t = ps.slice(0, 3);
  return t.length === 3 ? t : null;
}

/** Close-position stack in the given inversion: midi offsets above the lowest note, with labels. */
function closeInversion(notes: Piece[], inv: number): { offs: number[]; labels: string[]; lowestPc: (rootPc: number) => number } {
  const rot = [...notes.slice(inv), ...notes.slice(0, inv)];
  const offs: number[] = [0];
  for (let i = 1; i < rot.length; i++) {
    let o = offs[i - 1] + ((rot[i].semis - rot[i - 1].semis + 12) % 12 || 12);
    if (o === offs[i - 1]) o += 12;
    offs.push(o);
  }
  return { offs, labels: rot.map((p) => p.label), lowestPc: (r) => (r + rot[0].semis) % 12 };
}

function dropVoicings(c: Chord, family: 'drop2' | 'drop3', stringSets: number[][]): Voicing[] {
  const notes = fourNotes(c);
  if (!notes) return [];
  const out: Voicing[] = [];
  const rp = rootPc(c);
  for (let inv = 0; inv < 4; inv++) {
    const { offs, labels } = closeInversion(notes, inv);
    // drop-2: second-highest (index 2) down an octave; drop-3: third-highest (index 1)
    const dropIdx = family === 'drop2' ? 2 : 1;
    const items = offs.map((o, i) => ({ o: i === dropIdx ? o - 12 : o, l: labels[i] })).sort((a, b) => a.o - b.o);
    const lo = items[0].o;
    const offsets = items.map((x) => x.o - lo);
    const lbs = items.map((x) => x.l);
    const lowSemis = (rp + notes.find((p) => p.label === lbs[0])!.semis) % 12;
    for (const set of stringSets) {
      const rootIdx = lbs.indexOf('1');
      // guitarists name an inversion by its bass note, and dropping a voice changes the bass
      const inversion = notes.findIndex((p) => p.label === lbs[0]);
      for (const v of placeShape(set, offsets, lbs, lowSemis, { family, inversion, rootString: set[rootIdx] }, 0)) out.push(v);
    }
  }
  return out.sort(bySort);
}
export const drop2 = (c: Chord) => dropVoicings(c, 'drop2', [[2, 3, 4, 5], [1, 2, 3, 4]]);
export const drop3 = (c: Chord) => dropVoicings(c, 'drop3', [[0, 2, 3, 4]]);

const TRIAD_QUALITIES = new Set(['maj', 'min', 'dim', 'aug', 'sus2', 'sus4']);
export function triads(c: Chord): Voicing[] {
  if (!TRIAD_QUALITIES.has(c.quality)) return [];
  const notes = triadNotes(c)!;
  const rp = rootPc(c);
  const out: Voicing[] = [];
  for (let inv = 0; inv < 3; inv++) {
    const { offs, labels } = closeInversion(notes, inv);
    const lowSemis = (rp + (inv === 0 ? 0 : notes[inv].semis)) % 12;
    for (const set of [[0, 1, 2], [1, 2, 3], [2, 3, 4], [3, 4, 5]]) {
      const rootIdx = labels.indexOf('1');
      out.push(...placeShape(set, offs, labels, lowSemis, { family: 'triad', inversion: inv, rootString: set[rootIdx] }, 0));
    }
  }
  return out.sort(bySort);
}

// ---------- CAGED ----------
type Shape = { name: string; rootString: number; offsets: Record<string, (number | null)[]> };
const X = null;
export const CAGED_SHAPES: Shape[] = [
  { name: 'C', rootString: 1, offsets: {
    maj: [X, 0, -1, -3, -2, -3], min: [X, 0, -2, -3, -2, X], '7': [X, 0, -1, 0, -2, -3],
    maj7: [X, 0, -1, -3, -3, -3], m7: [X, 0, -2, 0, -2, X] } },
  { name: 'A', rootString: 1, offsets: {
    maj: [X, 0, 2, 2, 2, 0], min: [X, 0, 2, 2, 1, 0], '7': [X, 0, 2, 0, 2, 0],
    maj7: [X, 0, 2, 1, 2, 0], m7: [X, 0, 2, 0, 1, 0] } },
  { name: 'G', rootString: 0, offsets: {
    maj: [0, -1, -3, -3, -3, 0], '7': [0, -1, -3, -3, -3, -2], maj7: [0, -1, -3, -3, -3, -1] } },
  { name: 'E', rootString: 0, offsets: {
    maj: [0, 2, 2, 1, 0, 0], min: [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0],
    maj7: [0, 2, 1, 1, 0, 0], m7: [0, 2, 0, 0, 0, 0] } },
  { name: 'D', rootString: 2, offsets: {
    maj: [X, X, 0, 2, 3, 2], min: [X, X, 0, 2, 3, 1], '7': [X, X, 0, 2, 1, 2],
    maj7: [X, X, 0, 2, 2, 2], m7: [X, X, 0, 2, 1, 1] } },
];

export function caged(c: Chord): Voicing[] {
  const rp = rootPc(c);
  const ps = pieces(c);
  const out: Voicing[] = [];
  for (const shape of CAGED_SHAPES) {
    const offs = shape.offsets[c.quality];
    if (!offs) continue;
    for (let r = 0; r <= MAX_FRET; r++) {
      if ((TUNING[shape.rootString] + r) % 12 !== rp) continue;
      const frets = offs.map((o) => (o === null ? null : r + o));
      if (frets.some((f) => f !== null && (f < 0 || f > MAX_FRET))) continue;
      const span = spanOf(frets);
      if (span > 5) continue;
      const intervals = frets.map((f, s) => {
        if (f === null) return null;
        const semis = (TUNING[s] + f - rp + 1200) % 12;
        return ps.find((p) => p.semis === semis)?.label ?? '?';
      });
      out.push({ frets, intervals, rootString: shape.rootString, family: 'caged', inversion: 0, span, stretch: span === 5 || undefined, variant: `${shape.name}-shape` });
    }
  }
  return out.sort(bySort);
}

// ---------- Rooted: what the app plays when it has to be true ----------
const SEMI_LABEL = ['1', '♭2', '2', '♭3', '3', '4', '♭5', '5', '♭6', '6', '♭7', '7'];

/** Pitch classes that must sound for the ear to tell this chord from its neighbours.
 *  A plain 5th may go once there are four notes; an 11th chord drops its 3rd; a 13th chord may drop its 9th. */
export function essentialPcs(c: Chord): Set<number> {
  const ivs = qualityOf(c.quality).intervals;
  const has = (n: number) => ivs.some((i) => i.num === n);
  const out = new Set<number>();
  for (const iv of ivs) {
    if (iv.num === 5 && iv.semis === 7 && ivs.length > 3) continue;
    if (iv.num === 3 && has(11) && has(7)) continue;
    if (iv.num === 9 && has(13)) continue;
    out.add((rootPc(c) + iv.semis) % 12);
  }
  if (c.bass) out.add(pc(c.bass));
  return out;
}
const lowestPc = (v: Voicing) => { const s = v.frets.findIndex((f) => f !== null); return (TUNING[s] + (v.frets[s] as number)) % 12; };
/** True when the voicing sounds every essential tone, and the slash bass (if any) is its lowest note. */
export function tellsTheTruth(c: Chord, v: Voicing): boolean {
  const got = new Set(v.frets.flatMap((f, s) => (f === null ? [] : [(TUNING[s] + f) % 12])));
  for (const p of essentialPcs(c)) if (!got.has(p)) return false;
  return !c.bass || lowestPc(v) === pc(c.bass);
}

/** Fingers needed: notes on the lowest fret share one finger (a barre) unless an open string rings above it. */
function fingers(frets: (number | null)[]): number {
  const fretted = frets.filter((f): f is number => f !== null && f > 0);
  if (!fretted.length) return 0;
  const min = Math.min(...fretted);
  const first = frets.indexOf(min);
  const openAbove = frets.some((f, s) => s > first && f === 0);
  const atMin = fretted.filter((f) => f === min).length;
  return fretted.length - (openAbove ? 0 : atMin - 1);
}

const rootedCache = new Map<string, Voicing[]>();
/** Playable grips with the chord's bass as the lowest note and every essential tone above it: the best two per bass position. */
export function rooted(c: Chord): Voicing[] {
  const bassPc = c.bass ? pc(c.bass) : rootPc(c);
  const id = `${rootPc(c)}:${c.quality}:${bassPc}`;
  const hit = rootedCache.get(id);
  if (hit) return hit;
  const ivs = pieces(c);
  const skipThird = c.quality === '11';
  const label = (p: number) => ivs.find((x) => (rootPc(c) + x.semis) % 12 === p)?.label ?? SEMI_LABEL[(p - rootPc(c) + 12) % 12];
  const allowed = new Set(ivs.filter((x) => !(skipThird && x.num === 3)).map((x) => (rootPc(c) + x.semis) % 12));
  allowed.add(bassPc);
  const need = essentialPcs(c);
  const all = new Set([...allowed]);
  const out: Voicing[] = [];
  for (const bs of [0, 1, 2]) {
    for (let bf = 0; bf <= 12; bf++) {
      if ((TUNING[bs] + bf) % 12 !== bassPc) continue;
      const found: { v: Voicing; score: number }[] = [];
      const frets: (number | null)[] = Array(6).fill(null);
      frets[bs] = bf;
      const walk = (s: number) => {
        if (s === 6) {
          const notes = frets.flatMap((f, i) => (f === null ? [] : [TUNING[i] + f]));
          if (notes.length < 3 || notes.length > 5 || spanOf(frets) > 4 || fingers(frets) > 4) return;
          if (Math.min(...notes) !== TUNING[bs] + bf || new Set(notes).size !== notes.length) return;
          const pcs = new Set(notes.map((n) => n % 12));
          for (const p of need) if (!pcs.has(p)) return;
          const sounding = frets.map((f, i) => (f === null ? -1 : i)).filter((i) => i >= 0);
          const gaps = sounding[sounding.length - 1] - sounding[0] + 1 - sounding.length;
          if (gaps > 1) return;
          const sorted = notes.slice().sort((a, b) => a - b);
          const mud = sorted[1] - sorted[0] < 5 && sorted[0] < 50 ? 2 : 0;             // low close intervals blur
          const clash = sorted.some((n, i) => i > 0 && n - sorted[i - 1] === 1) ? 2 : 0;
          const missing = [...all].filter((p) => !pcs.has(p)).length;
          const score = missing * 1.5 + gaps + Math.max(0, spanOf(frets) - 2) * 1.5 + mud + clash + Math.abs(notes.length - 4) * 0.75;
          found.push({ score, v: { frets: [...frets], intervals: frets.map((f, i) => (f === null ? null : label((TUNING[i] + f) % 12))), rootString: bs, family: 'rooted', inversion: 0, span: spanOf(frets) } });
          return;
        }
        frets[s] = null; walk(s + 1);
        const lo = bf === 0 ? 0 : Math.max(0, bf - 4), hi = Math.min(MAX_FRET, bf + 4);
        for (let f = lo; f <= hi; f++) if (allowed.has((TUNING[s] + f) % 12)) { frets[s] = f; walk(s + 1); }
        frets[s] = null;
      };
      walk(bs + 1);
      found.sort((a, b) => a.score - b.score || a.v.frets.join().localeCompare(b.v.frets.join()));
      out.push(...found.slice(0, 2).map((x) => x.v));
    }
  }
  const res = out.sort(bySort);
  rootedCache.set(id, res);
  return res;
}

/** Voicings of a family that really sound like the chord; rooted grips when the family cannot say it (a triad has
 *  no shell, a drop-2 has no 9th). Everything that plays a chord goes through here. */
export function playable(c: Chord, family: Family): Voicing[] {
  const fam = family === 'rooted' ? [] : voicingsFor(c, family).filter((v) => tellsTheTruth(c, v));
  if (fam.length) return fam;
  const r = rooted(c);
  return r.length || !c.bass ? r : rooted({ root: c.root, quality: c.quality });
}

export function voicingsFor(c: Chord, family: Family): Voicing[] {
  switch (family) {
    case 'rooted': return rooted(c);
    case 'shell': return shells(c);
    case 'drop2': return drop2(c);
    case 'drop3': return drop3(c);
    case 'triad': return triads(c);
    case 'caged': return caged(c);
  }
}
export { chordTones };
