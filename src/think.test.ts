/** In your head: what plays is always what the answer says it is. */
import { describe, expect, it } from 'vitest';
import { TUNING } from './guitar/tuning';
import { chordPcs } from './theory/chords';
import { MAJOR_KEY_NAMES, SEMIS, keyFromName, tonicMidi } from './modules/ear/functional/degrees';
import { THINK_LEVELS, makeThink, stageAt, thinkBar, timingFor } from './modules/ear/functional/think';
import { specsFor, earVoicings } from './modules/ear/functional/sound';

let s = 5; const rnd = () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; };
const pick = (pool: string[], prev?: string) => { const p = pool.filter((x) => x !== prev); return p[Math.floor(rnd() * p.length)]; };
const each = (level: number, f: (q: ReturnType<typeof makeThink>, name: string) => void, n = 200) => {
  for (const name of MAJOR_KEY_NAMES) for (let i = 0; i < n; i++) f(makeThink(level, keyFromName(name, 'major'), rnd, pick), name);
};
const inScale = (home: number, m: number) => [0, 2, 4, 5, 7, 9, 11].includes((((m - home) % 12) + 12) % 12);

describe('In your head', () => {
  for (const level of [1, 2]) it(`${THINK_LEVELS[level - 1].name}: the note is lower, the same or higher exactly when the answer says so, in all twelve keys`, () => {
    const count: Record<string, number> = {};
    each(level, (q) => {
      if (q.kind !== 'note') throw new Error();
      expect(q.home).toBe(tonicMidi(q.key));
      expect(q.target).toBe(q.home + (q.degree === '1' ? 12 : SEMIS[q.degree]));
      expect(Math.sign(q.probe - q.target)).toBe({ lower: -1, same: 0, higher: 1 }[q.answer]);
      expect(inScale(q.home, q.probe)).toBe(true); expect((q.probe - q.home) % 12).toBe(SEMIS[q.probeDegree]);
      expect(q.probe).toBeGreaterThanOrEqual(q.home); expect(q.probe).toBeLessThanOrEqual(q.home + 17);
      count[q.answer] = (count[q.answer] ?? 0) + 1;
    });
    const n = Object.values(count).reduce((a, b) => a + b, 0);
    for (const k of ['lower', 'same', 'higher']) expect(count[k] / n).toBeCloseTo(1 / 3, 1);
  });
  it('Chords: "That\'s it" only when it is that chord, and a different chord has different notes', () => {
    let same = 0, n = 0;
    each(3, (q) => {
      if (q.kind !== 'chord') throw new Error();
      n++; if (q.answer === 'same') same++;
      const a = [...chordPcs(q.chord)].sort().join(), b = [...chordPcs(q.heard)].sort().join();
      expect(a === b).toBe(q.answer === 'same');
      expect(new Set(specsFor(earVoicings([q.heard])[0]).map((x) => x.midi % 12)).size).toBeGreaterThan(2);
    }, 60);
    expect(same / n).toBeCloseTo(0.5, 1);
  });
  it('A bass line: exactly one note is changed, it is the one the answer names, and all of it fits the low strings', () => {
    const at = [0, 0, 0, 0]; let n = 0;
    each(4, (q) => {
      if (q.kind !== 'line') throw new Error();
      const diff = q.midis.map((m, i) => (m !== q.heard[i] ? i : -1)).filter((i) => i >= 0);
      expect(diff).toEqual([q.answer]); at[q.answer]++; n++;
      q.midis.forEach((m, i) => expect(m).toBe(q.home + SEMIS[q.degrees[i]]));
      q.heard.forEach((m, i) => expect(m).toBe(q.home + SEMIS[q.heardDegrees[i]]));
      for (const m of [...q.midis, ...q.heard]) { expect(m).toBeGreaterThanOrEqual(40); expect(m).toBeLessThanOrEqual(62); }
    });
    for (const x of at) expect(x / n).toBeCloseTo(0.25, 1);
  });
  it('gives silence before the sound and a short window after it', () => {
    for (const kind of ['note', 'chord', 'line'] as const) {
      const t = timingFor(kind, 10);
      expect(t.sound - t.quiet).toBeGreaterThanOrEqual(2.5); expect(t.end - t.sound).toBeLessThan(10);
      expect([10.1, t.quiet + 0.1, t.sound + 0.1, t.end + 0.1].map((x) => stageAt(t, x))).toEqual(['home', 'think', 'answer', 'late']);
    }
  });
  it('a lucky round is rare at every level', () => {
    const choose = (a: number, b: number): number => (b === 0 ? 1 : (choose(a - 1, b - 1) * a) / b);
    const ways = { note: 3, chord: 2, line: 4 };
    THINK_LEVELS.forEach((L, i) => {
      const need = Math.ceil(10 * thinkBar(i + 1)), p = 1 / ways[L.kind];
      let luck = 0; for (let k = need; k <= 10; k++) luck += choose(10, k) * p ** k * (1 - p) ** (10 - k);
      expect(luck, L.name).toBeLessThan(0.012);
    });
  });
  it('draws every note where it is really played', async () => {
    Object.assign(globalThis, { matchMedia: () => ({ matches: false, addEventListener() {} }) });
    const { initStore } = await import('./store/persist'); const { MemoryStore } = await import('./store/db'); await initStore(new MemoryStore());
    const { dotsFor, explain } = await import('./modules/ear/functional/ThinkScreen');
    for (const level of [1, 2, 3, 4]) each(level, (q) => {
      const v = dotsFor(q); expect(v, JSON.stringify(q)).not.toBeNull();
      for (const d of v!.dots) { expect((TUNING[d.string] + d.fret) % 12).toBe(d.pc); expect(d.fret).toBeLessThanOrEqual(15); if (d.fret) { expect(d.fret).toBeGreaterThanOrEqual(v!.base); expect(d.fret).toBeLessThan(Math.max(1, v!.base) + 5); } }
      const midis = v!.dots.map((d) => TUNING[d.string] + d.fret);
      if (q.kind === 'note') { expect(midis).toContain(q.target); expect(midis).toContain(q.probe); expect(v!.dots.filter((d) => d.ring).length).toBeLessThanOrEqual(1); }
      if (q.kind === 'line') for (const m of q.midis) expect(midis).toContain(m);
      expect(explain(q).length).toBeGreaterThan(10);
    }, 40);
  });
});
