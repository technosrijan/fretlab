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
    expect(summarize(v.backup)).toBe('1 practice day, 1 saved progression');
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
  it('a FretLab 1.1 backup comes in whole', async () => {
    const data = {
      kv: [['settings', { theme: 'ebony', sessionMinutes: 15 }], ['levels', { 'ear:bass': { current: 3, unlocked: 4 }, shell: { current: 2, unlocked: 3 } }], ['keyExposure', { C: 4 }], ['firstRun', true]],
      items: [['bass:4', { id: 'bass:4', skill: 'bass', n: 9, c: 4, ewma: 0.41, box: 1, lastSeen: 1, streak: 0 }]],
      snapshots: [['2026-12-28', { date: '2026-12-28', mastery: { degrees: 0.5, bass: 0.41 } }]],
      days: [['2026-12-28', { date: '2026-12-28', minutes: 14.2, sessions: 1 }]],
      sessions: [[1, { start: 1, end: 2, blocks: [] }]],
      progressions: [['p1', { id: 'p1', name: 'turnaround', key: 'C', slots: ['Dm7'], bpm: 90, pattern: 'block', voicingFamily: 'shell', updated: 3 }]],
    };
    const v = validateBackup(JSON.parse(JSON.stringify({ app: 'fretlab', schema: 1, exportedAt: 'x', data })));
    expect(v.ok).toBe(true); if (!v.ok) return;
    const st = await openStore(); await importAll(st, v.backup);
    const back = await exportAll(st);
    for (const k of Object.keys(data) as (keyof typeof data)[]) expect(Object.fromEntries(back.data[k] as [string, unknown][])).toEqual(Object.fromEntries(data[k] as [string, unknown][]));
  });
  it('a damaged backup is refused, and an import that fails half way puts everything back', async () => {
    const a = new MemoryStore();
    await a.put('items', { id: 'bass:4', n: 9 }); await a.put('kv', 1, 'x'); await a.put('days', { date: '2026-12-01', minutes: 3, sessions: 0 });
    const before = JSON.stringify(await exportAll(a, new Date(0)));
    const good = JSON.parse(before);
    expect(validateBackup({ ...good, data: { ...good.data, days: [['2026-12-01', null]] } }).ok).toBe(false);
    expect(validateBackup({ ...good, data: { ...good.data, items: ['nope'] } }).ok).toBe(false);
    const next = { ...good, data: { ...good.data, items: [['z', { id: 'z' }]], days: [['d', { date: 'd', minutes: 1, sessions: 1 }]] } };
    const put = a.put.bind(a); let broken = false;
    a.put = async (s, v, k) => { if (!broken && s === 'days') { broken = true; throw new Error('quota'); } return put(s, v, k); };
    await expect(importAll(a, next)).rejects.toThrow('quota');
    expect(JSON.stringify(await exportAll(a, new Date(0)))).toBe(before);
  });
});
