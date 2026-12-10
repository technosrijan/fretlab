import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import { Icon } from '../../ui/icons';
import { glyphs } from '../../ui/ChordName';
import { haptic } from '../../ui/haptics';
import { audio } from '../../audio/engine';
import { drone } from '../../audio/drone';
import { audioSick } from '../../audio/state';
import { model } from '../../learn/model';
import { settings } from '../../state/settings';
import { persisted } from '../../store/persist';
import { type Key, key as mkKey } from '../../theory/keys';
import { diatonic, chordPcs } from '../../theory/chords';
import { voicingsForSlots } from '../lab/playback';
import { levelOf } from '../neck/state';
import { ALL_DEGREES, DEGREE_LEVELS, MAJOR_KEY_NAMES, SEMIS, tonicMidi } from '../ear/functional/degrees';
import { makeBassQuestion } from '../ear/functional/bass';
import { chordSteps, playCadence, seq, specsFor, stopMusic } from '../ear/functional/sound';
import { DegreeMatcher, GRADE_TEXT, type Grade, HOLD_S, SequenceMatcher, centsFrom } from './degreeMatch';
import { RangeHold, inRange } from './range';
import { capture } from './capture';
import { mic, type MicState } from './mic';
import { NOTES } from '../ear/qualities/data';

type Ex = 'match' | 'degree' | 'chordtones' | 'bass';
const EXES: { id: Ex; title: string; blurb: string }[] = [
  { id: 'match', title: 'Match', blurb: 'Sing the note you hear. Also measures your range.' },
  { id: 'degree', title: 'Degree', blurb: 'Sing a scale degree over the key.' },
  { id: 'chordtones', title: 'Chord tones', blurb: 'Sing 1, 3, 5 and 7 of a chord, in order.' },
  { id: 'bass', title: 'Bass', blurb: 'Sing each chord root as the progression loops.' },
];
const ROUND = 8;
const rangeSig = () => persisted<{ low: number; high: number } | null>('range', null);
const noticeSig = () => persisted<boolean>('singNotice', false);

function unlocked(id: Ex): string | null {
  if (id === 'chordtones' && levelOf('ear:degrees').unlocked < 3) return 'Unlocks at Degrees level 3.';
  if (id === 'bass' && levelOf('ear:bass').unlocked < 2) return 'Unlocks at Bass level 2.';
  return null;
}

interface Task {
  label: string; targets: number[]; key?: Key; chordTones?: boolean;
  promptMidis?: number[]; item?: string[];
  bass?: { chords: ReturnType<typeof makeBassQuestion>['chords']; answers: string[] };
}
interface Outcome { hit: boolean; grade?: Grade; mean?: number; assisted: boolean }

