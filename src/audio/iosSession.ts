export type SessionMode = 'playback' | 'record';
let mode: SessionMode = 'playback';

type AudioSessionLike = { type: string; state?: string; addEventListener?: (t: string, f: () => void) => void };
const as = (): AudioSessionLike | undefined => (navigator as unknown as { audioSession?: AudioSessionLike }).audioSession;

export const iosSession = {
  get mode() { return mode; },
  /** 'playback' keeps the ringer switch from muting us; 'record' is play-and-record while Sing has the mic open. */
  setMode(m: SessionMode) { mode = m; this.apply(); },
  apply() {
    try {
      const s = as();
      const want = mode === 'record' ? 'play-and-record' : 'playback';
      if (s && s.type !== want) s.type = want;
    } catch { /* unsupported */ }
  },
};
