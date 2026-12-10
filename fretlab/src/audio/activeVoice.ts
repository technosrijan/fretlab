/** Registry entry for every sounding voice: the neck reads these to animate string vibration. */
export interface ActiveVoice {
  midi: number;
  string?: number;      // index into TUNING (0 = low E)
  start: number;        // AudioContext time
  releaseAt: number;
  peak: number;         // 0–1 velocity scale
  decayTau: number;     // Infinity for sustained tones
  releaseTau: number;
}

/** Approximate amplitude 0–1 at AudioContext time t. */
export function envelopeAt(v: ActiveVoice, t: number): number {
  if (t < v.start) return 0;
  const body = Number.isFinite(v.decayTau) ? Math.exp(-(t - v.start) / v.decayTau) : 1;
  if (t <= v.releaseAt) return v.peak * body;
  const atRelease = v.peak * (Number.isFinite(v.decayTau) ? Math.exp(-(v.releaseAt - v.start) / v.decayTau) : 1);
  return atRelease * Math.exp(-(t - v.releaseAt) / v.releaseTau);
}
