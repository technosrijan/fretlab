import { signal } from '@preact/signals';
import { model } from '../learn/model';
import { SKILL_LABEL, type Skill } from '../learn/skills';
import { type Block, type Minutes, planSession } from '../learn/sessionPlan';
import { ActiveClock } from '../learn/clock';
import { addToDay, dayIndex, dayKey } from '../learn/progress';
import { getStore, readKv, storeInfo, writeKv } from '../store/persist';
import type { DayRecord, SnapshotRecord } from '../store/schema';
import { tab } from '../app/router';
import { earModule } from '../modules/ear/route';
import { DRILL_IDS, DROP2_UNLOCK, type DrillId, itemsFor } from '../modules/neck/drills';
import { levelOf, neckDrilling, neckLaunch } from '../modules/neck/state';
import { settings } from './settings';
import { song } from '../songs/state';

export const days = signal<DayRecord[]>([]);
export const snapshots = signal<SnapshotRecord[]>([]);
export const tick = signal(0); // bumped when the model changes so Today re-reads mastery

export async function loadProgress() {
  const st = getStore();
  days.value = (await st.getAll('days')) as DayRecord[];
  snapshots.value = ((await st.getAll('snapshots')) as SnapshotRecord[]).sort((a, b) => a.date.localeCompare(b.date));
  await saveSnapshot(); // one snapshot per day, so the sparklines move even before a session ends
}
export async function saveSnapshot(now = new Date()) {
  if (![...model.items.values()].some((i) => i.n > 0)) return;
  const date = dayKey(now);
  const snap: SnapshotRecord = { date, mastery: model.allMastery() };
  await getStore().put('snapshots', snap);
  snapshots.value = [...snapshots.value.filter((s) => s.date !== date), snap].sort((a, b) => a.date.localeCompare(b.date));
}

export interface ActiveBlock extends Block { n: number; c: number }
/** `used` is time already spent in this block before the last pause; `blockStart` is 0 while paused.
 *  `away` means the app was closed mid-set and nobody has picked it up again yet. */
export interface Session { blocks: ActiveBlock[]; idx: number; start: number; blockStart: number; used: number; active: number; away?: boolean }
export const session = signal<Session | null>(null);
const SAVED = 'activeSession';
const put = (s: Session | null) => { session.value = s; writeKv(SAVED, s && { ...s, day: dayKey() }); };

/* ---------- practice time: every exercise counts, in a set or on its own ---------- */
const clock = new ActiveClock();
let answered = false;
export const practising = () => earModule.value !== null || neckDrilling.value || (song.value !== null && tab.value === 'lab');

/** A tap or an answer while practising. Time is only written down once something has been answered. */
export function markPractice(now = Date.now(), answer = false) {
  if (!practising()) { clock.pause(); return; }
  clock.mark(now);
  if (answer) answered = true;
  if (!answered) return;
  const minutes = clock.take();
  const s = session.value;
  if (s && !s.away) s.active += minutes;
  if (minutes > 0) logDay(minutes, 0, now);
}
function logDay(minutes: number, sets: number, now: number) {
  const rec = addToDay(days.value, dayKey(new Date(now)), minutes, sets);
  days.value = [...days.value.filter((d) => d.date !== rec.date), rec];
  return getStore().put('days', rec);
}

/** The app is going away: stop the clocks and keep the set as it stands. */
export function pausePractice(now = Date.now()) {
  clock.pause();
  const s = session.value;
  if (s && s.blockStart) put({ ...s, used: s.used + (now - s.blockStart), blockStart: 0 });
}
/** Back in front: a set that was running carries on; one restored after a full close waits to be picked up. */
export function resumePractice(now = Date.now()) {
  const s = session.value;
  if (s && !s.away && !s.blockStart) put({ ...s, blockStart: now });
}
/** At launch: a set from earlier today waits on Today, an older one is closed with what it had. */
export async function restoreSession(now = Date.now()) {
  const s = readKv<(Session & { day: string }) | null>(SAVED, null);
  if (!s || !Array.isArray(s.blocks) || !s.blocks[s.idx]) return;
  if (s.day === dayKey(new Date(now))) { session.value = { ...s, blockStart: 0, away: true }; return; }
  writeKv(SAVED, null);
  if (s.blocks.some((b) => b.n > 0)) await getStore().put('sessions', record(s, s.start + s.active * 60000));
}
export function pickUp(now = Date.now()) {
  const s = session.value; if (!s) return;
  if (s.away || !s.blockStart) put({ ...s, away: false, blockStart: now });
  launch(s.blocks[s.idx].skill);
}
const record = (s: Session, end: number) => ({ start: s.start, end, blocks: s.blocks.map((b) => ({ module: b.skill, title: SKILL_LABEL[b.skill], minutes: b.minutes, n: b.n, c: b.c })) });

