import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../../../audio/engine';
import { audioSick } from '../../../audio/state';
import { toMidi } from '../../../guitar/fretboard';
import { TUNING } from '../../../guitar/tuning';
import { model } from '../../../learn/model';
import { settings } from '../../../state/settings';
import { tokenNumeral } from '../../../theory/numerals';
import { Numeral } from '../../../ui/Numeral';
import { haptic } from '../../../ui/haptics';
import { type Dot, MiniNeck } from '../../../ui/neck/MiniNeck';
import { DEGREE_DESC, walkHome } from './degrees';
import { walkMidis } from './DegreesScreen';
import { type AnswerProps, FunctionalEar, type Result, type Spec } from './Shell';
import { earVoicings, playMidis, specsFor } from './sound';
import { HOME_S, LINE_GAP, type Side, THINK_LEVELS, type ThinkQuestion, type Timing, makeThink, onePosition, stageAt, thinkBar, timingFor } from './think';
import { tokenChord } from './progressions';

const pick = (pool: string[], previous?: string) => model.pick(pool.map((d) => `think:${d}`), { previous: previous ? `think:${previous}` : undefined }).slice(6);
const WALK = 0.5;

/** The clock of the question on screen, on the audio clock so a phone call pauses it too. */
const times = new WeakMap<ThinkQuestion, Timing>();
const strum = (q: ThinkQuestion, token: string, at: number) => {
  const c = tokenChord(q.key, token);
  audio.scheduleNotes(specsFor(earVoicings([c])[0]), at, { tone: 'guitar', dir: 'down', dur: 1.5 });
};
/** The sound to compare with. */
function sound(q: ThinkQuestion, at: number): number {
  if (q.kind === 'note') return playMidis([q.probe], at, 1, 1.6);
  if (q.kind === 'chord') { strum(q, q.heardToken, at); return 1.5; }
  return playMidis(q.heard, at, LINE_GAP, 0.9);
}
/** What you were thinking of, walked home. */
function thought(q: ThinkQuestion, at: number): number {
  if (q.kind === 'note') return playMidis(walkMidis(q.target, q.degree, walkHome(q.degree, 'major')), at, WALK, 0.9);
  if (q.kind === 'chord') { strum(q, q.token, at); strum(q, 'I', at + 1.1); return 2.4; }
  return playMidis([...q.midis, q.home], at, LINE_GAP, 0.9);
}

const SIDES: { id: Side; label: string }[] = [{ id: 'higher', label: 'Higher' }, { id: 'same', label: "That's it" }, { id: 'lower', label: 'Lower' }];
const num = (q: ThinkQuestion, t: string) => <Numeral n={tokenNumeral(q.key, t, tokenChord(q.key, t))} />;
const ORD = ['first', 'second', 'third', 'fourth'];

export function explain(q: ThinkQuestion): string {
  if (q.kind === 'note') {
    const you = q.degree === '1' ? 'the 1 an octave up' : `the ${q.degree}`;
    if (q.answer === 'same') return `It was ${you}. ${DEGREE_DESC[q.degree]}`;
    return `It was the ${q.probeDegree}, ${q.answer} than ${you}. ${DEGREE_DESC[q.degree]}`;
  }
  if (q.kind === 'chord') return q.answer === 'same' ? 'It was the chord you were asked to think of.' : 'It was a different chord.';
  return `The ${ORD[q.answer]} note was the ${q.heardDegrees[q.answer]}, not the ${q.degrees[q.answer]}.`;
}

export function dotsFor(q: ThinkQuestion): { base: number; dots: Dot[] } | null {
  if (q.kind === 'chord') {
    const dots = toMidi(earVoicings([q.chord])[0]).map((n) => ({ string: n.string, fret: n.fret, label: n.interval.replace('R', '1'), pc: n.midi % 12 }));
    const fretted = dots.map((d) => d.fret).filter((f) => f > 0);
    return { base: Math.min(...fretted), dots };
  }
  const homeDot = { m: q.home, label: '1', ring: false };
  const all = q.kind === 'note'
    ? [homeDot, { m: q.target, label: q.degree, ring: false }, ...(q.answer === 'same' ? [] : [{ m: q.probe, label: q.probeDegree, ring: true }])]
    : [homeDot, ...q.midis.map((m, i) => ({ m, label: q.degrees[i], ring: false })), { m: q.heard[q.answer], label: q.heardDegrees[q.answer], ring: true }];
  // one dot a pitch: what you thought of wins over what was played, home is drawn first
  const uniq = all.filter((d, i) => all.findIndex((e) => e.m === d.m) === i);
  const p = onePosition(uniq.map((d) => d.m), q.home, TUNING);
  return p && { base: p.base, dots: uniq.map((d, i) => ({ ...p.spots[i], label: d.label, pc: d.m % 12, ring: d.ring })) };
}

