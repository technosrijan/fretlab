import { effect } from '@preact/signals';
import { persisted } from '../store/persist';
import type { ToneId } from '../audio/instruments';

export interface Settings {
  theme: 'system' | 'ebony' | 'maple';
  delta: boolean;               // render maj7 as Δ⁷
  leftHanded: boolean;
  tone: ToneId;                 // default instrument everywhere except Qualities
  qualitiesTone: ToneId;
  vol: number;
  droneTone: 'tanpura' | 'pad';
  droneDb: number;
  haptics: boolean;
  earDrone: boolean;            // drone beneath the key-establishing cadence in Ear modules
  sessionMinutes: 10 | 15 | 25 | 40;
  autoAdvance: boolean;
  newKeyEveryQuestion: boolean;
}
export const DEFAULT_SETTINGS: Settings = {
  theme: 'system', delta: false, leftHanded: false, tone: 'guitar', qualitiesTone: 'piano', vol: 0.8,
  droneTone: 'tanpura', droneDb: -12, haptics: true, earDrone: false, sessionMinutes: 25, autoAdvance: true, newKeyEveryQuestion: false,
};
let _settings: ReturnType<typeof persisted<Settings>> | null = null;
/** Created lazily so initStore() has loaded kv first. */
export const settings = () => (_settings ??= persisted<Settings>('settings', DEFAULT_SETTINGS));
export function applyTheme() {
  effect(() => {
    const t = settings().value.theme;
    if (t === 'system') document.documentElement.removeAttribute('data-theme');
    else document.documentElement.setAttribute('data-theme', t);
  });
}
