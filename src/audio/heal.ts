import { audio } from './engine';
import { audioSick } from './state';
import { drone } from './drone';
import { transport } from './transport';
import { player } from '../songs/player';

/** The open exercise puts its replay here: after iOS cuts the sound, the tap that heals it also plays the question again. */
export const healReplay: { current: ((e: Event) => void) | null } = { current: null };
/** True when the tap landed on a control that does something itself, so replaying would talk over it. */
export const onControl = (e: Event) => !!(e.target as Element | null)?.closest?.('button, a, input, select, label, [role="button"]');

/**
 * ChordLab's self-healing listeners. Any tap anywhere repairs a context iOS has broken.
 * `onHealTap(wasSick, target)` lets the host replay the current chord on the first healing tap.
 */
export function bootAudio(opts: { onSick?: () => void; onHeal?: () => void; onHealTap?: (wasSick: boolean, e: Event) => void } = {}) {
  audio.onSick = () => { audioSick.value = true; transport.stop(); player.stop(); opts.onSick?.(); };
  audio.onHeal = () => { audioSick.value = false; opts.onHeal?.(); };
  const healTap = (e: Event) => { const was = audio.sick; audio.unlock(true); opts.onHealTap?.(was, e); };
  document.addEventListener('touchend', healTap, { capture: true, passive: true });
  document.addEventListener('click', healTap, { capture: true });
  document.addEventListener('keydown', (e) => { if (!e.metaKey && !e.ctrlKey && !e.altKey) audio.unlock(true); }, { capture: true });
  // Hidden: stop transport and drone (iOS throttles timers and the engine sleeps). Do not auto-resume.
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) { transport.stop(); player.stop(); drone.stop(); audio.sleep(); } else audio.suspect = true;
  });
  window.addEventListener('pagehide', () => { transport.stop(); player.stop(); drone.stop(); audio.sleep(); });
  window.addEventListener('pageshow', (e) => { if ((e as PageTransitionEvent).persisted) audio.suspect = true; });
  window.addEventListener('blur', () => { audio.suspect = true; });   // Control Center / notification shade
  window.addEventListener('focus', () => { audio.suspect = true; });
  try {
    const s = (navigator as unknown as { audioSession?: { state?: string; addEventListener?: (t: string, f: () => void) => void } }).audioSession;
    s?.addEventListener?.('statechange', () => {
      if (s.state === 'interrupted') { audio.suspect = true; if (!document.hidden) audio.markSick(); }
    });
  } catch { /* unsupported */ }
  try { // lock-screen / Control Center play-pause: stop cleanly instead of letting iOS freeze the context
    if ('mediaSession' in navigator) (['play', 'pause', 'stop'] as MediaSessionAction[]).forEach((a) => {
      try { navigator.mediaSession.setActionHandler(a, () => { transport.stop(); player.stop(); audio.stopAll('all', 0.05); audio.suspect = true; }); } catch { /* ignore */ }
    });
  } catch { /* ignore */ }
  try { navigator.mediaDevices?.addEventListener?.('devicechange', () => { audio.suspect = true; }); } catch { /* ignore */ }
}
