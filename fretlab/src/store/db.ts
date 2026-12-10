import { type IDBPDatabase, openDB } from 'idb';
import { migrate } from './migrate';
import { DB_NAME, SCHEMA_VERSION, STORES, type StoreName } from './schema';

/** One IndexedDB database, or an in-memory fallback (some private modes) with a single toast. */
export interface Store {
  getAll(store: StoreName): Promise<unknown[]>;
  getAllEntries(store: StoreName): Promise<[unknown, unknown][]>;
  get(store: StoreName, key: IDBValidKey): Promise<unknown>;
  put(store: StoreName, value: unknown, key?: IDBValidKey): Promise<void>;
  del(store: StoreName, key: IDBValidKey): Promise<void>;
  clear(store: StoreName): Promise<void>;
  persistent: boolean;
}

class MemoryStore implements Store {
  persistent = false;
  private m = new Map<StoreName, Map<unknown, unknown>>(STORES.map((s) => [s, new Map()]));
  private seq = 1;
  private key(store: StoreName, value: unknown, key?: IDBValidKey) {
    if (key !== undefined) return key;
    const kp = { items: 'id', snapshots: 'date', days: 'date', progressions: 'id' } as Record<string, string>;
    return kp[store] ? (value as Record<string, unknown>)[kp[store]] : this.seq++;
  }
  async getAll(s: StoreName) { return [...this.m.get(s)!.values()]; }
  async getAllEntries(s: StoreName) { return [...this.m.get(s)!.entries()] as [unknown, unknown][]; }
  async get(s: StoreName, k: IDBValidKey) { return this.m.get(s)!.get(k); }
  async put(s: StoreName, v: unknown, k?: IDBValidKey) { this.m.get(s)!.set(this.key(s, v, k), v); }
  async del(s: StoreName, k: IDBValidKey) { this.m.get(s)!.delete(k); }
  async clear(s: StoreName) { this.m.get(s)!.clear(); }
}

class IdbStore implements Store {
  persistent = true;
  constructor(private db: IDBPDatabase<unknown>) {}
  getAll(s: StoreName) { return this.db.getAll(s); }
  async getAllEntries(s: StoreName) {
    const keys = await this.db.getAllKeys(s);
    const vals = await this.db.getAll(s);
    return keys.map((k, i) => [k, vals[i]] as [unknown, unknown]);
  }
  get(s: StoreName, k: IDBValidKey) { return this.db.get(s, k); }
  async put(s: StoreName, v: unknown, k?: IDBValidKey) { await this.db.put(s, v, k); }
  async del(s: StoreName, k: IDBValidKey) { await this.db.delete(s, k); }
  async clear(s: StoreName) { await this.db.clear(s); }
}

export async function openStore(): Promise<Store> {
  try {
    if (typeof indexedDB === 'undefined') throw new Error('no indexedDB');
    const db = await openDB(DB_NAME, SCHEMA_VERSION, {
      upgrade(d, oldV) { migrate(d as unknown as IDBPDatabase<unknown>, oldV); },
    });
    return new IdbStore(db as unknown as IDBPDatabase<unknown>);
  } catch {
    return new MemoryStore();
  }
}
export { MemoryStore };
