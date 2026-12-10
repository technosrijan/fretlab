import { useState } from 'preact/hooks';
import { Sheet } from '../../../app/Sheet';
import { Toggle } from '../../../ui/Controls';
import { Icon } from '../../../ui/icons';
import { settings } from '../../../state/settings';
import { audio } from '../../../audio/engine';
import { type Fam, ALL, BY, FAMS, LEVELS, PASS, PRESETS, ROUND, T1, T2 } from './data';
import { type QData, statsView } from './logic';

export const FAM_INK: Record<Fam, string> = { maj: 'var(--ochre)', min: 'var(--cobalt)', dom: 'var(--vermilion)', sus: 'var(--teal)', ten: 'var(--plum)' };
export const ink = (id: string) => FAM_INK[BY[id].fam];

export function Legend() {
  return <div class="legend">{(Object.keys(FAMS) as Fam[]).map((f) => <span key={f}><i style={`background:${FAM_INK[f]}`} />{FAMS[f]}</span>)}</div>;
}
function Beads({ pool, fresh = [] }: { pool: string[]; fresh?: string[] }) {
  return <span class="beads">{pool.map((id) => <span key={id} class={fresh.includes(id) ? 'fresh' : ''}><i style={`background:${ink(id)}`} />{BY[id].name}</span>)}</span>;
}

export function WelcomeSheet({ startText, onStart, onPractice }: { startText: string; onStart: () => void; onPractice: () => void }) {
  return (
    <Sheet onClose={() => {}}>
      <h2 class="title" style="margin:0 0 var(--s3)">Qualities</h2>
      <p style="margin:0 0 var(--s3)">Train your ear to hear chord quality: maj7 against min7, suspensions, diminished, 9ths, 13ths, on real piano and guitar recordings. The root moves every question, so you learn the colour, not the pitch.</p>
      <Legend />
      <p class="hint">Progress from ChordLab does not carry over; this starts fresh.</p>
      <div class="stack"><button class="btn primary" id="q-start" onClick={onStart}>{startText}</button><button class="btn" onClick={onPractice}>Free practice library</button></div>
    </Sheet>
  );
}

export function CareerSheet({ d, current, onPick, onClose }: { d: QData; current: number | null; onPick: (n: number) => void; onClose: () => void }) {
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s2)">Career</h2>
      <p class="hint" style="margin:0 0 var(--s3)">Score 8 of 10 in a round to unlock the next level. Bold names are new to that level.</p>
      <ul class="list">
        {LEVELS.map((L, i) => {
          const n = i + 1, locked = n > d.unlocked, best = d.levelBest[n], cleared = (best ?? 0) >= PASS * 100;
          return (
            <li key={n}>
              <button class="tile levelrow" disabled={locked} aria-current={current === n} onClick={() => onPick(n)}>
                <span class="mono" style="min-width:24px">{locked ? <Icon name="lock" size={16} /> : n}</span>
                <span style="flex:1"><span style="font-family:var(--font-serif);font-weight:600">{L.name}</span><br />{L.pool.length > 8 ? <span class="hint" style="margin:0">All {L.pool.length} chords</span> : <Beads pool={L.pool} fresh={L.fresh} />}</span>
                <span class="mono" style={cleared ? 'color:var(--moss)' : 'color:var(--ink-3)'}>{locked ? '' : best != null ? `${best}%` : 'NEW'}</span>
              </button>
            </li>
          );
        })}
      </ul>
    </Sheet>
  );
}

