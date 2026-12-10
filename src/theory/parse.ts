import { type Chord, chord } from './chords';
import { type Key, keyNotes } from './keys';
import { type Note, transpose, type Letter } from './pitch';
import { QUALITIES } from './qualities';
import { ROMAN } from './numerals';

export interface ParseError { index: number; message: string }
export type ParseOne = { chord: Chord } | { error: ParseError };

const norm = (s: string) => s.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/Δ/g, 'Δ');

const ALIAS: [string, string][] = QUALITIES.flatMap((q) => q.aliases.map((a) => [norm(a), q.id] as [string, string]));
const ALIAS_MAP = new Map(ALIAS);

function noteAt(s: string, from: number): { note: Note; end: number } | null {
  const m = /^([A-G])(##|bb|#|b)?/.exec(s.slice(from));
  if (!m) return null;
  const a = m[2] ?? '';
  const acc = a === 'bb' ? -2 : a === 'b' ? -1 : a === '##' ? 2 : a === '#' ? 1 : 0;
  return { note: { letter: m[1] as Letter, acc }, end: from + m[0].length };
}

/** Chord symbol: root, quality by exact alias, optional /bass. `offset` shifts error indexes into the full input. */
export function parseChord(str: string, offset = 0): ParseOne {
  const s = norm(str);
  const r = noteAt(s, 0);
  if (!r) return { error: { index: offset, message: `"${str}" does not start with a note name A–G` } };
  let rest = s.slice(r.end);
  let bass: Note | undefined;
  const slash = rest.lastIndexOf('/');
  if (slash >= 0) {
    const b = noteAt(rest, slash + 1);
    if (!b || b.end !== rest.length) return { error: { index: offset + r.end + slash + 1, message: 'bass note after "/" is not a note name' } };
    bass = b.note;
    rest = rest.slice(0, slash);
  }
  const id = ALIAS_MAP.get(rest);
  if (id === undefined) return { error: { index: offset + r.end, message: `unknown chord quality "${rest}"` } };
  return { chord: chord(r.note, id, bass) };
}

const NUMERAL_RE = /^(bb|b|#|##)?(VII|VI|IV|V|III|II|I|vii|vi|iv|v|iii|ii|i)(.*)$/;

function numeralQuality(upper: boolean, suffix: string): string | null {
  const s = suffix.replace(/o/g, '°');
  const table: Record<string, [string | null, string | null]> = {
    '': ['maj', 'min'], '7': ['7', 'm7'], 'maj7': ['maj7', 'mMaj7'], 'ø7': [null, 'm7b5'], 'ø': [null, 'm7b5'],
    '°': ['dim', 'dim'], '°7': ['dim7', 'dim7'], '+': ['aug', null], 'sus2': ['sus2', null], 'sus4': ['sus4', null],
    '7sus4': ['7sus4', null], '6': ['6', 'm6'], '9': ['9', 'm9'], '11': ['11', null], '13': ['13', null],
    'maj9': ['maj9', null], 'maj13': ['maj13', null], 'add9': ['add9', 'madd9'], 'add11': ['add11', null],
    '7b9': ['7b9', null], '7#9': ['7#9', null], 'm7b5': [null, 'm7b5'],
  };
  const row = table[s.replace(/♭/g, 'b').replace(/♯/g, '#')];
  return row ? row[upper ? 0 : 1] : null;
}

function rootFromNumeral(k: Key, acc: string, roman: string): Note | null {
  const idx = ROMAN.indexOf(roman.toUpperCase());
  if (idx < 0) return null;
  const ref = keyNotes(k)[idx];
  const shift = acc === 'bb' ? -2 : acc === 'b' ? -1 : acc === '##' ? 2 : acc === '#' ? 1 : 0;
  try {
    return transpose(ref, { num: 1, semis: shift, label: '1' });
  } catch { return null; }
}

/** Numeral relative to a key: ii7, bVII, V7/ii. */
export function parseNumeral(str: string, k: Key, offset = 0): ParseOne {
  const s = norm(str);
  const parts = s.split('/');
  const [head, target] = [parts[0], parts[1]];
  let keyForHead = k;
  if (parts.length > 2) return { error: { index: offset, message: 'only one "/" is allowed in a numeral' } };
  if (target !== undefined) {
    const tm = NUMERAL_RE.exec(target);
    const troot = tm && tm[3] === '' ? rootFromNumeral(k, tm[1] ?? '', tm[2]) : null;
    if (!tm || !troot) return { error: { index: offset + head.length + 1, message: `"${target}" is not a numeral` } };
    keyForHead = { tonic: troot, mode: 'major' };
  }
  const m = NUMERAL_RE.exec(head);
  if (!m) return { error: { index: offset, message: `"${str}" is not a chord or numeral` } };
  const upper = m[2] === m[2].toUpperCase();
  const q = numeralQuality(upper, m[3]);
  if (!q) return { error: { index: offset + (m[1]?.length ?? 0) + m[2].length, message: `unknown numeral suffix "${m[3]}"` } };
  const root = rootFromNumeral(keyForHead, m[1] ?? '', m[2]);
  if (!root) return { error: { index: offset, message: `cannot spell "${str}"` } };
  return { chord: chord(root, q) };
}

export interface Progression { chords: (Chord | null)[]; errors: ParseError[] }

function tokens(input: string): { text: string; index: number }[] {
  const out: { text: string; index: number }[] = [];
  const re = /[^\s|,]+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(input))) {
    let text = m[0];
    let start = m.index;
    if (text === '-' || text === '–') continue;
    // split "Dm7-G7" / "ii-V-I" at a hyphen that is followed by a chord or numeral start
    const cut = /-(?=[A-GIVivb#♭♯])/g;
    let last = 0;
    let c: RegExpExecArray | null;
    while ((c = cut.exec(text))) {
      if (c.index > last) out.push({ text: text.slice(last, c.index), index: start + last });
      last = c.index + 1;
    }
    if (last > 0) { text = text.slice(last); start += last; }
    if (text) out.push({ text, index: start });
  }
  return out;
}

export function parseProgression(input: string, k: Key): Progression {
  const chords: (Chord | null)[] = [];
  const errors: ParseError[] = [];
  for (const t of tokens(input)) {
    const first = t.text[0];
    const r = /[A-G]/.test(first) ? parseChord(t.text, t.index) : parseNumeral(t.text, k, t.index);
    if ('chord' in r) chords.push(r.chord);
    else { chords.push(null); errors.push(r.error); }
  }
  return { chords, errors };
}
