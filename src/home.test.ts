import { describe, expect, it } from 'vitest';
import { WALK, homeName, homeOf } from './learn/home';
import { addDays } from './learn/progress';
import { ALL_DEGREES, SEMIS } from './modules/ear/functional/degrees';
import { BY } from './modules/ear/qualities/data';
import { SKILLS } from './learn/skills';
import { key } from './theory/keys';
import { pc } from './theory/pitch';
import { heroOf, type Dot } from './ui/motif/hero';
import { scoreNotes } from './ui/motif/Score';

const KEYS = WALK.map((n) => key(n, 'major'));
const all = (h: ReturnType<typeof heroOf>): Dot[] => [h.big, ...h.left, ...h.right];

describe("the day's home note", () => {
  it('is D on 29 December 2026 and moves one fifth a day, across months, years and leap days', () => {
    expect(homeName(homeOf('2026-12-29'))).toBe('D');
    for (let d = '2026-12-29', i = 0; i < 800; i++, d = addDays(d, 1)) expect((pc(homeOf(addDays(d, 1)).tonic) - pc(homeOf(d).tonic) + 12) % 12).toBe(7);
    expect(homeOf('2026-12-29')).toEqual(homeOf('2027-01-10'));       // round again after twelve days
  });
});

describe('what is drawn is what sounds', () => {
  it('every number stands for its own note, in all twelve keys', () => {
    for (const k of KEYS) for (const kind of ['degree', 'bass', 'think', 'sing:degree']) for (const d of ALL_DEGREES) {
      const h = heroOf(kind === 'degree' ? 'degrees' : kind === 'bass' ? 'bass' : kind === 'think' ? 'think' : 'sing', { id: `${kind}:${d}` }, k);
      expect(h.big.label).toBe(d);
      for (const x of all(h)) { expect(x.pc).toBe((pc(k.tonic) + SEMIS[x.label]) % 12); expect(x.midis.map((m) => m % 12)).toEqual([x.pc]); }
      const low = h.left.map((x) => x.midis[0]), high = h.right.map((x) => x.midis[0]);
      expect([...low, h.big.midis[0], ...high]).toEqual([...low, h.big.midis[0], ...high].sort((a, b) => a - b));
      expect(low.length + high.length).toBeGreaterThanOrEqual(4);
    }
  });
  it('chords show their root colour and sound every note drawn around them', () => {
    for (const k of KEYS) {
      for (const t of ['I', 'ii7', 'V7', 'vi', 'IV', '♭VII', 'V7/ii', 'iv', 'vii°7', 'iiø7']) {
        const h = heroOf('progressions', { id: `prog:${t}` }, k);
        expect(h.big.label, t).toBe(t); expect(h.big.midis[0] % 12).toBe(h.big.pc);
        for (const x of [...h.left, ...h.right]) { expect(x.pc).toBe((pc(k.tonic) + SEMIS[x.label]) % 12); expect(h.big.midis).toContain(x.midis[0]); }
      }
      for (const q of Object.values(BY)) { const h = heroOf('qualities', { id: `quality:${q.id}` }, k); expect(h.big.label).toBe(q.name); expect(h.big.pc).toBe(pc(k.tonic)); }
    }
  });
  it('has something to draw for every skill, seen or not, and for ids it does not know', () => {
    for (const s of SKILLS) for (const item of [undefined, { id: 'neck:morph:maj7>7' }, { id: 'think:line' }, { id: 'neck:note:F#' }, { id: 'neck:shell:m7b5:S5' }, { id: 'sing:chordtone:3' }]) expect(heroOf(s, item, KEYS[2]).big.midis.length).toBeGreaterThan(0);
  });
  it('the small scores sound the numbers they show', () => {
    for (const k of KEYS) for (const s of SKILLS) for (const n of scoreNotes(s, k)) expect(n.midi % 12).toBe((pc(k.tonic) + SEMIS[n.label]) % 12);
  });
});
