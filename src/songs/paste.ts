import type { Chord } from '../theory/chords';
import { chordString } from '../theory/chords';
import { parseChord } from '../theory/parse';
import type { Bar, Guess } from './model';
import { withChord } from './model';

export interface Chart { bars: Bar[]; parts: Record<number, string>; unread: string[]; chords: Chord[] }

/** Spellings charts use that Lab's own parser doesn't. The nearest chord FretLab can play is used, and never silently for a different one. */
const ALSO: [RegExp, string][] = [
  [/^m7\(?b5\)?$/, 'm7b5'], [/^(min|mi|-)$/, 'm'], [/^(mi7|-7)$/, 'm7'], [/^(maj|M|ma)$/, ''], [/^(j7|maj7|M7|ma7)$/, 'maj7'], [/^(7sus|sus7|7sus4|9sus4?)$/, '7sus4'],
  [/^2$/, 'sus2'], [/^4$/, 'sus4'], [/^(m7\(?add11\)?|m11)$/, 'm7'], [/^maj7\(?#11\)?$/, 'maj7'], [/^(6\/9|69|6add9)$/, '6'], [/^\(?add ?(9|2)\)?$/, 'add9'],
  [/^(7#5|7\+|\+7|aug7)$/, 'aug'], [/^7\((b9|#9)\)$/, '7$1'],
];
const NEAR = /^(m7\(?add11\)?|m11|maj7\(?#11\)?|6\/9|69|6add9|7#5|7\+|\+7|aug7|9sus4?)$/;   // heard as something simpler: worth a second look
export type Read = { chord: Chord; near: boolean } | { chord: null; power?: string };

export function readToken(raw: string): Read {
  const s = raw.replace(/♭/g, 'b').replace(/♯/g, '#').replace(/[*~]+$/, '').replace(/^\((.+)\)$/, '$1');
  if (/^[A-G]o$/.test(s)) return { chord: null };   // "Go" and "Do" are words more often than diminished chords
  const direct = parseChord(s); if ('chord' in direct) return { chord: direct.chord, near: false };
  const m = /^([A-Ga-g])(bb|##|b|#)?(.*?)(\/[A-Ga-g](?:b|#)?)?$/.exec(s); if (!m) return { chord: null };
  const [, l, acc = '', q, slash = ''] = m, small = l !== l.toUpperCase(), root = l.toUpperCase() + acc, on = slash && `/${slash[1].toUpperCase()}${slash.slice(2)}`;
  if (/^5$/.test(q)) return { chord: null, power: root };
  if (small && q && !/^(m|7|m7)$/.test(q)) return { chord: null };   // "am7" is a chord, "and" is a word
  let k = small && !q ? 'm' : q; for (const [re, to] of ALSO) if (re.test(k)) { k = k.replace(re, to); break; }
  const r = parseChord(root + k + on);
  return 'chord' in r ? { chord: r.chord, near: NEAR.test(q) } : { chord: null };
}

const PART = /^\W*(intro|verse|pre-?chorus|chorus|bridge|solo|outro|refrain|interlude|break|hook|tag|coda|ending|instrumental)\b[\s\d]*(?:x\s*\d+)?\W*:?\s*$/i;
const REST = /^(n\.?c\.?|-+|–+)$/i, SAME = /^(%|\/|\.)$/, TIMES = /^\(?x ?(\d)\)?$|^\(?(\d)x\)?$/i;
const cap = (s: string) => s[0].toUpperCase() + s.slice(1).toLowerCase();

/** A chart as people type them: chords over words, bar lines or none, parts in brackets. Lyrics are dropped and what can't be read is kept as it was written. */
export function readChart(text: string): Chart {
  const bars: Bar[] = [], parts: Chart['parts'] = {}, unread: string[] = [], chords: Chord[] = [];
  let last: Guess = {};
  const guess = (t: string): Guess | null => {
    if (SAME.test(t)) return { ...last };
    if (REST.test(t)) return {};
    const r = readToken(t);
    if (r.chord) { chords.push(r.chord); return (last = { ...withChord(r.chord), ...(r.near ? { said: t, mark: 'unsure' as const } : {}) }); }
    if (r.power) { const c = parseChord(r.power); return (last = { bass: 'chord' in c ? withChord(c.chord).bass : undefined, said: t }); }
    unread.push(t); return { said: t.slice(0, 24), mark: 'unsure' };
  };
  for (const raw of text.split(/\r?\n/)) {
    let line = raw.replace(/\t/g, ' ').trim(); if (!line) continue;
    const tag = /^\[([^\]]+)\]\s*(.*)$/.exec(line);
    if (tag && !(readToken(tag[1].trim()).chord)) { parts[bars.length] = cap(tag[1].trim()).slice(0, 20); line = tag[2]; if (!line) continue; }
    else if (PART.test(line)) { parts[bars.length] = cap(line.replace(/[^\w\s-]/g, '').trim()); continue; }
    // chords inside the words, as in "[Am]Hello from [F]here"
    if (/\[[A-Ga-g][^\]\s]*\]/.test(line)) { const inside = [...line.matchAll(/\[([^\]]+)\]/g)].map((m) => m[1]); line = inside.join(' '); }
    let times = 1; const toks = line.replace(/\|/g, ' | ').replace(/([A-G][^\s|]*?)\s*-\s*(?=[A-G])/g, '$1 ').split(/\s+/).filter((t) => { const m = TIMES.exec(t); if (m) times = Math.min(8, Number(m[1] ?? m[2])); return t && !m && !/^[:‖]+$/.test(t); });
    const words = toks.filter((t) => t !== '|'), good = words.filter((t) => REST.test(t) || SAME.test(t) || 'power' in readToken(t) || readToken(t).chord);
    const sure = good.filter((t) => /^[A-G]/.test(t.replace('(', '')) || SAME.test(t)).length;
    if (!words.length || good.length / words.length < 0.6 || (!sure && !toks.includes('|'))) continue;   // lyrics
    const from = bars.length;
    if (toks.includes('|')) {
      let cur: string[] = []; const close = () => { if (cur.length) { const g = cur.slice(0, 4).map(guess).filter((x): x is Guess => !!x); bars.push(g.length <= 1 ? g : same(g) ? [g[0]] : [g[0], g[g.length > 2 ? 2 : 1]]); if (g.length > 2 && !same(g)) unread.push(cur.join(' ')); } cur = []; };
      for (const t of toks) if (t === '|') close(); else cur.push(t);
      close();
    } else for (const t of words) { const g = guess(t); if (g) bars.push([g]); }
    const run = bars.slice(from); for (let i = 1; i < times; i++) bars.push(...run.map((b) => b.map((g) => ({ ...g }))));
  }
  return { bars: bars.slice(0, 400), parts, unread, chords };
}
const same = (g: Guess[]) => g.every((x) => x.chord === g[0].chord && x.bass === g[0].bass);
export { chordString };
