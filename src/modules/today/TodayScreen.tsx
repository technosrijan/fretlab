import { useState } from 'preact/hooks';
import { Header } from '../../app/Header';
import { Icon } from '../../ui/icons';
import { Segmented } from '../../ui/Controls';
import { model } from '../../learn/model';
import { SKILL_LABEL, SKILLS } from '../../learn/skills';
import type { Minutes } from '../../learn/sessionPlan';
import { calendar, dayKey, streakOf } from '../../learn/progress';
import { settings } from '../../state/settings';
import { days, finished, launch, planToday, session, snapshots, startSession } from '../../state/session';
import { Spark } from './Spark';
import { noteColor, ON_NOTE } from '../../ui/palette';
import { labKey } from '../../state/lab';
import { pc } from '../../theory/pitch';
import { audio } from '../../audio/engine';
import { SettingsSheet } from './SettingsSheet';

const PLAN_NOTE: Record<string, string> = {
  degrees: 'Name notes by their pull toward home.', qualities: 'Hear chord colours.', neck: 'One drill on the fretboard.',
  bass: 'Follow the roots.', progressions: 'Name the numerals.', sing: 'Sing what you hear.',
};

const SKILL_PC: Record<string, number> = { degrees: 0, neck: 7, qualities: 9, bass: 5, progressions: 2, sing: 4 };
const hello = () => { const h = new Date().getHours(); return h < 5 ? 'Late night session' : h < 12 ? 'Good morning' : h < 18 ? 'Good afternoon' : 'Good evening'; };

/** A ribbon of colour for the finished set: one bar per question, walking the circle of fifths from your key.
 *  Tall, bright bars are the ones you got right. */
function Ribbon({ c, n, tonic }: { c: number; n: number; tonic: number }) {
  const bars = Math.min(Math.max(n, 1), 30);
  const right = Math.round((c / Math.max(n, 1)) * bars);
  return (
    <svg class="ribbon" viewBox={`0 0 ${bars * 12} 40`} preserveAspectRatio="none" aria-hidden="true">
      {Array.from({ length: bars }, (_, i) => {
        const ok = i < right, h = ok ? 16 + ((i * 7) % 5) * 4.5 : 8;
        return <rect key={i} x={i * 12 + 1} y={20 - h / 2} width="10" height={h} rx="5" fill={noteColor((tonic + i * 7) % 12)} opacity={ok ? 1 : 0.35} />;
      })}
    </svg>
  );
}

