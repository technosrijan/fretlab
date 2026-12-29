import { Header } from '../../app/Header';
import { Icon } from '../../ui/icons';
import { model } from '../../learn/model';
import { type EarModule, earModule } from './route';
import { BassScreen } from './functional/BassScreen';
import { ThinkScreen } from './functional/ThinkScreen';
import { DegreesScreen } from './functional/DegreesScreen';
import { ProgressionsScreen } from './functional/ProgressionsScreen';
import { SingScreen } from '../sing/SingScreen';
import { QualitiesScreen } from './qualities/QualitiesScreen';

const MODULES: { id: EarModule; title: string; blurb: string; skill: EarModule }[] = [
  { id: 'degrees', title: 'Degrees', blurb: 'Name a note by its pull toward home, in any key.', skill: 'degrees' },
  { id: 'think', title: 'In your head', blurb: 'Hear a note in silence, then check it. No guitar, no mic.', skill: 'think' },
  { id: 'bass', title: 'Bass', blurb: 'Follow the root movement under a progression.', skill: 'bass' },
  { id: 'progressions', title: 'Progressions', blurb: 'Name every chord as a numeral.', skill: 'progressions' },
  { id: 'qualities', title: 'Qualities', blurb: 'Hear the colour of a chord: maj7, min7, sus, diminished, 9ths and 13ths.', skill: 'qualities' },
  { id: 'sing', title: 'Sing', blurb: 'Sing a degree, a chord tone or a bass note and see how close you land.', skill: 'sing' },
];

export function EarScreen() {
  const back = () => (earModule.value = null);
  switch (earModule.value) {
    case 'degrees': return <DegreesScreen onBack={back} />;
    case 'think': return <ThinkScreen onBack={back} />;
    case 'bass': return <BassScreen onBack={back} />;
    case 'progressions': return <ProgressionsScreen onBack={back} />;
    case 'qualities': return <QualitiesScreen onBack={back} />;
    case 'sing': return <SingScreen onBack={back} />;
  }
  return (
    <>
      <Header title="Ear" />
      <main class="screen">
        <ul class="earcards">
          {MODULES.map((m) => {
            const st = model.standing(m.skill);
            return (
              <li key={m.id}>
                <button class="earcard" id={`ear-${m.id}`} onClick={() => (earModule.value = m.id)}>
                  <span class="t"><b>{m.title}</b><em>{m.blurb}</em></span>
                  <span class="pc">{st.pct !== null ? `${st.pct}%` : st.n ? 'Just started' : 'New'}</span>
                  <Icon name="chevron" size={18} />
                </button>
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
