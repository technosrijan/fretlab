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
import { SettingsSheet } from './SettingsSheet';

const PLAN_NOTE: Record<string, string> = {
  degrees: 'Name notes by their pull toward home.', qualities: 'Hear chord colours.', neck: 'One drill on the fretboard.',
  bass: 'Follow the roots.', progressions: 'Name the numerals.', sing: 'Sing what you hear.',
};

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
  const total = plan.reduce((a, b) => a + b.minutes, 0);
  return (
    <>
      <div class="row between" style="padding-right:var(--margin)">
        <Header title="Today" />
        <button class="btn small" id="open-settings" aria-label="Settings" onClick={() => setSheet(true)}><Icon name="settings" size={20} /> Settings</button>
      </div>
      <main class="screen">
        {fin && (
          <div class="ident" role="status" id="sess-done" style="margin:0 calc(var(--margin) * -1) var(--s4)">
            <span>Session done: {Math.max(1, Math.round(fin.minutes))} min, {fin.c} of {fin.n} correct.</span>
            <button class="btn small" onClick={() => (finished.value = null)}>Dismiss</button>
          </div>
        )}
        <p class="hint" id="today-line" style="margin:0 0 var(--s4)">
          {streak > 0 ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row. ` : 'No streak yet. '}
          {todayMin > 0 ? `${Math.max(1, Math.round(todayMin))} min today.` : 'Nothing practised yet today.'}
        </p>

        <div class="caption">Plan</div>
        <div class="row">
          <Segmented<'10' | '15' | '25' | '40'> label="Session length" value={String(s.value.sessionMinutes) as '25'}
            options={(['10', '15', '25', '40'] as const).map((m) => ({ id: m, label: `${m} min` }))}
            onChange={(v) => (s.value = { ...s.value, sessionMinutes: Number(v) as Minutes })} />
        </div>
        <ul class="list" id="plan">
          {plan.map((b) => (
            <li key={b.skill} class="row between" style="flex-wrap:nowrap">
              <span><strong style="font-family:var(--font-serif);font-size:17px">{SKILL_LABEL[b.skill]}</strong><span class="hint" style="margin:0;display:block">{PLAN_NOTE[b.skill]}</span></span>
              <span class="mono hint" style="margin:0;white-space:nowrap">{b.minutes} min</span>
            </li>
          ))}
        </ul>
        <div class="row" style="margin-top:var(--s3)">
          <button class="btn primary" id="start-session" disabled={!!session.value} onClick={() => { finished.value = null; startSession(plan); }}>Start {total} minute session</button>
        </div>

        <div class="caption" style="margin-top:var(--s5)">Progress</div>
        <ul class="list" id="mastery">
          {SKILLS.map((k) => {
            const seen = model.practised(k);
            const pct = seen ? Math.round(mastery[k] * 100) : 0;
            const series = snapshots.value.slice(-30).map((x) => x.mastery[k] ?? 0);
            return (
              <li key={k} class="row" style="flex-wrap:nowrap;gap:var(--s3)">
                <button style="flex:1;text-align:left" onClick={() => launch(k)} aria-label={`Practise ${SKILL_LABEL[k]}`}>
                  <span style="font-family:var(--font-serif);font-size:16px">{SKILL_LABEL[k]}</span>
                  <span class="meter" aria-hidden="true"><i style={`width:${pct}%`} /></span>
                </button>
                <span class="muted"><Spark values={series} /></span>
                <span class="mono" style="width:40px;text-align:right">{seen ? `${pct}%` : '–'}</span>
              </li>
            );
          })}
        </ul>

        <div class="caption" style="margin-top:var(--s5)">Last five weeks</div>
        <div class="cal" id="cal" role="img" aria-label="Practice calendar, last five weeks">
          {cal.map((col, w) => (
            <div key={w} class="calw">
              {col.map((d, i) => <i key={i} class={d ? (d.minutes >= 20 ? 'h3' : d.minutes >= 8 ? 'h2' : d.minutes > 0 ? 'h1' : '') : 'x'} title={d ? `${d.date}: ${Math.round(d.minutes)} min` : ''} />)}
            </div>
          ))}
        </div>
      </main>
      {sheet && <SettingsSheet onClose={() => setSheet(false)} />}
    </>
  );
}
