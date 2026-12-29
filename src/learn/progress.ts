import type { DayRecord } from '../store/schema';

/** Local calendar date as YYYY-MM-DD (the player's day, not UTC). */
export function dayKey(d: Date = new Date()): string {
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${d.getFullYear()}-${m}-${day}`;
}
export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  return dayKey(new Date(y, m - 1, d + n));
}
/** Days since epoch for a local date key; used to alternate Bass / Progressions. */
export function dayIndex(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

/** Consecutive practised days ending today, or ending yesterday if today is still empty. */
export function streakOf(days: DayRecord[], today: string): number {
  const set = new Set(days.filter((d) => d.minutes > 0 || d.sessions > 0).map((d) => d.date));
  let cur = set.has(today) ? today : addDays(today, -1);
  let n = 0;
  while (set.has(cur)) { n++; cur = addDays(cur, -1); }
  return n;
}

/** `weeks` columns of 7 days (Monday first), ending with the week that contains today. Future days are null. */
export function calendar(days: DayRecord[], today: string, weeks = 5): ({ date: string; minutes: number } | null)[][] {
  const by = new Map(days.map((d) => [d.date, d.minutes]));
  const [y, m, d] = today.split('-').map(Number);
  const dow = (new Date(y, m - 1, d).getDay() + 6) % 7; // Monday = 0
  const start = addDays(today, -dow - 7 * (weeks - 1));
  const out: ({ date: string; minutes: number } | null)[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col: ({ date: string; minutes: number } | null)[] = [];
    for (let i = 0; i < 7; i++) {
      const date = addDays(start, w * 7 + i);
      col.push(date > today ? null : { date, minutes: by.get(date) ?? 0 });
    }
    out.push(col);
  }
  return out;
}

/** Points for a sparkline in a w x h box from the last `n` snapshots of one skill. */
export function sparkPoints(values: number[], w: number, h: number): string {
  if (values.length < 2) return '';
  return values.map((v, i) => `${((i / (values.length - 1)) * w).toFixed(1)},${(h - Math.max(0, Math.min(1, v)) * h).toFixed(1)}`).join(' ');
}

/** `sets` is 1 when a planned set ends, 0 while practice time is simply adding up. */
export function addToDay(days: DayRecord[], date: string, minutes: number, sets = 1): DayRecord {
  const cur = days.find((d) => d.date === date);
  return { date, minutes: Math.round(((cur?.minutes ?? 0) + minutes) * 10) / 10, sessions: (cur?.sessions ?? 0) + sets };
}
