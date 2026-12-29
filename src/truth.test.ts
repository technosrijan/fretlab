/** The notes that are played must be the notes the answer names. Every level, every key, every chord type. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { audio, type NoteSpec } from './audio/engine';
import { cadenceChords, chordSteps, earVoicings, playCadence, specsFor } from './modules/ear/functional/sound';
import { BASS_LEVELS, makeBassQuestion } from './modules/ear/functional/bass';
import { PROG_LEVELS, makeProgQuestion, tokenText } from './modules/ear/functional/progressions';
import { MAJOR_KEY_NAMES, MINOR_KEY_NAMES, SEMIS, keyFromName } from './modules/ear/functional/degrees';
import { previewVoicing, stepsFor, voicingsForSlots } from './modules/lab/playback';
import { drop2, drop3, essentialPcs, playable, rooted } from './guitar/voicings';
import { type Family, type Voicing, toMidi } from './guitar/fretboard';
import { QUALITIES } from './theory/qualities';
import { type Chord, chord, chordName, chordPcs } from './theory/chords';
import { spellPc } from './theory/spelling';
import { pc } from './theory/pitch';
import { ALL } from './modules/ear/qualities/data';
import { midisFor } from './modules/ear/qualities/logic';
import { DRILL_IDS, checkBuild, itemsFor, makePrompt } from './modules/neck/drills';
import { analyze } from './theory/analyze';
import { statusTag } from './modules/lab/tags';

const seeded = (s = 1) => () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
const picker = (r: () => number) => (pool: string[], prev?: string) => { const p = pool.length > 1 ? pool.filter((x) => x !== prev) : pool; return p[Math.floor(r() * p.length)]; };
const low = (n: NoteSpec[]) => Math.min(...n.map((x) => x.midi)) % 12;
const pcs = (n: NoteSpec[]) => new Set(n.map((x) => x.midi % 12));
const midis = (v: Voicing) => toMidi(v).map((x) => x.midi);
const says = (c: Chord, played: Set<number>, what: string) => {
  for (const p of essentialPcs(c)) expect(played.has(p), `${what}: ${chordName(c)} is missing pitch class ${p}`).toBe(true);
  const ok = new Set([...chordPcs(c), ...(c.bass ? [pc(c.bass)] : [])]);
  for (const p of played) expect(ok.has(p), `${what}: ${chordName(c)} has a wrong note ${p}`).toBe(true);
};
const FAMILIES: Family[] = ['shell', 'drop2', 'drop3', 'triad', 'caged', 'rooted'];
const everyChord = QUALITIES.flatMap((q) => Array.from({ length: 12 }, (_, r) => chord(spellPc(r), q.id)));

afterEach(() => vi.restoreAllMocks());

describe('ear exercises', () => {
  it('Bass: the lowest note played is the answer, at every level in every key', () => {
    const r = seeded(11);
    for (let lv = 1; lv <= BASS_LEVELS.length; lv++) for (const name of MAJOR_KEY_NAMES) for (let i = 0; i < 12; i++) {
      const k = keyFromName(name, 'major');
      const q = makeBassQuestion(lv, k, picker(r));
      for (const bassOnly of [false, true]) {
        const { steps } = chordSteps(q.chords, 2, 72, { bassOnly });
        expect(steps.length).toBe(q.answers.length);
        steps.forEach((s, j) => expect(low(s.specs), `level ${lv}, ${name}, ${q.numerals[j]}`).toBe((pc(k.tonic) + SEMIS[q.answers[j]]) % 12));
        if (!bassOnly) steps.forEach((s, j) => says(q.chords[j], pcs(s.specs), `Bass level ${lv}`));
      }
    }
  });
  it('Progressions: every chord sounds complete over its own root, at every level in every key', () => {
    const r = seeded(7);
    for (let lv = 1; lv <= PROG_LEVELS.length; lv++) for (const name of PROG_LEVELS[lv - 1].mode === 'major' ? MAJOR_KEY_NAMES : MINOR_KEY_NAMES) for (let i = 0; i < 12; i++) {
      const q = makeProgQuestion(lv, keyFromName(name, PROG_LEVELS[lv - 1].mode), r, picker(r));
      chordSteps(q.chords, q.beats, 72, {}).steps.forEach((s, j) => {
        expect(low(s.specs), `level ${lv}, ${name}, ${q.tokens[j]}`).toBe(pc(q.chords[j].bass ?? q.chords[j].root));
        says(q.chords[j], pcs(s.specs), `Progressions level ${lv}`);
      });
    }
  });
  it('the cadence walks 1, 4, 5, 1 in the bass in every key', () => {
    let calls: NoteSpec[][] = [];
    vi.spyOn(audio, 'scheduleNotes').mockImplementation((n) => { calls.push(n); return { onset: 0, total: 1, tone: 'guitar' }; });
    for (const mode of ['major', 'minor'] as const) for (const name of mode === 'major' ? MAJOR_KEY_NAMES : MINOR_KEY_NAMES) {
      const k = keyFromName(name, mode), t = pc(k.tonic);
      calls = []; playCadence(k, 0);
      expect(calls.map(low), `${name} ${mode}`).toEqual([t, (t + 5) % 12, (t + 7) % 12, t]);
      calls.forEach((n, i) => says(cadenceChords(k)[i], pcs(n), 'cadence'));
    }
  });
  it('the bass stays on the two low strings, where it can be followed', () => {
    for (const c of everyChord) { const v = earVoicings([c])[0]; expect(v.frets[0] !== null || v.frets[1] !== null, chordName(c)).toBe(true); expect(Math.min(...specsFor(v).map((n) => n.midi))).toBeLessThanOrEqual(57); }
  });
});

describe('chord sounds everywhere else', () => {
  it('every chord type in every family sounds the notes that name it', () => {
    for (const c of everyChord) for (const f of FAMILIES) {
      const all = playable(c, f);
      expect(all.length, `${chordName(c)} ${f}`).toBeGreaterThan(0);
      for (const v of all) says(c, new Set(midis(v).map((m) => m % 12)), f);
    }
  });
  it('Lab previews and progressions never fall silent or skip a chord, and a slash chord keeps its bass', () => {
    for (const f of FAMILIES) {
      for (const c of everyChord) expect(previewVoicing(c, f), `${chordName(c)} ${f}`).not.toBeNull();
      const slots = QUALITIES.map((q, i) => ({ chord: chord(spellPc((i * 5) % 12), q.id), beats: 4 }));
      expect(stepsFor(slots, f).length).toBe(slots.length);
    }
    const slash = everyChord.flatMap((c) => chordPcs(c).slice(1).map((b) => chord(c.root, c.quality, spellPc(b))));
    for (const c of slash) expect(Math.min(...midis(voicingsForSlots([{ chord: c, beats: 4 }], 'shell')[0]!)) % 12, chordName(c)).toBe(pc(c.bass!));
  });
  it('Qualities: all chord types differ by ear at one root, on piano and as guitar grips', () => {
    for (let root = 48; root < 60; root++) {
      const guitar = new Map<string, string>(), piano = new Map<string, string>();
      for (const qid of ALL) {
        const id = QUALITIES.find((x) => x.chordlabId === qid)!.id;
        const v = rooted(chord(spellPc(root % 12), id))[0];
        expect(Math.min(...midis(v)) % 12).toBe(root % 12);
        const g = [...new Set(midis(v).map((m) => (m - root + 120) % 12))].sort().join(), p = midisFor(qid, root).map((m) => m - root).join();
        expect(guitar.has(g), `${qid} and ${guitar.get(g)} are the same grip`).toBe(false); guitar.set(g, qid);
        expect(piano.has(p), `${qid} and ${piano.get(p)} are the same chord`).toBe(false); piano.set(p, qid);
      }
    }
  });
  it('rooted grips fit a hand', () => {
    for (const c of everyChord) for (const v of rooted(c)) { expect(v.span).toBeLessThanOrEqual(4); expect(v.frets.every((f) => f === null || (f >= 0 && f <= 15))).toBe(true); expect(midis(v).length).toBeLessThanOrEqual(5); }
  });
});

describe('names match notes', () => {
  it('a drop-2 or drop-3 inversion is named by the note in its bass', () => {
    for (const q of ['maj7', 'm7', '7', 'm7b5', 'dim7']) for (let r = 0; r < 12; r++) {
      const c = chord(spellPc(r), q), order = chordPcs(c);
      for (const v of [...drop2(c), ...drop3(c)]) expect(Math.min(...midis(v)) % 12, `${chordName(c)} inversion ${v.inversion}`).toBe(order[v.inversion]);
    }
  });
  it('secondary dominants keep their name', () => {
    const k = keyFromName('C', 'major');
    expect(['V7/ii', 'V7/V', 'V7/vi', 'bVII', 'ii7', 'viiø7'].map((t) => tokenText(k, t))).toEqual(['V7/ii', 'V7/V', 'V7/vi', '♭VII', 'ii7', 'viiø7']);
  });
  it('a chord with nothing after it is not said to resolve', () => {
    const k = keyFromName('C', 'major');
    const tag = (cs: Chord[]) => statusTag(analyze(k, cs)[0]);
    const A7 = chord(spellPc(9), '7');
    expect(tag([A7])).toBe('V7/ii');
    expect(tag([A7, chord(spellPc(2), 'm7')])).toBe('V7/ii → RESOLVES');
  });
});

describe('drills', () => {
  it('every prompt can be finished, by a tap, and its answer is the chord it names', () => {
    for (const d of DRILL_IDS) for (const lv of [1, 2, 3]) for (const id of itemsFor(d, lv)) for (let s = 1; s <= 25; s++) {
      const p = makePrompt(d, lv, id, seeded(s * 7919));
      expect(p.needed, `${p.text}`).toBeGreaterThan(0);
      expect(p.explain, p.text).not.toMatch(/undefined|chromatic note|♭b|null/);
      if (p.kind !== 'build') continue;
      for (const alt of p.alternatives) {
        expect(alt.length, p.text).toBe(p.needed);
        expect(new Set(alt.map((x) => x.string)).size, p.text).toBe(alt.length);
        expect(checkBuild(p, alt).ok).toBe(true);
      }
      if (p.playVoicing && p.chord) says({ ...p.chord }, new Set(midis(p.playVoicing).map((m) => m % 12)), p.text);
    }
  });
});
