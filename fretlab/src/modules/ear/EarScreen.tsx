import { Header } from '../../app/Header';
import { Icon } from '../../ui/icons';
import { noteColor, ON_NOTE } from '../../ui/palette';
import { model } from '../../learn/model';
import { type EarModule, earModule } from './route';
import { BassScreen } from './functional/BassScreen';
import { DegreesScreen } from './functional/DegreesScreen';
import { ProgressionsScreen } from './functional/ProgressionsScreen';
import { SingScreen } from '../sing/SingScreen';
import { QualitiesScreen } from './qualities/QualitiesScreen';

const MODULES: { id: EarModule; title: string; blurb: string; skill: 'degrees' | 'bass' | 'progressions' | 'qualities' | 'sing' }[] = [
  { id: 'degrees', title: 'Degrees', blurb: 'Name a note by its pull toward home, in any key.', skill: 'degrees' },
  { id: 'bass', title: 'Bass', blurb: 'Follow the root movement under a progression.', skill: 'bass' },
  { id: 'progressions', title: 'Progressions', blurb: 'Name every chord as a numeral.', skill: 'progressions' },
  { id: 'qualities', title: 'Qualities', blurb: 'Hear the colour of a chord: maj7, min7, sus, diminished, 9ths and 13ths.', skill: 'qualities' },
  { id: 'sing', title: 'Sing', blurb: 'Sing a degree, a chord tone or a bass note and see how close you land.', skill: 'sing' },
];

const MOTIF: Record<EarModule, string> = { degrees: '1·5', bass: '♩', progressions: 'I–V', qualities: '7', sing: '♪' } as Record<EarModule, string>;

export function EarScreen() {
  const back = () => (earModule.value = null);
  switch (earModule.value) {
    case 'degrees': return <DegreesScreen onBack={back} />;
    case 'bass': return <BassScreen onBack={back} />;
    case 'progressions': return <ProgressionsScreen onBack={back} />;
    case 'qualities': return <QualitiesScreen onBack={back} />;
    case 'sing': return <SingScreen onBack={back} />;
  }
  return (
    <>
      <Header title="Ear" />
      <main class="screen">
        <p class="hint" style="margin:0 0 var(--s4)">Five ways to train what you hear. Pick one and let it ring.</p>
        <ul class="earcards">
          {MODULES.map((m, i) => {
            const mastery = Math.round(model.masteryOf(m.skill) * 100);
            return (
              <li key={m.id}>
                <button class="earcard" id={`ear-${m.id}`} onClick={() => (earModule.value = m.id)}>
                  <span class="badge" style={`background:${noteColor((i * 7 + 3) % 12)};color:${ON_NOTE}`}>{MOTIF[m.id]}</span>
                  <span class="t"><b>{m.title}</b><em>{m.blurb}</em></span>
                  <span class="pc">{model.practised(m.skill) ? `${mastery}%` : 'New'}</span>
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
