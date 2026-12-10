import { signal } from '@preact/signals';
import type { Chord } from '../theory/chords';
import { type Key, key } from '../theory/keys';

/** Lab's working progression, shared with Neck ("Show on neck", "Add to Lab") and Ear ("Train this"). */
export const labKey = signal<Key>(key('C', 'major'));
export const labSlots = signal<Chord[]>([]);
export const labBpm = signal(80);
