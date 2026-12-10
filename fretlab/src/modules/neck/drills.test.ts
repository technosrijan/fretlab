import { describe, expect, it } from 'vitest';
import { TUNING } from '../../guitar/tuning';
import { chordPcs } from '../../theory/chords';
import { DRILL_IDS, type DrillId, advances, checkBuild, itemsFor, makePrompt, newFindState, tapFind, toggleTap } from './drills';

function rngSeed(seed: number) { let s = seed; return () => { s = (s * 1664525 + 1013904223) % 4294967296; return s / 4294967296; }; }
const pcAt = (p: { string: number; fret: number }) => (TUNING[p.string] + p.fret) % 12;

describe('every drill at every level makes a solvable prompt', () => {
  for (const drill of DRILL_IDS) {
    it(drill, () => {
      for (const level of [1, 2, 3]) {
        const ids = itemsFor(drill, level);
        expect(ids.length).toBeGreaterThan(0);
        for (const id of ids) {
          for (let seed = 1; seed <= 6; seed++) {
            const p = makePrompt(drill, level, id, rngSeed(seed * 97 + level));
            expect(p.text.length).toBeGreaterThan(5);
            expect(p.text).not.toContain('!');
            if (p.kind === 'find-all') expect(p.all.length).toBeGreaterThan(0);
            else {
              expect(p.alternatives.length, `${id} seed ${seed}`).toBeGreaterThan(0);
              expect(p.alternatives.every((a) => a.length === p.needed), `${id} needed`).toBe(true);
            }
          }
        }
      }
    });
  }
});

describe('note finder', () => {
  it('level 1 limits to the two low strings, frets 0–12, all the right notes', () => {
    const p = makePrompt('note', 1, 'neck:note:C', rngSeed(1));
    expect(p.all.every((x) => x.string <= 1 && x.fret <= 12 && pcAt(x) === 0)).toBe(true);
    expect(p.all.length).toBe(2);                       // low E fret 8, A string fret 3
  });
  it('all positions tapped without a miss succeeds; 3 misses end it', () => {
    const p = makePrompt('note', 2, 'neck:note:C', rngSeed(1));
    const s = newFindState();
    p.all.forEach((x) => expect(tapFind(p, s, x)).toBe('hit'));
    expect(s.done && s.ok).toBe(true);
    const t = newFindState();
    expect(tapFind(p, t, { string: 0, fret: 1 })).toBe('miss');
    expect(tapFind(p, t, { string: 0, fret: 2 })).toBe('miss');
    expect(t.done).toBe(false);
    expect(tapFind(p, t, { string: 0, fret: 3 })).toBe('miss');
    expect(t.done && !t.ok).toBe(true);
    expect(tapFind(p, t, p.all[0])).toBe('ended');
  });
  it('a duplicate tap is ignored, and one miss spoils the run even if finished', () => {
    const p = makePrompt('note', 1, 'neck:note:G', rngSeed(1));
    const s = newFindState();
    tapFind(p, s, p.all[0]);
    expect(tapFind(p, s, p.all[0])).toBe('dup');
    tapFind(p, s, { string: 0, fret: 1 });
    p.all.slice(1).forEach((x) => tapFind(p, s, x));
    expect(s.done).toBe(true);
    expect(s.ok).toBe(false);
  });
});

describe('degree finder', () => {
  it('targets the right degree inside the 5-fret window', () => {
    const p = makePrompt('degree', 2, 'neck:degree:♭7', rngSeed(5), 'Bb');
    expect(p.text).toMatch(/Find ♭7 in B♭ major, frets \d+–\d+/);
    const m = /frets (\d+)–(\d+)/.exec(p.text)!;
    expect(p.all.every((x) => x.fret >= +m[1] && x.fret <= +m[2] && pcAt(x) === 8)).toBe(true);   // B♭ + ♭7 = A♭
  });
});

describe('shell builder', () => {
  it('accepts a real shell and rejects a wrong one', () => {
    const p = makePrompt('shell', 1, 'neck:shell:m7:S5', rngSeed(3), 'Eb');
    expect(p.text).toBe('Build vi7 in E♭, root on string 5'.replace('vi7', p.text.split(' ')[1]));
    const alt = p.alternatives[0];
    expect(checkBuild(p, alt).ok).toBe(true);
    expect(checkBuild(p, alt.slice(0, 2)).ok).toBe(false);
    const wrong = alt.map((x, i) => (i === 1 ? { ...x, fret: x.fret + 1 } : x));
    const r = checkBuild(p, wrong);
    expect(r.ok).toBe(false);
    expect(r.correct.length).toBe(3);
  });
  it('shell tones are the chord tones', () => {
    const p = makePrompt('shell', 1, 'neck:shell:maj7:S6', rngSeed(2));
    const allowed = new Set(chordPcs(p.chord!));
    p.alternatives.forEach((a) => a.forEach((x) => expect(allowed.has(pcAt(x))).toBe(true)));
  });
});

describe('quality morph', () => {
  it('maj7 → 7 moves exactly one note down a semitone', () => {
    const p = makePrompt('morph', 1, 'neck:morph:maj7>7', rngSeed(4));
    expect(p.needed).toBe(1);
    const moved = p.alternatives[0][0];
    const old = p.given.find((g) => g.string === moved.string)!;
    expect(old.fret - moved.fret).toBe(1);
  });
  it('maj7 → m7 moves two notes', () => {
    expect(makePrompt('morph', 2, 'neck:morph:maj7>m7', rngSeed(4)).needed).toBe(2);
  });
});

describe('interval map', () => {
  it('accepted frets carry the right pitch class and stay near the root', () => {
    for (let seed = 1; seed < 20; seed++) {
      const p = makePrompt('interval', 1, 'neck:degree:♭3', rngSeed(seed));
      const root = p.given[0];
      const rootPc = pcAt(root);
      p.alternatives.forEach(([x]) => { expect(pcAt(x)).toBe((rootPc + 3) % 12); expect(Math.abs(x.fret - root.fret)).toBeLessThanOrEqual(4); });
    }
  });
});

describe('drop-2 inversions', () => {
  it('asks for four notes on one string set', () => {
    const p = makePrompt('drop2', 1, 'neck:shell:m7:S5:inv2', rngSeed(8));
    expect(p.needed).toBe(4);
    expect(p.text).toMatch(/2nd inversion, strings (4–3–2–1|5–4–3–2)/);
  });
});

describe('taps and progression', () => {
  it('toggleTap keeps one note per string', () => {
    let t = toggleTap([], { string: 1, fret: 3 });
    t = toggleTap(t, { string: 1, fret: 5 });
    expect(t).toEqual([{ string: 1, fret: 5 }]);
    t = toggleTap(t, { string: 1, fret: 5 });
    expect(t).toEqual([]);
  });
  it('8 of 10 advances a level', () => { expect(advances(8)).toBe(true); expect(advances(7)).toBe(false); });
  it('ids are the documented shape', () => {
    for (const id of DRILL_IDS as DrillId[]) for (const i of itemsFor(id, 1)) expect(i.startsWith('neck:')).toBe(true);
  });
});
