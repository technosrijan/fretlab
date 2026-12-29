import { effect, signal } from '@preact/signals';
import { audio } from './engine';
import { TONES, type ToneId } from './instruments';

/** Bumped whenever a recording arrives, so any screen that reads `bankStatus` redraws. */
const bankTick = signal(0);
audio.onProgress = () => { bankTick.value = bankTick.peek() + 1; };

export interface BankStatus { state: 'ready' | 'loading' | 'error' | 'idle'; pct: number }
export function bankStatus(id: ToneId): BankStatus {
  void bankTick.value;
  if (TONES[id].kind !== 'sample') return { state: 'ready', pct: 100 };
  const b = audio.bank(id);
  if (!b) return { state: 'idle', pct: 0 };
  return { state: b.state, pct: b.state === 'ready' ? 100 : Math.round((100 * b.got) / b.total) };
}

const RETRY_MS = [2000, 8000, 30000];
/** Load a tone and keep trying: a phone that opens the app in a dead spot should still get its guitar. */
export async function keepLoaded(id: ToneId): Promise<boolean> {
  for (let i = 0; ; i++) {
    try { await audio.load(id); return true; } catch { /* offline or a dropped request */ }
    if (i >= RETRY_MS.length) return false;
    await new Promise((r) => setTimeout(r, RETRY_MS[i]));
  }
}

/** Resolves true once the tone can play, or false after `ms` so a question never hangs on the network. */
export function whenReady(id: ToneId, ms = 8000): Promise<boolean> {
  if (audio.ready(id)) return Promise.resolve(true);
  return new Promise((res) => {
    const t = setTimeout(() => res(audio.ready(id)), ms);
    audio.load(id).then(() => { clearTimeout(t); res(true); }, () => { clearTimeout(t); res(false); });
  });
}

/** Called once at launch: the guitar first (every ear exercise uses it), then whatever else is chosen. */
export function preloadTones(chosen: () => ToneId[]) {
  const all = () => { void keepLoaded('guitar').then(() => { chosen().forEach((id) => void keepLoaded(id)); }); };
  all();
  effect(() => { chosen().forEach((id) => { if (audio.ready('guitar')) void keepLoaded(id); }); });
  window.addEventListener('online', all);
}
