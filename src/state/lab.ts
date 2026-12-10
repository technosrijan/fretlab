import { computed, effect, signal } from '@preact/signals';
import { readKv, writeKv } from '../store/persist';
import type { Chord } from '../theory/chords';
import { type Key, key } from '../theory/keys';
import type { Family } from '../guitar/fretboard';
import type { Pattern } from '../audio/scheduler';

export interface Slot { chord: Chord; beats: number; family?: Family }

/** Lab's working progression, shared with Neck ("Show on neck", "Add to Lab") and Ear ("Train this"). */
export const labKey = signal<Key>(key('C', 'major'));
export const labSlots = signal<Slot[]>([]);
export const labChords = computed(() => labSlots.value.map((s) => s.chord));
export const labBpm = signal(80);
export const labPattern = signal<Pattern>('block');
export const labFamily = signal<Family>('shell');

/** A single chord handed to Neck from elsewhere ("Show on neck" in Qualities). */
export const neckAdhoc = signal<Chord | null>(null);

/** Keep Lab's working state across launches: iOS often ends a Home Screen app in the background.
 *  Called once the store has loaded; every later change is written back. */
export function restoreLab() {
  const saved = readKv<Partial<{ key: Key; slots: Slot[]; bpm: number; pattern: Pattern; family: Family }>>('labWork', {});
  try {
    if (saved.key?.tonic && saved.key.mode) labKey.value = saved.key;
    if (Array.isArray(saved.slots) && saved.slots.every((s) => s?.chord?.root && s.chord.quality && s.beats > 0)) labSlots.value = saved.slots;
    if (typeof saved.bpm === 'number' && saved.bpm >= 40 && saved.bpm <= 200) labBpm.value = saved.bpm;
    if (saved.pattern) labPattern.value = saved.pattern;
    if (saved.family) labFamily.value = saved.family;
  } catch { /* a damaged record just means a fresh Lab */ }
  let first = true;
  effect(() => {
    const v = { key: labKey.value, slots: labSlots.value, bpm: labBpm.value, pattern: labPattern.value, family: labFamily.value };
    if (first) { first = false; return; }
    writeKv('labWork', v);
  });
}
