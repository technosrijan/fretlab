import { type Voicing, toMidi } from '../guitar/fretboard';
import { type ActiveVoice, envelopeAt } from './activeVoice';
import { type Tone, type ToneId, TONES } from './instruments';
import { iosSession } from './iosSession';
import { type VoiceHost, epVoice, padVoice } from './synth/voices';

const clamp = (x: number, a: number, b: number) => Math.max(a, Math.min(b, x));
/** Volume slider (0–1) to gain, over a 30 dB range so each step sounds like the same change. */
export const volGain = (v: number) => (v <= 0 ? 0 : Math.pow(10, (-30 * (1 - Math.min(1, v))) / 20));
/** Level lift after the glue compressor: phones need it (measured with MAKEUP_DB at 0: chords sat near −25 dB). */
export const MAKEUP_DB = 9;
const rnd = (a: number, b: number) => a + Math.random() * (b - a);

type Bus = 'music' | 'drone';
interface Voice { amp: GainNode; src: AudioScheduledSourceNode[]; bus: Bus }
interface Sample { buf: AudioBuffer; start: number; norm: number }
interface Bank { state: 'loading' | 'ready' | 'error'; got: number; total: number; buf: Record<number, Sample>; promise?: Promise<void> }
export interface NoteSpec { midi: number; string?: number }
export type StrumDir = 'down' | 'up' | 'block' | 'arp';
export interface PlayOpts { tone: ToneId; dir?: StrumDir; vel?: number; dur?: number }

const AC = (): typeof AudioContext | undefined =>
  window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const audioSession = () => (navigator as unknown as { audioSession?: { state?: string; addEventListener?: (t: string, f: () => void) => void } }).audioSession;

function silentWavURL(): string {
  const n = 4000, buf = new ArrayBuffer(44 + n), v = new DataView(buf);
  const w = (o: number, s: string) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n, true); w(8, 'WAVE'); w(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, 8000, true); v.setUint32(28, 8000, true); v.setUint16(32, 1, true); v.setUint16(34, 8, true);
  w(36, 'data'); v.setUint32(40, n, true);
  for (let i = 0; i < n; i++) v.setUint8(44 + i, 128);
  return URL.createObjectURL(new Blob([buf], { type: 'audio/wav' }));
}
const decode = (ctx: BaseAudioContext, ab: ArrayBuffer) =>
  new Promise<AudioBuffer>((res, rej) => { const p = ctx.decodeAudioData(ab, res, rej); if (p && p.then) p.then(res, rej); });

/**
 * ChordLab's engine, ported with its self-healing behaviour intact. iOS can suspend, interrupt or silently
 * freeze an AudioContext (lock screen, app switch, Control Center, calls, Siri, route changes), and resume()
 * often cannot revive it. So the context is disposable: health is checked on every tap and a fresh one is
 * built when needed. Decoded recordings live outside the context, so a rebuild loses nothing.
 */
export class AudioEngine implements VoiceHost {
  ctx!: AudioContext;                       // valid after init(); callers go through `live`
  dry!: GainNode; epIn!: GainNode; wet!: GainNode; master!: GainNode;
  music!: GainNode; droneBus!: GainNode; droneDuck!: GainNode; clickBus!: GainNode;
  voices: Voice[] = [];
  active: ActiveVoice[] = [];
  banks: Partial<Record<ToneId, Bank>> = {};
  tag: HTMLAudioElement | null = null;
  dec: OfflineAudioContext | null = null;
  suspect = false; sick = false; rebuilds = 0;
  lastPlay: { ct: number; t: number } | null = null;
  vol = 0.8;
  private vT = 0;
  private hasCtx = false;
  onProgress: (id: ToneId) => void = () => {};
  /** Visual layer: told about every scheduled note and the audio-clock time it starts. */
  onNote: (midi: number, when: number) => void = () => {};
  /** Called whenever a note is scheduled, so a sleeping animation can wake. */
  wakers = new Set<() => void>();
  onSick: () => void = () => {};
  onHeal: () => void = () => {};
  /** Drone, scheduler and metronome register here: a rebuilt context orphans their nodes. */
  teardownHooks: (() => void)[] = [];

  get live(): boolean { return this.hasCtx; }
  get now(): number { return this.hasCtx ? this.ctx.currentTime : 0; }