function Answer({ q, done, held, again, onResult }: AnswerProps<ThinkQuestion>) {
  const [, setN] = useState(0);
  const [picked, setPicked] = useState<string | null>(null);
  const late = useRef(false);
  const answer = (id: string | null) => {
    setPicked(id);
    const right = id === String(q.answer);
    const items = [{ id: q.kind === 'note' ? `think:${q.degree}` : q.kind === 'chord' ? `think:${q.token}` : 'think:line', ok: right }];
    const res: Result = {
      ok: right, items,
      hero: q.kind === 'note' ? q.degree : q.kind === 'chord' ? num(q, q.token) : q.degrees.join(' '),
      text: <>{id === null ? 'Time ran out. ' : ''}{q.kind === 'chord' && q.answer === 'other' ? <>It was {num(q, q.heardToken)}, not {num(q, q.token)}.</> : explain(q)}</>,
      playPicked: (at) => sound(q, at), playCorrect: (at) => thought(q, at), resolution: (at) => thought(q, at),
    };
    onResult(res);
  };
  useEffect(() => {
    if (done) return;
    const t = setInterval(() => {
      const tm = times.get(q);
      if (tm && stageAt(tm, audio.now) === 'late') { late.current = true; }
      setN((n) => n + 1);
    }, 60);
    return () => clearInterval(t);
  }, [done, q]);
  // time is up: count it as missed, unless a sheet was covering the question, then ask it again
  useEffect(() => {
    if (!late.current || done || held) return;
    late.current = false;
    if (covered.current) { covered.current = false; again(); } else answer(null);
  });
  const covered = useRef(false);
  if (held) covered.current = true;

  const tm = times.get(q);
  const stage = done || !tm ? 'done' : stageAt(tm, audio.now);
  const open = stage === 'answer';
  const tap = (id: string) => { if (done || !open) return; haptic(); covered.current = false; answer(id); };
  const state = (id: string) => (!done ? '' : id === String(q.answer) ? 'ok' : id === picked ? 'bad' : 'dim');
  const frac = !tm || done ? 0 : stage === 'think' ? (audio.now - tm.quiet) / (tm.sound - tm.quiet) : open ? 1 - (audio.now - tm.sound) / (tm.end - tm.sound) : 0;
  const view = done ? dotsFor(q) : null;

  return (
    <div class="think" data-stage={stage} data-kind={q.kind}>
      {!done && (
        <div class="thinkmain" aria-live="polite">
          <p class="caption">{open ? 'You thought of' : 'Think'}</p>
          {q.kind === 'line'
            ? <p class="thinkline numeral">{q.degrees.map((d, i) => <span key={i}>{d}</span>)}</p>
            : <p class="thinkbig numeral">{q.kind === 'note' ? q.degree : num(q, q.token)}</p>}
          <p class="thinksub">{open
            ? (q.kind === 'note' ? 'Next to yours, this note is' : q.kind === 'chord' ? 'The chord you heard is' : 'Which note was changed?')
            : q.kind === 'note' ? (q.degree === '1' ? 'one octave above the home note' : 'above the home note you just heard') : q.kind === 'chord' ? 'in this key, before it plays' : 'climbing from the low home note'}</p>
          <span class="thinkbar" aria-hidden="true"><i style={`transform:scaleX(${Math.max(0, Math.min(1, frac)).toFixed(3)})`} data-open={open} /></span>
          <p class="hint" style="margin:0">{audioSick.value ? 'iOS paused the sound. Tap anywhere to bring it back.' : stage === 'home' ? 'This is home.' : stage === 'think' ? 'Silence while you hear it' : 'Go with what you heard in your head.'}</p>
        </div>
      )}
      {view && <MiniNeck base={view.base} dots={view.dots} left={settings().value.leftHanded} label={q.kind === 'chord' ? 'Where the chord sits on the neck' : 'Where the notes sit on the neck, with home'} />}
      {view && q.kind !== 'chord' && view.dots.some((d) => d.ring) && <p class="hint minikey">Filled is what you were thinking of. The ring is what played.</p>}
      <div class={`thinkpad ${q.kind}`} data-open={open || done}>
        {q.kind === 'note' && SIDES.map((s) => <button key={s.id} class={`thinkkey ${state(s.id)}`} data-id={s.id} disabled={!open && !done} onClick={() => tap(s.id)}>{s.label}</button>)}
        {q.kind === 'chord' && [['same', "That's it"], ['other', 'Something else']].map(([id, l]) => <button key={id} class={`thinkkey ${state(id)}`} data-id={id} disabled={!open && !done} onClick={() => tap(id)}>{l}</button>)}
        {q.kind === 'line' && q.degrees.map((d, i) => <button key={i} class={`thinkkey ${state(String(i))}`} data-id={i} aria-label={`${ORD[i]} note, ${d}`} disabled={!open && !done} onClick={() => tap(String(i))}><span class="numeral">{d}</span></button>)}
      </div>
    </div>
  );
}

const spec: Spec<ThinkQuestion> = {
  id: 'think', title: 'In your head', levels: THINK_LEVELS.map((l) => l.name), unit: 'answers', bar: thinkBar, ownStage: true,
  prompt: 'Hear a note in your head first, then check it against the real one.',
  intro: (l) => ({
    note: 'A short cadence ends on the home note. Then you get a number and a moment of silence to hear it in. A note plays, and you say whether it is lower, higher or the one you thought of.',
    chord: 'A short cadence sets the key. Then you get a chord and a moment of silence to hear it in. A chord plays, and you say whether it is that one. Nine of ten opens the next level.',
    line: 'You get four bass notes and time to hear the whole line. Then it plays with one note changed, and you say which.',
  })[THINK_LEVELS[l - 1].kind],
  modeOf: () => 'major', make: (level, k) => makeThink(level, k, Math.random, pick), keyOf: (q) => q.key,
  play: (q, o) => {
    const t = timingFor(q.kind, o.at);
    times.set(q, t);
    playMidis([q.home], o.at, HOME_S, HOME_S * 0.95);
    sound(q, t.sound);
    return t.end - o.at;
  },
  Answer,
};
export const thinkTimes = times;
export const ThinkScreen = ({ onBack }: { onBack: () => void }) => <FunctionalEar spec={spec} onBack={onBack} />;
