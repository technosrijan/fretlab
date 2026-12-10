import { audio } from '../../audio/engine';
import { PitchTracker } from './tracker';
import { type PitchFrame, rmsOf, toDb } from './yin';
import { mic } from './mic';

export interface CapturedFrame extends PitchFrame { accepted: boolean }
const MUSIC_ENV = 0.05;
const MIN_CONF = 0.6;

/** Runs the tracker from rAF and applies the speaker-bleed rules. */
export class Capture {
  private tracker = new PitchTracker();
  bleedRms = 0;
  /** pitch classes currently sounding in the drone (Sa and Pa); frames on these need an RMS margin. */
  dronePcs: number[] = [];
  /** Exercises that play chords under the singer pass a looser music threshold (they rely on the RMS margin instead). */
  musicEnv = MUSIC_ENV;
  musicMarginDb = 10;
  frames: CapturedFrame[] = [];

  /** Is any music voice louder than the threshold right now? */
  private musicLoud(): boolean {
    for (const { amp } of audio.activeNow()) if (amp > this.musicEnv) return true;
    return false;
  }
  accept(f: PitchFrame): boolean {
    if (f.hz <= 0 || f.confidence < MIN_CONF) return false;
    if (this.musicLoud()) return false;
    const pc = ((Math.round(f.midi) % 12) + 12) % 12;
    if (this.dronePcs.includes(pc) && this.bleedRms > 0 && toDb(f.rms) < toDb(this.bleedRms) + this.musicMarginDb) return false;
    return true;
  }
  run(cb: (f: CapturedFrame) => void): () => void {
    this.tracker = new PitchTracker();
    let stopped = false, raf = 0;
    const loop = () => {
      if (stopped) return;
      const r = mic.read();
      if (r) {
        const f = this.tracker.process(r.frame, r.sr, r.t);
        const cf: CapturedFrame = { ...f, accepted: this.accept(f) };
        this.frames.push(cf);
        while (this.frames.length && r.t - this.frames[0].t > 4.2) this.frames.shift();
        cb(cf);
      }
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => { stopped = true; cancelAnimationFrame(raf); };
  }
  /** 1.5 s with the drone playing and the user silent; stores the mean RMS as the bleed baseline. */
  calibrate(ms = 1500): Promise<number> {
    return new Promise((res) => {
      let sum = 0, n = 0;
      const stop = this.run((f) => { sum += f.rms; n++; });
      setTimeout(() => { stop(); this.bleedRms = n ? sum / n : 0; res(this.bleedRms); }, ms);
    });
  }
}
export const capture = new Capture();
export { rmsOf };
