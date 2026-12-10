import { BY, LEVELS, PASS, ROOT_HI, ROOT_LO, ROUND } from './data';

export interface QStats { n: number; c: number }
export interface QData {
  stats: Record<string, QStats>;
  miss: Record<string, number>;
  conf: Record<string, Record<string, number>>;
  bestStreak: number;
  hi: { career: number; practice: number };
  levelBest: Record<number, number>;
  unlocked: number;
  last: { mode: 'career' | 'practice'; level: number; stack: string };
  custom: string[];
  welcomed: boolean;
  settings: { zen: boolean; auto: boolean; arp: boolean; guitarVoicings: boolean };
}
export const defaultQData = (): QData => ({
  stats: {}, miss: {}, conf: {}, bestStreak: 0, hi: { career: 0, practice: 0 }, levelBest: {}, unlocked: 1,
  last: { mode: 'career', level: 1, stack: 'jazz' }, custom: ['maj7', 'min7', 'dom7'], welcomed: false,
  settings: { zen: false, auto: true, arp: false, guitarVoicings: false },
});

const clamp = (x: number, a: number, b: number) => Math.min(b, Math.max(a, x));

export const difficulty = (mode: 'career' | 'practice', level: number, poolSize: number) =>
  mode === 'career' ? level : clamp(Math.round(poolSize * 0.6), 1, 10);

/** Seconds allowed for this question. */
export const timeLimit = (streak: number, diff: number) => clamp(10 - 0.25 * Math.min(streak, 12) - 0.22 * (diff - 1), 4.5, 10);

export const multiplier = (rem: number, limit: number, zen: boolean, streak: number) =>
  (zen ? 1 : 1 + (limit ? rem / limit : 0)) * (1 + 0.1 * Math.min(streak + 1, 10));
export const points = (rem: number, limit: number, zen: boolean, streak: number) => Math.round(100 * multiplier(rem, limit, zen, streak));

/** Weighted pick: 1 + 1.6 × miss; the previous chord × 0.35 when the pool has more than two. */
export function pickChord(pool: string[], miss: Record<string, number>, lastId: string, rnd: () => number = Math.random): string {
  const w = pool.map((id) => { let x = 1 + 1.6 * (miss[id] || 0); if (id === lastId && pool.length > 2) x *= 0.35; return x; });
  let r = rnd() * w.reduce((a, b) => a + b, 0);
  for (let i = 0; i < pool.length; i++) { r -= w[i]; if (r <= 0) return pool[i]; }
  return pool[pool.length - 1];
}
export function pickRoot(lastRoot: number, rnd: () => number = Math.random): number {
  let r: number;
  do { r = ROOT_LO + Math.floor(rnd() * (ROOT_HI - ROOT_LO + 1)); } while (r === lastRoot);
  return r;
}
export const midisFor = (id: string, root: number) => BY[id].v.map((x) => root + x);

/** Learning memory update (pure: returns the new data). */
export function record(d: QData, id: string, ok: boolean, picked: string | null): QData {
  const s = d.stats[id] ?? { n: 0, c: 0 };
  const stats = { ...d.stats, [id]: { n: s.n + 1, c: s.c + (ok ? 1 : 0) } };
  const miss = { ...d.miss };
  miss[id] = ok ? (miss[id] || 0) * 0.5 : Math.min(3, (miss[id] || 0) + 1);
  if (miss[id] < 0.05) delete miss[id];
  const conf = { ...d.conf };
  if (!ok && picked) conf[id] = { ...(conf[id] ?? {}), [picked]: (conf[id]?.[picked] ?? 0) + 1 };
  return { ...d, stats, miss, conf };
}

export function finishRound(d: QData, level: number, correct: number, score: number): { data: QData; passed: boolean; unlockedNow: boolean; pct: number } {
  const pct = correct / ROUND;
  const passed = pct >= PASS;
  const levelBest = { ...d.levelBest, [level]: Math.max(d.levelBest[level] || 0, Math.round(pct * 100)) };
  let unlocked = d.unlocked, unlockedNow = false;
  if (passed && level < LEVELS.length && d.unlocked === level) { unlocked = level + 1; unlockedNow = true; }
  return { data: { ...d, levelBest, unlocked, hi: { ...d.hi, career: Math.max(d.hi.career, score) } }, passed, unlockedNow, pct };
}

export interface StatsView {
  answered: number; accuracy: number | null; levelsCleared: number;
  strong: { id: string; p: number }[]; weak: { id: string; p: number }[];
  confused: { a: string; b: string; k: number }[];
  bars: { id: string; n: number; p: number }[];
}
export function statsView(d: QData, ids: string[]): StatsView {
  let n = 0, c = 0;
  const rows = ids.map((id) => { const s = d.stats[id] ?? { n: 0, c: 0 }; n += s.n; c += s.c; return { id, n: s.n, c: s.c, p: s.n ? s.c / s.n : 0 }; });
  const seen = rows.filter((r) => r.n >= 3);
  const nS = Math.min(3, Math.ceil(seen.length / 2)), nW = Math.min(3, seen.length - nS);
  const strong = seen.slice().sort((a, b) => b.p - a.p || b.n - a.n).slice(0, nS);
  const weak = seen.slice().sort((a, b) => a.p - b.p || b.n - a.n).slice(0, nW);
  const confused: StatsView['confused'] = [];
  for (const [a, m] of Object.entries(d.conf)) for (const [b, k] of Object.entries(m)) confused.push({ a, b, k });
  confused.sort((x, y) => y.k - x.k);
  return {
    answered: n, accuracy: n ? c / n : null,
    levelsCleared: Object.values(d.levelBest).filter((v) => v >= PASS * 100).length,
    strong, weak, confused: confused.slice(0, 4),
    bars: rows.filter((r) => r.n).sort((a, b) => b.p - a.p),
  };
}
