export const SCHEMA_VERSION = 1;
export const DB_NAME = 'fretlab';

export interface ItemState { id: string; skill: string; n: number; c: number; ewma: number; box: number; lastSeen: number; streak: number }
export interface DayRecord { date: string; minutes: number; sessions: number }
export interface SessionRecord { id?: number; start: number; end: number; blocks: { module: string; title: string; minutes: number; n: number; c: number }[] }
export interface SnapshotRecord { date: string; mastery: Record<string, number> }
export interface SavedProgression { id: string; name: string; key: string; slots: string[]; bpm: number; pattern: string; voicingFamily: string; updated: number }

export interface KvMap {
  settings: Record<string, unknown>;
  qualities: Record<string, unknown>;
  levels: Record<string, { current: number; unlocked: number }>;
  firstRun: boolean;
  range: { low: number; high: number } | null;
  keyExposure: Record<string, number>;
}
export const STORES = ['kv', 'items', 'snapshots', 'days', 'sessions', 'progressions'] as const;
export type StoreName = (typeof STORES)[number];
