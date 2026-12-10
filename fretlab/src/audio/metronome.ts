import { audio } from './engine';
import { LOOKAHEAD_S, LookaheadTimer, type TimerApi, browserTimers } from './lookahead';

/** Standalone click track (used by drills that want a pulse without a transport). 30 ms blips on the click bus. */
export class Metronome {
  private timer: LookaheadTimer;
  private next = 0;
  private n = 0;
  bpm = 80;
  beatsPerBar = 4;
  constructor(timers: TimerApi = browserTimers) {
    this.timer = new LookaheadTimer(() => this.tick(), timers);
    audio.teardownHooks.push(() => this.timer.stop());
  }
  get running() { return this.timer.running; }
  start(bpm = this.bpm) {
    audio.unlock(false);
    if (!audio.live) return;
    this.bpm = Math.max(40, Math.min(200, bpm));
    this.next = audio.now + 0.06; this.n = 0;
    this.timer.start(); this.tick();
  }
  stop() { this.timer.stop(); }
  private tick() {
    if (!audio.live) return;
    const spb = 60 / this.bpm;
    while (this.next < audio.now + LOOKAHEAD_S) {
      audio.click(this.next, this.n % this.beatsPerBar === 0);
      this.n++; this.next += spb;
    }
  }
}
export const metronome = new Metronome();