  init(): boolean {
    if (this.hasCtx) return true;
    const Ctor = AC();
    if (!Ctor) return false;
    this.session();
    let c: AudioContext;
    try { c = new Ctor({ latencyHint: 'interactive' }); } catch { c = new Ctor(); }
    this.ctx = c; this.hasCtx = true; this.lastPlay = null;
    c.onstatechange = () => {
      if (c !== this.ctx) return;
      if (c.state === 'running') return;
      // the system stopped our audio while the app is on screen → rebuild on the next tap
      this.suspect = true;
      if (!document.hidden) this.markSick();
    };
    const comp = c.createDynamicsCompressor();
    comp.threshold.value = -16; comp.knee.value = 12; comp.ratio.value = 3.5; comp.attack.value = 0.005; comp.release.value = 0.25;
    const master = this.master = c.createGain(); master.gain.value = volGain(this.vol);
    const makeup = c.createGain(); makeup.gain.value = Math.pow(10, MAKEUP_DB / 20);
    // brick-wall limiter after the volume, so full volume is loud but never clips
    const lim = c.createDynamicsCompressor();
    lim.threshold.value = -3; lim.knee.value = 0; lim.ratio.value = 20; lim.attack.value = 0.001; lim.release.value = 0.12;
    // destination ← limiter ← master (volume) ← makeup ← compressor ← { music (dry + wet), drone, click }
    const music = this.music = c.createGain();
    const dry = this.dry = c.createGain();
    const hp = c.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 45; hp.Q.value = 0.5;
    dry.connect(hp); hp.connect(music);
    // the original e-piano voice keeps its own tone shaping
    const ep = this.epIn = c.createGain();
    const body = c.createBiquadFilter(); body.type = 'peaking'; body.frequency.value = 220; body.Q.value = 0.8; body.gain.value = -2.5;
    const shelf = c.createBiquadFilter(); shelf.type = 'highshelf'; shelf.frequency.value = 5000; shelf.gain.value = -5;
    ep.connect(body); body.connect(shelf); shelf.connect(dry);
    const conv = c.createConvolver(); conv.buffer = this.impulse(2.0, 3);
    const wet = this.wet = c.createGain(); wet.gain.value = 0.15;
    hp.connect(conv); conv.connect(wet); wet.connect(music);
    music.connect(comp);
    const droneBus = this.droneBus = c.createGain(); droneBus.gain.value = Math.pow(10, -12 / 20);
    const duck = this.droneDuck = c.createGain();
    droneBus.connect(duck); duck.connect(comp);
    const click = this.clickBus = c.createGain(); click.gain.value = 0.7;
    click.connect(comp);
    comp.connect(makeup); makeup.connect(master); master.connect(lim); lim.connect(c.destination);
    return true;
  }
  impulse(sec: number, decay: number): AudioBuffer {
    const c = this.ctx, sr = c.sampleRate, len = Math.floor(sr * sec), b = c.createBuffer(2, len, sr);
    for (let ch = 0; ch < 2; ch++) {
      const d = b.getChannelData(ch); let y = 0;
      for (let i = 0; i < len; i++) {
        const t = i / len, x = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * Math.min(1, i / (sr * 0.012));
        y += (0.28 + 0.5 * (1 - t)) * (x - y); d[i] = y;
      }
    }
    return b;
  }
  /** Mode-aware: 'playback' normally, 'play-and-record' while Sing has the mic. */
  session() { iosSession.apply(); }
  healthy(): boolean {
    if (!this.hasCtx) return false;
    const c = this.ctx;
    if (c.state === 'closed' || (c.state as string) === 'interrupted') return false;
    if (c.state === 'running' && this.lastPlay) { // a running context whose clock has stopped is dead
      const wall = (performance.now() - this.lastPlay.t) / 1000;
      if (wall > 0.6 && c.currentTime - this.lastPlay.ct < wall * 0.2) return false;
    }
    return true;
  }
  teardown() {
    const had = this.hasCtx;
    const c = this.hasCtx ? this.ctx : null;
    this.hasCtx = false; this.voices = []; this.active = []; this.lastPlay = null; clearTimeout(this.vT);
    if (had) this.teardownHooks.forEach((f) => { try { f(); } catch { /* a hook must not block teardown */ } });
    if (c) { c.onstatechange = null; try { const p = c.close(); if (p && p.catch) p.catch(() => {}); } catch { /* already closed */ } }
  }
  markSick() { if (!this.sick) { this.sick = true; this.onSick(); } }
  /** gesture = true when called from a real tap/key press: only then can iOS start a new context. */
  unlock(gesture = true) {
    if (this.hasCtx && (gesture ? (this.suspect || !this.healthy()) : this.ctx.state === 'closed')) { this.teardown(); this.rebuilds++; }
    if (gesture) this.suspect = false;
    this.session();
    if (!this.init()) return;
    const c = this.ctx;
    if (c.state !== 'running') { try { const p = c.resume(); if (p && p.catch) p.catch(() => {}); } catch { /* ignore */ } }
    try { const b = c.createBuffer(1, 1, 22050), s = c.createBufferSource(); s.buffer = b; s.connect(c.destination); s.start(0); } catch { /* ignore */ }
    if (isIOS && !audioSession()) {
      try {
        if (!this.tag) { this.tag = new Audio(silentWavURL()); this.tag.loop = true; this.tag.setAttribute('playsinline', ''); }
        const p = this.tag.play(); if (p && p.catch) p.catch(() => {});
      } catch { /* ignore */ }
    }
    if (gesture && this.sick) { this.sick = false; this.onHeal(); }
  }
  /** After each chord: did the audio clock actually move? If not, iOS has cut us off. */
  verify(c: AudioContext) {
    clearTimeout(this.vT);
    const ct0 = c.currentTime, t0 = performance.now();
    this.vT = window.setTimeout(() => {
      if (!this.hasCtx || c !== this.ctx || document.hidden) return;
      const wall = (performance.now() - t0) / 1000;
      if (c.state !== 'running' || c.currentTime - ct0 < wall * 0.2) { this.suspect = true; this.markSick(); }
    }, 450);
  }
  sleep() { this.teardown(); this.suspect = false; } // app backgrounded: release audio, start fresh on return
  /** Decoding uses its own offline context so it never depends on (or dies with) the playback context. */
  decoder(): BaseAudioContext {
    if (!this.dec) {
      const O = window.OfflineAudioContext || (window as unknown as { webkitOfflineAudioContext?: typeof OfflineAudioContext }).webkitOfflineAudioContext;
      if (O) { try { this.dec = new O(2, 1, 44100); } catch { /* fall back */ } }
    }
    if (this.dec) return this.dec;
    this.init(); return this.ctx;
  }
  /** The one volume control for all sound. The slider is in loudness steps: 0 mutes, 1 is full, 0.5 is 15 dB down. */
  setVol(v: number) { this.vol = clamp(v, 0, 1); if (this.hasCtx) this.master.gain.setTargetAtTime(volGain(this.vol), this.ctx.currentTime, 0.03); }
  setDroneLevelDb(db: number) { if (this.hasCtx) this.droneBus.gain.setTargetAtTime(Math.pow(10, db / 20), this.ctx.currentTime, 0.05); }

