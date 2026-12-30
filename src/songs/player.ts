import { signal } from '@preact/signals';
import { type NoteSpec, audio } from '../audio/engine';
import { LookaheadTimer } from '../audio/lookahead';
import { type Chans, mono, renderLoop, rms } from './stretch';

export type Hear = 'song' | 'both' | 'guess';
/** Something FretLab plays along with the loop, at a time in the song (seconds from the start of the loop, at full speed). */
export interface Cue { t: number; dur: number; specs?: NoteSpec[]; click?: 'one' | 'beat' }
export const songPlaying = signal(false);

const AHEAD = 0.18, SONG_RMS = 0.14;
/** One song at a time: the recording, or a silent clock when there is none, with the guess played along on the same clock. */
class SongPlayer {
  ch: Chans | null = null; sr = 44100; dur = 0; private gain = 1;
  private guide: Float32Array | null = null;
  private whole: AudioBuffer | null = null;
  private src: AudioBufferSourceNode | null = null; private out: GainNode | null = null;
  private loop: { from: number; to: number; rate: number } | null = null;
  private t0 = 0; private pos0 = 0; private upTo = 0; private through = false;
  private timer = new LookaheadTimer(() => this.tick());
  private made: { key: string; buf: AudioBuffer } | null = null;
  hear: Hear = 'song'; cues: Cue[] = [];

  constructor() { audio.teardownHooks.push(() => this.drop()); }
  get running() { return songPlaying.peek(); }
  get mono() { return (this.guide ??= this.ch ? mono(this.ch) : null); }

  async open(data: ArrayBuffer) {
    this.close();
    const buf = await new Promise<AudioBuffer>((res, rej) => { const p = audio.decoder().decodeAudioData(data.slice(0), res, rej); if (p && p.then) p.then(res, rej); });
    this.use(buf);
  }
  use(buf: AudioBuffer) {
    this.whole = buf; this.sr = buf.sampleRate; this.dur = buf.duration;
    this.ch = Array.from({ length: Math.min(2, buf.numberOfChannels) }, (_, i) => buf.getChannelData(i));
    this.gain = Math.min(4, SONG_RMS / (rms(this.ch[0]) || 1));
  }
  /** Let go of the recording: a four-minute song takes about 90 MB while it is open. */
  close() { this.stop(); this.ch = this.guide = this.whole = this.made = null; this.dur = 0; this.cues = []; this.hear = 'song'; }

  private level() { return this.hear === 'guess' ? 0 : this.gain * (this.hear === 'both' ? 0.7 : 1); }
  private begin(buf: AudioBuffer | null, offset: number, loop: boolean) {
    audio.unlock(true); if (!audio.live) return false;
    const c = audio.ctx, at = c.currentTime + 0.06;
    if (buf) {
      // past the glue compressor and its lift, which are set for FretLab's own instruments, but still under the volume control and the limiter
      const g = this.out = c.createGain(); g.gain.value = this.level(); g.connect(audio.master);
      const s = this.src = c.createBufferSource(); s.buffer = buf; s.loop = loop; s.connect(g); s.start(at, offset);
      if (!loop) s.onended = () => { if (this.src === s) this.stop(); };
    }
    this.t0 = at; audio.lastPlay = { ct: c.currentTime, t: performance.now() }; audio.verify(c);
    songPlaying.value = true;
    return true;
  }
  /** Straight through from a moment in the song. */
  playFrom(pos: number) {
    this.stop(); if (!this.whole) return;
    this.pos0 = Math.max(0, Math.min(this.dur - 0.5, pos)); this.through = true;
    this.begin(this.whole, this.pos0, false);
  }
  /** Round and round between two moments. `keep` carries on from where the loop was. */
  playLoop(from: number, to: number, o: { rate: number; lift: boolean; keep?: boolean }) {
    const frac = o.keep && this.running && this.loop ? this.fraction() : 0;
    this.stop();
    let buf: AudioBuffer | null = null;
    if (this.ch) {
      const key = [from, to, o.rate, o.lift].join();
      if (this.made?.key !== key) {
        const y = renderLoop(this.ch, this.sr, from, to, o), b = audio.decoder().createBuffer(y.length, y[0].length, this.sr);
        y.forEach((d, i) => b.getChannelData(i).set(d)); this.made = { key, buf: b };
      }
      buf = this.made.buf;
    }
    this.loop = { from, to, rate: o.rate }; this.through = false;
    const len = (to - from) / o.rate;
    if (!this.begin(buf, frac * len, true)) return;
    this.t0 -= frac * len; this.upTo = audio.now; this.timer.start(); this.tick();
  }
  /** Song, both, or the guess alone. The song keeps running silently underneath, so switching never loses the place. */
  setHear(h: Hear) {
    const was = this.hear; this.hear = h;
    if (!this.running || !audio.live) return;
    this.out?.gain.setTargetAtTime(this.level(), audio.now, 0.02);
    if (h === 'song' && was !== 'song') audio.stopAll('music', 0.08); else if (was === 'song') this.upTo = audio.now;
  }
  stop() {
    this.timer.stop();
    if (this.src) { const s = this.src, g = this.out; this.src = this.out = null; try { if (audio.live && g) { g.gain.setTargetAtTime(0, audio.now, 0.012); s.stop(audio.now + 0.07); } } catch { /* already over */ } }
    if (songPlaying.peek()) { songPlaying.value = false; if (audio.live && !this.through) audio.stopAll('music', 0.06); }
    this.through = false;
  }
  private drop() { this.timer.stop(); this.src = this.out = null; songPlaying.value = false; }

  /** Schedule whatever falls due next. Cues are read fresh each time, so a changed guess is heard on the very next beat. */
  private tick() {
    if (!audio.live || !this.loop) { this.stop(); return; }
    const { from, to, rate } = this.loop, len = (to - from) / rate, end = audio.now + AHEAD, start = Math.max(this.upTo, audio.now);
    for (let p = Math.floor((start - this.t0) / len); this.t0 + p * len < end; p++) for (const c of this.cues) {
      const at = this.t0 + p * len + c.t / rate; if (at < start - 1e-4 || at >= end - 1e-4) continue;
      if (c.click) audio.click(at, c.click === 'one');
      else if (c.specs?.length && this.hear !== 'song') audio.scheduleNotes(c.specs, at, { tone: 'guitar', dir: c.specs.length > 1 ? 'down' : 'block', dur: (c.dur / rate) * 0.96 });
    }
    this.upTo = Math.max(this.upTo, end);
  }
  private fraction() { const l = this.loop!, len = (l.to - l.from) / l.rate; return Math.max(0, ((((audio.now - this.t0) % len) + len) % len) / len); }
  /** The moment of the song being heard now, or at the moment a finger came down. */
  at(stamp?: number): number {
    if (!this.running || !audio.live) return this.pos0;
    const c = audio.ctx, late = (c.outputLatency || c.baseLatency || 0) + (stamp ? Math.max(0, Math.min(0.2, (performance.now() - stamp) / 1000)) : 0);
    if (this.through) return Math.max(0, this.pos0 + c.currentTime - late - this.t0);
    const l = this.loop!; return l.from + this.fraction() * (l.to - l.from);
  }
}
export const player = new SongPlayer();
