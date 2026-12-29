import { useState } from 'preact/hooks';
import { audio } from '../../../audio/engine';
import { model } from '../../../learn/model';
import { glyphs } from '../../../ui/ChordName';
import { Numeral } from '../../../ui/Numeral';
import { haptic } from '../../../ui/haptics';
import { numeral } from '../../../theory/numerals';
import { BASS_LEVELS, type BassQuestion, makeBassQuestion, tokenDegree } from './bass';
import { SEMIS, tonicMidi } from './degrees';
import { Pad, SlotRow } from './Pad';
import { type AnswerProps, FunctionalEar, type Spec } from './Shell';
import { chordSteps, seq } from './sound';

const BPM = 72;
const beatsFor = (level: number) => (level >= 4 ? 4 : 2);
/** Choose the bass note first, by what is missed most, then any chord that puts it in the bass. */
export const pickBass = (pool: string[], previous?: string, rand: () => number = Math.random) => {
  const id = (t: string) => `bass:${tokenDegree(t)}`;
  const want = model.pick([...new Set(pool.map(id))], { previous: previous ? id(previous) : undefined, rand });
  const fits = pool.filter((t) => id(t) === want);
  return fits[Math.floor(rand() * fits.length)];
};

function Answer({ q, done, playhead, onResult, hintUsed }: AnswerProps<BassQuestion>) {
  const L = BASS_LEVELS[q.level - 1];
  const [vals, setVals] = useState<(string | null)[]>(q.chords.map(() => null));
  const [sel, setSel] = useState(0);
  const filled = vals.every(Boolean);
  const tap = (d: string) => {
    haptic();
    if (done) { audio.unlock(true); audio.playNote(tonicMidi(q.key) - 12 + SEMIS[d] + 12, undefined, 'guitar'); return; }
    const next = vals.slice(); next[sel] = d; setVals(next);
    const nx = next.findIndex((v, i) => i > sel && !v); setSel(nx >= 0 ? nx : next.findIndex((v) => !v) >= 0 ? next.findIndex((v) => !v) : sel);
  };
  const submit = () => {
    const ps = vals as string[];
    const ok = ps.every((p, i) => p === q.answers[i]);
    const beats = beatsFor(q.level);
    onResult({
      ok, items: q.answers.map((a, i) => ({ id: `bass:${a}`, ok: ps[i] === a })),
      hero: <>{q.chords.map((c, i) => <span key={i}>{i ? ' – ' : ''}<Numeral n={numeral(q.key, c)} />{c.bass ? <span class="numeral">/{glyphs(q.answers[i])}</span> : null}</span>)}</>,
      text: `Bass line: ${q.answers.join(' – ')}.`,
      playPicked: (at) => { const { total, steps } = chordSteps(q.chords, beats, BPM, { bassOnly: true }); const picked = ps.map((p) => ({ specs: [{ midi: 40 + ((tonicMidi(q.key) + SEMIS[p] - 40) % 12), string: 0 }], t: 0, dur: 1 })); picked.forEach((s, i) => { s.t = steps[i].t; s.dur = steps[i].dur; }); seq.start(picked, total, { at, loop: false }); return total; },
      playCorrect: (at) => { const { total, steps } = chordSteps(q.chords, beats, BPM, { bassOnly: false }); seq.start(steps, total, { at, loop: false }); return total; },
      resolution: (at) => { const { total, steps } = chordSteps(q.chords, beats, BPM, { bassOnly: false }); seq.start(steps, total, { at, loop: false }); return total; },
    });
  };
  return (
    <>
      <SlotRow active={sel} playhead={done ? playhead : undefined} onSelect={done ? undefined : setSel}
        slots={q.chords.map((_, i) => ({ label: vals[i] ? glyphs(vals[i]!) : null, state: done ? (vals[i] === q.answers[i] ? 'ok' : 'bad') : '', correct: glyphs(q.answers[i]) }))} />
      <Pad keys={L.pad.map((d) => ({ id: d, label: <span class="numeral">{glyphs(d)}</span>, state: done ? (q.answers.includes(d) ? 'ok' : vals.includes(d) ? 'bad' : 'dim') : '' }))} onPick={tap} />
      {!done && <button class="btn primary" id="f-submit" style="width:100%;margin-top:var(--s2)" disabled={!filled} onClick={submit}>Check</button>}
      {hintUsed && !done && <p class="hint" style="margin:var(--s1) 0 0">A correct answer after hearing the bass alone counts half.</p>}
    </>
  );
}

const spec: Spec<BassQuestion> = {
  id: 'bass', title: 'Bass', levels: BASS_LEVELS.map((l) => l.name), prompt: 'Name the bass note of each chord, as a degree of the key.',
  unit: 'bass notes', modeOf: () => 'major', bassOnly: true,
  make: (level, k) => makeBassQuestion(level, k, pickBass),
  keyOf: (q) => q.key,
  play: (q, o) => {
    const bpm = o.slow ? BPM * 0.6 : BPM;
    const { steps, total } = chordSteps(q.chords, beatsFor(q.level), bpm, { bassOnly: o.bassOnly });
    seq.start(steps, total, { at: o.at, loop: false, dir: o.slow ? 'arp' : 'down' });
    return total;
  },
  Answer,
};
export const BassScreen = ({ onBack }: { onBack: () => void }) => <FunctionalEar spec={spec} onBack={onBack} />;
