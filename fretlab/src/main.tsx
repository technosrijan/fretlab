import { render } from 'preact';
import { initStore } from './store/persist';
import { applyTheme } from './state/settings';
import { initHaptics } from './ui/haptics';
import './styles/base.css';
import { App } from './app/App';
import { bootAudio } from './audio/heal';
import { toast } from './app/Toast';

bootAudio({
  onSick: () => toast('Sound paused by iOS — tap anywhere', 6000),
});
void initStore().then(() => { applyTheme(); initHaptics(); render(<App />, document.getElementById('app')!); });
