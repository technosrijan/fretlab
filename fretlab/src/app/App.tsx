import { Header } from './Header';
import { TabBar } from './TabBar';
import { Toast } from './Toast';
import { TABS, tab } from './router';
import { Debug } from '../modules/debug/Debug';
import { LabScreen } from '../modules/lab/LabScreen';
import { EarScreen } from '../modules/ear/EarScreen';
import { NeckScreen } from '../modules/neck/NeckScreen';

export function App() {
  if (location.hash === '#debug') return <Debug />;
  const title = TABS.find((t) => t.id === tab.value)!.label;
  return (
    <div class="shell">
      {tab.value === 'neck' ? <NeckScreen /> : tab.value === 'lab' ? <LabScreen /> : tab.value === 'ear' ? <EarScreen /> : <><Header title={title} /><main class="screen"><p class="caption">{title}</p></main></>}
      <TabBar />
      <Toast />
    </div>
  );
}
