import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { exportAll, importAll, summarize, validateBackup } from './backup';
import { MemoryStore, openStore } from './db';
import { MIGRATIONS } from './migrate';
import { SCHEMA_VERSION } from './schema';

describe('store', () => {
  beforeEach(() => { indexedDB = new IDBFactory(); });
  it('creates every store at version 1 and round-trips values', async () => {
    const s = await openStore();
    expect(s.persistent).toBe(true);
    await s.put('kv', { a: 1 }, 'settings');
    await s.put('items', { id: 'x', skill: 'deg' });
    await s.put('progressions', { id: 'p1', name: 'ii V I' });
    await s.put('sessions', { start: 1, end: 2, blocks: [] });
    expect(await s.get('kv', 'settings')).toEqual({ a: 1 });
    expect((await s.getAll('items')).length).toBe(1);
    expect(MIGRATIONS.length).toBe(SCHEMA_VERSION);
  });
  it('backup export → import round-trips into a fresh store', async () => {
    const a = await openStore();
    await a.put('kv', { theme: 'maple' }, 'settings');
    await a.put('items', { id: 'i1', skill: 'degrees' });
    await a.put('days', { date: '2026-12-10', minutes: 25, sessions: 1 });
    await a.put('progressions', { id: 'p1', name: 'turnaround' });
    const backup = JSON.parse(JSON.stringify(await exportAll(a)));
    const v = validateBackup(backup);
    expect(v.ok).toBe(true);
    if (!v.ok) return;
    expect(summarize(v.backup)).toBe('1 items, 1 saved progressions');
    const b = new MemoryStore();
    await b.put('items', { id: 'stale' });
    await importAll(b, v.backup);
    expect((await b.getAll('items')) as unknown[]).toEqual([{ id: 'i1', skill: 'degrees' }]);
    expect(await b.get('kv', 'settings')).toEqual({ theme: 'maple' });
    expect((await b.getAll('days')).length).toBe(1);
  });
  it('rejects wrong app, schema and shape', () => {
    expect(validateBackup(null).ok).toBe(false);
    expect(validateBackup({ app: 'chordlab' }).ok).toBe(false);
    expect(validateBackup({ app: 'fretlab', schema: 99, data: {} }).ok).toBe(false);
    expect(validateBackup({ app: 'fretlab', schema: 1, data: {} }).ok).toBe(false);
  });
  it('falls back to memory when IndexedDB is missing', async () => {
    const saved = (globalThis as any).indexedDB; delete (globalThis as any).indexedDB;
    const s = await openStore();
    expect(s.persistent).toBe(false);
    (globalThis as any).indexedDB = saved;
  });
});
