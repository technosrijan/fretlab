import { describe, expect, it } from 'vitest';
import { RangeHold, inRange } from './range';

const hold = (r: RangeHold, midi: number, t0: number, d: number) => { for (let t = t0; t <= t0 + d + 1e-9; t += 1 / 60) r.push(t, midi); };
describe('range', () => {
  it('records the lowest and highest held notes', () => {
    const r = new RangeHold();
    hold(r, 52.05, 0, 0.5); hold(r, 64, 1, 0.5); hold(r, 58, 2, 0.5);
    expect(r.low).toBe(52); expect(r.high).toBe(64); expect(r.known).toBe(true);
  });
  it('ignores brief notes and unsteady pitch', () => {
    const r = new RangeHold();
    hold(r, 40, 0, 0.2); hold(r, 60.5, 1, 1);
    expect(r.low).toBe(Infinity);
  });
  it('places a prompt in the octave inside the range', () => {
    expect(inRange(7, 48, 64)).toBeGreaterThanOrEqual(48); expect(inRange(7, 48, 64)).toBeLessThanOrEqual(64);
    expect(inRange(7, 48, 64) % 12).toBe(7); expect(inRange(0, 55, 67) % 12).toBe(0);
    for (let pc = 0; pc < 12; pc++) { const m = inRange(pc, 45, 69); expect(m % 12).toBe(pc); expect(m).toBeGreaterThanOrEqual(45); expect(m).toBeLessThanOrEqual(69); }
  });
});