  bank(id: ToneId) { return this.banks[id]; }
  ready(id: ToneId): boolean { return TONES[id].kind !== 'sample' || this.banks[id]?.state === 'ready'; }
  load(id: ToneId): Promise<void> {
    const T = TONES[id];
    if (T.kind !== 'sample') return Promise.resolve();
    if (!AC()) return Promise.reject(new Error('no audio'));
    let b = this.banks[id];
    if (b && (b.state === 'ready' || b.state === 'loading')) return b.promise!;
    const notes = T.notes!;
    const bank: Bank = b = this.banks[id] = { state: 'loading', got: 0, total: notes.length, buf: {} };
    this.onProgress(id);
    bank.promise = Promise.all(notes.map((m) =>
      fetch(T.dir! + m + '.mp3').then((r) => { if (!r.ok) throw new Error('HTTP ' + r.status); return r.arrayBuffer(); })
        .then((ab) => decode(this.decoder(), ab))
        .then((buf) => { bank.buf[m] = this.prep(buf); bank.got++; this.onProgress(id); }),
    )).then(() => { bank.state = 'ready'; this.onProgress(id); }, (e) => { bank.state = 'error'; this.onProgress(id); throw e; });
    return bank.promise;
  }
  /** Trim encoder delay / pre-roll (4% of peak, minus 4ms) and normalise to 0.85 peak. */
  prep(buf: AudioBuffer): Sample {
    let peak = 0, onset = 0; const sr = buf.sampleRate;
    for (let ch = 0; ch < buf.numberOfChannels; ch++) { const d = buf.getChannelData(ch); for (let i = 0; i < d.length; i += 2) { const a = Math.abs(d[i]); if (a > peak) peak = a; } }
    const d0 = buf.getChannelData(0), th = peak * 0.04;
    for (let i = 0; i < d0.length; i++) if (Math.abs(d0[i]) > th) { onset = i; break; }
    return { buf, start: Math.max(0, onset / sr - 0.004), norm: 0.85 / (peak || 1) };
  }

