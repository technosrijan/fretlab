import { type Signal, effect, signal } from '@preact/signals';
import { type Store, openStore } from './db';

/** kv is loaded into memory at boot so persisted signals can initialise synchronously. */
let store: Store;
const cache = new Map<string, unknown>();
const pending = new Map<string, unknown>();
let timer: number | undefined;
export const storeInfo = { persistent: true };

export async function initStore(custom?: Store): Promise<Store> {
  store = custom ?? (await openStore());
  storeInfo.persistent = store.persistent;
  for (const [k, v] of await store.getAllEntries('kv')) cache.set(String(k), v);
  return store;
}
export const getStore = () => store;

/** While a backup is put back nothing else may write: an old setting saved a moment later would undo part of it. */
let sealed = false;
export function seal(on: boolean) { sealed = on; if (on) { clearTimeout(timer); timer = undefined; pending.clear(); } }

export function flush() {
  clearTimeout(timer); timer = undefined;
  const entries = [...pending.entries()];
  pending.clear();
  return Promise.all(entries.map(([k, v]) => store.put('kv', v, k)));
}
/** Debounced 300 ms write-through. */
export function writeKv(key: string, value: unknown) {
  cache.set(key, value);
  if (sealed) return;
  pending.set(key, value);
  clearTimeout(timer);
  timer = window.setTimeout(() => { void flush(); }, 300);
}
export const readKv = <T,>(key: string, fallback: T): T => (cache.has(key) ? (cache.get(key) as T) : fallback);

/** A signal that loads its value from kv and writes every change back. */
export function persisted<T>(key: string, init: T): Signal<T> {
  const s = signal<T>(typeof init === 'object' && init !== null && !Array.isArray(init) ? { ...init, ...(readKv<object>(key, {}) as object) } as T : readKv(key, init));
  let first = true;
  effect(() => {
    const v = s.value;
    if (first) { first = false; return; }
    writeKv(key, v);
  });
  return s;
}
