import { SCHEMA_VERSION, STORES, type StoreName } from './schema';
import { type Store } from './db';
import { dayKey } from '../learn/progress';

export interface Backup { app: 'fretlab'; schema: number; exportedAt: string; data: Record<StoreName, [unknown, unknown][]> }

export async function exportAll(store: Store, now = new Date()): Promise<Backup> {
  const data = {} as Backup['data'];
  for (const s of STORES) data[s] = await store.getAllEntries(s);
  return { app: 'fretlab', schema: SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}
export const backupFilename = (d = new Date()) => `fretlab-backup-${dayKey(d)}.json`;

export function validateBackup(x: unknown): { ok: true; backup: Backup } | { ok: false; error: string } {
  const b = x as Partial<Backup> | null;
  if (!b || typeof b !== 'object') return { ok: false, error: 'This file is not a FretLab backup.' };
  if (b.app !== 'fretlab') return { ok: false, error: 'This file is not a FretLab backup.' };
  if (b.schema !== SCHEMA_VERSION) return { ok: false, error: `Backup schema ${String(b.schema)} does not match this app (${SCHEMA_VERSION}).` };
  if (!b.data || typeof b.data !== 'object') return { ok: false, error: 'The backup has no data.' };
  for (const s of STORES) if (!Array.isArray(b.data[s])) return { ok: false, error: `The backup is missing "${s}".` };
  // look inside before anything is replaced: a damaged file must not cost someone their history
  for (const s of STORES) {
    const field = KEY_FIELD[s];
    const good = (e: unknown) => Array.isArray(e) && e.length === 2 && (field
      ? !!e[1] && typeof e[1] === 'object' && typeof (e[1] as Record<string, unknown>)[field] === 'string'
      : typeof e[0] === 'string' || typeof e[0] === 'number');
    if (!b.data[s].every(good)) return { ok: false, error: 'This backup is damaged, so nothing was changed.' };
  }
  return { ok: true, backup: b as Backup };
}
export function summarize(b: Backup): string {
  const n = (s: StoreName) => b.data[s].length;
  const c = (k: number, one: string) => `${k} ${one}${k === 1 ? '' : 's'}`;
  return `${c(n('days'), 'practice day')}, ${c(n('progressions'), 'saved progression')}`;
}
const KEY_FIELD: Partial<Record<StoreName, string>> = { items: 'id', snapshots: 'date', days: 'date', progressions: 'id' };

async function fill(store: Store, data: Backup['data']) {
  for (const s of STORES) {
    await store.clear(s);
    for (const [k, v] of data[s]) await store.put(s, v, KEY_FIELD[s] ? undefined : (k as IDBValidKey));
  }
}
/** Replace everything with the backup's contents. If any part fails, what was there before is put back and the error is thrown. */
export async function importAll(store: Store, b: Backup) {
  const before = await exportAll(store);
  try { await fill(store, b.data); } catch (e) { await fill(store, before.data); throw e; }
}
