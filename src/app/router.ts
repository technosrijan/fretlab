import { signal } from '@preact/signals';
export type Tab = 'today' | 'lab' | 'neck' | 'ear';
export const TABS: { id: Tab; label: string }[] = [
  { id: 'today', label: 'Today' }, { id: 'lab', label: 'Lab' },
  { id: 'neck', label: 'Neck' }, { id: 'ear', label: 'Ear' },
];
export const tab = signal<Tab>('today');
/** Per-tab stack of pushed screens (one push level is enough for now). */
export const stacks = signal<Record<Tab, string[]>>({ today: [], lab: [], neck: [], ear: [] });
