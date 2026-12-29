/** The ten-question check: questions climb two levels at a time until the first miss, then move one at a time,
 *  so they settle where you start getting some wrong. */
export interface Check { level: number; asked: number[]; right: boolean[]; missed: boolean }
export const CHECK_LEN = 10;
export const startCheck = (top: number, unlocked = 1): Check => ({ level: Math.min(top, Math.max(2, unlocked)), asked: [], right: [], missed: false });
export function stepCheck(c: Check, right: boolean, top: number): Check {
  const missed = c.missed || !right;
  const level = Math.min(top, Math.max(1, c.level + (right ? (missed ? 1 : 2) : -1)));
  return { level, asked: [...c.asked, c.level], right: [...c.right, right], missed };
}
export const checkDone = (c: Check) => c.asked.length >= CHECK_LEN;
/** Where to start: the middle of the last few questions, rounded down, and never a level reached on luck:
 *  at least three questions that hard, or harder, have to be right, and more than half of the ones at that level. */
export function placed(c: Check): number {
  const tail = [...c.asked.slice(-3), c.level];
  for (let l = Math.floor(tail.reduce((a, b) => a + b, 0) / tail.length); l > 1; l--) {
    const at = c.right.filter((_, i) => c.asked[i] === l), atOk = at.filter(Boolean).length;
    if (c.right.filter((r, i) => r && c.asked[i] >= l).length >= 3 && atOk * 2 > at.length - (at.length ? 0 : 1)) return l;
  }
  return 1;
}
