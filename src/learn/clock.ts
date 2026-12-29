/** Longest quiet stretch that still counts as practice: long enough for a slow four-chord line and a think. */
export const QUIET_MS = 60_000;

/** Adds up the time someone is really practising. Taps and answers mark activity; a gap longer than QUIET_MS adds nothing,
 *  so a phone left open on a stand does not log an hour. */
export class ActiveClock {
  private last = 0;
  private ms = 0;
  mark(now: number) {
    const gap = now - this.last;
    if (this.last && gap > 0 && gap <= QUIET_MS) this.ms += gap;
    this.last = now;
  }
  /** Stop counting until the next mark (the app went away). */
  pause() { this.last = 0; }
  /** Whole tenths of a minute gathered so far; the rest stays in the clock. */
  take(): number {
    const tenths = Math.floor(this.ms / 6000);
    this.ms -= tenths * 6000;
    return tenths / 10;
  }
  get pending() { return this.ms; }
}
