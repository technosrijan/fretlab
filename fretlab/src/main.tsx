import { render } from 'preact';
import './styles/base.css';
import { App } from './app/App';
import { bootAudio } from './audio/heal';
import { toast } from './app/Toast';

bootAudio({
  onSick: () => toast('Sound paused by iOS — tap anywhere', 6000),
});
render(<App />, document.getElementById('app')!);
