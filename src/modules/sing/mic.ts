import { audio } from '../../audio/engine';
import { iosSession } from '../../audio/iosSession';
import { FRAME } from './yin';

export type MicState = 'idle' | 'asking' | 'live' | 'denied' | 'error';
const IDLE_MS = 60_000;

/** Microphone → AnalyserNode on the engine's context. Never connected to any output. */
export class Mic {
  state: MicState = 'idle';
  private stream: MediaStream | null = null;
  private src: MediaStreamAudioSourceNode | null = null;
  private an: AnalyserNode | null = null;
  private ctx: AudioContext | null = null;
  private idleT = 0;
  windowOpen = false;
  onChange: (s: MicState) => void = () => {};
  private buf = new Float32Array(FRAME);

  private set(s: MicState) { this.state = s; this.onChange(s); }
  get sampleRate() { return this.ctx?.sampleRate ?? 48000; }

  /** Must be called from a tap (iOS only starts audio from a gesture). */
  async start(): Promise<MicState> {
    if (this.state === 'live') { this.touch(); return 'live'; }
    if (!navigator.mediaDevices?.getUserMedia) { this.set('error'); return 'error'; }
    this.set('asking');
    // iOS refuses the mic while the page's audio session is 'playback', so switch before asking and before audio starts
    iosSession.setMode('record');
    audio.unlock(true);
    if (!audio.live) { iosSession.setMode('playback'); this.set('error'); return 'error'; }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false, channelCount: 1 } });
      if ((this.state as MicState) !== 'asking') { stream.getTracks().forEach((t) => t.stop()); return this.state; }   // left the screen while iOS was asking
      this.stream = stream;
    } catch (e) {
      iosSession.setMode('playback');
      const name = (e as { name?: string }).name;
      this.set(name === 'NotAllowedError' || name === 'SecurityError' ? 'denied' : 'error');
      return this.state;
    }
    this.attach();
    this.set('live'); this.touch();
    return 'live';
  }
  private attach() {
    if (!this.stream || !audio.live) return;
    try { this.src?.disconnect(); } catch { /* gone */ }
    const ctx = audio.ctx;
    this.ctx = ctx;
    this.src = ctx.createMediaStreamSource(this.stream);
    this.an = ctx.createAnalyser(); this.an.fftSize = FRAME; this.an.smoothingTimeConstant = 0;
    this.src.connect(this.an);   // analyser only: the mic never reaches an output bus
  }
  /** Latest frame, or null if the mic is not live. Re-creates the source if the engine rebuilt its context. */
  read(): { frame: Float32Array; sr: number; t: number } | null {
    if (this.state !== 'live' || !audio.live) return null;
    if (audio.ctx !== this.ctx) this.attach();
    if (!this.an) return null;
    this.an.getFloatTimeDomainData(this.buf);
    return { frame: this.buf, sr: audio.ctx.sampleRate, t: audio.ctx.currentTime };
  }
  /** Called while a capture window is open; the mic closes itself after 60 s without one. */
  touch() { clearTimeout(this.idleT); this.idleT = window.setTimeout(() => { if (!this.windowOpen) this.stop(); else this.touch(); }, IDLE_MS); }
  stop() {
    clearTimeout(this.idleT);
    this.stream?.getTracks().forEach((t) => t.stop());
    this.stream = null;
    try { this.src?.disconnect(); } catch { /* gone */ }
    this.src = null; this.an = null; this.ctx = null; this.windowOpen = false;
    iosSession.setMode('playback');
    if (this.state === 'live' || this.state === 'asking') this.set('idle');
  }
}
export const mic = new Mic();
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) mic.stop(); });
