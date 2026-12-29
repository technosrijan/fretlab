import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { model } from '../../learn/model';
import { settings } from '../../state/settings';
import { TUNING } from '../../guitar/tuning';
import { ZoomableNeck } from '../../ui/neck/ZoomableNeck';
import type { Marker } from '../../ui/neck/markers';
import { haptic } from '../../ui/haptics';
import { display } from '../../theory/pitch';
import { toMidi } from '../../guitar/fretboard';
import { neckDrilling } from './state';
import {
  DRILL_LEN, DRILL_NAME, type DrillId, type Pos, type Prompt, checkBuild, itemsFor, makePrompt, newFindState, samePos, tapFind, toggleTap, type FindState,
} from './drills';

const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];
const label = (p: Pos) => {
  const n = NAMES[(TUNING[p.string] + p.fret) % 12];
  return { acc: n.includes('♭') ? 'b' as const : n.includes('♯') ? '#' as const : '' as const, text: n[0] };
};
const mk = (p: Pos, text?: string): Marker => ({ string: p.string, fret: p.fret, kind: 'tapped', label: text ? { acc: '', text } : label(p), pc: 0 });

export interface DrillRunProps {
  drill: DrillId; level: number; len?: number; autoAdvance?: boolean;
  onDone: (r: { correct: number; total: number; results: boolean[] }) => void;
  onAnswer?: (ok: boolean, itemId: string) => void;
  rng?: () => number;
  width: number; viewportH: number;
}

/** Runs one drill: 10 prompts, feedback in the copy voice, "Next" waits for a tap. Reports each prompt to the learning model. */
export function DrillRun(p: DrillRunProps) {
  const len = p.len ?? DRILL_LEN;
  const rng = p.rng ?? Math.random;
  const ids = useMemo(() => itemsFor(p.drill, p.level), [p.drill, p.level]);
  const prev = useRef<string | undefined>(undefined);
  const [i, setI] = useState(0);
  const [results, setResults] = useState<boolean[]>([]);
  const mkPrompt = (): Prompt => {
    const id = model.pick(ids, { previous: prev.current, rand: rng });
    prev.current = id;
    const keyName = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
    const kc = model.pickKey(keyName, rng);
    return makePrompt(p.drill, p.level, id, rng, kc);
  };
  const [prompt, setPrompt] = useState<Prompt>(mkPrompt);
  const [find, setFind] = useState<FindState>(newFindState());
  const [taps, setTaps] = useState<Pos[]>([]);
  const [answered, setAnswered] = useState<null | { ok: boolean; correct: Pos[]; wrong: Pos[] }>(null);
  const startedAt = useRef(Date.now());
  const s = settings().value;

  useEffect(() => { startedAt.current = Date.now(); }, [prompt]);
  useEffect(() => { neckDrilling.value = true; return () => { neckDrilling.value = false; }; }, []);

  const finish = (ok: boolean, correct: Pos[], wrong: Pos[]) => {
    model.report(prompt.itemId, ok);
    p.onAnswer?.(ok, prompt.itemId);
    setAnswered({ ok, correct, wrong });
    setResults((r) => [...r, ok]);
    if (!ok) {
      if (prompt.playVoicing) audio.playVoicing(prompt.playVoicing, { tone: s.tone });
      else if (prompt.kind === 'find-all') audio.playSpecs(correct.slice(0, 1).map((c) => ({ midi: TUNING[c.string] + c.fret, string: c.string })), { tone: s.tone });
    } else if (prompt.playVoicing) audio.playVoicing(prompt.playVoicing, { tone: s.tone });
  };

  const onTap = (string: number, fret: number) => {
    if (answered) return;
    haptic();
    audio.unlock(true);
    audio.playNote(TUNING[string] + fret, string, s.tone);
    const pos = { string, fret };
    if (prompt.kind === 'find-all') {
      const st = { ...find, hit: new Set(find.hit), wrong: [...find.wrong] };
      tapFind(prompt, st, pos);
      setFind(st);
      if (st.done) finish(st.ok, prompt.all, st.wrong);
    } else {
      const next = toggleTap(taps, pos);
      setTaps(next);
      if (next.length === prompt.needed) { const r = checkBuild(prompt, next); finish(r.ok, r.correct, r.ok ? [] : next.filter((t) => !r.correct.some((c) => samePos(c, t)))); }
    }
  };

  const next = () => {
    if (results.length >= len) { p.onDone({ correct: results.filter(Boolean).length, total: results.length, results }); return; }
    setI(i + 1); setPrompt(mkPrompt()); setFind(newFindState()); setTaps([]); setAnswered(null);
  };
  // auto-finish summary when the last answer is in and acknowledged
  const last = results.length >= len;

  const markers: Marker[] = [
    ...prompt.given.map((g) => mk(g, prompt.givenLabels?.[`${g.string}:${g.fret}`])),
    ...(prompt.kind === 'find-all' ? [...find.hit].map((k) => { const [a, b] = k.split(':').map(Number); return mk({ string: a, fret: b }); }) : taps.map((t) => mk(t))),
  ];
  const extra = answered
    ? [...answered.correct.map((c) => ({ ...c, kind: 'right' as const })), ...answered.wrong.map((w) => ({ ...w, kind: 'wrong' as const }))]
    : find.wrong.map((w) => ({ ...w, kind: 'wrong' as const }));

  const feedback = answered
    ? answered.ok ? `Right. ${prompt.explain}` : prompt.kind === 'find-all' ? `Missed ${answered.correct.length - find.hit.size} of ${answered.correct.length}. ${prompt.explain}` : `Not those frets. ${prompt.explain}`
    : '';
  void display; void toMidi;

  return (
    <div class="drill" style="display:flex;flex-direction:column;flex:1;min-height:0">
      <div style="padding:0 var(--margin)">
        <div class="progress" aria-label={`Prompt ${Math.min(i + 1, len)} of ${len}`}>
          {Array.from({ length: len }, (_, j) => <i class={j < results.length ? (results[j] ? 'ok' : 'bad') : j === results.length ? 'now' : ''} />)}
        </div>
        <p class="caption" style="margin:var(--s2) 0 0">{DRILL_NAME[p.drill]} · level {p.level}</p>
        <p class="prompt" id="drill-prompt">{prompt.text}</p>
        {prompt.kind === 'find-all' && !answered && <p class="hint" style="margin:0">{find.hit.size} of {prompt.all.length} found · {find.misses} of 3 misses</p>}
        {prompt.kind === 'build' && !answered && <p class="hint" style="margin:0">{taps.length} of {prompt.needed} tapped</p>}
        {answered && <p class={`hint ${answered.ok ? 'moss' : 'crimson'}`} id="drill-feedback" style="margin:0">{feedback}</p>}
      </div>
      <ZoomableNeck width={p.width} viewportH={p.viewportH} leftHanded={s.leftHanded} markers={markers} extra={extra} onTap={onTap} />
      {answered && (
        <div style="padding:var(--s3) var(--margin)">
          <button class="btn primary" id="drill-next" style="width:100%" onClick={next}>{last ? 'Finish' : 'Next'}</button>
        </div>
      )}
    </div>
  );
}
