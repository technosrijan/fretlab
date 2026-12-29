import { signal } from '@preact/signals';
export type EarModule = 'degrees' | 'bass' | 'progressions' | 'qualities' | 'sing' | 'think';
export const earModule = signal<EarModule | null>(null);
