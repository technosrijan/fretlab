/** A made-up band for tests: bass, chords with overtones, kick, snare and hat. Not a real recording, and never shipped. */
export const SR = 44100;
export const hz = (m: number) => 440 * 2 ** ((m - 69) / 12);
export type Part = [bass: number, notes: number[]];
export function band(bars: number, bpm: number, chords: Part[], o: { jitter?: number; lead?: number } = {}) {
  let s = 7; const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
  const beat = 60 / bpm, lead = o.lead ?? 0.3, out = new Float32Array(Math.ceil((bars * 4 * beat + lead + 0.7) * SR));
  const add = (t: number, dur: number, f: (x: number) => number) => { const a = Math.floor(t * SR), n = Math.floor(dur * SR); for (let i = 0; i < n && a + i < out.length; i++) if (a + i >= 0) out[a + i] += f(i / SR); };
  for (let b = 0; b < bars * 4; b++) {
    const t = lead + b * beat + (rnd() - 0.5) * 2 * (o.jitter ?? 0), [bass, notes] = chords[Math.floor(b / 4) % chords.length];
    if (b % 2 === 0) add(t, beat * 1.9, (x) => 0.35 * Math.exp(-x * 2) * (Math.sin(2 * Math.PI * hz(bass) * x) + 0.5 * Math.sin(4 * Math.PI * hz(bass) * x)));
    for (const m of notes) add(t, beat, (x) => 0.07 * Math.exp(-x * 3) * [1, 2, 3, 4].reduce((a, k) => a + Math.sin(2 * Math.PI * hz(m) * k * x) / k, 0));
    if (b % 2 === 0) add(t, 0.15, (x) => 0.6 * Math.exp(-x * 25) * Math.sin(2 * Math.PI * (50 + 90 * Math.exp(-x * 40)) * x));
    else add(t, 0.12, (x) => 0.35 * Math.exp(-x * 30) * (rnd() * 2 - 1));
    for (const h of [0, 0.5]) add(t + h * beat, 0.03, (x) => 0.12 * Math.exp(-x * 120) * (rnd() * 2 - 1));
  }
  return { x: out, beat, lead };
}
/** How far a tone is from f, in cents. */
export function centsOff(x: Float32Array, t: number, dur: number, f: number) {
  let best = 0, at = 0; const a = Math.floor(t * SR), n = Math.floor(dur * SR);
  for (let c = -60; c <= 60; c += 2) { const w = (2 * Math.PI * f * 2 ** (c / 1200)) / SR; let re = 0, im = 0; for (let i = 0; i < n; i += 2) { const h = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / n); re += (x[a + i] ?? 0) * h * Math.cos(w * i); im += (x[a + i] ?? 0) * h * Math.sin(w * i); } const p = re * re + im * im; if (p > best) { best = p; at = c; } }
  return at;
}
export const POP: Part[] = [[36, [52, 55, 60, 64]], [45, [52, 57, 60, 64]], [41, [53, 57, 60, 65]], [43, [50, 55, 59, 65]]];
