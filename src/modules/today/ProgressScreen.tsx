import { Icon } from '../../ui/icons';
import { sofar, weakName } from '../../learn/describe';
import { model } from '../../learn/model';
import { addDays, calendar, dayKey, streakOf } from '../../learn/progress';
import { SETTLED } from '../../learn/items';
import { SKILL_LABEL, SKILLS } from '../../learn/skills';
import { days, launch, snapshots } from '../../state/session';
import { Spark } from './Spark';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKS = 5;

/** How it is going, in ink: colour is kept for notes. */
export function ProgressScreen({ onBack }: { onBack: () => void }) {
  const today = dayKey();
  const streak = streakOf(days.value, today);
  const cal = calendar(days.value, today, WEEKS);
  const week = days.value.filter((d) => d.date > addDays(today, -7)).reduce((a, d) => a + d.minutes, 0);
  return (
    <>
      <div style="padding:var(--s4) var(--margin) 0"><button class="back" id="progress-back" onClick={onBack}><Icon name="back" /> Today</button></div>
      <main class="screen today">
        <h1 class="display" style="margin:var(--s2) 0 var(--s4)">Progress</h1>
        <ul class="rows" id="mastery">
          {SKILLS.map((k) => {
            const st = model.standing(k);
            const weak = model.weakSpot(k);
            const name = weak && weakName(weak.id);
            const series = snapshots.value.slice(-30).map((x) => x.mastery[k]).filter((x) => typeof x === 'number');
            return (
              <li key={k}>
                <button class="rowbtn skill" onClick={() => launch(k)} aria-label={`Practise ${SKILL_LABEL[k]}`}>
                  <span class="t">
                    <b>{SKILL_LABEL[k]}</b>
                    <em>{st.n === 0 ? 'Not started' : st.pct === null ? `${st.n} ${st.n === 1 ? 'answer' : 'answers'}. A percentage shows after ${SETTLED}.` : name ? `Weakest ${name.replace(' is ', ': ')}, ${sofar(weak!).replace(' so far', '')}` : `${st.n} answers`}</em>
                    {st.pct !== null && <span class="inkbar" aria-hidden="true"><i style={`width:${st.pct}%`} /></span>}
                  </span>
                  {st.pct !== null && series.length > 2 && <span class="muted"><Spark values={series} w={44} h={18} /></span>}
                  {st.pct !== null && <span class="m big">{st.pct}%</span>}
                </button>
              </li>
            );
          })}
        </ul>
        <h3 class="then">Days</h3>
        <p class="hint" style="margin:0 0 var(--s3)">{Math.round(week)} min in the last seven days{streak > 0 ? `, ${streak} ${streak === 1 ? 'day' : 'days'} in a row` : ''}. Every exercise counts, on its own or in a set.</p>
        <div class="daygrid" id="cal" role="img" aria-label={`Practice calendar, last ${WEEKS} weeks`}>
          {DAYS.map((d) => <span key={d} class="dn">{d}</span>)}
          {cal.flatMap((col) => col.map((d, i) => (
            <i key={d?.date ?? `x${i}`} class={d ? (d.minutes >= 20 ? 'h3' : d.minutes >= 8 ? 'h2' : d.minutes > 0 ? 'h1' : '') : 'x'} data-today={d?.date === today || undefined}>{d && d.minutes > 0 ? min(d.minutes) : ''}</i>
          )))}
        </div>
      </main>
    </>
  );
}
const min = (m: number) => Math.max(1, Math.round(m));
