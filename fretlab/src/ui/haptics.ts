import { settings } from '../state/settings';
/** ChordLab's iOS 18 haptic: toggling a native switch inside a tap gives a system tick. Fire once per gesture. */
let lbl: HTMLLabelElement | null = null;
const isIOS = /iP(hone|ad|od)/.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
export function initHaptics() {
  if (lbl) return;
  lbl = document.createElement('label');
  lbl.setAttribute('aria-hidden', 'true');
  lbl.style.cssText = 'position:fixed;left:-100px;top:-100px;opacity:0;pointer-events:none';
  const i = document.createElement('input'); i.type = 'checkbox'; i.setAttribute('switch', ''); i.tabIndex = -1;
  lbl.appendChild(i); document.body.appendChild(lbl);
}
/** Only on: answer submit, fret tap, chord tile tap, session step change, toggle. */
export function haptic() {
  if (!settings().value.haptics) return;
  try { if (navigator.vibrate) { navigator.vibrate(9); return; } if (isIOS && lbl) lbl.click(); } catch { /* unsupported */ }
}
