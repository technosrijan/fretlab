import { useEffect, useRef, useState } from 'preact/hooks';
import { audio } from '../../../audio/engine';
import { TONES, TONE_IDS, type ToneId } from '../../../audio/instruments';
import { audioSick } from '../../../audio/state';
import { toast } from '../../../app/Toast';
import { tab } from '../../../app/router';
import { Icon } from '../../../ui/icons';
import { haptic } from '../../../ui/haptics';
import { model } from '../../../learn/model';
import { settings } from '../../../state/settings';
import { neckAdhoc, labKey } from '../../../state/lab';
import { neckChord, neckKey } from '../../neck/state';
import { chord as mkChord } from '../../../theory/chords';
import { QUALITIES } from '../../../theory/qualities';
import { key as mkKey } from '../../../theory/keys';
import { spellPc } from '../../../theory/spelling';
import { rooted } from '../../../guitar/voicings';
import { lowFret } from '../../../guitar/fretboard';
import { bankStatus } from '../../../audio/banks';
import { healReplay, onControl } from '../../../audio/heal';
import { BY, FAMS, LEVELS, PRESETS, ROUND, ROOT_HI, ROOT_LO, fullName, rootName } from './data';
import { difficulty, finishRound, midisFor, pickChord, pickRoot, points, record, timeLimit } from './logic';
import { patchQ, qdata } from './store';
import { CareerSheet, LibrarySheet, Legend, QSettingsSheet, StatsSheet, SummarySheet, WelcomeSheet, ink } from './QSheets';

type Phase = 'idle' | 'loading' | 'ask' | 'correct' | 'review' | 'done';
interface Q { id: string; root: number; picked: string | null; pts?: number; timeout?: boolean }
interface G {
  mode: 'career' | 'practice'; level: number; stackId: string; pool: string[]; started: boolean;
  score: number; shown: number; streak: number; answered: number; correct: number; round: boolean[];
  q: Q | null; phase: Phase; lastId: string; lastRoot: number;
  limit: number; rem: number; run: boolean; startAt: number; last: number; hot: number;
}
const fresh = (): G => ({
  mode: 'career', level: 1, stackId: 'jazz', pool: LEVELS[0].pool.slice(), started: false, score: 0, shown: 0, streak: 0, answered: 0, correct: 0, round: [],
  q: null, phase: 'idle', lastId: '', lastRoot: -1, limit: 10, rem: 10, run: false, startAt: 0, last: 0, hot: 0,
});
/** The stack to practise: a saved custom one if that is what was last used. */
const stackOf = (d: { last: { stack: string }; custom: string[] }) =>
  (d.last.stack === 'custom' && d.custom.length > 1 ? { id: 'custom', pool: d.custom } : PRESETS.find((x) => x.id === d.last.stack) ?? PRESETS[0]);

/** A real grip for a quality at a root, root lowest and every naming tone in it (Settings › Guitar voicings). */
export function guitarVoicing(id: string, root: number) {
  const q = QUALITIES.find((x) => x.chordlabId === id);
  if (!q) return null;
  const c = mkChord(spellPc(root % 12, mkKey('C', 'major')), q.id);
  const all = rooted(c), low = all.filter((v) => v.rootString <= 1);
  const v = (low.length ? low : all).reduce((a, b) => (Math.abs(lowFret(b) - 5) < Math.abs(lowFret(a) - 5) ? b : a));
  return { v, c };
}

