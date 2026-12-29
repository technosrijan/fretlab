import { useState } from 'preact/hooks';
import { audio } from '../../../audio/engine';
import { model } from '../../../learn/model';
import { glyphs } from '../../../ui/ChordName';
import { haptic } from '../../../ui/haptics';
import { type DegreeQuestion, DEGREE_DESC, DEGREE_LEVELS, SEMIS, makeDegreeQuestion, tonicMidi, walkHome } from './degrees';
import { Pad, SlotRow } from './Pad';
import { type AnswerProps, FunctionalEar, type Spec } from './Shell';
import { playMidis } from './sound';

const NOTE_GAP = 0.8, WALK_GAP = 0.5;
const pick = (pool: string[], previous?: string) => model.pick(pool.map((d) => `degree:${d}`), { previous: previous ? `degree:${previous}` : undefined }).slice(7);

/** Midis along a path, each step the nearest pitch to the one before. */
export function walkMidis(start: number, startDeg: string, path: string[]): number[] {
  const out = [start]; let prev = start, pd = startDeg;
  for (const d of path.slice(1)) { prev += ((SEMIS[d] - SEMIS[pd] + 18) % 12) - 6; out.push(prev); pd = d; }
  return out;
}

function Answer({ q, done, onResult }: AnswerProps<DegreeQuestion>) {
  const L = DEGREE_LEVELS[q.level - 1];
  const [picks, setPicks] = useState<string[]>([]);
  const finalize = (ps: string[]) => {
    const ok = ps.every((p, i) => p === q.degrees[i]);
    const regMidi = (i: number, d: string) => q.midis[i] - SEMIS[q.degrees[i]] + SEMIS[d];
    onResult({
      ok, items: q.degrees.map((d, i) => ({ id: `degree:${d}`, ok: ps[i] === d })),
      hero: <>{q.degrees.map((d, i) => <span key={i}>{i ? ' · ' : ''}{glyphs(d)}</span>)}</>,
      text: q.degrees.map((d) => DEGREE_DESC[d]).join(' '),
      playPicked: (at) => playMidis(ps.map((p, i) => regMidi(i, p)), at, NOTE_GAP),
      playCorrect: (at) => playMidis(q.midis, at, NOTE_GAP),
      resolution: (at) => {
        let t = at;
        q.degrees.forEach((d, i) => { const ms = walkMidis(q.midis[i], d, walkHome(d, L.mode)); playMidis(ms, t, WALK_GAP, 0.9); t += ms.length * WALK_GAP + 0.25; });
        return t - at;
      },
    });
  };
  const tap = (d: string) => {
    haptic();
    if (done) { audio.unlock(true); audio.playNote(tonicMidi(q.key) + 12 + SEMIS[d], undefined, 'guitar'); return; }
    const next = [...picks, d]; setPicks(next);
    if (next.length === q.degrees.length) finalize(next);
  };
  const state = (d: string) => (!done ? '' : q.degrees.includes(d) ? 'ok' : picks.includes(d) ? 'bad' : 'dim') as '' | 'ok' | 'bad' | 'dim';
  return (
    <>
      {q.degrees.length > 1 && <SlotRow slots={q.degrees.map((d, i) => ({ label: picks[i] ? glyphs(picks[i]) : null, state: done ? (picks[i] === d ? 'ok' : 'bad') : '', correct: glyphs(d) }))} active={Math.min(picks.length, q.degrees.length - 1)} />}
      <Pad keys={L.pool.map((d) => ({ id: d, label: <span class="numeral">{glyphs(d)}</span>, state: state(d) }))} onPick={tap} />
    </>
  );
}

const spec: Spec<DegreeQuestion> = {
  id: 'degrees', title: 'Degrees', levels: DEGREE_LEVELS.map((l) => l.name), prompt: 'Which scale degree is this note?',
  unit: 'notes', modeOf: (l) => DEGREE_LEVELS[l - 1].mode,
  make: (level, k) => makeDegreeQuestion(level, k, Math.random, pick),
  keyOf: (q) => q.key,
  play: (q, o) => playMidis(q.midis, o.at, o.slow ? NOTE_GAP / 0.6 : NOTE_GAP, o.slow ? 1.8 : 1.2),
  Answer,
};
export const DegreesScreen = ({ onBack }: { onBack: () => void }) => <FunctionalEar spec={spec} onBack={onBack} />;
