import { render } from 'preact';
import { initStore } from './store/persist';
import { applyTheme } from './state/settings';
import { initHaptics } from './ui/haptics';
import { fitViewport } from './ui/viewport';
import './styles/base.css';
import { App } from './app/App';
import { bootAudio } from './audio/heal';
import { toast } from './app/Toast';
import { flush, getStore } from './store/persist';
import { model } from './learn/model';
import { loadProgress, tick, wireSession } from './state/session';

fitViewport();
bootAudio({
  onSick: () => toast('Sound paused by iOS — tap anywhere', 6000),
});
void initStore().then(async () => {
  await model.load(getStore());
  await loadProgress();
  wireSession();
  let t: number | undefined;
  model.onChange = () => { tick.value++; clearTimeout(t); t = window.setTimeout(() => { void model.save(getStore()); }, 1500); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { void model.save(getStore()); void flush(); } });
  applyTheme(); initHaptics(); render(<App />, document.getElementById('app')!);
  // fade out the launch screen that index.html paints before any code loads
  const boot = document.getElementById('boot');
  if (boot) requestAnimationFrame(() => { boot.classList.add('out'); setTimeout(() => boot.remove(), 400); });
});
