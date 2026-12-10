import { signal } from '@preact/signals';
import type { Chord } from '../../theory/chords';
import type { Key } from '../../theory/keys';
import { tab } from '../../app/router';

/** "Train this" from Lab: Ear › Progressions picks this up as its next question. */
export const trainRequest = signal<{ key: Key; chords: Chord[] } | null>(null);
export function train(key: Key, chords: Chord[]) { trainRequest.value = { key, chords }; tab.value = 'ear'; }
