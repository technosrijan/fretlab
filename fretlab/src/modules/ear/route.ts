import { signal } from '@preact/signals';
export type EarModule = 'degrees' | 'bass' | 'progressions' | 'qualities';
export const earModule = signal<EarModule | null>(null);
