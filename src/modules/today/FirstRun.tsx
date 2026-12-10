import { Sheet } from '../../app/Sheet';
import { audio } from '../../audio/engine';
import { persisted } from '../../store/persist';
import { startTour, tourDone } from '../../app/Tour';

export const firstRunDone = () => persisted<boolean>('firstRun', false);

export function FirstRun() {
  const f = firstRunDone();
  if (f.value) return null;
  const close = () => { f.value = true; };
  // "Let's play" goes straight into the tour the first time; dismissing the sheet skips it.
  const begin = () => { close(); if (!tourDone().value) startTour(); };
  // This tap is also the gesture iOS needs before it will play any sound.
  const hear = () => { audio.unlock(true); audio.play([48, 52, 55, 59, 62], 'arp', 'keys'); };
  return (
    <Sheet onClose={close}>
      <h2 class="title" style="margin:0 0 var(--s2)">Welcome to FretLab</h2>
      <p>Train your ear, learn the neck, and see the music as you hear it. Every note has its own colour.</p>
      <div class="stack" style="margin:var(--s4) 0"><button class="btn primary" id="first-hear" onClick={hear}>Tap to hear a chord</button></div>
      <ul class="list">
        <li><strong>Today</strong> plans a short set from what you know least.</li>
        <li><strong>Lab</strong> is where you build a progression and hear it.</li>
        <li><strong>Neck</strong> shows chords and drills the fretboard.</li>
        <li><strong>Ear</strong> trains degrees, bass lines, progressions, qualities and singing.</li>
      </ul>
      <p class="hint">It works offline, and nothing leaves your phone. Turn the silent switch off and use headphones for the best sound. Add it to your Home Screen to use it anywhere.</p>
      <div class="stack"><button class="btn" id="first-begin" onClick={begin}>Show me around</button>
        <button class="btn" id="first-skip" onClick={() => { close(); tourDone().value = true; }}>Skip the tour</button></div>
    </Sheet>
  );
}
