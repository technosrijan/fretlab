import { type Chord, chord, chordName, chordPcs, chordTones } from './chords';
import { type Key, keyNotes } from './keys';
import { pc, type Note, sameNote } from './pitch';
import { QUALITIES, hasSeventh } from './qualities';
import { spellPc } from './spelling';

export interface Candidate { chord: Chord; score: number; name: string; equivalents: Chord[] }

const EXTENSION_OFFSETS = new Set([2, 5, 9]); // 9, 11, 13 above the root
const SYMMETRIC = new Set(['dim7', 'aug']);

/** Pitch classes of the key's scales (natural, harmonic, melodic for minor), used for the +5 diatonic bonus. */
function keyPcs(k: Key): Set<number> {
  const s = new Set(keyNotes(k).map(pc));
  if (k.mode === 'minor') {
    keyNotes(k, 'harmonicMinor').forEach((n) => s.add(pc(n)));
    keyNotes(k, 'melodicMinor').forEach((n) => s.add(pc(n)));
  }
  return s;
}

export function identify(pcs: number[], bassPc: number, k?: Key): Candidate[] {
  const present = [...new Set(pcs.map((p) => ((p % 12) + 12) % 12))];
  const scalePcs = k ? keyPcs(k) : null;
  type Raw = { rootPc: number; quality: string; score: number };
  const raw: Raw[] = [];
  for (const rootPc of present) {
    for (const q of QUALITIES) {
      const tones = q.intervals.map((iv) => (rootPc + iv.semis) % 12);
      const toneSet = new Set(tones);
      const missing = tones.filter((t) => !present.includes(t));
      const extra = present.filter((p) => !toneSet.has(p));
      let score = 100;
      if (missing.length) {
        const fifth = (rootPc + 7) % 12;
        const ok = missing.length === 1 && missing[0] === fifth && hasSeventh(q) && q.intervals.some((iv) => iv.num === 5 && iv.semis === 7);
        if (!ok) continue;
        score -= 5;
      }
      let bad = false;
      for (const e of extra) {
        if (hasSeventh(q) && EXTENSION_OFFSETS.has((e - rootPc + 12) % 12)) score -= 2;
        else { bad = true; break; }
      }
      if (bad) continue;
      if (rootPc === bassPc) score += 10;
      if (scalePcs && tones.every((t) => scalePcs.has(t))) score += 5;
      raw.push({ rootPc, quality: q.id, score });
    }
  }
  raw.sort((a, b) => b.score - a.score || QUALITIES.findIndex((x) => x.id === a.quality) - QUALITIES.findIndex((x) => x.id === b.quality));

  const build = (r: Raw): Chord => {
    const root = spellPc(r.rootPc, k);
    const c = chord(root, r.quality);
    if (r.rootPc === bassPc) return c;
    const tone = chordPcs(c).indexOf(bassPc);
    let bass: Note;
    try { bass = tone >= 0 ? chordTones(c)[tone] : spellPc(bassPc, k); } catch { bass = spellPc(bassPc, k); }
    return chord(root, r.quality, bass);
  };

  const out: Candidate[] = [];
  const seenSym = new Set<string>();
  for (const r of raw) {
    if (out.length >= 3) break;
    if (SYMMETRIC.has(r.quality)) {
      const sig = r.quality + [...new Set(chordPcs(chord(spellPc(r.rootPc, k), r.quality)))].sort().join(',');
      if (seenSym.has(sig)) continue;
      seenSym.add(sig);
      const c = build(r);
      const equivalents = raw
        .filter((o) => o.quality === r.quality && o.rootPc !== r.rootPc)
        .map((o) => chord(spellPc(o.rootPc, k), o.quality));
      out.push({ chord: c, score: r.score, name: chordName(c), equivalents });
      continue;
    }
    const c = build(r);
    out.push({ chord: c, score: r.score, name: chordName(c), equivalents: [] });
  }
  return out;
}

export { sameNote };