export function TodayScreen() {
  const [sheet, setSheet] = useState(false);
  const s = settings();
  const today = dayKey();
  const streak = streakOf(days.value, today);
  const todayMin = days.value.find((d) => d.date === today)?.minutes ?? 0;
  const plan = planToday(s.value.sessionMinutes);
  const cal = calendar(days.value, today, 5);
  const mastery = model.allMastery();
  const fin = finished.value;
  const tonic = pc(labKey.value.tonic);
  const total = plan.reduce((a, b) => a + b.minutes, 0);
  const tint = (k: string) => (tonic + (SKILL_PC[k] ?? 0)) % 12;
  const streakLine = streak > 0
    ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row. Keep the groove going.`
    : 'Your first note of the week is waiting.';
  const startNow = () => { audio.unlock(true); finished.value = null; startSession(plan); };
  return (
    <>
      <div class="row between" style="padding-right:var(--margin)">
        <Header title="Today" />
        <button class="btn small" id="open-settings" aria-label="Settings" onClick={() => setSheet(true)}><Icon name="settings" size={20} /> Settings</button>
      </div>
      <main class="screen">
        {fin && (
          <div class="ident wow" role="status" id="sess-done" style="margin:0 calc(var(--margin) * -1) var(--s4)">
            <Ribbon c={fin.c} n={fin.n} tonic={tonic} />
            <span>Nice set. {Math.max(1, Math.round(fin.minutes))} min, {fin.c} of {fin.n} right.</span>
            <button class="btn small" onClick={() => (finished.value = null)}>Dismiss</button>
          </div>
        )}
        <p class="hello">{hello()}</p>
        <h2 class="big">{todayMin > 0 ? <>Still got{' '}<br />the groove.</> : <>Let's make{' '}<br />some music.</>}</h2>
        <p class="hint" id="today-line" style="margin:0 0 var(--s4)">
          {streakLine} {todayMin > 0 ? `${Math.max(1, Math.round(todayMin))} min today.` : ''}
        </p>

        <section class="hero" aria-label="Today's set">
          <svg class="wave" viewBox="0 0 150 60" aria-hidden="true"><path d="M0 30Q9 0 19 30T38 30T57 30T76 30T95 30T114 30T133 30T150 30" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" /></svg>
          <h3>Today's set</h3>
          <p>{total} minutes · {plan.length} tracks</p>
          <div class="play">
            <button class="go" id="start-session" disabled={!!session.value} onClick={startNow} aria-label={`Start ${total} minute session`}>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3.5v17l15-8.5z" /></svg>
            </button>
            <b>{session.value ? 'Session running' : 'Tap to play the set'}</b>
          </div>
        </section>
        <div class="row" style="margin-top:var(--s3)">
          <Segmented<'10' | '15' | '25' | '40'> label="Session length" value={String(s.value.sessionMinutes) as '25'}
            options={(['10', '15', '25', '40'] as const).map((m) => ({ id: m, label: `${m} min` }))}
            onChange={(v) => (s.value = { ...s.value, sessionMinutes: Number(v) as Minutes })} />
        </div>

        <div class="sec"><h3>The set list</h3><span>{total} min</span></div>
        <ul class="setlist" id="plan">
          {plan.map((b, i) => (
            <li key={b.skill}>
              <button class="track" onClick={() => launch(b.skill)} aria-label={`Practise ${SKILL_LABEL[b.skill]}`}>
                <span class="n" style={`background:${noteColor(tint(b.skill))};color:${ON_NOTE}`}>{i + 1}</span>
                <span class="t"><b>{SKILL_LABEL[b.skill]}</b><em>{PLAN_NOTE[b.skill]}</em></span>
                <span class="m">{b.minutes}:00</span>
              </button>
            </li>
          ))}
        </ul>

        <div class="sec"><h3>Your colours</h3><span>how well you know them</span></div>
        <ul class="rings" id="mastery">
          {SKILLS.map((k) => {
            const seen = model.practised(k);
            const pct = seen ? Math.round(mastery[k] * 100) : 0;
            const series = snapshots.value.slice(-30).map((x) => x.mastery[k] ?? 0);
            const r = 26, C = 2 * Math.PI * r;
            return (
              <li key={k}>
                <button onClick={() => launch(k)} aria-label={`Practise ${SKILL_LABEL[k]}`} class="ring">
                  <svg viewBox="0 0 64 64" aria-hidden="true"><circle cx="32" cy="32" r={r} stroke="var(--rule)" /><circle cx="32" cy="32" r={r} stroke={noteColor(tint(k))} stroke-dasharray={`${C * pct / 100} ${C}`} /></svg>
                  <span class="pct">{seen ? `${pct}%` : '·'}</span>
                  <span class="nm">{SKILL_LABEL[k]}</span>
                  <span class="muted sp"><Spark values={series} /></span>
                </button>
              </li>
            );
          })}
        </ul>
        {!SKILLS.some((k) => model.practised(k)) && <p class="hint">Play your first set and these rings will start to fill with colour.</p>}

        <div class="sec"><h3>Keep the groove</h3><span>last five weeks</span></div>
        <div class="cal" id="cal" role="img" aria-label="Practice calendar, last five weeks">
          {cal.map((col, w) => (
            <div key={w} class="calw">
              {col.map((d, i) => <i key={i} style={d && d.minutes > 0 ? `background:${noteColor((tonic + w * 7 + i * 2) % 12)}` : undefined} class={d ? (d.minutes >= 20 ? 'h3' : d.minutes >= 8 ? 'h2' : d.minutes > 0 ? 'h1' : '') : 'x'} title={d ? `${d.date}: ${Math.round(d.minutes)} min` : ''} />)}
            </div>
          ))}
        </div>
      </main>
      {sheet && <SettingsSheet onClose={() => setSheet(false)} />}
    </>
  );
}
