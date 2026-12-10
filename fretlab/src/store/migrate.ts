import type { IDBPDatabase } from 'idb';
import { SCHEMA_VERSION } from './schema';

type Migration = (db: IDBPDatabase<unknown>) => void;
/** Ordered migrations: index i upgrades version i → i+1. */
export const MIGRATIONS: Migration[] = [
  (db) => {
    db.createObjectStore('kv');
    db.createObjectStore('items', { keyPath: 'id' });
    db.createObjectStore('snapshots', { keyPath: 'date' });
    db.createObjectStore('days', { keyPath: 'date' });
    db.createObjectStore('sessions', { autoIncrement: true });
    db.createObjectStore('progressions', { keyPath: 'id' });
  },
];
export function migrate(db: IDBPDatabase<unknown>, from: number, to: number = SCHEMA_VERSION) {
  for (let v = from; v < to; v++) MIGRATIONS[v](db);
}
