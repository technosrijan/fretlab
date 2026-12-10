import { describe, expect, it } from 'vitest';
import { chord } from '../theory/chords';
import { parseNote } from '../theory/pitch';
import { shells } from '../guitar/voicings';
import { type ActiveVoice, envelopeAt } from './activeVoice';
import { DroneCore, DRONE_STEP, dronePitches, saMidi } from './drone';
import { TICK_MS, type TimerApi } from './lookahead';
import { Scheduler, type SchedulerHost, type TransportInput, buildPass } from './scheduler';
import { GUITAR_NOTES, PIANO_NOTES, TONES } from './instruments';

const v = (root: string, q: string) => shells(chord(parseNote(root), q))[0];
const steps = [
  { voicing: v('D', 'm7'), beats: 4 },
  { voicing: v('G', '7'), beats: 4 },
  { voicing: v('C', 'maj7'), beats: 4 },
];
const base: TransportInput = { steps, bpm: 120, loop: true, countIn: 0, click: true, pattern: 'strum' };

class FakeTimers implements TimerApi {
  f: (() => void) | null = null;
  setInterval(f: () => void) { this.f = f; return 1; }
  clearInterval() { this.f = null; }
}
function rig(input: TransportInput) {
  let clock = 0;
  const log: { t: number; what: string }[] = [];
  const host: SchedulerHost = {
    now: () => clock,
    notes: (n, t, o) => log.push({ t, what: `notes:${o.dir}:${o.vel}:${n.length}:${o.dur!.toFixed(3)}` }),
    click: (t, a) => log.push({ t, what: a ? 'click:A' : 'click' }),
  };
  const timers = new FakeTimers();
  const s = new Scheduler(host, timers);
  const advance = (to: number) => { while (clock < to) { clock += TICK_MS / 1000; timers.f?.(); } };
  s.start(input, 0);
  return { s, log, advance, setClock: (c: number) => { clock = c; } };
}

describe('instruments', () => {
  it('guitar grid is extended downward to E♭2 and G♭2', () => {
    expect(GUITAR_NOTES.slice(0, 4)).toEqual([39, 42, 45, 48]);
    expect(GUITAR_NOTES.length).toBe(PIANO_NOTES.length + 2);
    expect(TONES.guitar.decayTau).toBe(1.1);
    expect(TONES.piano.decayTau).toBe(1.6);
    expect(TONES.keys.decayTau).toBe(0.9);
    expect(TONES.pad.decayTau).toBe(Infinity);
  });
});

describe('envelopeAt', () => {
  const vc: ActiveVoice = { midi: 60, start: 1, releaseAt: 3, peak: 0.8, decayTau: 1.1, releaseTau: 0.22 };
  it('is zero before the start, decays, then releases', () => {
    expect(envelopeAt(vc, 0.5)).toBe(0);
    expect(envelopeAt(vc, 1)).toBeCloseTo(0.8, 5);
    expect(envelopeAt(vc, 2.1)).toBeCloseTo(0.8 * Math.exp(-1), 5);
    const atRel = envelopeAt(vc, 3);
    expect(envelopeAt(vc, 3.22)).toBeCloseTo(atRel * Math.exp(-1), 5);
    expect(envelopeAt(vc, 10)).toBeLessThan(0.001);
  });
  it('sustained tones hold until release', () => {
    const pad: ActiveVoice = { ...vc, decayTau: Infinity };
    expect(envelopeAt(pad, 2.9)).toBeCloseTo(0.8, 5);
  });
});

describe('buildPass', () => {
  it('block: one hit per chord, held until 30 ms before the next', () => {
    const { events, beats } = buildPass({ ...base, pattern: 'block', click: false });
    const n = events.filter((e) => e.kind === 'notes');
    expect(beats).toBe(12);
    expect(n.map((e) => e.beat)).toEqual([0, 4, 8]);
    expect((n[0] as any).durS).toBeCloseTo(4 * 0.5 - 0.03, 6);
  });
  it('quarters: down-strum on every beat, beats 2 and 4 softer', () => {
    const n = buildPass({ ...base, pattern: 'quarters', click: false }).events.filter((e) => e.kind === 'notes') as any[];
    expect(n.length).toBe(12);
    expect(n.slice(0, 4).map((e) => e.vel)).toEqual([1, 0.8, 1, 0.8]);
    expect(n.every((e) => e.dir === 'down')).toBe(true);
  });
  it('arp: 8th notes up then down', () => {
    const n = buildPass({ ...base, steps: [steps[0]], pattern: 'arp', click: false }).events.filter((e) => e.kind === 'notes') as any[];
    expect(n.length).toBe(8);
    expect(n[1].beat - n[0].beat).toBe(0.5);
    const m = n.map((e) => e.notes[0].midi);
    expect(m[0]).toBeLessThan(m[1]);       // up
    expect(m[1]).toBeLessThan(m[2]);
    expect(m[3]).toBe(m[1]);               // …and back down through the middle note
  });
  it('clicks accent beat 1 of each bar', () => {
    const c = buildPass({ ...base }).events.filter((e) => e.kind === 'click') as any[];
    expect(c.length).toBe(12);
    expect(c.map((e) => e.accent).slice(0, 5)).toEqual([true, false, false, false, true]);
  });
  it('step markers precede notes at the same beat', () => {
    const e = buildPass({ ...base, click: false }).events;
    expect(e[0].kind).toBe('step');
    expect(e[1].kind).toBe('notes');
  });
});

