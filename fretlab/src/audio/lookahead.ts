/** "A Tale of Two Clocks": a coarse JS timer that schedules against the precise audio clock. */
export const TICK_MS = 25;
export const LOOKAHEAD_S = 0.12;

export interface TimerApi { setInterval(f: () => void, ms: number): number; clearInterval(id: number): void }
export const browserTimers: TimerApi = {
  setInterval: (f, ms) => window.setInterval(f, ms),
  clearInterval: (id) => window.clearInterval(id),
};

export class LookaheadTimer {
  private id: number | null = null;
  constructor(private tick: () => void, private timers: TimerApi = browserTimers) {}
  get running() { return this.id !== null; }
  start() { if (this.id === null) this.id = this.timers.setInterval(this.tick, TICK_MS); }
  stop() { if (this.id !== null) { this.timers.clearInterval(this.id); this.id = null; } }
}
