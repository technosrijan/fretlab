import { TabBar } from './TabBar';
import { Toast } from './Toast';
import { tab } from './router';
import { LabScreen } from '../modules/lab/LabScreen';
import { EarScreen } from '../modules/ear/EarScreen';
import { TodayScreen } from '../modules/today/TodayScreen';
import { FirstRun } from '../modules/today/FirstRun';
import { SessionBar } from './SessionBar';
import { SoundBar } from './SoundBar';
import { Tour } from './Tour';
import { Songs } from '../modules/songs/SongsScreen';
import { songView } from '../songs/state';
import { NeckScreen } from '../modules/neck/NeckScreen';
import { useEffect, useState } from 'preact/hooks';
import type { ComponentType } from 'preact';
import { attachCanvas, trackTaps } from '../ui/bloom';
import { startKeyTint } from '../ui/palette';
import { turnDay } from '../learn/home';

export function App() {
  useEffect(() => { trackTaps(); return startKeyTint(); }, []);
  useEffect(() => { const f = () => { if (!document.hidden) turnDay(); }; document.addEventListener('visibilitychange', f); addEventListener('pageshow', f); return () => { document.removeEventListener('visibilitychange', f); removeEventListener('pageshow', f); }; }, []);
  // the audio debug page is loaded only when asked for, so it stays out of the main bundle
  const [Dbg, setDbg] = useState<ComponentType | null>(null);
  useEffect(() => { if (location.hash === '#debug') void import('../modules/debug/Debug').then((m) => setDbg(() => m.Debug)); }, []);
  if (location.hash === '#debug') return Dbg ? <Dbg /> : null;
  return (
    <div class="shell">
      {tab.value === 'neck' ? <NeckScreen /> : tab.value === 'lab' ? (songView.value ? <Songs /> : <LabScreen />) : tab.value === 'ear' ? <EarScreen /> : <TodayScreen />}
      <SoundBar />
      <SessionBar />
      <TabBar />
      <FirstRun />
      <Tour />
      <Toast />
      <canvas ref={attachCanvas} class="bloom" aria-hidden="true" />
    </div>
  );
}