/** The micAllowed input to the planner: the person has already pressed Allow once. */
export const micKnown = () => readKv<boolean>('singNotice', false);

export function planToday(minutes: Minutes = settings().value.sessionMinutes): Block[] {
  const lv = (id: string) => levelOf(id).unlocked;
  const unlocked: Skill[] = ['degrees', 'qualities', 'neck', 'bass', 'progressions', 'think'];
  return planSession({
    minutes, mastery: model.allMastery(), micAllowed: micKnown() && lv('ear:degrees') >= 3,
    dayIndex: dayIndex(dayKey()), unlocked, tried: (k) => model.practised(k),
  });
}

function neckDrillFor(): { drill: DrillId; level: number } {
  const open = DRILL_IDS.filter((d) => d !== 'drop2' || levelOf(DROP2_UNLOCK.drill).unlocked >= DROP2_UNLOCK.level);
  // the drill whose items are weakest, so Today leans on what needs work; ties go to the day's rotation
  const rot = dayIndex(dayKey());
  const weak = model.weakest('neck', 1)[0];
  const byWeak = weak ? open.find((d) => itemsFor(d, levelOf(d).current).includes(weak.id)) : undefined;
  const drill = byWeak ?? open[rot % open.length];
  return { drill, level: levelOf(drill).current };
}

export function launch(skill: Skill) {
  if (skill === 'neck') { const n = neckDrillFor(); neckLaunch.value = n; tab.value = 'neck'; return; }
  earModule.value = skill; tab.value = 'ear';
}

export function startSession(blocks: Block[], now = Date.now()) {
  if (!blocks.length) return;
  put({ blocks: blocks.map((b) => ({ ...b, n: 0, c: 0 })), idx: 0, start: now, blockStart: now, used: 0, active: 0 });
  launch(blocks[0].skill);
}
export function nextBlock(now = Date.now()) {
  const s = session.value; if (!s) return;
  if (s.idx + 1 >= s.blocks.length) { void endSession(now); return; }
  put({ ...s, idx: s.idx + 1, blockStart: now, used: 0 });
  launch(s.blocks[s.idx + 1].skill);
}
export const blockRemainingMs = (s: Session, now: number) => s.blocks[s.idx].minutes * 60000 - s.used - (s.blockStart ? now - s.blockStart : 0);

export interface Finished { minutes: number; n: number; c: number; blocks: ActiveBlock[] }
export const finished = signal<Finished | null>(null);

export async function endSession(now = Date.now()) {
  const s = session.value; if (!s) return;
  if (!s.away) markPractice(now);
  put(null);
  earModule.value = null; neckLaunch.value = null;
  const n = s.blocks.reduce((a, b) => a + b.n, 0), c = s.blocks.reduce((a, b) => a + b.c, 0);
  tab.value = 'today';
  if (n === 0) return; // nothing answered: not a session
  finished.value = { minutes: s.active, n, c, blocks: s.blocks };
  const st = getStore();
  await st.put('sessions', record(s, now));
  await logDay(0, 1, now);   // its minutes were counted as they were played
  await saveSnapshot(new Date(now));
  await model.save(st);
  if (storeInfo.persistent && navigator.storage?.persist) void navigator.storage.persist();
}

/** Every answer counts: into the running block, and into today's practice time. */
export function wireSession() {
  model.onReport = (_id, ok) => {
    const s = session.value;
    if (s && !s.away) { const b = s.blocks[s.idx]; b.n++; if (ok) b.c++; }
    markPractice(Date.now(), true);
    if (s && !s.away) writeKv(SAVED, { ...s, day: dayKey() });
  };
  window.addEventListener('pointerdown', () => markPractice(), { capture: true, passive: true });
  document.addEventListener('visibilitychange', () => { if (document.hidden) pausePractice(); else resumePractice(); });
}
