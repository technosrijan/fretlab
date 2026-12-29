import { computed, effect } from '@preact/signals';
import { pc } from '../theory/pitch';
import { labKey } from '../state/lab';
import { neckKey } from '../modules/neck/state';
import { tab } from '../app/router';

/** Pitch class → hue (degrees). Laid out on the circle of fifths so related keys get related colours:
 *  C is gold, G amber, D coral, A pink, E orchid, B violet, F♯ blue, then round through teal and green to F. */
export const noteHue = (p: number): number => (((85 - ((((p % 12) + 12) % 12) * 7 % 12) * 30) % 360) + 360) % 360;
/** CSS colour that follows the theme's shared lightness and chroma. */
export const noteColor = (p: number, alpha = 1): string =>
  `oklch(var(--nl) var(--nc) ${noteHue(p)}${alpha < 1 ? ` / ${alpha}` : ''})`;
/** Canvas can't resolve CSS variables, so read the shared lightness and chroma once per frame. */
export function canvasNoteColor(): (p: number, alpha?: number) => string {
  const cs = getComputedStyle(document.documentElement);
  const l = cs.getPropertyValue('--nl').trim() || '.8', c = cs.getPropertyValue('--nc').trim() || '.15';
  return (p, a = 1) => `oklch(${l} ${c} ${noteHue(p)} / ${a})`;
}
/** Text that sits on a note colour. */
export const ON_NOTE = 'oklch(.2 .04 285)';

/** A colour always means a note. Lab and Neck show a key, so their controls take the colour of its home note.
 *  Today and Ear have no key of their own: there the controls are plain ink (see data-tint in tokens.css). */
const tintPc = computed(() => (tab.value === 'neck' ? pc(neckKey.value.tonic) : tab.value === 'lab' ? pc(labKey.value.tonic) : null));
export function startKeyTint() {
  return effect(() => {
    const root = document.documentElement, p = tintPc.value;
    root.dataset.tint = p === null ? 'ink' : 'note';
    if (p !== null) root.style.setProperty('--h', String(noteHue(p)));
  });
}
