import { useEffect, useRef, useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { Sheet } from '../../../app/Sheet';
import { audio } from '../../../audio/engine';
import { drone } from '../../../audio/drone';
import { audioSick } from '../../../audio/state';
import { Icon } from '../../../ui/icons';
import { haptic } from '../../../ui/haptics';
import { Toggle } from '../../../ui/Controls';
import { model } from '../../../learn/model';
import { settings } from '../../../state/settings';
import type { Key } from '../../../theory/keys';
import { keyName } from '../../../theory/keys';
import { levelOf, setLevel } from '../../neck/state';
import { type Check, placed, startCheck, stepCheck } from '../../../learn/placement';
import { MAJOR_KEY_NAMES, MINOR_KEY_NAMES, keyFromName } from './degrees';
import { playCadence, seq, stopMusic } from './sound';
import { dayKeyIn, home } from '../../../learn/home';
import { earKey } from '../../../ui/palette';
import { Climb } from '../../../ui/motif/Climb';
import { heroOf } from '../../../ui/motif/hero';
import { pc } from '../../../theory/pitch';
import { bankStatus, whenReady } from '../../../audio/banks';
import { healReplay, onControl } from '../../../audio/heal';

export const ROUND_LEN = 10;
export interface ResultItem { id: string; ok: boolean }
export interface Result {
  ok: boolean; items: ResultItem[]; hero: ComponentChildren; text: ComponentChildren;
  playPicked: (at: number) => number; playCorrect: (at: number) => number; resolution: (at: number) => number;
}
export interface AnswerProps<Q> {
  q: Q; done: boolean; playhead: number; hintUsed: boolean; onResult: (r: Result) => void;
  /** A sheet is open over the question, and a way to ask it again once that closes. */
  held: boolean; again: () => void;
}
export interface PlayOpts { at: number; slow: boolean; bassOnly: boolean; loop: boolean }
export interface Spec<Q> {
  id: 'degrees' | 'bass' | 'progressions' | 'think'; title: string; levels: string[];
  /** What one answer names, for the score: chords, bass notes, notes. */
  unit: string;
  /** Share of answers that clears a level; 0.8 unless a level has fewer ways to be wrong. */
  bar?: (level: number) => number;
  /** The exercise draws its own stage, so the shared prompt line only shows the result. */
  ownStage?: boolean;
  intro?: (level: number) => string;
  modeOf: (level: number) => 'major' | 'minor';
  make: (level: number, k: Key) => Q; keyOf: (q: Q) => Key;
  play: (q: Q, o: PlayOpts) => number;
  Answer: (p: AnswerProps<Q>) => ComponentChildren;
  bassOnly?: boolean; loop?: boolean; prompt: string;
}

/** A round is judged on every note or chord named, so three right out of four still counts for something. */
export const clears = (c: number, n: number, bar = 0.8) => n > 0 && c >= Math.ceil(n * bar - 1e-9);
type Mark = 'ok' | 'part' | 'bad';
type Summary = { c: number; n: number; passed: boolean; unlocked: boolean; level: number; bar: number; start?: number };

export function FunctionalEar<Q>({ spec, onBack }: { spec: Spec<Q>; onBack: () => void }) {
  const top = spec.levels.length;
  const lv = levelOf(`ear:${spec.id}`);
  const cur = () => Math.min(levelOf(`ear:${spec.id}`).current, top);
  const level = Math.min(lv.current, top);
  const s = settings().value;
  const [, setN] = useState(0);
  const rr = () => setN((n) => n + 1);
  const st = useRef({ q: null as Q | null, key: null as Key | null, results: [] as Mark[], c: 0, n: 0, check: null as Check | null, phase: 'idle' as 'idle' | 'loading' | 'ask' | 'done' | 'summary', hint: false, round: 0, result: null as Result | null, playhead: -1, loop: spec.loop ?? false });
  const g = st.current;
  const adv = useRef(0);
  const raf = useRef(0);
  const opened = useRef(true);
  const [sheet, setSheet] = useState<null | 'levels' | 'summary'>(null);
  const [summary, setSummary] = useState<Summary | null>(null);

  /** The level being asked: the chosen one, or wherever the check has got to. */
  const asked = () => g.check?.level ?? cur();
  const bar = (l: number) => spec.bar?.(l) ?? 0.8;
  const cancel = () => { clearTimeout(adv.current); cancelAnimationFrame(raf.current); };
  const watchPlayhead = () => {
    cancelAnimationFrame(raf.current);
    const tick = () => {
      const q = seq.queue;
      let moved = false;
      while (q.length && q[0].time <= audio.now) { g.playhead = q.shift()!.index; moved = true; }
      if (moved) rr();
      if (seq.running || q.length) raf.current = requestAnimationFrame(tick);
      else if (g.playhead !== -1) { g.playhead = -1; rr(); }
    };
    raf.current = requestAnimationFrame(tick);
  };
  const roundKey = (): Key => {
    const mode = spec.modeOf(asked());
    const names = mode === 'major' ? MAJOR_KEY_NAMES : MINOR_KEY_NAMES;
    // the first question after opening an exercise is in the day's key; after that the least heard keys come up
    const n = opened.current ? dayKeyIn(names) : model.pickKey(names);
    opened.current = false; model.exposeKey(n);
    return keyFromName(n, mode);
  };

  const nextQ = (withCadence: boolean) => {
    cancel();
    if (g.results.length >= ROUND_LEN) { finish(); return; }
    audio.unlock(true);
    const perQuestionKey = !!g.check || cur() === top || settings().value.newKeyEveryQuestion;
    if (perQuestionKey || !g.key) { g.key = roundKey(); withCadence = true; }
    g.q = spec.make(asked(), g.key); g.key = spec.keyOf(g.q); g.phase = 'ask'; g.hint = false; g.round++; g.result = null; g.playhead = -1;
    stopMusic(); seq.stop();
    let t = audio.now + 0.12;
    if (withCadence) t += playCadence(g.key, t) + 0.35;
    spec.play(g.q, { at: t, slow: false, bassOnly: false, loop: false });
    watchPlayhead(); rr();
  };
  const alive = useRef(true);
  const begin = (check = false) => {
    g.results = []; g.c = 0; g.n = 0; g.key = null; g.check = check ? startCheck(top, levelOf(`ear:${spec.id}`).unlocked) : null;
    if (audio.ready('guitar')) { nextQ(true); return; }
    // the first tap must unlock sound now; the round itself waits for the real guitar
    audio.unlock(true); g.phase = 'loading'; rr();
    void whenReady('guitar').then(() => { if (alive.current && g.phase === 'loading') nextQ(true); });
  };
  const finish = () => {
    g.phase = 'summary';
    const l = levelOf(`ear:${spec.id}`);
    if (g.check) {
      const start = placed(g.check);
      g.check = null;
      setLevel(`ear:${spec.id}`, { current: start, unlocked: Math.max(l.unlocked, start) });
      setSummary({ c: g.c, n: g.n, passed: true, unlocked: false, level: start, bar: 0.8, start }); setSheet('summary'); rr();
      return;
    }
    const lvl = cur();
    const passed = clears(g.c, g.n, bar(lvl));
    const up = passed && lvl === l.unlocked && lvl < top;
    if (up) setLevel(`ear:${spec.id}`, { current: lvl + 1, unlocked: lvl + 1 });
    setSummary({ c: g.c, n: g.n, passed, unlocked: up, level: lvl, bar: bar(lvl) }); setSheet('summary'); rr();
  };
  const onResult = (r: Result) => {
    if (g.phase !== 'ask') return;
    g.phase = 'done'; g.result = r; 
    const right = r.items.filter((i) => i.ok).length;
    g.c += right; g.n += r.items.length;
    g.results.push(r.ok ? 'ok' : right * 2 >= r.items.length && right > 0 ? 'part' : 'bad');
    if (g.check) g.check = stepCheck(g.check, right / r.items.length >= 0.75, top);
    for (const it of r.items) model.report(it.id, it.ok, it.ok && g.hint ? 0.5 : 1);
    stopMusic(); seq.stop();
    const t = audio.now + 0.25;
    if (r.ok) {
      const d = r.resolution(t);
      if (spec.id !== 'degrees') watchPlayhead();
      if (s.autoAdvance) adv.current = window.setTimeout(() => { if (g.phase === 'done') nextQ(false); }, (d + 1.2) * 1000);
    } else { const d1 = r.playPicked(t); r.playCorrect(t + d1 + 0.4); }
    rr();
  };
  const replay = (o: { slow?: boolean; bassOnly?: boolean; twice?: boolean } = {}) => {
    if (!g.q) return;
    audio.unlock(true); stopMusic(); seq.stop();
    if (o.bassOnly || (o.twice && spec.ownStage && g.phase === 'ask')) g.hint = true;
    spec.play(g.q, { at: audio.now + 0.1, slow: !!o.slow, bassOnly: !!o.bassOnly, loop: g.loop });
    watchPlayhead(); rr();
  };
  const cadenceAgain = () => { if (!g.key) return; audio.unlock(true); stopMusic(); seq.stop(); playCadence(g.key, audio.now + 0.1); };

  const healRef = useRef<(e: Event) => void>(() => {});
  healRef.current = (e) => { if (g.phase === 'ask' && !sheet && !onControl(e)) replay(); };
  useEffect(() => { const f = (e: Event) => healRef.current(e); healReplay.current = f; return () => { if (healReplay.current === f) healReplay.current = null; }; }, []);
  useEffect(() => () => { alive.current = false; cancel(); seq.stop(); if (audio.live) audio.stopAll('music', 0.05); if (settings().value.earDrone) drone.stop(); }, []);

  const close = () => { setSheet(null); g.phase = 'idle'; g.results = []; rr(); };
  const asking = g.phase === 'ask' || g.phase === 'done';
  const Ans = spec.Answer as (p: AnswerProps<Q>) => ComponentChildren as unknown as (p: AnswerProps<Q> & { key?: number }) => preact.JSX.Element;
  const r = g.result;
  // while a question is open its own key gives the colour; before and after, it is the day's
  const keyPc = asking && g.key ? pc(g.key.tonic) : null;
  useEffect(() => { earKey.value = keyPc; }, [keyPc]);
  const head = (
    <div class="row between exhead">
      <button class="back" onClick={onBack}><Icon name="back" /> Ear</button>
      <button class="btn small" id="f-level" onClick={() => setSheet('levels')}>{g.check ? 'Finding your level' : `Level ${level} · ${spec.levels[level - 1]}`}</button>
    </div>
  );
  return (
    <div class="qscreen functional">
      {!asking ? (
        <div class="field topfield exstart">
          {head}
          <Climb tall hero={heroOf(spec.id, model.weakSpot(spec.id), home())} />
          <div class="fintro">
            <h2 class="pickname">{spec.title}</h2>
            <p class="why">{spec.prompt}</p>
            <p class="hint">{spec.intro?.(level) ?? `The key is set first with a short cadence. A round is ten questions, and naming ${Math.round(bar(level) * 100)}% of the ${spec.unit} opens the next level.`}</p>
          </div>
          <div class="introgo">
            <button class="btn primary big" id="f-start" disabled={g.phase === 'loading'} onClick={() => begin()}>{g.phase === 'loading' ? `Loading guitar, ${bankStatus('guitar').pct}%` : 'Start round'}</button>
            {lv.unlocked < top && <button class="btn big" id="f-check" disabled={g.phase === 'loading'} onClick={() => begin(true)}>Find my level in ten questions</button>}
          </div>
        </div>
      ) : (
        <>
          {head}
          <div class="dots" aria-label="Round progress" style="padding-top:var(--s3)">
            {Array.from({ length: ROUND_LEN }, (_, i) => <i key={i} class={i < g.results.length ? g.results[i] : i === g.results.length ? 'now' : ''} />)}
          </div>
          <div class="fstage">
            <div class="fctl row">
              <button class="btn small" id="f-replay" onClick={() => replay({ twice: true })}><Icon name="play" size={16} /> {spec.ownStage ? 'Again' : 'Replay'}</button>
              <button class="btn small" id="f-cadence" onClick={cadenceAgain}>Cadence</button>
              {!spec.ownStage && <button class="btn small" id="f-slow" onClick={() => replay({ slow: true })}>Slower</button>}
              {spec.bassOnly && <button class="btn small" id="f-bass" onClick={() => replay({ bassOnly: true })}>Bass only</button>}
              {spec.loop && <label class="row" style="margin:0;gap:var(--s2)"><span class="caption">Loop</span><Toggle label="Loop" on={g.loop} onChange={(v) => { g.loop = v; rr(); }} /></label>}
            </div>
            {(r || !spec.ownStage) && <div class="fhero" aria-live="polite" id="f-hero">
              {r ? (
                <>
                  <div class="row" style="align-items:baseline;gap:var(--s3);margin:0"><span class="herotxt">{r.hero}</span><span class="caption" style={`color:${r.ok ? 'var(--moss)' : 'var(--crimson)'}`}>{r.ok ? 'Correct' : 'Not quite'}</span></div>
                  <p style="margin:var(--s1) 0">{r.text}</p>
                  {g.key && <p class="hint" style="margin:0">Key of {keyName(g.key)}.</p>}
                </>
              ) : <p class="hint" style="margin:0">{audioSick.value ? 'iOS paused the sound. Tap anywhere to bring it back.' : spec.prompt}</p>}
            </div>}
            <div class="fanswer">{g.q && <Ans key={g.round} q={g.q} done={g.phase === 'done'} playhead={g.playhead} hintUsed={g.hint} held={sheet !== null} again={() => replay()} onResult={onResult} />}</div>
            {g.phase === 'done' && (!r?.ok || !s.autoAdvance) && <div style="padding-top:var(--s2)"><button class="btn primary" id="f-next" style="width:100%" onClick={() => nextQ(false)}>{g.results.length >= ROUND_LEN ? 'Finish' : 'Next'}</button></div>}
          </div>
        </>
      )}
      {sheet === 'levels' && (
        <Sheet onClose={() => setSheet(null)}>
          <h2 class="title" style="margin:0 0 var(--s3)">{spec.title} levels</h2>
          <ul class="list">
            {spec.levels.map((name, i) => {
              const n = i + 1, locked = n > lv.unlocked;
              return <li key={n}><button class="tile levelrow" disabled={locked} aria-current={n === level} onClick={() => { cancel(); g.check = null; seq.stop(); stopMusic(); setLevel(`ear:${spec.id}`, { ...lv, current: n }); g.phase = 'idle'; g.results = []; g.q = null; g.key = null; setSheet(null); rr(); }}>
                <span class="mono" style="min-width:24px">{locked ? <Icon name="lock" size={16} /> : n}</span><span style="flex:1;font-family:var(--font-serif);font-weight:600">{name}</span></button></li>;
            })}
          </ul>
          {lv.unlocked < top && <button class="btn" id="f-check-sheet" style="width:100%;margin-top:var(--s3)" onClick={() => { cancel(); seq.stop(); stopMusic(); setSheet(null); begin(true); }}>Find my level in ten questions</button>}
        </Sheet>
      )}
      {sheet === 'summary' && summary && (
        <Sheet onClose={close}>
          <p class="caption" style={`text-align:center;color:${summary.passed ? 'var(--moss)' : 'var(--crimson)'}`}>{summary.start ? 'Your level' : summary.passed ? 'Level cleared' : 'Not yet'}</p>
          <p class="mono" style="font-size:48px;text-align:center;margin:0" id="f-summary">{summary.start ?? `${summary.c}/${summary.n}`}</p>
          <p class="hint" style="text-align:center">{summary.start ? spec.levels[summary.level - 1] : `${spec.unit[0].toUpperCase()}${spec.unit.slice(1)} right · Level ${summary.level}, ${spec.levels[summary.level - 1]}`}</p>
          <p style="text-align:center">{summary.start ? 'Every level up to here is open now.' : summary.unlocked ? `Level ${summary.level + 1} unlocked: ${spec.levels[summary.level]}.` : summary.passed ? (summary.level === top ? 'That was the top level.' : 'This level is already behind you.') : `${Math.ceil(summary.n * summary.bar - 1e-9)} of ${summary.n} opens the next level.`}</p>
          <div class="stack">
            {summary.passed && !summary.start && summary.level < top && <button class="btn primary" onClick={() => { haptic(); setSheet(null); g.phase = 'idle'; setLevel(`ear:${spec.id}`, { ...levelOf(`ear:${spec.id}`), current: summary.level + 1 }); setTimeout(() => begin(), 0); }}>Level {summary.level + 1}</button>}
            <button class={`btn ${summary.passed && !summary.start && summary.level < top ? '' : 'primary'}`} onClick={() => { setSheet(null); begin(); }}>{summary.start ? `Start level ${summary.start}` : summary.passed ? 'Play again' : 'Try again'}</button>
            <button class="btn" onClick={close}>Done</button>
          </div>
        </Sheet>
      )}
    </div>
  );
}
