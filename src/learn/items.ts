import type { ItemState } from '../store/schema';
import { type Skill, skillOf } from './skills';

export type Item = ItemState;
export const DAY_MS = 86_400_000;

export const newItem = (id: string): Item => ({ id, skill: skillOf(id), n: 0, c: 0, ewma: 0.5, box: 1, lastSeen: 0, streak: 0 });

/** Outcome update: ewma += 0.25 × (credit·ok − ewma). Full-credit correct → box+1 (max 5); wrong → box 1; half credit → box unchanged. */
export function applyOutcome(it: Item, ok: boolean, credit: 1 | 0.5 = 1, now = Date.now()): Item {
  const target = ok ? credit : 0;
  const ewma = it.ewma + 0.25 * (target - it.ewma);
  const box = !ok ? 1 : credit === 1 ? Math.min(5, it.box + 1) : it.box;
  return { ...it, n: it.n + 1, c: it.c + (ok ? 1 : 0), ewma, box, lastSeen: now, streak: ok ? it.streak + 1 : 0 };
}

export const daysSince = (it: Item, now: number) => (it.lastSeen ? (now - it.lastSeen) / DAY_MS : Infinity);

/** Picker weight: 0.5 + 1.5·(1 − ewma) + 0.5·min(1, daysSince / 2^(box−1)); the previous item × 0.35. */
export function weight(it: Item, now: number, isPrevious = false): number {
  const w = 0.5 + 1.5 * (1 - it.ewma) + 0.5 * Math.min(1, daysSince(it, now) / 2 ** (it.box - 1));
  return isPrevious ? w * 0.35 : w;
}

/** Skill mastery = mean ewma over the skill's unlocked items; items with n < 3 count as 0.5. */
export function mastery(items: Item[]): number {
  if (!items.length) return 0.5;
  return items.reduce((a, it) => a + (it.n < 3 ? 0.5 : it.ewma), 0) / items.length;
}
/** Answers a skill needs before a percentage means anything: one wrong answer is not "38%". */
export const SETTLED = 10;
export interface Standing { n: number; pct: number | null }
/** How a skill stands, from the items seen at least three times. `pct` is null until there are enough answers. */
export function standing(items: Item[]): Standing {
  const n = items.reduce((a, i) => a + i.n, 0);
  const known = items.filter((i) => i.n >= 3);
  return { n, pct: n < SETTLED || !known.length ? null : Math.round((known.reduce((a, i) => a + i.ewma, 0) / known.length) * 100) };
}
export type { Skill };