export function SingScreen({ onBack }: { onBack: () => void }) {
  const [ms, setMs] = useState<MicState>(mic.state);
  const [ex, setEx] = useState<Ex | null>(null);
  const [explain, setExplain] = useState(false);
  const [summary, setSummary] = useState<{ hits: number; n: number; mean: number } | null>(null);
  useEffect(() => { mic.onChange = setMs; return () => { mic.onChange = () => {}; }; }, []);
  const range = rangeSig();

  const request = async () => { haptic(); const s = await mic.start(); setMs(s); setExplain(false); return s; };
  const start = async (id: Ex) => {
    if (unlocked(id)) return;
    if (mic.state !== 'live') { if (mic.state === 'idle' && !noticeSig().value) { setExplain(true); setEx(id); return; } const s = await request(); if (s !== 'live') return; }
    setEx(id);
  };
  const leave = () => { setEx(null); mic.windowOpen = false; mic.stop(); seq.stop(); stopMusic(); drone.stop(); };
  useEffect(() => () => { mic.stop(); seq.stop(); drone.stop(); }, []);

  if (ex && ms === 'live') return <Runner ex={ex} onExit={leave} onSummary={setSummary} summary={summary} setSummary={setSummary} />;
  return (
    <div class="qscreen">
      <div class="row between" style="padding:var(--s4) var(--margin) 0"><button class="back" onClick={onBack}><Icon name="back" /> Ear</button></div>
      <main class="screen">
        <h2 class="title" style="margin:var(--s3) 0">Sing</h2>
        <p class="hint" style="margin:0 0 var(--s3)">Sing a target and see how close you land. Any octave counts. FretLab listens only while this screen is open. Nothing is recorded.</p>
        {ms === 'denied' && <div class="ident" role="alert"><span>Microphone is off for FretLab. On iPhone, open Settings, Safari, Microphone, and allow this site; or use the site settings in the address bar. The rest of Ear still works.</span></div>}
        {ms === 'error' && <div class="ident" role="alert"><span>The microphone could not start on this device.</span></div>}
        <ul class="list">
          {EXES.map((e) => {
            const lock = unlocked(e.id);
            return (
              <li key={e.id}><button class="tile" style="width:100%" id={`sing-${e.id}`} disabled={!!lock} onClick={() => start(e.id)}>
                <span style="flex:1"><strong style="font-family:var(--font-serif);font-size:18px">{e.title}</strong><span class="hint" style="margin:0;display:block">{lock ?? e.blurb}</span></span>
                {lock ? <Icon name="lock" size={18} /> : <Icon name="mic" size={18} />}
              </button></li>
            );
          })}
        </ul>
        <p class="hint">{range.value ? `Your range: ${NOTES[range.value.low % 12]}${Math.floor(range.value.low / 12) - 1} to ${NOTES[range.value.high % 12]}${Math.floor(range.value.high / 12) - 1}.` : 'Your range is measured in Match.'}</p>
      </main>
      {explain && (
        <Sheet onClose={() => setExplain(false)}>
          <h2 class="title" style="margin:0 0 var(--s3)">Microphone</h2>
          <p>FretLab listens only while this screen is open. Nothing is recorded.</p>
          <p class="hint">Headphones give the most accurate results. If the sound gets quieter when the mic turns on, that is iOS; headphones fix it.</p>
          <div class="stack"><button class="btn primary" id="sing-allow" onClick={async () => { noticeSig().value = true; const s = await request(); if (s !== 'live') setEx(null); }}>Allow microphone</button></div>
        </Sheet>
      )}
    </div>
  );
}

