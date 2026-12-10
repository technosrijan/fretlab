import { type PitchFrame, Yin, hzToMidi, midiToHz, rmsOf, toDb } from './yin';

/** Median-of-5 smoothing in cents, with single-frame octave jumps folded back to the previous octave. */
export class Smoother {
  private hist: number[] = [];   // midi (float) of recent voiced frames
  push(midi: number): number {
    let m = midi;
    const prev = this.hist[this.hist.length - 1];
    if (prev !== undefined) {
      const diff = m - prev;
      if (Math.abs(Math.abs(diff) - 12) <= 0.5) m -= Math.sign(diff) * 12;     // ±50 cents of an octave
    }
    this.hist.push(m); if (this.hist.length > 5) this.hist.shift();
    const s = this.hist.slice().sort((a, b) => a - b);
    return s[Math.floor(s.length / 2)];
  }
  reset() { this.hist = []; }
}

export class PitchTracker {
  private yin = new Yin();
  private sm = new Smoother();
  /** Feed one 2048-sample frame. Returns a frame (hz = 0 when unvoiced) or null if nothing to report. */
  process(frame: Float32Array, sr: number, t: number): PitchFrame {
    const rms = rmsOf(frame);
    const r = this.yin.detect(frame, sr);
    if (!r) { this.sm.reset(); return { hz: 0, midi: 0, confidence: 0, rms, t }; }
    const midi = this.sm.push(hzToMidi(r.hz));
    return { hz: midiToHz(midi), midi, confidence: r.confidence, rms, t };
  }
}
export { toDb };
