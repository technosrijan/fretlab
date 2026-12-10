/** The two synthesized tones, ported from ChordLab unchanged. */
export interface VoiceHost {
  ctx: AudioContext;
  dry: AudioNode;     // pad goes to the dry bus
  epIn: AudioNode;    // keys keep their own tone shaping
  out(amp: AudioNode, midi: number): AudioNode;
  track(amp: GainNode, src: AudioScheduledSourceNode[], bus: 'music' | 'drone'): void;
}
const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

export function padVoice(h: VoiceHost, midi: number, t: number, vel: number, dur: number, gain: number, bus: 'music' | 'drone' = 'music', dest: AudioNode = h.dry) {
  const c = h.ctx, f = 440 * Math.pow(2, (midi - 69) / 12), end = t + dur;
  const amp = c.createGain(); amp.gain.value = 0;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 1.1;
  lp.frequency.setValueAtTime(500, t);
  lp.frequency.linearRampToValueAtTime(clamp(1400 + f * 2.2, 1600, 4200), t + 0.35);
  lp.frequency.setTargetAtTime(clamp(1100 + f * 1.5, 1200, 3000), t + 0.4, 0.8);
  lp.connect(amp); h.out(amp, midi).connect(dest);
  const peak = gain * vel * 0.62, g = amp.gain;
  g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + 0.16);
  g.setTargetAtTime(peak * 0.78, t + 0.16, 0.6); g.setTargetAtTime(0, end, 0.35);
  const src: AudioScheduledSourceNode[] = [];
  ([[-8, 'sawtooth', 0.3], [8, 'sawtooth', 0.3], [0, 'triangle', 0.55]] as [number, OscillatorType, number][]).forEach(([det, type, lvl]) => {
    const o = c.createOscillator(); o.type = type; o.frequency.value = f; o.detune.value = det;
    const og = c.createGain(); og.gain.value = lvl; o.connect(og); og.connect(lp);
    o.start(t); o.stop(end + 2); src.push(o);
  });
  const lfo = c.createOscillator(), lg = c.createGain(); lfo.frequency.value = rnd(0.25, 0.45); lg.gain.value = 5;
  lfo.connect(lg); (src.slice(0, 2) as OscillatorNode[]).forEach((o) => lg.connect(o.detune)); lfo.start(t); lfo.stop(end + 2); src.push(lfo);
  h.track(amp, src, bus);
}

export function epVoice(h: VoiceHost, midi: number, t: number, vel: number, dur: number, gain: number) {
  const c = h.ctx, f = 440 * Math.pow(2, (midi - 69) / 12);
  const amp = c.createGain(); amp.gain.value = 0;
  const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.5;
  const bright = clamp(1300 + f * 3.4, 1500, 7200) * (0.72 + 0.45 * vel);
  lp.frequency.setValueAtTime(bright, t); lp.frequency.setTargetAtTime(Math.max(650, bright * 0.36), t + 0.015, 0.55);
  lp.connect(amp); h.out(amp, midi).connect(h.epIn);
  const peak = gain * vel, hd = clamp(1 - (midi - 48) / 72, 0.42, 1), g = amp.gain, end = t + dur;
  g.setValueAtTime(0, t); g.linearRampToValueAtTime(peak, t + 0.011);
  g.setTargetAtTime(peak * 0.34, t + 0.011, 0.32 * hd); g.setTargetAtTime(peak * 0.1, t + 0.85, 1.25 * hd); g.setTargetAtTime(0, end, 0.2);
  const src: AudioScheduledSourceNode[] = [];
  ([[1, 'sine', 0.62, 0, 0], [1, 'triangle', 0.2, 3, 0], [2, 'sine', 0.13, -2, 0.45], [3, 'sine', 0.04, 2, 0.22], [4, 'sine', 0.035 * vel, 0, 0.05]] as [number, OscillatorType, number, number, number][]).forEach(([r, type, lvl0, det, tau]) => {
    if (f * r > 12000) return;
    let lvl = lvl0;
    const o = c.createOscillator(); o.type = type; o.frequency.value = f * r; o.detune.value = det;
    const pg = c.createGain();
    if (type === 'triangle') lvl *= clamp((midi - 40) / 30, 0.35, 1);
    pg.gain.setValueAtTime(lvl, t);
    if (tau) pg.gain.setTargetAtTime(lvl * (r === 4 ? 0 : 0.22), t + 0.005, tau);
    o.connect(pg); pg.connect(lp); o.start(t); o.stop(end + 1.3); src.push(o);
  });
  h.track(amp, src, 'music');
}
