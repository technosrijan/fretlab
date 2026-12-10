import { describe, expect, it } from 'vitest';
import { addDays, addToDay, calendar, dayIndex, dayKey, sparkPoints, streakOf } from './progress';

const D = (date: string, minutes = 10) => ({ date, minutes, sessions: 1 });
describe('progress', () => {
  it('formats local day keys and adds days across month ends', () => {
    expect(dayKey(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
    expect(addDays('2026-01-01', -1)).toBe('2025-12-31');
    expect(dayIndex('2026-01-02') - dayIndex('2026-01-01')).toBe(1);
  });
  it('counts a streak ending today or yesterday, breaking on a gap', () => {
    const days = [D('2026-03-08'), D('2026-03-09'), D('2026-03-10'), D('2026-03-06')];
    expect(streakOf(days, '2026-03-10')).toBe(3);
    expect(streakOf(days, '2026-03-11')).toBe(3); // today not yet practised
    expect(streakOf(days, '2026-03-12')).toBe(0);
    expect(streakOf([], '2026-03-10')).toBe(0);
  });
  it('lays out Monday-first weeks with future days empty', () => {
    const cal = calendar([D('2026-03-10', 25)], '2026-03-11', 2); // Wednesday
    expect(cal).toHaveLength(2);
    expect(cal[1][0]?.date).toBe('2026-03-09');
    expect(cal[1][1]?.minutes).toBe(25);
    expect(cal[1][3]).toBeNull();
    expect(cal[0][0]?.date).toBe('2026-03-02');
  });
  it('builds sparkline points', () => {
    expect(sparkPoints([0.5], 10, 10)).toBe('');
    expect(sparkPoints([0, 1], 10, 10)).toBe('0.0,10.0 10.0,0.0');
  });
  it('accumulates minutes and sessions', () => {
    const r = addToDay([D('2026-03-10', 5)], '2026-03-10', 7.5);
    expect(r).toEqual({ date: '2026-03-10', minutes: 12.5, sessions: 2 });
  });
});
