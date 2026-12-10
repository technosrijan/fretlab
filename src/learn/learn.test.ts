import { describe, expect, it } from 'vitest';
import { DAY_MS, applyOutcome, mastery, newItem, weight } from './items';
import { LearningModel } from './model';
import { planSession } from './sessionPlan';
import { skillOf } from './skills';

describe('skillOf', () => {
  it('maps every documented id shape', () => {
    for (const [id, s] of [['degree:♭3', 'degrees'], ['quality:m7b5', 'qualities'], ['bass:4', 'bass'], ['prog:♭VII', 'progressions'], ['neck:note:C', 'neck'], ['neck:degree:♭7', 'neck'], ['neck:shell:m7:S5', 'neck'], ['neck:morph:maj7>7', 'neck'], ['sing:degree:5', 'sing'], ['sing:chordtone:3', 'sing']] as const) expect(skillOf(id)).toBe(s);
    expect(() => skillOf('nope:1')).toThrow();
  });
});

describe('ewma and Leitner box', () => {
  it('starts at 0.5, box 1', () => { const it = newItem('degree:5'); expect([it.ewma, it.box, it.n]).toEqual([0.5, 1, 0]); });
  it('correct: ewma += 0.25(1 − ewma), box + 1 up to 5', () => {
    let it = newItem('degree:5');
    it = applyOutcome(it, true, 1, 1000);
    expect(it.ewma).toBeCloseTo(0.625, 9);
    expect(it.box).toBe(2);
    for (let i = 0; i < 10; i++) it = applyOutcome(it, true);
    expect(it.box).toBe(5);
    expect(it.streak).toBe(11);
  });
  it('wrong: ewma falls, box resets to 1', () => {
    let it = applyOutcome(applyOutcome(newItem('degree:5'), true), true);
    it = applyOutcome(it, false);
    expect(it.box).toBe(1);
    expect(it.streak).toBe(0);
    expect(it.ewma).toBeCloseTo(0.71875 * 0.75, 9);
  });
  it('half credit: ewma moves toward 0.5, box unchanged', () => {
    let it = { ...newItem('degree:5'), ewma: 1, box: 3 };
    it = applyOutcome(it, true, 0.5);
    expect(it.ewma).toBeCloseTo(0.875, 9);
    expect(it.box).toBe(3);
  });
});

describe('picker weight and mastery', () => {
  it('formula', () => {
    const now = 10 * DAY_MS;
    const it = { ...newItem('degree:5'), ewma: 0.2, box: 3, lastSeen: now - 2 * DAY_MS };
    expect(weight(it, now)).toBeCloseTo(0.5 + 1.5 * 0.8 + 0.5 * Math.min(1, 2 / 4), 9);
    expect(weight(it, now, true)).toBeCloseTo(weight(it, now) * 0.35, 9);
    expect(weight(newItem('degree:5'), now)).toBeCloseTo(0.5 + 0.75 + 0.5, 9); // never seen → recency term 1
  });
  it('mastery counts items with n < 3 as 0.5', () => {
    const a = { ...newItem('degree:1'), n: 5, ewma: 0.9 };
    const b = { ...newItem('degree:2'), n: 2, ewma: 0.1 };
    expect(mastery([a, b])).toBeCloseTo((0.9 + 0.5) / 2, 9);
  });
});

describe('picker over a simulated 200-answer run', () => {
  function seeded(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
  it('favours weak items', () => {
    const rand = seeded(42);
    const m = new LearningModel();
    const ids = ['degree:1', 'degree:2', 'degree:♭3', 'degree:3', 'degree:4', 'degree:5', 'degree:♭6', 'degree:6'];
    const weak = new Set(['degree:♭3', 'degree:♭6']);
    const counts: Record<string, number> = {};
    let prev: string | undefined;
    let now = 1_000_000;
    for (let i = 0; i < 200; i++) {
      const id = m.pick(ids, { previous: prev, rand, now });
      counts[id] = (counts[id] ?? 0) + 1;
      m.report(id, rand() < (weak.has(id) ? 0.35 : 0.95), 1, now);
      prev = id; now += 20_000;
    }
    const weakShare = [...weak].reduce((a, id) => a + (counts[id] ?? 0), 0) / 200;
    expect(weakShare).toBeGreaterThan(2 / 8 + 0.1);   // uniform would be 25%
    expect(m.get('degree:♭3').ewma).toBeLessThan(m.get('degree:1').ewma);
  });
  it('does not repeat the previous item back to back more than rarely', () => {
    const m = new LearningModel();
    const ids = ['degree:1', 'degree:2', 'degree:3', 'degree:4'];
    let prev: string | undefined; let repeats = 0;
    let s = 7; const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    for (let i = 0; i < 400; i++) { const id = m.pick(ids, { previous: prev, rand }); if (id === prev) repeats++; prev = id; }
    expect(repeats / 400).toBeLessThan(0.12);
  });
  it('key picker favours the least practised', () => {
    const m = new LearningModel();
    const keys = ['C', 'G', 'D'];
    m.keyExposure = { C: 20, G: 20, D: 0 };
    let s = 3; const rand = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
    const n = { C: 0, G: 0, D: 0 } as Record<string, number>;
    for (let i = 0; i < 300; i++) n[m.pickKey(keys, rand)]++;
    expect(n.D).toBeGreaterThan(n.C * 3);
  });
});

describe('session planner', () => {
  const mastery = { degrees: 0.7, qualities: 0.6, bass: 0.4, progressions: 0.5, neck: 0.8, sing: 0.5 };
  it('25 min: template shares, exact total, weakest +5 from strongest', () => {
    const b = planSession({ minutes: 25, mastery, micAllowed: true, bassLevel: 1, dayIndex: 1 });
    expect(b.reduce((a, x) => a + x.minutes, 0)).toBe(25);
    expect(b.map((x) => x.skill)).toEqual(['degrees', 'neck', 'qualities', 'bass', 'sing']);
    const by = Object.fromEntries(b.map((x) => [x.skill, x.minutes]));
    expect(by.bass).toBe(6 + 5);          // 24% of 25, plus 5 as the weakest skill
    expect(by.neck).toBe(2);              // the strongest gave up 4 (keeps 2) …
    expect(by.degrees).toBe(4);           // … and the next strongest gave 1
  });
  it('without the mic, Sing time goes to Degrees', () => {
    const b = planSession({ minutes: 25, mastery, micAllowed: false, bassLevel: 1, dayIndex: 1 });
    expect(b.find((x) => x.skill === 'sing')).toBeUndefined();
    expect(b.reduce((a, x) => a + x.minutes, 0)).toBe(25);
  });
  it('Bass until level 4, then alternates with Progressions', () => {
    expect(planSession({ minutes: 25, mastery, micAllowed: true, bassLevel: 3, dayIndex: 4 }).some((x) => x.skill === 'bass')).toBe(true);
    const even = planSession({ minutes: 25, mastery, micAllowed: true, bassLevel: 4, dayIndex: 4 }).map((x) => x.skill);
    const odd = planSession({ minutes: 25, mastery, micAllowed: true, bassLevel: 4, dayIndex: 5 }).map((x) => x.skill);
    expect(even).toContain('bass'); expect(odd).toContain('progressions');
  });
  it('works for 10, 15 and 40 minutes', () => {
    for (const minutes of [10, 15, 40] as const) {
      const b = planSession({ minutes, mastery, micAllowed: true, bassLevel: 1, dayIndex: 1 });
      expect(b.reduce((a, x) => a + x.minutes, 0)).toBe(minutes);
      expect(b.every((x) => x.minutes >= 1)).toBe(true);
    }
  });
});