describe('Scheduler', () => {
  it('schedules only inside the 120 ms lookahead', () => {
    const r = rig({ ...base, click: false, pattern: 'block' });
    expect(r.log.length).toBe(1);              // first chord at t=0 only
    r.advance(1.85);
    expect(r.log.length).toBe(1);              // next chord is at 2.0 s, lookahead reaches 1.97
    r.advance(1.95);
    expect(r.log.length).toBe(2);
  });
  it('loops with no drift: pass n starts at exactly n × 6 s', () => {
    const r = rig({ ...base, pattern: 'block', click: false });
    r.advance(6 * 50 + 0.2);
    const firsts = r.log.filter((l) => l.what.startsWith('notes')).map((l) => l.t).filter((_, i) => i % 3 === 0);
    firsts.slice(0, 51).forEach((t, i) => expect(t).toBe(i * 6));
  });
  it('count-in plays a bar of clicks then starts the chords', () => {
    const r = rig({ ...base, countIn: 1, click: false, pattern: 'block' });
    r.advance(2.2);
    const clicks = r.log.filter((l) => l.what.startsWith('click'));
    expect(clicks.map((c) => c.t)).toEqual([0, 0.5, 1, 1.5]);
    expect(clicks[0].what).toBe('click:A');
    const firstNotes = r.log.find((l) => l.what.startsWith('notes'))!;
    expect(firstNotes.t).toBe(2);
  });
  it('queues UI ticks that pop only when their time has arrived', () => {
    const r = rig({ ...base, pattern: 'block', click: false });
    r.advance(4.1);
    expect(r.s.popDue(0.01).map((x) => x.index)).toEqual([0]);
    expect(r.s.popDue(1.9)).toEqual([]);
    expect(r.s.popDue(2.05).map((x) => x.index)).toEqual([1]);
    expect(r.s.popDue(4.05).map((x) => x.index)).toEqual([2]);
  });
  it('a non-looping pass ends after its last chord', () => {
    const r = rig({ ...base, loop: false, pattern: 'block', click: false });
    let ended = false;
    r.s.onEnd = () => { ended = true; };
    r.advance(5.9);
    expect(ended).toBe(false);
    r.advance(6.1);
    expect(ended).toBe(true);
    expect(r.s.running).toBe(false);
  });
});

describe('drone', () => {
  it('Sa is the tonic in octave 3, Pa a fifth below, low Sa an octave down', () => {
    expect(saMidi(0)).toBe(48);
    expect(saMidi(11)).toBe(59);
    expect(dronePitches(7)).toEqual([50, 55, 55, 43]);   // G: Pa=D3, Sa=G3, Sa, low Sa=G2
  });
  it('plucks every 0.8 s in a 3.2 s cycle', () => {
    const d = new DroneCore(10, 0);
    const p = d.due(10 + 3.3);
    p.forEach((x, i) => expect(x.time - 10).toBeCloseTo(i * 0.8, 9));
    expect(p.length).toBe(5);
    expect(p.slice(0, 4).map((x) => x.midis[0])).toEqual([43, 48, 48, 36]);
    expect(p[4].midis[0]).toBe(43);
    expect(DRONE_STEP).toBe(0.8);
  });
  it('does not re-emit events and keeps the grid on a key change', () => {
    const d = new DroneCore(0, 0);
    d.due(1.7);
    d.setKey(7);
    const p = d.due(2.5);
    expect(p.length).toBe(1);
    expect(p[0].time).toBeCloseTo(2.4, 9);
    expect(p[0].midis[0]).toBe(dronePitches(7)[3]);
  });
  it('pad mode re-triggers tonic + 5th every 6.4 s', () => {
    const d = new DroneCore(0, 0, 'pad');
    const p = d.due(13);
    expect(p.map((x) => x.time)).toEqual([0, 6.4, 12.8]);
    expect(p[0].midis).toEqual([48, 55]);
  });
});
