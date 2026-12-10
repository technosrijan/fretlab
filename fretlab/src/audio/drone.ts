import { audio } from './engine';
import { LOOKAHEAD_S, LookaheadTimer, type TimerApi, browserTimers } from './lookahead';
import { droneRunning } from './state';
import { padVoice } from './synth/voices';

export const DRONE_STEP = 0.8;          // one pluck every 0.8 s
export const DRONE_CYCLE = 4;           // Pa, Sa, Sa, low Sa → 3.2 s
export type DroneTone = 'tanpura' | 'pad';

/** Sa = tonic in octave 3 (MIDI 48–59); Pa = Sa − 5 (the fifth below); low Sa = Sa − 12. */
export const saMidi = (tonicPc: number) => 48 + (((tonicPc % 12) + 12) % 12);
export const dronePitches = (tonicPc: number): number[] => {
  const sa = saMidi(tonicPc);
  return [sa - 5, sa, sa, sa - 12];
};

export interface DronePlan { time: number; kind: 'pluck' | 'pad'; midis: number[] }
/** Pure scheduling core: which events fall due between the last call and `horizon`. */
export class DroneCore {
  private n = 0;
  constructor(public t0: number, public tonicPc: number, public tone: DroneTone = 'tanpura') {}
  due(horizon: number): DronePlan[] {
    const out: DronePlan[] = [];
    for (;;) {
      const time = this.t0 + this.n * DRONE_STEP;
      if (time > horizon) break;
      if (this.tone === 'tanpura') out.push({ time, kind: 'pluck', midis: [dronePitches(this.tonicPc)[this.n % DRONE_CYCLE]] });
      else if (this.n % 8 === 0) out.push({ time, kind: 'pad', midis: [saMidi(this.tonicPc), saMidi(this.tonicPc) + 7] });
      this.n++;
    }
    return out;
  }
  /** Changing key keeps the beat grid so the cycle doesn't stutter. */
  setKey(pc: number) { this.tonicPc = pc; }
}

export class Drone {
  private core: DroneCore | null = null;
  private timer: LookaheadTimer;
  private gen: GainNode | null = null;
  tone: DroneTone = 'tanpura';
  levelDb = -12;

  constructor(timers: TimerApi = browserTimers) {
    this.timer = new LookaheadTimer(() => this.tick(), timers);
    audio.teardownHooks.push(() => this.halt());
  }
  get running() { return this.timer.running; }

  start(tonicPc: number) {
    audio.unlock(false);
    if (!audio.live) return;
    if (this.running) { this.setKey(tonicPc); return; }
    audio.setDroneLevelDb(this.levelDb);
    this.gen = this.newGen(0.05);
    this.core = new DroneCore(audio.now + 0.08, tonicPc, this.tone);
    this.timer.start();
    droneRunning.value = true;
    this.tick();
  }
  stop() {
    if (this.gen && audio.live) { const t = audio.now; this.gen.gain.setTargetAtTime(0, t, 0.08); }
    audio.stopAll('drone', 0.25);
    this.halt();
  }
  /** Teardown path: no audio calls, the context is already gone. */
  private halt() { this.timer.stop(); this.core = null; this.gen = null; droneRunning.value = false; }

  setKey(tonicPc: number) {
    if (!this.core || !audio.live) return;
    if (this.core.tonicPc === tonicPc) return;
    // cross-fade 300 ms: old plucks fade out on their own generation bus, new plucks fade in on a fresh one
    const t = audio.now;
    const old = this.gen;
    if (old) { old.gain.cancelScheduledValues(t); old.gain.setValueAtTime(old.gain.value, t); old.gain.linearRampToValueAtTime(0, t + 0.3); }
    this.gen = this.newGen(0.3);
    this.core.setKey(tonicPc);
  }
  setTone(tone: DroneTone) { this.tone = tone; if (this.core) this.core.tone = tone; }
  setLevelDb(db: number) { this.levelDb = Math.max(-24, Math.min(0, db)); audio.setDroneLevelDb(this.levelDb); }

  private newGen(fade: number): GainNode {
    const g = audio.ctx.createGain();
    g.gain.setValueAtTime(0, audio.now);
    g.gain.linearRampToValueAtTime(1, audio.now + fade);
    g.connect(audio.droneBus);
    return g;
  }

  private tick() {
    if (!this.core || !audio.live || !this.gen) return;
    for (const p of this.core.due(audio.now + LOOKAHEAD_S)) {
      if (p.kind === 'pluck') pluck(p.midis[0], Math.max(p.time, audio.now), this.gen);
      else p.midis.forEach((m) => padVoice(audio, m, Math.max(p.time, audio.now), 0.6, 7, 0.3, 'drone', this.gen!));
    }
  }
}

let noiseBuf: AudioBuffer | null = null;
/** Tanpura pluck: saw + 15 ms noise burst → band-pass sweeping 2f→14f over 2.5 s (jawari buzz) → low-pass 3.5 kHz. */
export function pluck(midi: number, t: number, dest: AudioNode) {
  const c = audio.ctx;
  const f = 440 * Math.pow(2, (midi - 69) / 12);
  const saw = c.createOscillator(); saw.type = 'sawtooth'; saw.frequency.value = f;
  saw.detune.value = (Math.random() * 2 - 1) * 3;          // ±3 cents per pluck
  if (!noiseBuf || noiseBuf.sampleRate !== c.sampleRate) {
    noiseBuf = c.createBuffer(1, Math.floor(c.sampleRate * 0.015), c.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
  }
  const noise = c.createBufferSource(); noise.buffer = noiseBuf;
  const nf = c.createBiquadFilter(); nf.type = 'bandpass'; nf.frequency.value = Math.min(8000, f * 4); nf.Q.value = 1;
  const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.Q.value = 6;
  bp.frequency.setValueAtTime(Math.min(2 * f, 12000), t);
  bp.frequency.exponentialRampToValueAtTime(Math.min(14 * f, 15000), t + 2.5);
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 3500;
  const amp = c.createGain();
  const peak = 0.8;                                        // the narrow band-pass is quiet; level is trimmed by the drone bus
  amp.gain.setValueAtTime(0, t);
  amp.gain.linearRampToValueAtTime(peak, t + 0.008);       // attack 8 ms
  amp.gain.linearRampToValueAtTime(peak * 0.6, t + 0.3);   // decay to 0.6 over 0.3 s
  amp.gain.setTargetAtTime(0, t + 0.3, 3.5 / 4);           // 3.5 s release so plucks overlap
  saw.connect(bp); noise.connect(nf); nf.connect(bp);
  bp.connect(lp); lp.connect(amp); amp.connect(dest);
  const end = t + 0.3 + 3.5;
  saw.start(t); saw.stop(end); noise.start(t);
  audio.track(amp, [saw, noise], 'drone');
}

export const drone = new Drone();
