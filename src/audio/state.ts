import { signal } from '@preact/signals';
/** UI-facing audio state. The header pilot light reads droneRunning. */
export const droneRunning = signal(false);
export const transportRunning = signal(false);
export const audioSick = signal(false);
