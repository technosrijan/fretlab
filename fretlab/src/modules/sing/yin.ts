/** YIN pitch detector (de Cheveigné & Kawahara, 2002). Hand-written, preallocated, no dependencies. */
export const FRAME = 2048;
export const W = 1024;
export const THRESHOLD = 0.12;
export const GATE_DBFS = -45;

export interface PitchFrame { hz: number; midi: number; confidence: number; rms: number; t: number }
export const hzToMidi = (hz: number) => 69 + 12 * Math.log2(hz / 440);
export const midiToHz = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

export function rmsOf(frame: Float32Array, n = frame.length): number {
  let s = 0; for (let i = 0; i < n; i++) s += frame[i] * frame[i];
  return Math.sqrt(s / n);
}
export const toDb = (x: number) => 20 * Math.log10(Math.max(x, 1e-9));

export class Yin {
  private d = new Float32Array(W + 1);
  private dn = new Float32Array(W + 1);
  /** Returns null when unvoiced (or below the gate). `frame` must hold at least W + tauMax samples = 2048. */
  detect(frame: Float32Array, sr: number): { hz: number; confidence: number } | null {
    const n = Math.min(frame.length, FRAME);
    if (toDb(rmsOf(frame, n)) < GATE_DBFS) return null;
    const tauMin = Math.max(2, Math.floor(sr / 1000));
    const tauMax = Math.min(W, n - W);
    if (tauMax <= tauMin + 2) return null;
    const d = this.d, dn = this.dn;
    // difference function
    for (let tau = 1; tau <= tauMax; tau++) {
      let s = 0;
      for (let j = 0; j < W; j++) { const x = frame[j] - frame[j + tau]; s += x * x; }
      d[tau] = s;
    }
    // cumulative mean normalised difference
    dn[0] = 1;
    let run = 0;
    for (let tau = 1; tau <= tauMax; tau++) { run += d[tau]; dn[tau] = run > 0 ? (d[tau] * tau) / run : 1; }
    // absolute threshold, then walk down to the local minimum
    let tau = -1;
    for (let t = tauMin; t < tauMax; t++) {
      if (dn[t] < THRESHOLD) { while (t + 1 < tauMax && dn[t + 1] < dn[t]) t++; tau = t; break; }
    }
    if (tau < 0) return null;
    // parabolic interpolation
    let t2 = tau;
    if (tau > 1 && tau < tauMax) {
      const a = dn[tau - 1], b = dn[tau], c = dn[tau + 1];
      const den = a - 2 * b + c;
      if (den !== 0) t2 = tau + (a - c) / (2 * den);
    }
    return { hz: sr / t2, confidence: Math.max(0, Math.min(1, 1 - dn[tau])) };
  }
}
