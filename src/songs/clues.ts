import { type Chord, chordPcs } from '../theory/chords';
import { pc } from '../theory/pitch';

/** How strongly each of the twelve notes rings between two moments. 1 is the strongest. */
export function noteStrengths(x: Float32Array, sr: number, from: number, to: number): number[] | null {
  const D = Math.max(1, Math.floor(sr / 5500)), a = Math.max(0, Math.round(from * sr)), n = Math.floor((Math.min(x.length, Math.round(to * sr)) - a) / D);
  if (n < sr / D / 4) return null;
  const y = new Float32Array(n), r = sr / D;
  for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < D; j++) v += x[a + i * D + j]; y[i] = (v / D) * (0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n)); }   // thinned out after a plain average
  const mag: number[] = [], LO = 28;
  for (let m = LO; m < 84; m++) {
    const c = 2 * Math.cos((2 * Math.PI * 440 * 2 ** ((m - 69) / 12)) / r); let s1 = 0, s2 = 0;
    for (let i = 0; i < n; i++) { const s = y[i] + c * s1 - s2; s2 = s1; s1 = s; }
    mag.push(Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2)));
  }
  const out = new Array<number>(12).fill(0);
  mag.forEach((v, i) => {
    if (i + LO < 48) return;   // below that it is the bass, which has its own step
    // a low note's own overtones sound a fifth and a third above it: take those away before calling them notes
    const own = v - 0.3 * (mag[i - 19] ?? 0) - 0.2 * (mag[i - 28] ?? 0);
    if (own > 0) out[(i + LO) % 12] += Math.sqrt(own) * (i + LO >= 72 ? 0.6 : 1);   // softened, so one loud note doesn't hide the rest
  });
  const top = Math.max(...out);
  return top > 1e-6 ? out.map((v) => v / top) : null;
}
export interface Loud { pc: number; inChord: boolean }
/** Up to four notes that clearly ring louder than the rest, loudest first. None when nothing stands out, as in a drum break. */
export function loudNotes(s: number[] | null, c: Chord | null): Loud[] {
  if (!s) return [];
  const mid = [...s].sort((a, b) => a - b)[5];
  if (mid > 0.6) return [];
  const own = new Set(c ? chordPcs(c) : []); if (c?.bass) own.add(pc(c.bass));
  return s.map((v, p) => ({ v, p })).filter((x) => x.v > 0.3 && x.v > mid * 1.5).sort((a, b) => b.v - a.v).slice(0, 4).map(({ p }) => ({ pc: p, inChord: own.has(p) }));
}
