import { Icon } from '../../ui/icons';
import { sofar, weakName } from '../../learn/describe';
import { model } from '../../learn/model';
import { addDays, calendar, dayKey, streakOf } from '../../learn/progress';
import { SETTLED } from '../../learn/items';
import { SKILL_LABEL, SKILLS } from '../../learn/skills';
import { homeName, home, homeOf } from '../../learn/home';
import { standing } from '../../learn/items';
import { pc } from '../../theory/pitch';
import { touch } from '../../ui/motif/Climb';
import { degreeDot } from '../../ui/motif/hero';
import { noteColor } from '../../ui/palette';
import { days, launch, snapshots } from '../../state/session';
import { Spark } from './Spark';

const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
const WEEKS = 5;

/** How well one note of the key is known by ear, from every exercise that asks for it by number. */
export const noteStanding = (d: string) => standing(['degree', 'bass', 'think', 'sing:degree'].map((k) => model.items.get(`${k}:${d}`)).filter((i) => i !== undefined));
const NOTES = ['1', '2', '3', '4', '5', '6', '7'];

/** How it is going: each note in its own colour, and each day in the key it was played in. */
export function ProgressScreen({ onBack }: { onBack: () => void }) {
  const today = dayKey();
  const streak = streakOf(days.value, today);
  const cal = calendar(days.value, today, WEEKS);
  const week = days.value.filter((d) => d.date > addDays(today, -7)).reduce((a, d) => a + d.minutes, 0);
  const notes = NOTES.map((d) => ({ d, st: noteStanding(d), dot: degreeDot(d, home()) }));
  return (
    <>
      <div class="field topfield exband">
        <div class="row between exhead"><button class="back" id="progress-back" onClick={onBack}><Icon name="back" /> Today</button></div>
        <h1 class="pickname">Progress</h1>
      </div>
      <main class="screen today">
        <h3 class="then">How well you know each note</h3>
        <div class="known" id="known">
          {notes.map(({ d, st, dot }) => (
            <button key={d} onClick={() => touch([{ midi: dot.midis[0], at: 0 }])} aria-label={st.pct === null ? `Note ${d}, not enough answers yet. Tap to hear it` : `Note ${d}, ${st.pct}% right. Tap to hear it`}>
              <span>{st.pct === null ? '' : `${st.pct}%`}</span>
              <i class={st.pct === null ? 'empty' : ''} style={st.pct === null ? `border-color:${noteColor(dot.pc)}` : `height:${Math.max(12, st.pct * 1.2)}px;background:${noteColor(dot.pc)}`} />
              <b>{d}</b>
            </button>
          ))}
        </div>
        {notes.some((n) => n.st.pct === null) && <p class="hint">A column fills once you have answered {SETTLED} questions about that note.</p>}
        <h3 class="then">The keys you have played in</h3>
        <p class="hint" style="margin:0 0 var(--s3)">Each day you practise is painted in its home note. {Math.round(week)} min in the last seven days{streak > 0 ? `, ${streak} ${streak === 1 ? 'day' : 'days'} in a row` : ''}.</p>
        <div class="daygrid" id="cal" role="img" aria-label={`Practice calendar, last ${WEEKS} weeks`}>
          {DAYS.map((d) => <span key={d} class="dn">{d}</span>)}
          {cal.flatMap((col) => col.map((d, i) => {
            const k = d && d.minutes > 0 ? homeOf(d.date) : null;
            return <i key={d?.date ?? `x${i}`} class={!d ? 'x' : k ? 'p' : ''} style={k ? `background:${noteColor(pc(k.tonic))}` : undefined} data-today={d?.date === today || undefined} title={d && k ? `${min(d.minutes)} min` : undefined}>{k ? homeName(k) : ''}</i>;
          }))}
        </div>
        <h3 class="then">Exercises</h3>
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
                    <em>{st.n === 0 ? 'Not started' : st.pct === null ? `${st.n} ${st.n === 1 ? 'answer' : 'answers'}. A percentage shows after ${SETTLED}.` : name ? `Weakest ${name.replace(' is ', ': ')}, ${sofar(weak!)}` : `${st.n} answers`}</em>
                    {st.pct !== null && <span class="inkbar" aria-hidden="true"><i style={`width:${st.pct}%`} /></span>}
                  </span>
                  {st.pct !== null && series.length > 2 && <span class="muted"><Spark values={series} w={44} h={18} /></span>}
                  {st.pct !== null && <span class="m big">{st.pct}%</span>}
                </button>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
const min = (m: number) => Math.max(1, Math.round(m));
