import { signal } from '@preact/signals';
import { type Key, key } from '../../theory/keys';
import type { Family } from '../../guitar/fretboard';
import type { ShowMode } from '../../ui/neck/markers';
import { persisted } from '../../store/persist';

export const neckKey = signal<Key>(key('C', 'major'));
export const neckShow = signal<ShowMode>('degrees');
export const neckChord = signal<number | 'none' | 'lab' | 'adhoc'>('none');        // diatonic degree index or Lab progression
export const neckVoicing = signal<'all' | Family>('all');
export const neckVoicingIdx = signal(0);
export const neckChromatic = signal(false);
export const neckTapped = signal<{ string: number; fret: number }[]>([]);
export const labStep = signal(0);
export type Levels = Record<string, { current: number; unlocked: number }>;
let _levels: ReturnType<typeof persisted<Levels>> | null = null;
export const levels = () => (_levels ??= persisted<Levels>('levels', {}));
export const levelOf = (id: string) => levels().value[id] ?? { current: 1, unlocked: 1 };
export function setLevel(id: string, v: { current: number; unlocked: number }) { levels().value = { ...levels().value, [id]: v }; }

/** Set by the session runner to open a drill straight away. */
export const neckLaunch = signal<{ drill: import('./drills').DrillId; level: number } | null>(null);
/** True while a neck drill is on screen, so its time counts as practice. */
export const neckDrilling = signal(false);