  stopAll(scope: 'music' | 'drone' | 'all' = 'music', fade = 0.06) {
    if (!this.hasCtx) return;
    const now = this.ctx.currentTime;
    const keep: Voice[] = [];
    this.voices.forEach((v) => {
      if (scope !== 'all' && v.bus !== scope) { keep.push(v); return; }
      try {
        const g = v.amp.gain;
        if (g.cancelAndHoldAtTime) g.cancelAndHoldAtTime(now); else { g.cancelScheduledValues(now); g.setValueAtTime(g.value, now); }
        g.setTargetAtTime(0, now, fade / 3);
        v.src.forEach((o) => { try { o.stop(now + fade + 0.08); } catch { /* already stopped */ } });
      } catch { /* node gone */ }
    });
    this.voices = keep;
    if (scope !== 'drone') this.active = [];
  }
  track(amp: GainNode, src: AudioScheduledSourceNode[], bus: Bus = 'music') {
    const v: Voice = { amp, src, bus };
    src[0].onended = () => { const i = this.voices.indexOf(v); if (i >= 0) this.voices.splice(i, 1); };
    this.voices.push(v);
  }
  out(amp: AudioNode, midi: number): AudioNode {
    if (this.ctx.createStereoPanner) { const p = this.ctx.createStereoPanner(); p.pan.value = clamp((midi - 62) / 34, -0.38, 0.38); amp.connect(p); return p; }
    return amp;
  }

  sampleVoice(T: Tone, bank: Bank, midi: number, t: number, vel: number, dur: number, gain: number) {
    const c = this.ctx;
    const notes = T.notes!;
    let s = notes[0]; for (const n of notes) if (Math.abs(n - midi) < Math.abs(s - midi)) s = n;
    const smp = bank.buf[s];
    const src = c.createBufferSource(); src.buffer = smp.buf; src.playbackRate.value = Math.pow(2, (midi - s) / 12);
    const amp = c.createGain(); const peak = gain * vel * smp.norm;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 0.4; lp.frequency.value = 4500 + 11000 * vel * vel; // velocity brightness
    src.connect(lp); lp.connect(amp); this.out(amp, midi).connect(this.dry);
    amp.gain.setValueAtTime(peak, t);
    amp.gain.setTargetAtTime(0, t + dur, T.rel ?? 0.3);
    src.start(t, smp.start); src.stop(t + dur + (T.rel ?? 0.3) * 6);
    this.track(amp, [src], 'music');
  }

  /** Duck the drone bus −4 dB under music: 50ms attack, 400ms release. */
  duck(t: number) {
    if (!this.hasCtx) return;
    const g = this.droneDuck.gain;
    g.cancelScheduledValues(t);
    g.setTargetAtTime(Math.pow(10, -4 / 20), t, 0.017);
    g.setTargetAtTime(1, t + 0.05, 0.13);
  }

