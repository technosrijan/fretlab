import { useState } from 'preact/hooks';
import { Header } from '../../app/Header';
import { updateReady } from '../../app/update';
import { Icon } from '../../ui/icons';
import { Segmented } from '../../ui/Controls';
import { reasonFor } from '../../learn/describe';
import { model } from '../../learn/model';
import { SKILL_LABEL } from '../../learn/skills';
import type { Minutes } from '../../learn/sessionPlan';
import { dayKey, streakOf } from '../../learn/progress';
import { settings } from '../../state/settings';
import { blockRemainingMs, days, endSession, finished, launch, pickUp, planToday, session, startSession } from '../../state/session';
import { audio } from '../../audio/engine';
import { day, home, homeName, weekday } from '../../learn/home';
import { Climb } from '../../ui/motif/Climb';
import { heroOf } from '../../ui/motif/hero';
import { Score } from '../../ui/motif/Score';
import { ProgressScreen } from './ProgressScreen';
import { SettingsSheet } from './SettingsSheet';

const min = (m: number) => Math.max(1, Math.round(m));

export function TodayScreen() {
  const [sheet, setSheet] = useState(false);
  const [progress, setProgress] = useState(false);
  if (progress) return <ProgressScreen onBack={() => setProgress(false)} />;

  const s = settings();
  const today = dayKey();
  const streak = streakOf(days.value, today);
  const todayMin = days.value.find((d) => d.date === today)?.minutes ?? 0;
  const plan = planToday(s.value.sessionMinutes);
  const [first, ...rest] = plan;
  const fin = finished.value, run = session.value;
  const startNow = () => { audio.unlock(true); finished.value = null; startSession(plan); };
  const k = home(), skill = run ? run.blocks[run.idx].skill : first.skill;
  return (
    <>
      <Header field title={`${weekday(day.value)} in ${homeName(k)}`}>
        <button class="iconbtn" id="open-settings" aria-label="Settings" onClick={() => setSheet(true)}><Icon name="settings" /></button>
      </Header>
      <main class="screen today fielded">
        <section class="field pick" id="today-pick">
          {updateReady.value && (
            <div class="notice" role="status" id="update-note">
              <span>A new version of FretLab is ready.</span>
              <button class="btn small" onClick={() => updateReady.value?.()}>Update</button>
            </div>
          )}
          {fin && (
            <div class="notice" role="status" id="sess-done">
              <span>Set done: {min(fin.minutes)} min, {fin.c} of {fin.n} right.</span>
              <button class="btn small" onClick={() => (finished.value = null)}>Dismiss</button>
            </div>
          )}
          <Climb hero={heroOf(skill, model.weakSpot(skill), k)} />
          <h2 class={SKILL_LABEL[skill].length > 9 ? 'pickname long' : 'pickname'}>{SKILL_LABEL[skill]}</h2>
          {run ? (
            <>
              <p class="why">{run.away ? 'You stopped in the middle of your set' : 'Your set is running'}: {run.idx + 1} of {run.blocks.length}, {min(blockRemainingMs(run, Date.now()) / 60000)} min left in this one.</p>
              <button class="btn primary big" id="carry-on" onClick={() => { audio.unlock(true); pickUp(); }}>Carry on</button>
              <button class="btn big" id="end-set" onClick={() => void endSession()}>End the set</button>
            </>
          ) : (
            <>
              <p class="why" id="today-why">{reasonFor(model, skill)}</p>
              <button class="btn primary big" id="start-session" onClick={startNow}><Icon name="play" size={18} /> Start, {first.minutes} min</button>
            </>
          )}
        </section>

        <section class="under">
          {!run && (
            <>
              <h3 class="then">Then, if you have time</h3>
              <ol class="rows" id="plan">
                {rest.map((b) => (
                  <li key={b.skill}>
                    <button class="rowbtn" onClick={() => launch(b.skill)} aria-label={`Practise ${SKILL_LABEL[b.skill]} on its own`}>
                      <Score skill={b.skill} k={k} w={104} h={54} />
                      <span class="t"><b>{SKILL_LABEL[b.skill]}</b><em>{b.minutes} min</em></span>
                    </button>
                  </li>
                ))}
              </ol>
              <div class="row between lenrow">
                <span class="hint">Whole set</span>
                <Segmented<'10' | '15' | '25' | '40'> label="Set length in minutes" value={String(s.value.sessionMinutes) as '25'}
                  options={(['10', '15', '25', '40'] as const).map((m) => ({ id: m, label: m === String(s.value.sessionMinutes) ? `${m} min` : m }))}
                  onChange={(v) => (s.value = { ...s.value, sessionMinutes: Number(v) as Minutes })} />
              </div>
            </>
          )}
          <button class="rowbtn solo" id="open-progress" onClick={() => setProgress(true)}>
            <span class="t"><b>Progress</b><em id="today-line">{todayMin > 0 ? `${min(todayMin)} min today. ` : 'Nothing played yet today. '}{streak > 0 ? `${streak} ${streak === 1 ? 'day' : 'days'} in a row.` : ''}</em></span>
            <Icon name="chevron" size={18} />
          </button>
        </section>
      </main>
      {sheet && <SettingsSheet onClose={() => setSheet(false)} />}
    </>
  );
}
