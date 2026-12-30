import { signal } from '@preact/signals';
import { getStore } from '../store/persist';
import { pc } from '../theory/pitch';
import { type Rec, type Song, type SongData, fromRec, songKey, toRec } from './model';
import { delAudio, getAudio, lengthOf, MAX_MIN, putAudio } from './files';
import { player } from './player';

export type SongView = 'list' | 'song' | 'bars';
/** Which song screen is open over Lab, if any. */
export const songView = signal<SongView | null>(null);
export const song = signal<Song | null>(null);
/** The open song's home note, for the colour of its screens. Null until home is found. */
export const songHome = (): number | null => { const s = song.value, k = s && songKey(s.data); return k ? pc(k.tonic) : null; };
/** Whether the open song's recording is here: being opened, ready, not on this phone, or never had one. */
export const sound = signal<'none' | 'opening' | 'ready' | 'missing' | 'broken'>('none');

let timer: number | undefined, due: Song | null = null;
export function saveNow(): Promise<void> {
  clearTimeout(timer); const s = due; due = null;
  return s ? getStore().put('progressions', toRec(s)) : Promise.resolve();
}
export function update(f: (d: SongData) => SongData, name?: string) {
  const s = song.value; if (!s) return;
  song.value = due = { ...s, name: name ?? s.name, data: f(s.data), updated: Date.now() };
  clearTimeout(timer); timer = setTimeout(() => void saveNow().catch(() => {}), 300) as unknown as number;
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (document.hidden) void saveNow().catch(() => {}); });

export async function listSongs(): Promise<Song[]> {
  await saveNow().catch(() => {});
  try { return ((await getStore().getAll('progressions')) as Rec[]).map(fromRec).filter((x): x is Song => !!x).sort((a, b) => b.updated - a.updated); } catch { return []; }
}
/** Open a song's screen and, behind it, its recording. */
export async function openSong(s: Song) {
  player.close(); song.value = s; songView.value = 'song'; sound.value = s.data.file ? 'opening' : 'none';
  if (!s.data.file) return;
  const data = await getAudio(s.id); if (song.peek()?.id !== s.id) return;
  if (!data) { sound.value = 'missing'; return; }
  try { await player.open(data); } catch { if (song.peek()?.id === s.id) sound.value = 'broken'; return; }
  if (song.peek()?.id !== s.id) { player.close(); return; }
  sound.value = 'ready';
  if (!s.data.grid) songView.value = 'bars';
}
export async function closeSong(to: SongView | null = 'list') { await saveNow().catch(() => {}); player.close(); song.value = null; sound.value = 'none'; songView.value = to; }
export async function removeSong(id: string) { due = null; clearTimeout(timer); player.close(); song.value = null; songView.value = 'list'; await getStore().del('progressions', id); await delAudio(id); }

export const titleOf = (file: string) => file.replace(/\.[a-z0-9]{2,5}$/i, '').replace(/[_]+/g, ' ').replace(/^\d{1,3}[ .-]+(?=\S)/, '').trim().slice(0, 60) || 'Untitled';
/** Put a recording under a song: a new one, or one whose recording isn't on this phone. Says in plain words what went wrong. */
export async function attach(s: Song, file: File): Promise<string | null> {
  const len = await lengthOf(file);
  if ((len ?? 0) > MAX_MIN * 60 || (len === null && file.size > 60e6)) return `That recording is too long to work on here. FretLab opens songs of up to ${MAX_MIN} minutes.`;
  let data: ArrayBuffer;
  try { data = await file.arrayBuffer(); await player.open(data); } catch { player.close(); return 'That file did not open. FretLab reads MP3, M4A and WAV. Songs from Apple Music or Spotify are locked, so they won’t work.'; }
  if (player.dur > MAX_MIN * 60 || player.dur < 2) { const short = player.dur < 2; player.close(); return short ? 'That recording is too short to loop.' : `That recording is too long to work on here. FretLab opens songs of up to ${MAX_MIN} minutes.`; }
  const other = s.data.file && Math.abs(s.data.file.dur - player.dur) > 1.5, kept = await putAudio(s.id, data);
  song.value = s; update((d) => ({ ...d, file: { name: file.name, dur: player.dur } })); await saveNow().catch(() => {});
  sound.value = 'ready'; songView.value = song.value!.data.grid ? 'song' : 'bars';
  return other ? 'This is a different length from the recording you used before, so check that the bars still fit.' : kept ? null : 'This phone would not keep the recording, so FretLab will ask for it again next time.';
}
