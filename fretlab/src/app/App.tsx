import { TabBar } from './TabBar';
import { Toast } from './Toast';
import { tab } from './router';
import { Debug } from '../modules/debug/Debug';
import { LabScreen } from '../modules/lab/LabScreen';
import { EarScreen } from '../modules/ear/EarScreen';
import { TodayScreen } from '../modules/today/TodayScreen';
import { FirstRun } from '../modules/today/FirstRun';
import { SessionBar } from './SessionBar';
import { NeckScreen } from '../modules/neck/NeckScreen';

export function App() {
  if (location.hash === '#debug') return <Debug />;
  return (
    <div class="shell">
      {tab.value === 'neck' ? <NeckScreen /> : tab.value === 'lab' ? <LabScreen /> : tab.value === 'ear' ? <EarScreen /> : <TodayScreen />}
      <SessionBar />
      <TabBar />
      <FirstRun />
      <Toast />
    </div>
  );
}
