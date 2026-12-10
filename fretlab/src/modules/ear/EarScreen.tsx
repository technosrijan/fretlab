import { signal } from '@preact/signals';
import { Header } from '../../app/Header';
import { Icon } from '../../ui/icons';
import { QualitiesScreen } from './qualities/QualitiesScreen';

export type EarModule = 'qualities';
export const earModule = signal<EarModule | null>(null);

const MODULES: { id: EarModule; title: string; blurb: string }[] = [
  { id: 'qualities', title: 'Qualities', blurb: 'Hear the colour of a chord: maj7, min7, sus, diminished, 9ths and 13ths.' },
];

export function EarScreen() {
  if (earModule.value === 'qualities') return <QualitiesScreen onBack={() => (earModule.value = null)} />;
  return (
    <>
      <Header title="Ear" />
      <main class="screen">
        <ul class="list">
          {MODULES.map((m) => (
            <li key={m.id}>
              <button class="tile" style="width:100%" id={`ear-${m.id}`} onClick={() => (earModule.value = m.id)}>
                <span style="flex:1"><strong style="font-family:var(--font-serif);font-size:18px">{m.title}</strong><span class="hint" style="margin:0;display:block">{m.blurb}</span></span>
                <Icon name="chevron" size={18} />
              </button>
            </li>
          ))}
        </ul>
      </main>
    </>
  );
}
