import { type IDBPDatabase, openDB } from 'idb';

/** Song recordings, in a database of their own: they stay on this phone, never go into a backup, and an older FretLab simply doesn't see them. */
let db: Promise<IDBPDatabase | null> | undefined;
const mem = new Map<string, ArrayBuffer>();
const open = () => (db ??= typeof indexedDB === 'undefined' ? Promise.resolve(null) : openDB('fretlab-songs', 1, { upgrade: (d) => { d.createObjectStore('audio'); } }).catch(() => null));

/** False when the phone would not keep it: the song then works until FretLab closes. */
export async function putAudio(id: string, buf: ArrayBuffer): Promise<boolean> {
  try { const d = await open(); if (!d) throw new Error('no db'); await d.put('audio', buf, id); return true; } catch { mem.clear(); mem.set(id, buf); return false; }
}
export async function getAudio(id: string): Promise<ArrayBuffer | null> {
  try { const x = await (await open())?.get('audio', id); if (x instanceof ArrayBuffer || Object.prototype.toString.call(x) === '[object ArrayBuffer]') return x as ArrayBuffer; } catch { /* fall through */ }
  return mem.get(id) ?? null;
}
export async function delAudio(id: string) { mem.delete(id); try { await (await open())?.delete('audio', id); } catch { /* nothing kept */ } }
export async function clearAudio() { mem.clear(); try { await (await open())?.clear('audio'); } catch { /* nothing kept */ } }

export const MAX_MIN = 15;
/** How long a file plays, asked before it is opened in full: a long recording would need more memory than an iPhone gives a page. */
export function lengthOf(file: Blob, ms = 2500): Promise<number | null> {
  return new Promise((res) => {
    let url = ''; const a = new Audio();
    const done = (v: number | null) => { clearTimeout(t); a.removeAttribute('src'); if (url) URL.revokeObjectURL(url); res(v); };
    const t = setTimeout(() => done(null), ms);
    try { url = URL.createObjectURL(file); a.preload = 'metadata'; a.onloadedmetadata = () => done(Number.isFinite(a.duration) ? a.duration : null); a.onerror = () => done(null); a.src = url; } catch { done(null); }
  });
}
