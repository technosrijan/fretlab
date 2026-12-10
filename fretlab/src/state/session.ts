import { signal } from '@preact/signals';
import { model } from '../learn/model';
import { SKILL_LABEL, type Skill } from '../learn/skills';
import { type Block, type Minutes, planSession } from '../learn/sessionPlan';
import { addToDay, dayIndex, dayKey } from '../learn/progress';
import { getStore, readKv, storeInfo } from '../store/persist';
import type { DayRecord, SnapshotRecord } from '../store/schema';
import { tab } from '../app/router';
import { earModule } from '../modules/ear/route';
import { DRILL_IDS, DROP2_UNLOCK, type DrillId, itemsFor } from '../modules/neck/drills';
import { levelOf, neckLaunch } from '../modules/neck/state';
import { settings } from './settings';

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
export interface Session { blocks: ActiveBlock[]; idx: number; start: number; blockStart: number }
export const session = signal<Session | null>(null);

/** The micAllowed input to the planner: the person has already pressed Allow once. */
export const micKnown = () => readKv<boolean>('singNotice', false);

export function planToday(minutes: Minutes = settings().value.sessionMinutes): Block[] {
  const lv = (id: string) => levelOf(id).unlocked;
  const unlocked: Skill[] = ['degrees', 'qualities', 'neck', 'bass', 'progressions'];
  return planSession({
    minutes, mastery: model.allMastery(), micAllowed: micKnown() && lv('ear:degrees') >= 3, bassLevel: lv('ear:bass'),
    dayIndex: dayIndex(dayKey()), unlocked,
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
  session.value = { blocks: blocks.map((b) => ({ ...b, n: 0, c: 0 })), idx: 0, start: now, blockStart: now };
  launch(blocks[0].skill);
}
export function nextBlock(now = Date.now()) {
  const s = session.value; if (!s) return;
  if (s.idx + 1 >= s.blocks.length) { void endSession(now); return; }
  session.value = { ...s, idx: s.idx + 1, blockStart: now };
  launch(s.blocks[s.idx + 1].skill);
}
export const blockRemainingMs = (s: Session, now: number) => s.blocks[s.idx].minutes * 60000 - (now - s.blockStart);

export interface Finished { minutes: number; n: number; c: number; blocks: ActiveBlock[] }
export const finished = signal<Finished | null>(null);

export async function endSession(now = Date.now()) {
  const s = session.value; if (!s) return;
  session.value = null;
  earModule.value = null; neckLaunch.value = null;
  const minutes = Math.max(0.1, (now - s.start) / 60000);
  const n = s.blocks.reduce((a, b) => a + b.n, 0), c = s.blocks.reduce((a, b) => a + b.c, 0);
  if (n === 0) { tab.value = 'today'; return; } // nothing answered: not a session
  const st = getStore();
  await st.put('sessions', { start: s.start, end: now, blocks: s.blocks.map((b) => ({ module: b.skill, title: SKILL_LABEL[b.skill], minutes: b.minutes, n: b.n, c: b.c })) });
  const rec = addToDay(days.value, dayKey(new Date(now)), minutes);
  await st.put('days', rec);
  days.value = [...days.value.filter((d) => d.date !== rec.date), rec];
  await saveSnapshot(new Date(now));
  await model.save(st);
  if (storeInfo.persistent && navigator.storage?.persist) void navigator.storage.persist();
  finished.value = { minutes, n, c, blocks: s.blocks };
  tab.value = 'today';
}

/** Count answers into the running block. */
export function wireSession() {
  model.onReport = (_id, ok) => {
    const s = session.value; if (!s) return;
    const b = s.blocks[s.idx]; b.n++; if (ok) b.c++;
  };
}
