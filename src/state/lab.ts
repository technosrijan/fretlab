import { computed, signal } from '@preact/signals';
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