export function LibrarySheet({ d, current, onStack, onCustom, onClose }: { d: QData; current: string | null; onStack: (id: string) => void; onCustom: (ids: string[]) => void; onClose: () => void }) {
  const [sel, setSel] = useState<string[]>(d.custom);
  const toggle = (id: string) => setSel(sel.includes(id) ? sel.filter((x) => x !== id) : [...sel, id]);
  const chips = (ids: string[]) => <div class="chips">{ids.map((id) => <button key={id} class="chip" aria-pressed={sel.includes(id)} style={`border-left:3px solid ${ink(id)}`} onClick={() => toggle(id)}>{BY[id].name}</button>)}</div>;
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Practice library</h2>
      <p class="caption">Preset stacks</p>
      <ul class="list">{PRESETS.map((p) => (
        <li key={p.id}><button class="tile" style="width:100%" aria-current={current === p.id} onClick={() => onStack(p.id)}>
          <span style="flex:1"><strong>{p.name}</strong><br />{p.pool.length > 8 ? <span class="hint" style="margin:0">{p.pool.length} chords</span> : <Beads pool={p.pool} />}</span>
          <span class="mono hint" style="margin:0">{p.pool.length}</span>
        </button></li>
      ))}</ul>
      <p class="caption" style="margin-top:var(--s4)">Custom stack</p>
      <p class="hint" style="margin:0">Tier 1</p>{chips(T1)}<p class="hint" style="margin:var(--s2) 0 0">Tier 2</p>{chips(T2)}
      <div class="row" style="margin-top:var(--s4)">
        <button class="btn" onClick={() => setSel([])}>Clear</button>
        <button class="btn primary" id="q-custom" disabled={sel.length < 2} onClick={() => onCustom(ALL.filter((id) => sel.includes(id)))}>{sel.length < 2 ? 'Pick two or more' : `Start custom (${sel.length})`}</button>
      </div>
    </Sheet>
  );
}

export function StatsSheet({ d, onClose }: { d: QData; onClose: () => void }) {
  const v = statsView(d, ALL);
  const kpi = (l: string, x: string | number) => <div class="kpi"><span class="caption">{l}</span><b class="mono">{x}</b></div>;
  const pill = (r: { id: string; p: number }) => <span class="pill" key={r.id} style={`border-left:3px solid ${ink(r.id)}`}>{BY[r.id].name} {Math.round(r.p * 100)}%</span>;
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Stats</h2>
      <div class="kpis">
        {kpi('Answered', v.answered)}{kpi('Accuracy', v.accuracy == null ? '–' : `${Math.round(v.accuracy * 100)}%`)}{kpi('Best streak', d.bestStreak)}
        {kpi('Career high', d.hi.career.toLocaleString())}{kpi('Practice high', d.hi.practice.toLocaleString())}{kpi('Levels', `${v.levelsCleared}/${LEVELS.length}`)}
      </div>
      {v.strong.length + v.weak.length >= 2 ? (
        <><p class="caption">Strongest</p><div class="row">{v.strong.map(pill)}</div><p class="caption">Needs work</p><div class="row">{v.weak.map(pill)}</div></>
      ) : <p class="hint">Answer each chord at least three times to see your strongest and weakest qualities.</p>}
      {v.confused.length > 0 && <><p class="caption">Most confused</p>{v.confused.map((x, i) => <p key={i} style="margin:2px 0"><strong>{BY[x.a].name}</strong> heard as <strong>{BY[x.b].name}</strong> <span class="mono hint">×{x.k}</span></p>)}</>}
      {v.bars.length > 0 && <><p class="caption" style="margin-top:var(--s4)">Per-chord accuracy</p>{v.bars.map((r) => (
        <div key={r.id} class="barrow"><span style={`border-left:3px solid ${ink(r.id)};padding-left:var(--s2)`}>{BY[r.id].name}</span><span class="track"><i style={`width:${Math.max(4, r.p * 100)}%;background:${r.p >= 0.8 ? 'var(--moss)' : r.p >= 0.6 ? 'var(--ochre)' : 'var(--crimson)'}`} /></span><span class="mono">{Math.round(r.p * 100)}%</span></div>
      ))}</>}
    </Sheet>
  );
}

