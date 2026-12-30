/** Where the bars are. The person taps beat 1; FretLab evens the taps out and moves them to the nearest drum hit. */
export interface Mark { at: number; len: number; bar: number }   // beat 1 of bar `bar` is at `at` seconds, and bars last `len` from there on
export interface Grid { marks: Mark[]; beats: number }

/** How suddenly the sound gets louder, a hundred times a second. Drum hits are the peaks. */
export function onsets(x: Float32Array, sr: number): Float32Array {
  const h = Math.round(sr / 100), n = Math.floor(x.length / h), e = new Float32Array(n), out = new Float32Array(n);
  for (let i = 0; i < n; i++) { let v = 0; for (let j = 0; j < h; j += 2) v += x[i * h + j] ** 2; e[i] = Math.log(1e-4 + v); }
  for (let i = 1; i < n; i++) out[i] = Math.max(0, e[i] - e[i - 1]);
  return out;
}

/** Straight line through the taps, one bar apart. A missed tap leaves a gap of two bars, not a wrong length. */
export function fitTaps(taps: number[]): { at: number; len: number } | null {
  if (taps.length < 2) return null;
  const gaps = taps.slice(1).map((t, i) => t - taps[i]).sort((a, b) => a - b), mid = gaps[gaps.length >> 1];
  if (!(mid > 0.3)) return null;
  const n = [0]; for (let i = 1; i < taps.length; i++) n.push(n[i - 1] + Math.max(1, Math.round((taps[i] - taps[i - 1]) / mid)));
  const mx = n.reduce((a, b) => a + b) / n.length, my = taps.reduce((a, b) => a + b) / n.length;
  const len = taps.reduce((a, t, i) => a + (n[i] - mx) * (t - my), 0) / n.reduce((a, v) => a + (v - mx) ** 2, 0);
  return { at: my - len * mx, len };
}

/** Try small shifts and stretches of the tapped bars and keep the one whose beats sit on the most sudden sounds. */
export function snap(on: Float32Array, fit: { at: number; len: number }, bars: number, beats = 4): { at: number; len: number } {
  const get = (t: number) => { const f = Math.round(t * 100); return Math.max(on[f] ?? 0, 0.6 * (on[f + 1] ?? 0), 0.6 * (on[f - 1] ?? 0)); };
  let best = -1, r = fit;
  for (let d = -8; d <= 8; d++) for (let q = -10; q <= 10; q++) {
    const at = fit.at + d * 0.01, len = fit.len * (1 + q * 0.002); let v = 0;
    for (let b = 0; b < bars; b++) for (let k = 0; k < beats; k++) v += get(at + b * len + (k * len) / beats) * (k ? 1 : 1.4);
    v *= 1 - 0.004 * Math.abs(d) - 0.003 * Math.abs(q);   // nothing to choose between: stay with the taps
    if (v > best) { best = v; r = { at, len }; }
  }
  return best > 0 ? r : fit;
}

const sorted = (g: Grid) => [...g.marks].sort((a, b) => a.bar - b.bar);
/** When a bar starts. Works for bars before the first mark and after the last. */
export function barAt(g: Grid, bar: number): number {
  const m = sorted(g); let k = m[0]; for (const x of m) if (x.bar <= bar) k = x;
  return k.at + (bar - k.bar) * k.len;
}
export const barEnd = (g: Grid, bar: number) => barAt(g, bar + 1);
/** Which bar a moment falls in. */
export function barOf(g: Grid, t: number): number {
  const m = sorted(g); let k = m[0]; for (const x of m) if (x.at <= t + 1e-6) k = x;
  return k.bar + Math.floor((t - k.at) / k.len + 1e-6);
}
/** First and last whole bar inside the recording. */
export function span(g: Grid, dur: number): [number, number] {
  let a = barOf(g, 0); while (barAt(g, a) < -0.05) a++;
  let b = barOf(g, dur); while (b > a && barAt(g, b) > dur - 0.4) b--;
  return [a, b];
}
export const bpmOf = (g: Grid, bar: number) => Math.round((60 * g.beats) / (barEnd(g, bar) - barAt(g, bar)));
/** Move every bar by a little, or by a beat. */
export const shift = (g: Grid, by: number): Grid => ({ ...g, marks: g.marks.map((m) => ({ ...m, at: m.at + by })) });

/** A live take that drifts: bars from here on follow the new taps, bars before stay where they were. */
export function retap(g: Grid, fit: { at: number; len: number }): Grid {
  const near = Math.round(barOf(g, fit.at) + (fit.at - barAt(g, barOf(g, fit.at))) / (barEnd(g, barOf(g, fit.at)) - barAt(g, barOf(g, fit.at))));
  const keep = g.marks.filter((m) => m.bar < near);
  if (!keep.length) return { ...g, marks: [{ ...fit, bar: near }] };
  const last = sorted({ ...g, marks: keep }).at(-1)!;   // the bars in between share out the difference
  return { ...g, marks: [...keep.filter((m) => m !== last), { ...last, len: (fit.at - last.at) / (near - last.bar) }, { ...fit, bar: near }] };
}
