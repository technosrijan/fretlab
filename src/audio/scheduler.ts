import type { Voicing } from '../guitar/fretboard';
import { toMidi } from '../guitar/fretboard';
import type { NoteSpec, PlayOpts, StrumDir } from './engine';
import { LOOKAHEAD_S, LookaheadTimer, type TimerApi, browserTimers } from './lookahead';
import type { ToneId } from './instruments';

export type Pattern = 'block' | 'strum' | 'quarters' | 'arp';
export interface Step { voicing: Voicing; beats: number }
export interface TransportInput {
  steps: Step[];
  bpm: number;                 // 40–200
  beatsPerBar?: number;        // default 4
  loop: boolean;
  countIn: 0 | 1;              // bars
  click: boolean;
  pattern: Pattern;
  tone?: ToneId;
}

export type SchedEvent =
  | { kind: 'click'; beat: number; accent: boolean }
  | { kind: 'step'; beat: number; stepIndex: number }
  | { kind: 'notes'; beat: number; stepIndex: number; notes: NoteSpec[]; dir: StrumDir; vel: number; durS: number };

/** Gap left before the next chord so a held chord doesn't smear into it. */
export const RELEASE_GAP = 0.03;

const SPB = (bpm: number) => 60 / bpm;

/** Events for one pass through the steps, in beats from the start of the pass (no count-in). */
export function buildPass(input: TransportInput): { events: SchedEvent[]; beats: number } {
  const bpb = input.beatsPerBar ?? 4;
  const spb = SPB(input.bpm);
  const events: SchedEvent[] = [];
  let beat = 0;
  input.steps.forEach((step, stepIndex) => {
    const start = beat;
    const end = beat + step.beats;
    const notes: NoteSpec[] = toMidi(step.voicing).map((n) => ({ midi: n.midi, string: n.string }));
    events.push({ kind: 'step', beat: start, stepIndex });
    const hold = (from: number) => Math.max(0.05, (end - from) * spb - RELEASE_GAP);
    switch (input.pattern) {
      case 'block':
        events.push({ kind: 'notes', beat: start, stepIndex, notes, dir: 'block', vel: 1, durS: hold(start) });
        break;
      case 'strum':
        events.push({ kind: 'notes', beat: start, stepIndex, notes, dir: 'down', vel: 1, durS: hold(start) });
        break;
      case 'quarters':
        for (let k = 0; k < Math.ceil(step.beats); k++) {
          const b = start + k;
          const inBar = b % bpb;
          events.push({ kind: 'notes', beat: b, stepIndex, notes, dir: 'down', vel: inBar === 1 || inBar === 3 ? 0.8 : 1, durS: Math.max(0.05, Math.min(1, end - b) * spb - RELEASE_GAP) });
        }
        break;
      case 'arp': {
        // 8th notes up then down through the voicing: a b c b a b c b …
        const asc = notes;
        const cycle = asc.length > 2 ? [...asc, ...asc.slice(1, -1).reverse()] : asc;
        for (let j = 0; j < Math.floor(step.beats * 2); j++) {
          const b = start + j / 2;
          events.push({ kind: 'notes', beat: b, stepIndex, notes: [cycle[j % cycle.length]], dir: 'block', vel: 0.85, durS: hold(b) });
        }
        break;
      }
    }
    beat = end;
  });
  const total = beat;
  if (input.click) for (let b = 0; b < total; b++) events.push({ kind: 'click', beat: b, accent: b % bpb === 0 });
  // stable order: time, then click < step < notes so UI markers precede the sound they describe
  const rank = { click: 0, step: 1, notes: 2 } as const;
  events.sort((a, b) => a.beat - b.beat || rank[a.kind] - rank[b.kind]);
  return { events, beats: total };
}

export interface SchedulerHost {
  now(): number;
  notes(notes: NoteSpec[], t: number, o: PlayOpts): void;
  click(t: number, accent: boolean): void;
}
export interface UiTick { index: number; time: number }

export class Scheduler {
  /** Pushed when a step is scheduled; the rAF loop pops entries whose time has arrived. Never drive UI from the interval. */
  queue: UiTick[] = [];
  onEnd: () => void = () => {};
  private input: TransportInput | null = null;
  private pass: { events: SchedEvent[]; beats: number } | null = null;
  private countBeats = 0;
  private t0 = 0;
  private iter = 0;
  private idx = 0;
  private endBeat = Infinity;
  private timer: LookaheadTimer;

  constructor(private host: SchedulerHost, timers: TimerApi = browserTimers) {
    this.timer = new LookaheadTimer(() => this.tick(), timers);
  }
  get running() { return this.timer.running; }

  start(input: TransportInput, startAt?: number) {
    this.stop();
    if (!input.steps.length) return;
    this.input = input;
    this.pass = buildPass(input);
    this.countBeats = input.countIn * (input.beatsPerBar ?? 4);
    this.t0 = startAt ?? this.host.now() + 0.06;
    this.iter = 0; this.idx = 0; this.queue = []; this.endBeat = Infinity; this.countedIn = false;
    this.timer.start();
    this.tick();
  }
  stop() { this.timer.stop(); this.input = null; this.pass = null; this.endBeat = Infinity; }

  /** Seconds-from-start of pass `iter`'s beat 0, in beats. */
  private passStartBeat(iter: number) { return iter === 0 ? this.countBeats : this.countBeats + iter * this.pass!.beats; }

  tick() {
    if (!this.input || !this.pass) return;
    const spb = SPB(this.input.bpm);
    const horizon = this.host.now() + LOOKAHEAD_S;
    // all events dispatched (non-looping): wait out the last chord, then finish
    if (this.endBeat !== Infinity) {
      if (this.host.now() >= this.t0 + this.endBeat * spb) { this.stop(); this.onEnd(); }
      return;
    }
    // count-in clicks (iteration -1) are emitted once, up front
    if (this.iter === 0 && this.idx === 0 && this.countBeats > 0 && !this.countedIn) this.emitCountIn(spb);
    for (;;) {
      const e = this.pass.events[this.idx];
      const beat = this.passStartBeat(this.iter) + e.beat;
      const time = this.t0 + beat * spb;
      if (time > horizon) return;
      this.dispatch(e, time);
      this.idx++;
      if (this.idx >= this.pass.events.length) {
        if (this.input.loop) { this.iter++; this.idx = 0; }
        else { this.endBeat = this.passStartBeat(this.iter) + this.pass.beats; return; }
      }
    }
  }
  private countedIn = false;
  private emitCountIn(spb: number) {
    this.countedIn = true;
    const bpb = this.input!.beatsPerBar ?? 4;
    for (let b = 0; b < this.countBeats; b++) this.host.click(this.t0 + b * spb, b % bpb === 0);
  }
  private dispatch(e: SchedEvent, time: number) {
    const tone = this.input!.tone ?? 'guitar';
    if (e.kind === 'click') this.host.click(time, e.accent);
    else if (e.kind === 'step') this.queue.push({ index: e.stepIndex, time });
    else this.host.notes(e.notes, time, { tone, dir: e.dir, vel: e.vel, dur: e.durS });
  }

  /** Pop UI entries whose time has arrived (call from requestAnimationFrame). */
  popDue(now: number): UiTick[] {
    const out: UiTick[] = [];
    while (this.queue.length && this.queue[0].time <= now) out.push(this.queue.shift()!);
    return out;
  }
}
