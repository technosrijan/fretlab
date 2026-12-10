export const HOLD_S = 0.4;
export const GAP_S = 0.08;
export const TOL_CENTS = 35;

export type Grade = 'dead-on' | 'close' | 'in';
export const GRADE_TEXT: Record<Grade, string> = { 'dead-on': 'Dead on', close: 'Close', in: 'In' };
export const gradeOf = (meanAbs: number): Grade => (meanAbs <= 10 ? 'dead-on' : meanAbs <= 20 ? 'close' : 'in');

/** Signed cents from the nearest octave of pitch class `pc` (−600..+600). */
export function centsFrom(midi: number, pc: number): number {
  let x = (((midi - pc) % 12) + 12) % 12;
  if (x > 6) x -= 12;
  return x * 100;
}
/** Pitch class of a float midi, and its cents offset from that pitch class. */
export const nearestPc = (midi: number) => ((Math.round(midi) % 12) + 12) % 12;

export type MatchEvent =
  | { kind: 'hit'; grade: Grade; meanAbs: number }
  | { kind: 'wrong'; pc: number; direction: 'higher' | 'lower' };

export interface Sample { t: number; midi: number | null }   // t in seconds; midi null when unvoiced / ignored

/** One continuous held-pitch detector with gap tolerance. */
class Hold {
  start = -1; lastGood = -1; devs: number[] = [];
  reset() { this.start = -1; this.lastGood = -1; this.devs = []; }
  /** dev = signed cents when on-pitch, null when off. Returns hold progress 0..1. */
  feed(t: number, dev: number | null): number {
    if (dev !== null) {
      if (this.start < 0 || t - this.lastGood > GAP_S) { this.start = t; this.devs = []; }
      this.lastGood = t; this.devs.push(dev);
      return Math.min(1, (t - this.start) / HOLD_S);
    }
    if (this.start >= 0 && t - this.lastGood > GAP_S) this.reset();
    return this.start >= 0 ? Math.min(1, (this.lastGood - this.start) / HOLD_S) : 0;
  }
  get meanAbs() { return this.devs.reduce((a, b) => a + Math.abs(b), 0) / Math.max(1, this.devs.length); }
}

/** Scores sung pitch against one target pitch class. Octave-agnostic. The window stays open after a wrong note. */
export class DegreeMatcher {
  progress = 0;
  misses = 0;
  done = false;
  private hold = new Hold();
  private wrong = new Hold();
  private wrongPc = -1;
  private wrongFired = false;
  constructor(public targetPc: number) {}

  push(s: Sample): MatchEvent[] {
    if (this.done) return [];
    const out: MatchEvent[] = [];
    const dev = s.midi === null ? null : centsFrom(s.midi, this.targetPc);
    this.progress = this.hold.feed(s.t, dev !== null && Math.abs(dev) <= TOL_CENTS ? dev : null);
    if (this.hold.start >= 0 && s.t - this.hold.start >= HOLD_S && dev !== null && Math.abs(dev) <= TOL_CENTS) {
      this.done = true;
      out.push({ kind: 'hit', grade: gradeOf(this.hold.meanAbs), meanAbs: this.hold.meanAbs });
      return out;
    }
    // a different degree held for the same length of time
    let wrongDev: number | null = null;
    if (s.midi !== null && !(dev !== null && Math.abs(dev) <= TOL_CENTS)) {
      const pc = nearestPc(s.midi);
      const d = centsFrom(s.midi, pc);
      if (Math.abs(d) <= TOL_CENTS && pc !== this.targetPc) {
        if (pc !== this.wrongPc) { this.wrong.reset(); this.wrongPc = pc; this.wrongFired = false; }
        wrongDev = d;
      }
    }
    this.wrong.feed(s.t, wrongDev);
    if (wrongDev !== null && !this.wrongFired && this.wrong.start >= 0 && s.t - this.wrong.start >= HOLD_S) {
      this.wrongFired = true; this.misses++;
      const up = (this.targetPc - this.wrongPc + 12) % 12;
      out.push({ kind: 'wrong', pc: this.wrongPc, direction: up <= 6 ? 'higher' : 'lower' });
    }
    return out;
  }
}

/** Sung degrees one after another (chord tones 1, 3, 5, 7). Each target must be held in turn. */
export class SequenceMatcher {
  index = 0;
  results: { grade: Grade; meanAbs: number }[] = [];
  private m: DegreeMatcher;
  constructor(public targets: number[]) { this.m = new DegreeMatcher(targets[0]); }
  get done() { return this.index >= this.targets.length; }
  get progress() { return this.m.progress; }
  get misses() { return this.m.misses + this.carried; }
  private carried = 0;
  push(s: Sample): MatchEvent[] {
    if (this.done) return [];
    const ev = this.m.push(s);
    for (const e of ev) {
      if (e.kind === 'hit') {
        this.results.push({ grade: e.grade, meanAbs: e.meanAbs });
        this.carried += this.m.misses;
        this.index++;
        if (!this.done) this.m = new DegreeMatcher(this.targets[this.index]);
      }
    }
    return ev;
  }
}