export function QualitiesScreen({ onBack }: { onBack: () => void }) {
  const g = useRef<G>(fresh()).current;
  const [, setN] = useState(0);
  const rr = () => setN((n) => n + 1);
  const [sheet, setSheet] = useState<null | 'welcome' | 'career' | 'library' | 'stats' | 'settings' | 'summary'>(null);
  const [summary, setSummary] = useState<{ n: number; level: number; score: number; passed: boolean; unlockedNow: boolean } | null>(null);
  const sheetOpen = useRef(false); sheetOpen.current = sheet !== null;
  const d = qdata().value;
  const S = d.settings;
  const tone = settings().value.qualitiesTone;
  const adv = useRef(0);
  const raf = useRef(0);
  const pulse = useRef(0);
  const [sounding, setSounding] = useState(false);
  const scoreEl = useRef<HTMLSpanElement>(null);

  /* ---------- timer ---------- */
  const paused = () => sheetOpen.current || document.hidden || audioSick.value;
  const tick = (now: number) => {
    if (!g.run) return;
    if (!paused()) {
      if (now > g.startAt) g.rem -= (now - Math.max(g.last, g.startAt)) / 1000;
      g.last = now;
      if (g.rem <= 0) { g.rem = 0; g.run = false; draw(); timeout(); return; }
    } else g.last = now;
    draw();
    raf.current = requestAnimationFrame(tick);
  };
  const bar = useRef<HTMLDivElement>(null);
  const draw = () => {
    const el = bar.current; if (!el) return;
    const fr = g.limit ? g.rem / g.limit : 1;
    el.style.transform = `scaleX(${fr.toFixed(4)})`;
    el.style.background = fr >= 0.55 ? 'var(--ink)' : fr >= 0.28 ? 'var(--ochre)' : 'var(--crimson)';
  };
  const timerStart = (limit: number, delay: number) => {
    cancelAnimationFrame(raf.current);
    g.limit = limit; g.rem = limit; g.run = true; g.startAt = performance.now() + delay * 1000; g.last = performance.now();
    draw(); raf.current = requestAnimationFrame(tick);
  };
  const timerStop = () => { g.run = false; cancelAnimationFrame(raf.current); return g.rem; };

  /* ---------- sound ---------- */
  const playChord = (id: string, root: number) => {
    audio.unlock(true);
    let r: { onset: number; total: number };
    const gv = S.guitarVoicings ? guitarVoicing(id, root) : null;
    if (gv) r = audio.playVoicing(gv.v, { tone: 'guitar', dir: S.arp ? 'arp' : 'down' });
    else r = audio.play(midisFor(id, root), S.arp ? 'arp' : 'block', tone);
    setSounding(true); clearTimeout(pulse.current); pulse.current = window.setTimeout(() => setSounding(false), Math.max(300, r.total * 800));
    return r;
  };

  /* ---------- flow ---------- */
  const begin = () => {
    // guitar grips are played on the guitar whatever instrument is chosen below
    const tone = S.guitarVoicings ? 'guitar' : settings().value.qualitiesTone;
    if (audio.ready(tone)) { next(); return; }
    g.phase = 'loading'; rr();
    audio.load(tone).then(() => { if (g.phase === 'loading') next(); }, () => {
      toast(`${TONES[tone].name} samples unavailable. Using Keys.`);
      if (!S.guitarVoicings) settings().value = { ...settings().value, qualitiesTone: 'keys' }; if (g.phase === 'loading') next();
    });
  };
  const resetSession = () => {
    clearTimeout(adv.current); timerStop();
    Object.assign(g, { score: 0, shown: 0, streak: 0, answered: 0, correct: 0, round: [], q: null, phase: 'idle' as Phase, lastId: '', started: true });
  };
  const startCareer = (level: number) => {
    g.mode = 'career'; g.level = level; g.pool = LEVELS[level - 1].pool.slice();
    patchQ((x) => ({ ...x, last: { ...x.last, mode: 'career', level } }));
    resetSession(); setSheet(null); begin();
  };
  const startPractice = (id: string, pool: string[]) => {
    g.mode = 'practice'; g.stackId = id; g.pool = pool.slice();
    patchQ((x) => ({ ...x, last: { ...x.last, mode: 'practice', stack: id } }));
    resetSession(); setSheet(null); begin();
  };
  const next = () => {
    clearTimeout(adv.current);
    if (g.mode === 'career' && g.round.length >= ROUND) { finish(); return; }
    const id = pickChord(g.pool, qdata().value.miss, g.lastId);
    const root = pickRoot(g.lastRoot);
    g.q = { id, root, picked: null }; g.lastRoot = root; g.lastId = id; g.phase = 'ask';
    const r = playChord(id, root);
    if (qdata().value.settings.zen) { timerStop(); g.limit = 0; } else timerStart(timeLimit(g.streak, difficulty(g.mode, g.level, g.pool.length)), r.onset);
    rr();
  };
  const finish = () => {
    g.phase = 'done';
    const n = g.round.filter(Boolean).length;
    const r = finishRound(qdata().value, g.level, n, g.score);
    qdata().value = r.data;
    setSummary({ n, level: g.level, score: g.score, passed: r.passed, unlockedNow: r.unlockedNow });
    setSheet('summary'); rr();
    if (r.unlockedNow) toast(`Level ${g.level + 1} unlocked.`);
  };
  const book = () => patchQ((x) => ({ ...x, bestStreak: Math.max(x.bestStreak, g.streak), hi: g.mode === 'practice' ? { ...x.hi, practice: Math.max(x.hi.practice, g.score) } : x.hi }));
  const answer = (id: string) => {
    audio.unlock(true); haptic();
    if (g.phase === 'correct' || g.phase === 'review') { playChord(id, g.q!.root); return; }
    if (g.phase !== 'ask' || !g.q) return;
    const rem = timerStop(), q = g.q, ok = id === q.id;
    q.picked = id;
    patchQ((x) => record(x, q.id, ok, id));
    model.report(`quality:${q.id}`, ok);
    g.answered++;
    if (ok) {
      const pts = points(rem, g.limit, qdata().value.settings.zen, g.streak);
      g.streak++; g.correct++; g.score += pts; q.pts = pts; g.phase = 'correct';
      if (g.streak % 5 === 0) { toast('5 in a row.'.replace('5', String(g.streak))); g.hot = Date.now() + 1000; setTimeout(rr, 1050); }
      if (qdata().value.settings.auto) adv.current = window.setTimeout(() => { if (!sheetOpen.current) next(); }, 1750);
    } else { g.streak = 0; g.phase = 'review'; playChord(id, q.root); }
    if (g.mode === 'career') g.round.push(ok);
    book(); animateScore(); rr();
  };
  function timeout() {
    if (g.phase !== 'ask' || !g.q) return;
    const q = g.q; q.picked = null; q.timeout = true;
    patchQ((x) => record(x, q.id, false, null)); model.report(`quality:${q.id}`, false);
    g.answered++; g.streak = 0; g.phase = 'review';
    if (g.mode === 'career') g.round.push(false);
    book(); rr();
  }
  const animateScore = () => {
    const from = g.shown, to = g.score, t0 = performance.now();
    const step = (t: number) => {
      const p = Math.min(1, (t - t0) / 450), e = 1 - Math.pow(1 - p, 3);
      g.shown = Math.round(from + (to - from) * e);
      if (scoreEl.current) scoreEl.current.textContent = g.shown.toLocaleString();
      if (p < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  };
  const replay = () => {
    audio.unlock(true);
    if (!g.started) { if (!S.zen || true) { const lv = d.last.mode === 'career' ? Math.min(d.last.level, d.unlocked) : 1; if (d.last.mode === 'practice') { const p = stackOf(d); startPractice(p.id, p.pool); } else startCareer(lv); } return; }
    if (g.phase === 'loading') return;
    if (!g.q) { next(); return; }
    playChord(g.q.id, g.q.root);
  };
  const chooseTone = (id: ToneId) => {
    settings().value = { ...settings().value, qualitiesTone: id };
    audio.unlock(true);
    if (!audio.ready(id)) audio.load(id).catch(() => { toast(`${TONES[id].name} samples unavailable. Using Keys.`); settings().value = { ...settings().value, qualitiesTone: 'keys' }; });
  };

  /* ---------- lifecycle ---------- */
  // a sheet opened over a finished question holds the next one back; closing it carries on
  useEffect(() => {
    if (sheet !== null || g.phase !== 'correct' || !qdata().value.settings.auto) return;
    clearTimeout(adv.current);
    adv.current = window.setTimeout(() => { if (!sheetOpen.current && g.phase === 'correct') next(); }, 700);
  }, [sheet]);
  const healRef = useRef<(e: Event) => void>(() => {});
  healRef.current = (e) => { if (g.phase === 'ask' && g.q && !sheetOpen.current && !onControl(e)) playChord(g.q.id, g.q.root); };
  useEffect(() => { const f = (e: Event) => healRef.current(e); healReplay.current = f; return () => { if (healReplay.current === f) healReplay.current = null; }; }, []);
  useEffect(() => {
    if (!qdata().value.welcomed) setSheet('welcome');
    else if (d.last.mode === 'career') { g.level = Math.min(d.last.level, d.unlocked); g.pool = LEVELS[g.level - 1].pool.slice(); }
    else { const p = stackOf(d); g.mode = 'practice'; g.stackId = p.id; g.pool = p.pool.slice(); }
    rr();
    return () => { cancelAnimationFrame(raf.current); clearTimeout(adv.current); clearTimeout(pulse.current); g.run = false; audio.stopAll('music', 0.05); };
  }, []);
  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      if (sheetOpen.current || (e.target as HTMLElement).tagName === 'INPUT' || e.metaKey || e.ctrlKey || e.altKey) return;
      const ordered = g.pool.slice().sort((a, b) => BY[a].i - BY[b].i);
      if (/^[0-9]$/.test(e.key)) { const i = e.key === '0' ? 9 : Number(e.key) - 1; if (ordered[i]) { e.preventDefault(); answer(ordered[i]); } }
      else if (e.key === ' ' || e.key === 'r') { e.preventDefault(); replay(); }
      else if (['Enter', 'n', 'ArrowRight'].includes(e.key)) { if (g.phase === 'correct' || g.phase === 'review') next(); }
      else if (e.key === 'a') patchQ((x) => ({ ...x, settings: { ...x.settings, arp: !x.settings.arp } }));
      else if (e.key === 't') chooseTone(TONE_IDS[(TONE_IDS.indexOf(tone) + 1) % TONE_IDS.length]);
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  });

  /* ---------- render ---------- */
  const q = g.q, showing = !!q && (g.phase === 'correct' || g.phase === 'review');
  const ordered = g.pool.slice().sort((a, b) => BY[a].i - BY[b].i);
  const cols = ordered.length <= 4 ? 2 : ordered.length <= 12 ? 3 : 4;
  const freshIds = g.mode === 'career' ? LEVELS[g.level - 1].fresh : [];
  const acc = g.answered ? `${Math.round((100 * g.correct) / g.answered)}%` : '–';
  const startText = Object.keys(d.stats).length ? `Continue career · level ${Math.min(d.last.level, d.unlocked)}` : 'Start career · level 1';
  const needs = S.guitarVoicings ? 'guitar' : tone, bank = bankStatus(needs);
  const ringInk = showing ? ink(q!.id) : sounding ? 'var(--signal)' : 'var(--rule)';
  const showOnNeck = (id: string, root: number) => {
    const qq = QUALITIES.find((x) => x.chordlabId === id); if (!qq) return;
    const k = mkKey('C', 'major'); neckKey.value = k; labKey.value = labKey.value;
    neckAdhoc.value = mkChord(spellPc(root % 12, k), qq.id); neckChord.value = 'adhoc'; tab.value = 'neck';
  };
  void ROOT_LO; void ROOT_HI;

  return (
    <div class="qscreen">
      <div class="row between" style="padding:var(--s4) var(--margin) 0;flex-wrap:nowrap">
        <button class="back" onClick={onBack}><Icon name="back" /> Ear</button>
        <div class="row" style="margin:0">
          <button class="btn small" id="q-career" onClick={() => setSheet('career')}>Career</button>
          <button class="btn small" id="q-library" onClick={() => setSheet('library')}>Library</button>
          <button class="btn small" id="q-stats" onClick={() => setSheet('stats')}>Stats</button>
          <button class="btn small" aria-label="Settings" id="q-settings" onClick={() => setSheet('settings')}><Icon name="settings" size={18} /></button>
        </div>
      </div>
      <div class="hud">
        <div><span class="caption">Score</span><b class="mono" ref={scoreEl}>{g.shown.toLocaleString()}</b></div>
        <div><span class="caption">Streak</span><b class="mono" style={g.hot > Date.now() ? 'color:var(--signal)' : ''} id="q-streak">{g.streak}</b></div>
        <div><span class="caption">Accuracy</span><b class="mono">{acc}</b></div>
      </div>
      <div class="timerbar" aria-hidden="true">{S.zen ? <span class="mono hint" style="margin:0">—</span> : <div ref={bar} class="fill" />}</div>
      {g.mode === 'career' && g.started && <div class="dots" aria-label="Round progress">{Array.from({ length: ROUND }, (_, i) => <i key={i} class={i < g.round.length ? (g.round[i] ? 'ok' : 'bad') : i === g.round.length ? 'now' : ''} />)}</div>}
      <div class="qstage">
        <button class="replay" id="q-replay" aria-label="Play chord" onClick={replay} style={`border-color:${ringInk}`}><Icon name="play" size={34} /></button>
        <div class="fb" id="q-feedback" aria-live="polite">
          {g.phase === 'loading' ? <><p>Loading {TONES[needs].name.toLowerCase()} recordings, {bank.pct}%.</p><p class="hint">One-time download, then it works offline.</p></>
            : !g.started || !q ? <><p>Tap the circle to begin.</p><Legend /></>
            : g.phase === 'ask' ? (audioSick.value ? <><p>iOS paused the sound. Tap anywhere to bring it back.</p><p class="hint">The timer is paused.</p></> : <><p>Listen. What is the chord quality?</p><Legend /></>)
            : g.phase === 'correct' ? <>
                <p class="caption" style="color:var(--moss)">Correct <span class="mono" style="color:var(--ink)">+{q.pts}</span></p>
                <p class="nm" style={`border-left:3px solid ${ink(q.id)}`}>{fullName(q.id, q.root)} <span class="hint" style="margin:0">{FAMS[BY[q.id].fam]}</span></p>
                <p class="mono hint" style="margin:0">{BY[q.id].formula}</p>
                {BY[q.id].note && <p class="hint" style="margin:0">{BY[q.id].note}</p>}
                {!S.auto && <button class="btn primary small" id="q-next" onClick={next}>Next</button>}
              </>
            : g.phase === 'review' ? <>
                <p class="caption" style="color:var(--crimson)">{q.timeout ? "Time's up" : 'Not quite'}</p>
                <div class="cmp">
                  <div style={q.picked ? `border-left:3px solid ${ink(q.picked)}` : ''}><span class="caption">Your pick</span><b>{q.picked ? `${rootName(q.root)} ${BY[q.picked].name}` : '—'}</b><span class="mono hint" style="margin:0">{q.picked ? BY[q.picked].formula : 'no answer'}</span></div>
                  <div style={`border-left:3px solid ${ink(q.id)}`}><span class="caption">Correct</span><b>{fullName(q.id, q.root)}</b><span class="mono hint" style="margin:0">{BY[q.id].formula}</span></div>
                </div>
                <div class="row">
                  <button class="btn small" disabled={!q.picked} onClick={() => q.picked && playChord(q.picked, q.root)}><Icon name="play" size={16} /> Your pick</button>
                  <button class="btn small" onClick={() => playChord(q.id, q.root)}><Icon name="play" size={16} /> Correct</button>
                  {S.guitarVoicings && <button class="btn small" onClick={() => showOnNeck(q.id, q.root)}>Show on neck</button>}
                  <button class="btn primary small" id="q-next" style="margin-left:auto" onClick={next}>Next</button>
                </div>
              </>
            : <p>Round complete.</p>}
        </div>
        <div class="qgrid" style={`--cols:${cols}`}>
          {ordered.map((id, i) => {
            const c = BY[id];
            const state = showing ? (id === q!.id ? 'ok' : id === q!.picked ? 'bad' : 'dim') : '';
            const key = i < 9 ? i + 1 : i === 9 ? 0 : '';
            const isNew = !showing && freshIds.includes(id) && (d.stats[id]?.n ?? 0) < 6;
            return (
              <button key={id} class={`qtile ${state}`} data-id={id} style={`border-left-color:${ink(id)}`} onClick={() => answer(id)}>
                {key !== '' && <kbd>{key}</kbd>}{isNew && <span class="nw">New</span>}{state === 'ok' && <span class="bdg" style="color:var(--moss)"><Icon name="check" size={16} /></span>}{state === 'bad' && <span class="bdg" style="color:var(--crimson)"><Icon name="cross" size={16} /></span>}
                <b>{c.name}</b><small>{c.sub}</small>
              </button>
            );
          })}
        </div>
        <div class="tones" role="group" aria-label="Instrument">
          {TONE_IDS.map((id) => { const b = bankStatus(id); return <button key={id} aria-pressed={id === tone} onClick={() => chooseTone(id)}>{TONES[id].name}{b.state === 'loading' ? ` ${b.pct}%` : ''}</button>; })}
        </div>
      </div>

      {sheet === 'welcome' && <WelcomeSheet startText={startText} onClose={() => setSheet(null)} onStart={() => { patchQ((x) => ({ ...x, welcomed: true })); startCareer(Math.min(d.last.level, d.unlocked)); }} onPractice={() => { patchQ((x) => ({ ...x, welcomed: true })); setSheet('library'); }} />}
      {sheet === 'career' && <CareerSheet d={d} current={g.mode === 'career' && g.started ? g.level : null} onPick={startCareer} onClose={() => setSheet(null)} />}
      {sheet === 'library' && <LibrarySheet d={d} current={g.mode === 'practice' && g.started ? g.stackId : null}
        onStack={(id) => { const p = PRESETS.find((x) => x.id === id)!; startPractice(p.id, p.pool); }}
        onCustom={(ids) => { patchQ((x) => ({ ...x, custom: ids })); startPractice('custom', ids); }} onClose={() => setSheet(null)} />}
      {sheet === 'stats' && <StatsSheet d={d} onClose={() => setSheet(null)} />}
      {sheet === 'settings' && <QSettingsSheet d={d} onClose={() => { setSheet(null); if (g.phase === 'ask' && !qdata().value.settings.zen && !g.run) timerStart(g.limit || 10, 0); rr(); }}
        onChange={(s) => { patchQ((x) => ({ ...x, settings: { ...x.settings, ...s } })); if ('zen' in s && g.phase === 'ask') { if (s.zen) { timerStop(); g.limit = 0; } else { g.limit = 10; } rr(); } }}
        onReset={() => { patchQ((x) => ({ ...defaultReset(), settings: x.settings, welcomed: true })); resetSession(); g.started = false; g.mode = 'career'; g.level = 1; g.pool = LEVELS[0].pool.slice(); setSheet(null); toast('Progress reset.'); rr(); }} />}
      {sheet === 'summary' && summary && <SummarySheet {...summary}
        onNext={() => startCareer(summary.level + 1)} onRetry={() => startCareer(summary.level)} onMap={() => setSheet('career')} />}
    </div>
  );
}
import { defaultQData } from './logic';
const defaultReset = defaultQData;
