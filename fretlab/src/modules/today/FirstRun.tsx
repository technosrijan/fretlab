import { Sheet } from '../../app/Sheet';
import { persisted } from '../../store/persist';

export const firstRunDone = () => persisted<boolean>('firstRun', false);

export function FirstRun() {
  const f = firstRunDone();
  if (f.value) return null;
  const close = () => (f.value = true);
  return (
    <Sheet onClose={close}>
      <h2 class="title" style="margin:0 0 var(--s3)">Welcome to FretLab</h2>
      <p>A small trainer for the ear, the fretboard and harmony. It works offline, and nothing leaves your phone.</p>
      <ul class="list">
        <li><strong>Today</strong> plans a short session from what you know least.</li>
        <li><strong>Lab</strong> is where you write a progression and hear it.</li>
        <li><strong>Neck</strong> shows chords and drills the fretboard.</li>
        <li><strong>Ear</strong> trains degrees, bass lines, progressions, qualities and singing.</li>
      </ul>
      <p class="hint">Turn the silent switch off and use headphones for the best sound. Add the app to your Home Screen to use it offline.</p>
      <div class="stack"><button class="btn primary" id="first-begin" onClick={close}>Begin</button></div>
    </Sheet>
  );
}
