import { useState } from 'preact/hooks';
import { model } from '../../../learn/model';
import { Numeral } from '../../../ui/Numeral';
import { glyphs } from '../../../ui/ChordName';
import { haptic } from '../../../ui/haptics';
import { key as mkKey } from '../../../theory/keys';
import { numeral, numeralText, functionOf } from '../../../theory/numerals';
import { display, pc as pcOf } from '../../../theory/pitch';
import { spellPc } from '../../../theory/spelling';
import { chord } from '../../../theory/chords';
import { trainRequest } from '../handoff';
import { PROG_LEVELS, type ProgQuestion, makeProgQuestion, sameChord, tokenChord } from './progressions';
import { Pad, SlotRow } from './Pad';
import { type AnswerProps, FunctionalEar, type Spec } from './Shell';
import { chordSteps, seq } from './sound';

const BPM = 72;
interface PQ extends ProgQuestion { pad: string[]; custom: boolean }
const pick = (pool: string[], previous?: string) => model.pick(pool.map((t) => `prog:${t}`), { previous: previous ? `prog:${previous}` : undefined }).slice(5);
const FN_INK: Record<string, string> = { T: 'var(--ink)', PD: 'var(--cobalt)', D: 'var(--vermilion)' };

function tokenLabel(k: ProgQuestion['key'], t: string) {
  if (t.includes('/')) return <span class="numeral">{glyphs(t.replace(/^b/, '♭').replace(/7/, '7'))}</span>;
  return <Numeral n={numeral(k, tokenChord(k, t))} />;
}
const inkFor = (k: ProgQuestion['key'], t: string) => { try { const c = tokenChord(k, t); return FN_INK[functionOf(k, c)] ?? 'var(--ochre)'; } catch { return undefined; } };

function Answer({ q, done, playhead, onResult }: AnswerProps<PQ>) {
  const [vals, setVals] = useState<(string | null)[]>(q.chords.map(() => null));
  const [sel, setSel] = useState(0);
  const filled = vals.every(Boolean);
  const tap = (t: string) => {
    haptic();
    const next = vals.slice(); next[sel] = t; setVals(next);
    const after = next.findIndex((v, i) => i > sel && !v);
    setSel(after >= 0 ? after : next.findIndex((v) => !v) >= 0 ? next.findIndex((v) => !v) : sel);
  };
  const good = (i: number) => vals[i] != null && sameChord(tokenChord(q.key, vals[i]!), q.chords[i]);
  const submit = () => {
    const ps = vals as string[];
    const oks = q.chords.map((_, i) => sameChord(tokenChord(q.key, ps[i]), q.chords[i]));
    const beats = q.beats;
    const play = (chords: typeof q.chords) => (at: number) => { const { total, steps } = chordSteps(chords, beats, BPM, {}); seq.start(steps, total, { at, loop: false }); return total; };
    onResult({
      ok: oks.every(Boolean),
      items: q.chords.map((c, i) => ({ id: `prog:${numeralText(numeral(q.key, c))}`, ok: oks[i] })),
      hero: <>{q.chords.map((c, i) => <span key={i}>{i ? ' – ' : ''}<Numeral n={numeral(q.key, c)} /></span>)}</>,
      text: oks.every(Boolean) ? 'Every chord named.' : `${oks.filter(Boolean).length} of ${oks.length} right. The wrong slots show the answer.`,
      playPicked: play(ps.map((t) => tokenChord(q.key, t))), playCorrect: play(q.chords), resolution: play(q.chords),
    });
  };
  return (
    <>
      <SlotRow active={sel} playhead={done ? playhead : undefined} onSelect={done ? undefined : setSel}
        slots={q.chords.map((_, i) => ({ label: vals[i] ? tokenLabel(q.key, vals[i]!) : null, state: done ? (good(i) ? 'ok' : 'bad') : '', correct: tokenLabel(q.key, q.tokens[i]) }))} />
      {!done && <Pad cols={q.pad.length > 10 ? 5 : 4} keys={q.pad.map((t) => ({ id: t, label: tokenLabel(q.key, t), ink: inkFor(q.key, t) }))} onPick={tap} />}
      {!done && <button class="btn primary" id="f-submit" style="width:100%;margin-top:var(--s2)" disabled={!filled} onClick={submit}>Check</button>}
    </>
  );
}

function makeQ(level: number, k: ProgQuestion['key']): PQ {
  const L = PROG_LEVELS[level - 1];
  const req = trainRequest.value;
  if (req && req.chords.length) {
    // "Train this": the Lab progression in the round's tonic, respelled for that key
    const kk = mkKey(display(k.tonic), req.key.mode);
    const delta = (pcOf(kk.tonic) - pcOf(req.key.tonic) + 12) % 12;
    const toks = req.chords.map((c) => numeralText(numeral(req.key, c)));
    const moved = req.chords.map((c) => chord(spellPc(pcOf(c.root) + delta, kk), c.quality, c.bass ? spellPc(pcOf(c.bass) + delta, kk) : undefined));
    const pad = Array.from(new Set([...toks, ...(kk.mode === 'major' ? PROG_LEVELS[8].pad : PROG_LEVELS[5].pad)]));
    return { key: kk, level, chords: moved, tokens: toks, beats: 4, pad, custom: true };
  }
  const q = makeProgQuestion(level, k, Math.random, pick);
  return { ...q, pad: L.pad, custom: false };
}
const spec: Spec<PQ> = {
  id: 'progressions', title: 'Progressions', levels: PROG_LEVELS.map((l) => l.name), prompt: 'Name the numeral of every chord.',
  modeOf: (l) => PROG_LEVELS[l - 1].mode, loop: true,
  make: makeQ, keyOf: (q) => q.key,
  play: (q, o) => {
    const bpm = o.slow ? BPM * 0.6 : BPM;
    const { steps, total } = chordSteps(q.chords, q.beats, bpm, {});
    seq.start(steps, total, { at: o.at, loop: o.loop, dir: o.slow ? 'arp' : 'down' });
    return total;
  },
  Answer,
};
export const ProgressionsScreen = ({ onBack }: { onBack: () => void }) => (
  <>
    {trainRequest.value && <div class="ident" role="status" style="border-bottom:var(--hair) solid var(--rule)"><span>Training your Lab progression in random keys.</span><button class="btn small" onClick={() => (trainRequest.value = null)}>Use levels</button></div>}
    <FunctionalEar spec={spec} onBack={() => { trainRequest.value = null; onBack(); }} />
  </>
);