function Runner({ ex, onExit, summary, setSummary }: { ex: Ex; onExit: () => void; onSummary: (s: { hits: number; n: number; mean: number }) => void; summary: { hits: number; n: number; mean: number } | null; setSummary: (s: null) => void }) {
  const [, setN] = useState(0);
  const rr = () => setN((n) => n + 1);
  const s = settings().value;
  const st = useRef({
    phase: 'calibrating' as 'calibrating' | 'prompt' | 'listening' | 'result',
    task: null as Task | null, key: null as Key | null, outcomes: [] as Outcome[], assisted: false,
    matcher: null as DegreeMatcher | SequenceMatcher | null, bars: [] as DegreeMatcher[], barHits: [] as (Outcome | null)[], bar: 0,
    openAt: 0, msg: '', sung: null as { midi: number; dev: number } | null, count: 0, range: new RangeHold(), passes: 0,
  });
  const g = st.current;
  const cv = useRef<HTMLCanvasElement>(null);
  const [done, setDone] = useState(false);
  const reduced = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const rangeS = rangeSig();
  const lastPaint = useRef(0);
  const paint = () => { const n = performance.now(); if (n - lastPaint.current > 60) { lastPaint.current = n; rr(); } };

  const pickKey = (): Key => { const n = model.pickKey(MAJOR_KEY_NAMES); model.exposeKey(n); return mkKey(n, 'major'); };
  const midiFor = (pc: number) => { const r = rangeS.value ?? { low: 45, high: 69 }; return inRange(pc, r.low, r.high); };
  const degPool = () => DEGREE_LEVELS[Math.min(levelOf('ear:degrees').unlocked, DEGREE_LEVELS.length) - 1].pool;

  const newTask = (): Task => {
    if (ex === 'match') {
      const pc = Math.floor(Math.random() * 12);
      return { label: 'Sing the note you hear', targets: [pc], promptMidis: [midiFor(pc)] };
    }
    if (ex === 'degree') {
      if (!g.key || g.count % 4 === 0) g.key = pickKey();
      const pool = degPool().filter((d) => d !== '1' || Math.random() < 0.3);
      const d = pool[Math.floor(Math.random() * pool.length)];
      const pc = (tonicMidi(g.key) + SEMIS[d]) % 12;
      return { label: `Sing ${d}`, targets: [pc], key: g.key, item: [`sing:degree:${d}`], promptMidis: [midiFor(pc)] };
    }
    if (ex === 'chordtones') {
      const k = pickKey(); g.key = k;
      const dia = diatonic(k, 4);
      const c = dia[Math.floor(Math.random() * 7)].chord;
      const pcs = chordPcs(c).slice(0, 4);
      return { label: 'Sing 1, 3, 5, 7', targets: pcs, key: k, chordTones: true, item: ['1', '3', '5', '7'].map((n) => `sing:chordtone:${n}`), bass: { chords: [c], answers: [] } };
    }
    const k = pickKey(); g.key = k;
    const q = makeBassQuestion(2, k, (pool) => pool[Math.floor(Math.random() * pool.length)]);
    const targets = q.answers.map((a) => (tonicMidi(k) + SEMIS[a]) % 12);
    return { label: 'Sing each chord root in its bar', targets, key: k, bass: { chords: q.chords, answers: q.answers }, item: q.answers.map((a) => `sing:bass:${a}`) };
  };

  const playPrompt = (t: Task, assist = false): number => {
    stopMusic(); seq.stop();
    let at = audio.now + 0.12, dur = 0;
    if (ex === 'degree' && g.count % 4 === 0 && !assist && t.key) { const c = playCadence(t.key, at); at += c + 0.3; dur += c + 0.3; }
    if (ex === 'degree' && t.key && !drone.running) { drone.tone = s.droneTone; drone.levelDb = s.droneDb; drone.start(tonicMidi(t.key) % 12); }
    if (ex === 'degree' && t.key) capture.dronePcs = [tonicMidi(t.key) % 12, (tonicMidi(t.key) + 7) % 12];
    if (ex === 'match' || (ex === 'degree' && assist)) { audio.scheduleNotes([{ midi: t.promptMidis![0] }], at, { tone: 'guitar', dir: 'block', dur: 1.4 }); dur += 1.4; }
    if (ex === 'chordtones') {
      const c = t.bass!.chords[0];
      const v = voicingsForSlots([{ chord: c, beats: 4 }], 'shell')[0];
      if (v) audio.scheduleNotes(specsFor(c, v), at, { tone: 'guitar', dir: 'down', dur: 2 });
      dur += 2;
    }
    return dur + 0.12;
  };

  const openWindow = (t: Task, afterS: number) => {
    g.matcher = ex === 'chordtones' ? new SequenceMatcher(t.targets) : ex === 'bass' ? null : new DegreeMatcher(t.targets[0]);
    g.openAt = audio.now + afterS + 0.3;     // capture opens 300 ms after the prompt ends
    g.phase = 'prompt'; g.msg = ''; g.sung = null; g.assisted = false;
    mic.windowOpen = true; mic.touch();
    if (ex === 'degree' && drone.running) audio.setDroneLevelDb(s.droneDb - 18);
  };
  const begin = () => {
    const t = newTask(); g.task = t; g.count++;
    if (ex === 'bass') {
      g.bars = t.targets.map((pc) => new DegreeMatcher(pc)); g.barHits = t.targets.map(() => null); g.bar = 0; g.passes = 0;
      const { steps, total } = chordSteps(t.bass!.chords, 4, 70, {});
      capture.musicEnv = 0.9; capture.dronePcs = [];
      stopMusic(); seq.start(steps, total, { at: audio.now + 0.3, loop: true });
      g.openAt = audio.now + 0.3; g.phase = 'listening'; mic.windowOpen = true; mic.touch();
    } else {
      capture.musicEnv = 0.05;
      const d = playPrompt(t);
      openWindow(t, d);
    }
    rr();
  };
  const finishTask = (o: Outcome) => {
    g.outcomes.push(o); g.phase = 'result'; mic.windowOpen = false;
    if (ex === 'degree' && drone.running) audio.setDroneLevelDb(s.droneDb);
    const t = g.task!;
    if (t.item && ex !== 'chordtones' && ex !== 'bass') model.report(t.item[0], o.hit, o.assisted && o.hit ? 0.5 : 1);
    rr();
  };
  const next = () => { if (g.outcomes.length >= ROUND) { endRound(); return; } begin(); };
  const endRound = () => {
    const hits = g.outcomes.filter((o) => o.hit);
    const mean = hits.length ? hits.reduce((a, o) => a + (o.mean ?? 0), 0) / hits.length : 0;
    stopMusic(); seq.stop(); drone.stop(); mic.windowOpen = false;
    setDone(true); setSummary({ hits: hits.length, n: g.outcomes.length, mean } as never);
  };

  /* ---------- frame loop ---------- */
  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (ex === 'degree') { drone.tone = s.droneTone; drone.levelDb = s.droneDb; drone.start(0); }
      await capture.calibrate();
      if (cancelled) return;
      if (ex === 'degree') drone.stop();
      begin();
    })();
    const stop = capture.run((f) => {
      const t = g.task; if (!t || g.phase === 'calibrating') return;
      const midi = f.accepted ? f.midi : null;
      if (ex === 'match' && midi !== null && g.range.push(f.t, midi)) { rangeS.value = { low: g.range.low, high: g.range.high }; }
      if (g.phase === 'prompt' && audio.now >= g.openAt) { g.phase = 'listening'; rr(); }
      if (g.phase !== 'listening') return;
      if (midi !== null) g.sung = { midi, dev: centsFrom(midi, t.targets[ex === 'chordtones' ? (g.matcher as SequenceMatcher).index : ex === 'bass' ? g.bar : 0] ?? t.targets[0]) };
      const smp = { t: f.t, midi };
      paint();
      if (ex === 'bass') {
        // current bar from the playhead
        const q = seq.queue; while (q.length && q[0].time <= audio.now) { const i = q.shift()!.index; if (i === 0 && g.bar === g.bars.length - 1 && g.barHits.every((x) => x)) { /* wrapped */ } g.bar = i; }
        const m = g.bars[g.bar];
        if (m && !m.done) for (const e of m.push(smp)) if (e.kind === 'hit') { g.barHits[g.bar] = { hit: true, grade: e.grade, mean: e.meanAbs, assisted: false }; rr(); }
        if (g.barHits.every((x) => x)) {
          seq.stop(); stopMusic();
          const t2 = g.task!;
          t2.item!.forEach((id) => model.report(id, true));
          const means = g.barHits.map((x) => x!.mean ?? 0);
          finishTask({ hit: true, mean: means.reduce((a, b) => a + b, 0) / means.length, grade: undefined, assisted: false });
        }
        return;
      }
      const m = g.matcher!;
      const ev = m.push(smp);
      for (const e of ev) {
        if (e.kind === 'wrong') { const lab = ALL_DEGREES[(e.pc - (g.key ? tonicMidi(g.key) % 12 : 0) + 12) % 12]; g.msg = g.key ? `You're on ${lab}. Aim ${e.direction}.` : `Aim ${e.direction}.`; rr(); }
        if (e.kind === 'hit' && m instanceof DegreeMatcher) { g.msg = GRADE_TEXT[e.grade]; finishTask({ hit: true, grade: e.grade, mean: e.meanAbs, assisted: g.assisted }); }
      }
      if (m instanceof SequenceMatcher && m.done) {
        const mean = m.results.reduce((a, r) => a + r.meanAbs, 0) / m.results.length;
        t.item!.forEach((id) => model.report(id, true));
        finishTask({ hit: true, mean, grade: undefined, assisted: false });
      }
    });
    return () => { cancelled = true; stop(); };
  }, []);

  /* ---------- canvas ---------- */
  useEffect(() => {
    let raf = 0;
    const draw = () => {
      const c = cv.current; if (c) {
        const dpr = window.devicePixelRatio || 1, w = c.clientWidth, h = c.clientHeight;
        if (c.width !== w * dpr) { c.width = w * dpr; c.height = h * dpr; }
        const x = c.getContext('2d')!; x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, w, h);
        const css = getComputedStyle(document.documentElement);
        const ink = css.getPropertyValue('--ink').trim() || '#000', rule = css.getPropertyValue('--rule').trim() || '#999', moss = css.getPropertyValue('--moss').trim() || '#4a4';
        const y = (cents: number) => h / 2 - (Math.max(-100, Math.min(100, cents)) / 100) * (h / 2 - 8);
        const t = g.task, tgt = t ? t.targets[ex === 'chordtones' ? Math.min((g.matcher as SequenceMatcher)?.index ?? 0, t.targets.length - 1) : ex === 'bass' ? g.bar : 0] : undefined;
        // target band
        x.fillStyle = g.phase === 'result' && g.outcomes.at(-1)?.hit ? moss + '55' : rule + '33';
        x.fillRect(0, y(35), w, y(-35) - y(35));
        x.strokeStyle = rule; x.lineWidth = 1;
        for (const cts of [0, 35, -35]) { x.beginPath(); x.setLineDash(cts === 0 ? [] : [3, 4]); x.moveTo(0, y(cts)); x.lineTo(w, y(cts)); x.stroke(); }
        x.setLineDash([]);
        if (tgt !== undefined) {
          const frames = capture.frames, now = frames.length ? frames[frames.length - 1].t : 0;
          if (reduced) {
            const f = frames[frames.length - 1];
            if (f && f.accepted) { x.strokeStyle = ink; x.lineWidth = 2; x.beginPath(); x.moveTo(w / 2 - 30, y(centsFrom(f.midi, tgt))); x.lineTo(w / 2 + 30, y(centsFrom(f.midi, tgt))); x.stroke(); }
          } else {
            x.strokeStyle = ink; x.lineWidth = 2; x.beginPath(); let pen = false;
            for (const f of frames) {
              if (!f.accepted) { pen = false; continue; }
              const px = w - ((now - f.t) / 4) * w, py = y(centsFrom(f.midi, tgt));
              if (!pen) { x.moveTo(px, py); pen = true; } else x.lineTo(px, py);
            }
            x.stroke();
          }
        }
      }
      raf = requestAnimationFrame(draw);
    };
    raf = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(raf);
  }, []);

  const m = g.matcher;
  const progress = m ? m.progress : 0;
  const segs = Math.floor(progress * 5 + 1e-6);
  const sung = g.sung;
  const noteLabel = sung ? NOTES[((Math.round(sung.midi) % 12) + 12) % 12] : '';
  const degLabel = sung && g.key ? ALL_DEGREES[(((Math.round(sung.midi) % 12) - (tonicMidi(g.key) % 12)) + 12) % 12] : '';
  const t = g.task;
  const last = g.outcomes.at(-1);
  const chordSeqIdx = ex === 'chordtones' && m instanceof SequenceMatcher ? m.index : 0;

  return (
    <div class="qscreen singrun">
      <div class="row between" style="padding:var(--s4) var(--margin) 0;flex-wrap:nowrap">
        <button class="back" onClick={onExit}><Icon name="back" /> Sing</button>
        <span class="caption">{EXES.find((e) => e.id === ex)!.title} · {Math.min(g.outcomes.length + (g.phase === 'result' ? 0 : 1), ROUND)} of {ROUND}</span>
      </div>
      <div class="fstage">
        {g.phase === 'calibrating' ? <p>Calibrating. Stay quiet for a moment.</p> : (
          <>
            <p class="herotxt" id="sing-label" style="font-size:26px;margin:0">{t?.label}{ex === 'chordtones' && t ? <span class="hint" style="margin:0 0 0 var(--s2)">{['1', '3', '5', '7'][Math.min(chordSeqIdx, 3)]} now</span> : null}</p>
            {ex === 'bass' && <p class="hint" style="margin:0">Bar {g.bar + 1} of {g.bars.length}. {g.barHits.filter(Boolean).length} root{g.barHits.filter(Boolean).length === 1 ? '' : 's'} sung.</p>}
          </>
        )}
        <canvas ref={cv} class="pitchcv" aria-label="Pitch against target" />
        <div class="row between" style="margin:0">
          <div><span class="herotxt" id="sing-note" style="font-size:30px">{noteLabel ? <>{glyphs(noteLabel)}{degLabel ? <> · {glyphs(degLabel)}</> : null}</> : '—'}</span></div>
          <span class="mono" id="sing-dev">{sung ? `${sung.dev >= 0 ? '+' : '−'}${Math.abs(Math.round(sung.dev))}¢` : ''}</span>
          <div class="hold" aria-label="Hold" role="meter">{Array.from({ length: 5 }, (_, i) => <i key={i} class={i < segs || g.phase === 'result' && last?.hit ? 'on' : ''} />)}</div>
        </div>
        <p class="hint" id="sing-msg" style="margin:0;min-height:20px;color:var(--ink)">{audioSick.value ? 'iOS paused the sound. Tap anywhere to bring it back.' : g.msg}{g.phase === 'result' && last ? (last.hit ? (last.mean !== undefined && !g.msg ? `Hit, ${Math.round(last.mean)}¢ off.` : '') : 'Skipped.') : ''}</p>
        <div class="row">
          {g.phase !== 'result' && g.phase !== 'calibrating' && <>
            <button class="btn small" id="sing-hear" onClick={() => { if (!t) return; g.assisted = true; if (ex === 'chordtones' || ex === 'bass') { playPrompt(t, true); } else { audio.unlock(true); stopMusic(); audio.scheduleNotes([{ midi: t.promptMidis?.[0] ?? midiFor(t.targets[0]) }], audio.now + 0.05, { tone: 'guitar', dir: 'block', dur: 1.4 }); } g.openAt = audio.now + 1.9; if (g.phase === 'listening') g.phase = 'prompt'; rr(); }}>Hear it</button>
            <button class="btn small" id="sing-skip" onClick={() => { seq.stop(); stopMusic(); if (t?.item && ex !== 'match') t.item.forEach((id) => model.report(id, false)); finishTask({ hit: false, assisted: g.assisted }); }}>Skip</button>
          </>}
          {g.phase === 'result' && <button class="btn primary" id="sing-next" onClick={next}>{g.outcomes.length >= ROUND ? 'Finish' : 'Next'}</button>}
        </div>
        <p class="hint">Hold the note for {Math.round(HOLD_S * 1000)} ms to count. {mic.state === 'live' ? '' : 'Microphone paused.'}</p>
      </div>
      {done && summary && (
        <Sheet onClose={() => {}}>
          <p class="caption" style="text-align:center">{EXES.find((e) => e.id === ex)!.title}</p>
          <p class="mono" style="font-size:48px;text-align:center;margin:0" id="sing-summary">{summary.hits}/{summary.n}</p>
          <p class="hint" style="text-align:center">{summary.hits ? `Mean ${Math.round(summary.mean)}¢ off on the notes you hit.` : 'No hits this round.'}</p>
          <div class="stack"><button class="btn primary" onClick={() => { setSummary(null); setDone(false); g.outcomes = []; g.count = 0; begin(); }}>Again</button><button class="btn" onClick={onExit}>Done</button></div>
        </Sheet>
      )}
    </div>
  );
}

/** Inspection hook for headless checks (#debug-style); read-only data. */
if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__sing = { capture, mic };