export function QSettingsSheet({ d, onChange, onReset, onClose }: { d: QData; onChange: (s: Partial<QData['settings']>) => void; onReset: () => void; onClose: () => void }) {
  const s = settings().value;
  const [armed, setArmed] = useState(false);
  const row = (title: string, sub: string, ctl: preact.ComponentChildren) => <div class="setrow"><div><strong>{title}</strong><div class="hint" style="margin:0">{sub}</div></div>{ctl}</div>;
  const offline = !!(navigator.serviceWorker && navigator.serviceWorker.controller);
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Qualities settings</h2>
      {row('Zen mode', 'No timer. The streak bonus still counts.', <Toggle label="Zen mode" on={d.settings.zen} onChange={(v) => onChange({ zen: v })} />)}
      {row('Auto-advance', 'Move on after a correct answer.', <Toggle label="Auto-advance" on={d.settings.auto} onChange={(v) => onChange({ auto: v })} />)}
      {row('Arpeggiate', 'Play notes one by one, low to high.', <Toggle label="Arpeggiate" on={d.settings.arp} onChange={(v) => onChange({ arp: v })} />)}
      {row('Guitar voicings', 'Play each quality as a playable guitar voicing.', <Toggle label="Guitar voicings" on={d.settings.guitarVoicings} onChange={(v) => onChange({ guitarVoicings: v })} />)}
      {row('Haptics', 'A small tap on every press.', <Toggle label="Haptics" on={s.haptics} onChange={(v) => { settings().value = { ...settings().value, haptics: v }; }} />)}
      {row('Volume', '', <input type="range" min="0" max="1" step="0.05" value={s.vol} aria-label="Volume" onInput={(e) => { const v = Number((e.target as HTMLInputElement).value); settings().value = { ...settings().value, vol: v }; audio.setVol(v); }} />)}
      {row('Offline', offline ? 'Ready. The app and recordings work without a connection.' : 'Not cached yet. Open once with a connection.', null)}
      {row('Reset progress', 'Clears levels, scores and per-chord stats.', <button class="btn small" id="q-reset" style="color:var(--crimson)" onClick={() => { if (armed) { setArmed(false); onReset(); } else { setArmed(true); setTimeout(() => setArmed(false), 3000); } }}>{armed ? 'Tap again' : 'Reset'}</button>)}
      <p class="hint">Keys: 1 to 9 and 0 answer · space replay · enter next · a arpeggio · t instrument.</p>
    </Sheet>
  );
}

export function SummarySheet({ n, level, score, passed, unlockedNow, onNext, onRetry, onMap }: { n: number; level: number; score: number; passed: boolean; unlockedNow: boolean; onNext: () => void; onRetry: () => void; onMap: () => void }) {
  const last = level === LEVELS.length;
  return (
    <Sheet onClose={() => {}}>
      <p class="caption" style={`text-align:center;color:${passed ? 'var(--moss)' : 'var(--crimson)'}`}>{passed ? 'Level cleared' : 'Keep going'}</p>
      <p class="mono" style="font-size:48px;text-align:center;margin:0" id="q-summary-score">{n}/{ROUND}</p>
      <p class="hint" style="text-align:center">Level {level} · {LEVELS[level - 1].name} · {Math.round((n / ROUND) * 100)}% · {score.toLocaleString()} points</p>
      <p style="text-align:center">{passed ? (last ? 'Grandmaster complete. Every chord quality, by ear.' : unlockedNow ? `Level ${level + 1} unlocked: ${LEVELS[level].name}.` : 'Steady work.') : 'You need 8 of 10 to unlock the next level. Replays are free; use them.'}</p>
      <div class="stack">
        {passed && !last && <button class="btn primary" onClick={onNext}>Level {level + 1}</button>}
        <button class={`btn ${passed && !last ? '' : 'primary'}`} onClick={onRetry}>{passed ? `Play level ${level} again` : `Retry level ${level}`}</button>
        <button class="btn" onClick={onMap}>Level map</button>
      </div>
    </Sheet>
  );
}
