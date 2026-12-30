import { computed, effect, signal } from '@preact/signals';
import { home } from '../learn/home';
import { pc } from '../theory/pitch';
import { labKey } from '../state/lab';
import { neckKey } from '../modules/neck/state';
import { tab } from '../app/router';
import { songHome, songView } from '../songs/state';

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

/** What Ear is asking in: the key of the question, 'none' in an exercise without one, or null for the day's own key. */
export const earKey = signal<number | 'none' | null>(null);
/** A colour always means a note. Lab and Neck take the colour of their key's home note, and so does an ear round.
 *  A song's screens take the song's home note, and stay plain until it is found.
 *  Everything else on Today and Ear takes the day's home note. An exercise without a key keeps plain ink controls. */
const inSongs = () => tab.value === 'lab' && songView.value !== null;
const tintPc = computed(() => (inSongs() ? (songView.value === 'list' ? pc(home().tonic) : songHome()) : tab.value === 'neck' ? pc(neckKey.value.tonic) : tab.value === 'lab' ? pc(labKey.value.tonic)
  : tab.value === 'ear' && earKey.value === 'none' ? null : tab.value === 'ear' && typeof earKey.value === 'number' ? earKey.value : pc(home().tonic)));
export function startKeyTint() {
  return effect(() => {
    const root = document.documentElement, p = tintPc.value;
    root.dataset.tint = p === null ? 'ink' : inSongs() ? 'day' : tab.value === 'lab' || tab.value === 'neck' ? 'note' : 'day';
    root.style.setProperty('--hh', String(noteHue(inSongs() && p !== null ? p : pc(home().tonic))));
    if (p !== null) root.style.setProperty('--h', String(noteHue(p)));
  });
}
