/** Slowing a loop without changing its pitch, and lifting its low end an octave. Plain arrays in and out, so it can be measured in tests. */
export type Chans = Float32Array[];

export function mono(ch: Chans): Float32Array {
  if (ch.length === 1) return ch[0];
  const out = new Float32Array(ch[0].length);
  for (const c of ch) for (let i = 0; i < out.length; i++) out[i] += c[i] / ch.length;
  return out;
}

/** Windowed overlap-add that lines each window up with what came before it. rate 0.5 = half speed. All channels move together. */
export function stretch(ch: Chans, rate: number, sr: number, winS = 0.04, seekS = 0.0075): Chans {
  if (rate === 1) return ch.map((c) => c.slice());
  const win = 2 * Math.round((winS * sr) / 2), hop = win / 2, seek = Math.round(seekS * sr), step = Math.max(1, Math.round(sr / 5500));
  const guide = mono(ch), n = guide.length, len = Math.floor(n / rate);
  const out = ch.map(() => new Float32Array(len + win)), w = new Float32Array(win);
  for (let i = 0; i < win; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / win);
  let prev = 0;
  const match = (ref: number, c: number) => {
    let d = 0, e = 1e-9;
    for (let i = 0; i < hop; i += step) { const y = guide[c + i]; d += guide[ref + i] * y; e += y * y; }
    return d / Math.sqrt(e);
  };
  for (let k = 0; k * hop < len; k++) {
    // the window's middle is where a beat is heard, so that is what is kept on time
    const want = Math.round((k * hop + hop) * rate) - hop;
    let at = want;
    if (k > 0 && prev + win < n) {
      const ref = prev + hop; let best = -Infinity;
      const look = (from: number, to: number, by: number) => { for (let c = Math.max(0, from); c <= to && c + hop < n; c += by) { const v = match(ref, c); if (v > best) { best = v; at = c; } } };
      look(want - seek, want + seek, 2 * step);
      const near = at; best = -Infinity; look(near - 2 * step, near + 2 * step, 1);
    }
    for (let j = 0; j < ch.length; j++) { const x = ch[j], y = out[j]; for (let i = 0; i < win; i++) { const s = at + i; if (s >= 0 && s < n) y[k * hop + i] += x[s] * w[i]; } }
    prev = Math.max(0, at);
  }
  return out.map((o) => o.subarray(0, len));
}

/** Second-order low or high pass, run twice (24 dB an octave). */
export function filter(x: Float32Array, sr: number, fc: number, kind: 'low' | 'high'): Float32Array {
  const y = new Float32Array(x), k = Math.tan((Math.PI * fc) / sr), q = Math.SQRT1_2, norm = 1 / (1 + k / q + k * k);
  const a0 = kind === 'low' ? k * k * norm : norm, a1 = kind === 'low' ? 2 * a0 : -2 * a0, b1 = 2 * (k * k - 1) * norm, b2 = (1 - k / q + k * k) * norm;
  for (let pass = 0; pass < 2; pass++) { let z1 = 0, z2 = 0; for (let i = 0; i < y.length; i++) { const v = y[i], o = v * a0 + z1; z1 = v * a1 + z2 - b1 * o; z2 = v * a0 - b2 * o; y[i] = o; } }
  return y;
}

export const LOW_END = 190;   // Hz: up to about F♯3, which covers a bass guitar's part
/** The low end an octave higher, same speed: slowed to half, then played at double. Works on a thinned-out copy, since nothing above LOW_END is left. */
export function octaveUp(low: Float32Array, sr: number): Float32Array {
  const D = Math.max(1, Math.floor(sr / 5500)), thin = new Float32Array(Math.floor(low.length / D));
  for (let i = 0; i < thin.length; i++) thin[i] = low[i * D];
  const slow = stretch([thin], 0.5, sr / D, 0.09, 0.026)[0], out = new Float32Array(low.length);
  for (let i = 0; i < out.length; i++) {
    const p = (2 * i) / D, a = Math.floor(p), f = p - a, y0 = slow[a - 1] ?? 0, y1 = slow[a] ?? 0, y2 = slow[a + 1] ?? 0, y3 = slow[a + 2] ?? 0;
    out[i] = y1 + 0.5 * f * (y2 - y0 + f * (2 * y0 - 5 * y1 + 4 * y2 - y3 + f * (3 * (y1 - y2) + y3 - y0)));
  }
  return out;
}

export const rms = (x: Float32Array) => { let s = 0; for (let i = 0; i < x.length; i += 3) s += x[i] * x[i]; return Math.sqrt((3 * s) / Math.max(1, x.length)); };

/** One loop, ready to repeat: slowed, bass lifted if asked, and its end running into its start without a click. */
export function renderLoop(src: Chans, sr: number, from: number, to: number, o: { rate: number; lift: boolean }): Chans {
  const n = src[0].length, pad = Math.round(0.15 * sr), a = Math.round(from * sr), b = Math.round(to * sr);
  const cut = src.map((c) => { const y = new Float32Array(b - a + 2 * pad); const s = Math.max(0, a - pad), e = Math.min(n, b + pad); if (e > s) y.set(c.subarray(s, e), s - (a - pad)); return y; });
  let slow = stretch(cut, o.rate, sr);
  if (o.lift) {
    const m = mono(slow), low = filter(m, sr, LOW_END, 'low'), up = octaveUp(low, sr);
    const rest = slow.map((c) => filter(c, sr, LOW_END, 'high')), g = Math.min(6, (1.3 * rms(m)) / (rms(up) || 1));
    slow = rest.map((c) => { const y = new Float32Array(c.length); for (let i = 0; i < y.length; i++) y[i] = 0.32 * c[i] + g * (up[i] ?? 0); return y; });
  }
  const start = Math.round(pad / o.rate), len = Math.round((b - a) / o.rate), fade = Math.min(Math.round(0.012 * sr), len >> 2);
  return slow.map((c) => {
    const y = new Float32Array(len); y.set(c.subarray(start, start + len));
    // the last moment turns into the sound that leads up to the start, so beat 1 keeps its full attack
    for (let i = 0; i < fade; i++) { const w = (i + 1) / fade; y[len - fade + i] = y[len - fade + i] * (1 - w) + (c[start - fade + i] ?? 0) * w; }
    return y;
  });
}