  /** Schedule notes at absolute time t without stopping anything. Returns {onset,total}. */
  scheduleNotes(notes: NoteSpec[], t0: number, o: PlayOpts): { onset: number; total: number; tone: ToneId } {
    const c = this.ctx;
    let id = o.tone; if (!this.ready(id)) id = 'keys';
    const T = TONES[id], bank = this.banks[id];
    const sorted = [...notes].sort((a, b) => a.midi - b.midi);
    const n = sorted.length;
    const gain = (0.44 / Math.sqrt(n)) * (T.gain ?? 1);   // equal loudness whatever the chord size or instrument
    const dir = o.dir ?? 'down';
    const velScale = o.vel ?? 1;
    this.wet.gain.setTargetAtTime(T.wet, Math.max(c.currentTime, t0 - 0.01), 0.02);
    this.duck(t0);
    const voice = (m: NoteSpec, t: number, vel: number, dur: number) => {
      const v = clamp(vel * velScale, 0.05, 1);
      if (T.kind === 'sample') this.sampleVoice(T, bank!, m.midi, t, v, dur, gain);
      else if (T.kind === 'pad') padVoice(this, m.midi, t, v, dur, gain);
      else epVoice(this, m.midi, t, v, dur, gain);
      this.onNote(m.midi, t);
      this.wakers.forEach((f) => f());
      this.active.push({ midi: m.midi, string: m.string, start: t, releaseAt: t + dur, peak: v, decayTau: T.decayTau, releaseTau: T.rel ?? 0.35 });
    };
    let onset: number, total: number;
    if (dir === 'arp') {
      const step = n > 4 ? T.arp * 0.85 : T.arp;
      onset = (n - 1) * step; total = o.dur ?? onset + T.len * 0.75;
      sorted.forEach((m, i) => voice(m, t0 + i * step, rnd(0.74, 0.84), total - i * step));
    } else {
      const order = dir === 'up' ? [...sorted].reverse() : sorted;
      const spread = dir === 'block' ? 0 : T.strum;
      onset = (n - 1) * spread; total = o.dur ?? T.len;
      order.forEach((m, i) => {
        const base = m === sorted[n - 1] ? 0.84 : m === sorted[0] ? 0.8 : 0.74;
        voice(m, t0 + i * spread + (spread ? rnd(0, spread * 0.3) : 0), base + rnd(-0.04, 0.04), total);
      });
    }
    if (T.kind === 'pad') onset += 0.15;
    this.lastPlay = { ct: c.currentTime, t: performance.now() };
    this.verify(c);
    return { onset: onset + 0.05, total, tone: id };
  }

  /** Plays a chord for Qualities: stops the previous one first. Even a block chord is rolled slightly, as hands do. */
  play(midis: number[], mode: 'arp' | 'strum' | 'block', toneId: ToneId) {
    this.unlock(false);
    if (!this.hasCtx) return { onset: 0, total: 0 };
    this.stopAll('music', 0.05);
    const dir: StrumDir = mode === 'arp' ? 'arp' : 'down';
    return this.scheduleNotes(midis.map((midi) => ({ midi })), this.ctx.currentTime + 0.045, { tone: toneId, dir });
  }
  /** Plays a real guitar voicing, tagging each note with its string for the neck animation. */
  playVoicing(v: Voicing, o: Partial<PlayOpts> = {}) {
    this.unlock(false);
    if (!this.hasCtx) return { onset: 0, total: 0 };
    this.stopAll('music', 0.05);
    const notes = toMidi(v).map((n) => ({ midi: n.midi, string: n.string }));
    return this.scheduleNotes(notes, this.ctx.currentTime + 0.045, { tone: o.tone ?? 'guitar', dir: o.dir ?? 'down', vel: o.vel, dur: o.dur });
  }
  /** Stop the previous music and play these exact notes (tapped frets, drill answers). */
  playSpecs(notes: NoteSpec[], o: Partial<PlayOpts> = {}) {
    this.unlock(false);
    if (!this.hasCtx) return { onset: 0, total: 0 };
    this.stopAll('music', 0.05);
    return this.scheduleNotes(notes, this.ctx.currentTime + 0.045, { tone: o.tone ?? 'guitar', dir: o.dir ?? 'down', vel: o.vel, dur: o.dur });
  }
  /** One note that rings alongside whatever else is sounding (fret taps). */
  playNote(midi: number, string: number | undefined, tone: ToneId, vel = 0.9) {
    this.unlock(false);
    if (!this.hasCtx) return;
    return this.scheduleNotes([{ midi, string }], this.ctx.currentTime + 0.01, { tone, dir: 'block', vel, dur: 2.2 });
  }
  /** Metronome blip: 30ms sine, 1.5 kHz on beat 1, 1 kHz otherwise, on the click bus. */
  click(t: number, accent: boolean) {
    if (!this.hasCtx) return;
    const c = this.ctx;
    const o = c.createOscillator(); o.type = 'sine'; o.frequency.value = accent ? 1500 : 1000;
    const g = c.createGain();
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.6, t + 0.002); g.gain.exponentialRampToValueAtTime(0.001, t + 0.03);
    o.connect(g); g.connect(this.clickBus); o.start(t); o.stop(t + 0.04);
  }
  /** Active voices with their current amplitude, for the neck animation. Prunes finished voices. */
  activeNow(): { v: ActiveVoice; amp: number }[] {
    if (!this.hasCtx) return [];
    const t = this.ctx.currentTime;
    this.active = this.active.filter((v) => t < v.releaseAt || envelopeAt(v, t) > 0.003);
    return this.active.map((v) => ({ v, amp: envelopeAt(v, t) }));
  }
}

export const audio = new AudioEngine();
export type { Bank };
