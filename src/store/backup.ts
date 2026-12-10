import { SCHEMA_VERSION, STORES, type StoreName } from './schema';
import { type Store } from './db';

export interface Backup { app: 'fretlab'; schema: number; exportedAt: string; data: Record<StoreName, [unknown, unknown][]> }

export async function exportAll(store: Store, now = new Date()): Promise<Backup> {
  const data = {} as Backup['data'];
  for (const s of STORES) data[s] = await store.getAllEntries(s);
  return { app: 'fretlab', schema: SCHEMA_VERSION, exportedAt: now.toISOString(), data };
}
export const backupFilename = (d = new Date()) => `fretlab-backup-${d.toISOString().slice(0, 10)}.json`;

export function validateBackup(x: unknown): { ok: true; backup: Backup } | { ok: false; error: string } {
  const b = x as Partial<Backup> | null;
  if (!b || typeof b !== 'object') return { ok: false, error: 'This file is not a FretLab backup.' };
  if (b.app !== 'fretlab') return { ok: false, error: 'This file is not a FretLab backup.' };
  if (b.schema !== SCHEMA_VERSION) return { ok: false, error: `Backup schema ${String(b.schema)} does not match this app (${SCHEMA_VERSION}).` };
  if (!b.data || typeof b.data !== 'object') return { ok: false, error: 'The backup has no data.' };
  for (const s of STORES) if (!Array.isArray(b.data[s])) return { ok: false, error: `The backup is missing "${s}".` };
  return { ok: true, backup: b as Backup };
}
export function summarize(b: Backup): string {
  const n = (s: StoreName) => b.data[s].length;
  return `${n('items')} items, ${n('progressions')} saved progressions`;
}
/** Replace everything with the backup's contents. */
export async function importAll(store: Store, b: Backup) {
  for (const s of STORES) {
    await store.clear(s);
    for (const [k, v] of b.data[s]) {
      const keyed = s === 'kv' || s === 'sessions';
      await store.put(s, v, keyed ? (k as IDBValidKey) : undefined);
    }
  }
}
