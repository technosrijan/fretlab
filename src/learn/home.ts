import { signal } from '@preact/signals';
import { type Key, key as mkKey } from '../theory/keys';
import { display, pc } from '../theory/pitch';
import { dayIndex, dayKey } from './progress';

/** Every day has a home note. It moves one fifth a day, so tomorrow is always a close relative of today,
 *  and each note comes round every twelve days. It is worked out from the date: nothing is stored. */
export const WALK = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const START = 6;                                              // makes 29 Dec 2026 a day in D
export const homeOf = (date: string): Key => mkKey(WALK[(((dayIndex(date) + START) % 12) + 12) % 12], 'major');
export const homeName = (k: Key) => display(k.tonic);

/** Today's date, kept in a signal so the app turns to the new day's note when it is opened after midnight. */
export const day = signal(dayKey());
export const turnDay = () => { const d = dayKey(); if (d !== day.value) day.value = d; };
export const home = (): Key => homeOf(day.value);

/** The day's home note as one of an exercise's own keys, so a minor level starts in the minor key on the same note. */
export const dayKeyIn = (names: string[]): string => names.find((n) => pc(mkKey(n, 'major').tonic) === pc(home().tonic)) ?? names[0];
export const weekday = (date: string) => { const [y, m, d] = date.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en', { weekday: 'long' }); };
