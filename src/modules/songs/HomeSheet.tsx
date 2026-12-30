import { useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import { audio } from '../../audio/engine';
import { type Song, keyText, songKey } from '../../songs/model';
import { chordSpecs } from '../../songs/play';
import { songPlaying } from '../../songs/player';
import { chord } from '../../theory/chords';
import { type Key, type Mode, keyNotes, pickerKeys } from '../../theory/keys';
import { display, pc } from '../../theory/pitch';
import { Icon } from '../../ui/icons';
import { noteColor } from '../../ui/palette';

const twelve = Array.from({ length: 12 }, (_, i) => i);
const keyFor = (p: number, mode: Mode): Key => pickerKeys().find((k) => k.mode === mode && pc(k.tonic) === p)!;
const NAMES = ['C', 'D♭', 'D', 'E♭', 'E', 'F', 'F♯', 'G', 'A♭', 'A', 'B♭', 'B'];

/** Find the note the song rests on by playing notes over the loop, then hear whether it is major or minor. */
export function HomeSheet({ s, onPick, onClose, onPlay }: { s: Song; onPick: (key: string | null) => void; onClose: () => void; onPlay: () => void }) {
  const had = songKey(s.data), [p, setP] = useState<number | null>(had ? pc(had.tonic) : null), [mode, setMode] = useState<Mode | null>(had?.mode ?? null);
  const note = (n: number) => { setP(n); if (n !== p) setMode(null); audio.unlock(true); if (audio.live) { audio.stopAll('music', 0.1); audio.scheduleNotes([{ midi: 48 + n }, { midi: 60 + n }], audio.now + 0.02, { tone: 'pad', dir: 'block', dur: 2.6 }); } };
  const hear = (m: Mode) => { setMode(m); audio.unlock(true); if (audio.live) { audio.stopAll('music', 0.1); audio.scheduleNotes(chordSpecs(chord(keyFor(p!, m).tonic, m === 'major' ? 'maj' : 'min')), audio.now + 0.02, { tone: 'guitar', dir: 'down', dur: 2.6 }); } };
  const k = p !== null && mode ? keyFor(p, mode) : null, playing = songPlaying.value;
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s2)">Find home</h2>
      <p class="hint" style="margin:0 0 var(--s3)">Home is the note the song could stop on. Try notes over the loop until one feels like rest.</p>
      <button class="btn sg-wide" id="home-play" onClick={onPlay}><Icon name={playing ? 'stop' : 'play'} size={18} /> {playing ? 'Stop the loop' : 'Play the loop'}</button>
      <div class="sg-notes" role="group" aria-label="Notes to try">{twelve.map((n) => <button key={n} class="sg-note" aria-pressed={p === n} data-pc={n} style={`background:${noteColor(n)}`} onClick={() => note(n)}>{NAMES[n]}</button>)}</div>
      {/* always here, so the notes stay under the finger while trying one after another */}
      <p style="margin:var(--s2) 0">{p === null ? 'Then hear it as a chord, major or minor.' : `Now hear ${NAMES[p]} as a chord. Which one belongs?`}</p>
      <div class="sg-two">{(['major', 'minor'] as const).map((m) => <button key={m} class="btn" id={`home-${m}`} disabled={p === null} aria-pressed={mode === m} onClick={() => hear(m)}>{p === null ? (m === 'major' ? 'Major' : 'Minor') : `${NAMES[p]} ${m}`}</button>)}</div>
      <button class="btn primary big" id="home-set" style="margin-top:var(--s4)" disabled={!k} onClick={() => { onPick(keyText(k!)); onClose(); }}>{k ? `${display(keyNotes(k)[0])} ${k.mode} is home` : p === null ? 'Pick a note first' : 'Pick major or minor'}</button>
    </Sheet>
  );
}
