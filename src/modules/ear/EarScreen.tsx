import { Header } from '../../app/Header';
import { useEffect } from 'preact/hooks';
import { home, homeName } from '../../learn/home';
import { earKey } from '../../ui/palette';
import { Score } from '../../ui/motif/Score';
import { model } from '../../learn/model';
import { type EarModule, earModule } from './route';
import { BassScreen } from './functional/BassScreen';
import { ThinkScreen } from './functional/ThinkScreen';
import { DegreesScreen } from './functional/DegreesScreen';
import { ProgressionsScreen } from './functional/ProgressionsScreen';
import { SingScreen } from '../sing/SingScreen';
import { QualitiesScreen } from './qualities/QualitiesScreen';

const MODULES: { id: EarModule; title: string }[] = [
  { id: 'degrees', title: 'Degrees' }, { id: 'think', title: 'In your head' }, { id: 'progressions', title: 'Progressions' },
  { id: 'qualities', title: 'Qualities' }, { id: 'sing', title: 'Sing' }, { id: 'bass', title: 'Bass' },
];

export function EarScreen() {
  const back = () => (earModule.value = null);
  const at = earModule.value;
  // Qualities and Sing's voice drills have no key to colour, so their controls stay plain
  useEffect(() => { earKey.value = at === 'qualities' ? 'none' : null; return () => { earKey.value = null; }; }, [at]);
  switch (at) {
    case 'degrees': return <DegreesScreen onBack={back} />;
    case 'think': return <ThinkScreen onBack={back} />;
    case 'bass': return <BassScreen onBack={back} />;
    case 'progressions': return <ProgressionsScreen onBack={back} />;
    case 'qualities': return <QualitiesScreen onBack={back} />;
    case 'sing': return <SingScreen onBack={back} />;
  }
  const k = home();
  return (
    <>
      <Header field title={`Ear, in ${homeName(k)}`} />
      <main class="screen ears">
        <ul class="rows">
          {MODULES.map((m) => {
            const st = model.standing(m.id);
            return (
              <li key={m.id}>
                <button class="open" id={`ear-${m.id}`} onClick={() => (earModule.value = m.id)}>
                  <b>{m.title}</b><em>{st.pct !== null ? `${st.pct}% right` : st.n ? 'Just started' : 'Not tried yet'}</em>
                </button>
                <Score skill={m.id} k={k} play />
              </li>
            );
          })}
        </ul>
      </main>
    </>
  );
}
