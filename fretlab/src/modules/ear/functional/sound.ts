import { audio, type NoteSpec } from '../../../audio/engine';
import { LOOKAHEAD_S, LookaheadTimer } from '../../../audio/lookahead';
import { drone } from '../../../audio/drone';
import { settings } from '../../../state/settings';
import { type Chord, chord } from '../../../theory/chords';
import type { Key } from '../../../theory/keys';
import { parseNumeral } from '../../../theory/parse';
import { pc } from '../../../theory/pitch';
import { toMidi, type Voicing } from '../../../guitar/fretboard';
import { voicingsForSlots } from '../../lab/playback';

export const GAP = 0.6; // seconds per cadence chord

const CAD_MAJOR = ['I', 'IV', 'V7', 'I'];
const CAD_MINOR = ['i', 'iv', 'V7', 'i'];
export function cadenceChords(k: Key): Chord[] {
  return (k.mode === 'major' ? CAD_MAJOR : CAD_MINOR).map((t) => { const r = parseNumeral(t, k); if (!('chord' in r)) throw new Error(t); return r.chord; });
}

/** Specs for one chord: the voicing, plus a low slash-bass note when the chord has one. */
export function specsFor(c: Chord, v: Voicing): NoteSpec[] {
  const notes: NoteSpec[] = toMidi(v).map((n) => ({ midi: n.midi, string: n.string }));
  if (c.bass) {
    const low = Math.min(...notes.map((n) => n.midi));
    let m = low - 1; while (m % 12 !== pc(c.bass)) m--;
    while (m < 40) m += 12;
    notes.unshift({ midi: m, string: 0 });
  }
  return notes;
}
export const bassOf = (c: Chord): NoteSpec => { let m = 40; while (m % 12 !== pc(c.bass ?? c.root)) m++; return { midi: m, string: 0 }; };

export function stopMusic() { if (audio.live) audio.stopAll('music', 0.06); }

/** I–IV–V7–I on guitar, 0.6 s a chord. Returns its length in seconds. */
export function playCadence(k: Key, at: number): number {
  const chords = cadenceChords(k);
  const vs = voicingsForSlots(chords.map((c) => ({ chord: c, beats: 4 })), 'triad');
  chords.forEach((c, i) => { const v = vs[i]; if (v) audio.scheduleNotes(specsFor(c, v), at + i * GAP, { tone: 'guitar', dir: 'down', dur: GAP * 1.15 }); });
  if (settings().value.earDrone) { drone.tone = settings().value.droneTone; drone.levelDb = settings().value.droneDb; drone.start(pc(k.tonic)); }
  return chords.length * GAP + 0.25;
}
export function playMidis(midis: number[], at: number, gap: number, dur = 1.1): number {
  midis.forEach((m, i) => audio.scheduleNotes([{ midi: m }], at + i * gap, { tone: 'guitar', dir: 'block', dur }));
  return midis.length * gap;
}

export interface SeqStep { specs: NoteSpec[]; t: number; dur: number }
export interface Tick { index: number; time: number }
/** Looping chord-sequence player with a UI tick queue (the transport's cousin for chords that carry a slash bass). */
export class SeqPlayer {
  queue: Tick[] = [];
  private timer = new LookaheadTimer(() => this.tick());
  private steps: SeqStep[] = [];
  private total = 0;
  private next = 0;
  private loop = false;
  private dir: 'down' | 'arp' = 'down';
  onEnd: () => void = () => {};
  get running() { return this.timer.running; }
  start(steps: SeqStep[], total: number, o: { at: number; loop: boolean; dir?: 'down' | 'arp' }) {
    this.stop();
    this.steps = steps; this.total = total; this.next = o.at; this.loop = o.loop; this.dir = o.dir ?? 'down'; this.queue = [];
    this.timer.start(); this.tick();
  }
  stop() { this.timer.stop(); this.queue = []; }
  private tick() {
    if (!audio.live) { this.stop(); return; }
    while (this.next < audio.now + LOOKAHEAD_S + 0.1) {
      this.steps.forEach((s, i) => { audio.scheduleNotes(s.specs, this.next + s.t, { tone: 'guitar', dir: this.dir, dur: s.dur }); this.queue.push({ index: i, time: this.next + s.t }); });
      this.next += this.total;
      if (!this.loop) { const end = this.next; this.timer.stop(); setTimeout(() => this.onEnd(), Math.max(0, (end - audio.now) * 1000)); return; }
    }
  }
}
export const seq = new SeqPlayer();

/** Steps for a chord list at a tempo. */
export function chordSteps(chords: Chord[], beatsEach: number, bpm: number, o: { bassOnly?: boolean }): { steps: SeqStep[]; total: number } {
  const spb = 60 / bpm;
  const vs = voicingsForSlots(chords.map((c) => ({ chord: c, beats: beatsEach })), 'shell');
  const steps: SeqStep[] = chords.map((c, i) => ({
    specs: o.bassOnly ? [bassOf(c)] : vs[i] ? specsFor(c, vs[i]!) : [],
    t: i * beatsEach * spb, dur: beatsEach * spb * 0.97,
  }));
  return { steps, total: chords.length * beatsEach * spb };
}
export { chord };
