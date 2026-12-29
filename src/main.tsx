import { render } from 'preact';
import { initStore } from './store/persist';
import { effect } from '@preact/signals';
import { applyTheme, settings } from './state/settings';
import { audio } from './audio/engine';
import { restoreLab } from './state/lab';
import { initHaptics } from './ui/haptics';
import { fitViewport } from './ui/viewport';
import './styles/base.css';
import { App } from './app/App';
import { bootAudio, healReplay } from './audio/heal';
import { preloadTones } from './audio/banks';
import { watchForUpdates } from './app/update';
import { toast } from './app/Toast';
import { flush, getStore } from './store/persist';
import { model } from './learn/model';
import { loadProgress, restoreSession, tick, wireSession } from './state/session';

fitViewport();
bootAudio({
  onSick: () => toast('Sound paused by iOS — tap anywhere', 6000),
  onHealTap: (wasSick, e) => { if (wasSick) healReplay.current?.(e); },
});
void initStore().then(async () => {
  await model.load(getStore());
  await loadProgress();
  await restoreSession();
  wireSession();
  restoreLab();
  let t: number | undefined;
  model.onChange = () => { tick.value++; clearTimeout(t); t = window.setTimeout(() => { void model.save(getStore()); }, 1500); };
  document.addEventListener('visibilitychange', () => { if (document.hidden) { void model.save(getStore()); void flush(); } });
  applyTheme(); initHaptics();
  preloadTones(() => [settings().value.tone, settings().value.qualitiesTone]);
  effect(() => audio.setVol(settings().value.vol));   // one volume for everything: every slider writes this setting
  render(<App />, document.getElementById('app')!);
  void watchForUpdates();
  // fade out the launch screen that index.html paints before any code loads
  const boot = document.getElementById('boot');
  if (boot) requestAnimationFrame(() => { boot.classList.add('out'); setTimeout(() => boot.remove(), 400); });
});
