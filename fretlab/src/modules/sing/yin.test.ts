import { describe, expect, it } from 'vitest';
import { FRAME, Yin, hzToMidi } from './yin';
import { PitchTracker } from './tracker';

const cents = (a: number, b: number) => 1200 * Math.log2(a / b);
function osc(kind: 'sine' | 'saw', hz: number, sr: number, phase = 0, amp = 0.3): Float32Array {
  const f = new Float32Array(FRAME);
  for (let i = 0; i < FRAME; i++) {
    const ph = (((i / sr) * hz + phase) % 1 + 1) % 1;
    f[i] = amp * (kind === 'sine' ? Math.sin(2 * Math.PI * ph) : 2 * ph - 1);
  }
  return f;
}
let seed = 12345;
const rnd = () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 2 ** 32; };
const gauss = () => Math.sqrt(-2 * Math.log(rnd() + 1e-12)) * Math.cos(2 * Math.PI * rnd());
function addNoise(f: Float32Array, snrDb: number) {
  let p = 0; for (const x of f) p += x * x; p /= f.length;
  const sd = Math.sqrt(p / Math.pow(10, snrDb / 10));
  for (let i = 0; i < f.length; i++) f[i] += sd * gauss();
}
const FREQS = [82.41, 110, 196, 261.63, 440, 659.25];

describe('yin', () => {
  for (const sr of [44100, 48000]) {
    it(`sine within 5 cents at ${sr} Hz`, () => {
      const y = new Yin();
      for (const hz of FREQS) { const r = y.detect(osc('sine', hz, sr, 0.13), sr); expect(r, `${hz}`).not.toBeNull(); expect(Math.abs(cents(r!.hz, hz)), `${hz}`).toBeLessThanOrEqual(5); }
    });
    it(`sawtooth within 5 cents at ${sr} Hz`, () => {
      const y = new Yin();
      for (const hz of FREQS) { const r = y.detect(osc('saw', hz, sr, 0.37), sr); expect(r, `${hz}`).not.toBeNull(); expect(Math.abs(cents(r!.hz, hz)), `${hz}`).toBeLessThanOrEqual(5); }
    });
    it(`sawtooth + white noise (20 dB SNR) within 5 cents at ${sr} Hz`, () => {
      const y = new Yin();
      for (const hz of FREQS) {
        let bad = 0, n = 0;
        for (let k = 0; k < 20; k++) {
          const f = osc('saw', hz, sr, k * 0.049); addNoise(f, 20);
          const r = y.detect(f, sr); n++;
          if (!r || Math.abs(cents(r.hz, hz)) > 5) bad++;
        }
        expect(bad / n, `${hz}`).toBeLessThanOrEqual(0.05);
      }
    });
  }
  it('white noise is unvoiced in at least 95% of frames', () => {
    const y = new Yin(); let unvoiced = 0; const N = 200;
    for (let k = 0; k < N; k++) { const f = new Float32Array(FRAME); for (let i = 0; i < FRAME; i++) f[i] = 0.2 * gauss(); if (!y.detect(f, 48000)) unvoiced++; }
    expect(unvoiced / N).toBeGreaterThanOrEqual(0.95);
  });
  it('is silent below the gate', () => {
    expect(new Yin().detect(osc('sine', 196, 48000, 0, 0.001), 48000)).toBeNull();
  });
});
describe('tracker', () => {
  it('sawtooth octave errors stay under 1% of frames after smoothing', () => {
    const tr = new PitchTracker(); let wrong = 0, n = 0;
    for (const hz of [110, 196, 261.63, 440]) {
      for (let k = 0; k < 150; k++) {
        const f = osc('saw', hz, 48000, k * 0.0171); addNoise(f, 25);
        const r = tr.process(f, 48000, k * 0.02); n++;
        if (r.hz === 0) continue;
        const c = Math.abs(cents(r.hz, hz)); if (c > 600) wrong++;
      }
    }
    expect(wrong / n).toBeLessThan(0.01);
  });
  it('folds a single-frame octave jump back', () => {
    const tr = new PitchTracker();
    const hz = 196;
    for (let k = 0; k < 6; k++) tr.process(osc('sine', hz, 48000, k * 0.1), 48000, k);
    // a frame that reads an octave high (sine at 2×) is folded back to the previous octave
    const jump = tr.process(osc('sine', hz * 2, 48000), 48000, 7);
    expect(Math.abs(hzToMidi(jump.hz) - hzToMidi(hz))).toBeLessThan(1);
  });
  it('reports unvoiced frames as hz 0 and keeps rms', () => {
    const tr = new PitchTracker(); const r = tr.process(new Float32Array(FRAME), 48000, 0);
    expect(r.hz).toBe(0); expect(r.rms).toBe(0);
  });
});
