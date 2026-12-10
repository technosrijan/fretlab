/** Tracks the lowest and highest notes held for 400 ms (±35¢, 80 ms gaps tolerated). */
export class RangeHold {
  low = Infinity; high = -Infinity;
  private note = -1; private start = 0; private last = 0;
  /** Returns true when the range changed. */
  push(t: number, midi: number | null): boolean {
    if (midi === null) { if (this.note >= 0 && t - this.last > 0.08) this.note = -1; return false; }
    const r = Math.round(midi);
    if (Math.abs(midi - r) * 100 > 35) { if (t - this.last > 0.08) this.note = -1; return false; }
    if (r !== this.note || t - this.last > 0.08) { this.note = r; this.start = t; }
    this.last = t;
    if (t - this.start >= 0.4) {
      let changed = false;
      if (r < this.low) { this.low = r; changed = true; }
      if (r > this.high) { this.high = r; changed = true; }
      return changed;
    }
    return false;
  }
  get known() { return Number.isFinite(this.low) && this.high - this.low >= 5; }
}
/** The octave of a pitch class that sits inside [low, high], nearest the middle. */
export function inRange(pc: number, low: number, high: number): number {
  const mid = (low + high) / 2;
  let best = pc + 12 * Math.round((mid - pc) / 12);
  while (best < low) best += 12;
  while (best > high && best - 12 >= low) best -= 12;
  return best;
}
