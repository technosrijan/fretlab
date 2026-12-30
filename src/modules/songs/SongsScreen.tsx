import { useEffect, useRef, useState } from 'preact/hooks';
import { Header } from '../../app/Header';
import { toast } from '../../app/Toast';
import { drone } from '../../audio/drone';
import { home, homeName } from '../../learn/home';
import { doneCount, newSong, readChord, songKey, type Song } from '../../songs/model';
import { rangeOf } from '../../songs/play';
import { player } from '../../songs/player';
import { attach, listSongs, openSong, saveNow, song, songView, titleOf, update } from '../../songs/state';
import { keyLabel } from '../../ui/KeyPicker';
import { Icon } from '../../ui/icons';
import { noteColor } from '../../ui/palette';
import { pc } from '../../theory/pitch';
import { labDrone, stopProgression } from '../lab/playback';
import { BarsScreen } from './BarsScreen';
import { PasteSheet } from './PasteSheet';
import { SongScreen } from './SongScreen';

/** What the phone's file picker is asked for. The endings are there because Files greys out songs when only the type is given. */
export const AUDIO_FILES = 'audio/*,.mp3,.m4a,.wav,.aac,.aif,.aiff';

export function Songs() {
  useEffect(() => { stopProgression(); drone.stop(); labDrone.value = false; return () => { player.stop(); void saveNow().catch(() => {}); }; }, []);
  return songView.value === 'song' && song.value ? <SongScreen key={song.value.id} /> : songView.value === 'bars' && song.value ? <BarsScreen key={song.value.id} /> : <SongList />;
}

/** The roots worked out so far, each in its own colour. */
function Strip({ s }: { s: Song }) {
  const roots = Object.keys(s.data.bars).map(Number).sort((a, b) => a - b).flatMap((b) => s.data.bars[b]).map((g) => readChord(g.chord)).filter((c) => !!c).slice(0, 8).map((c) => pc(c!.root));
  return <span class="sg-strip" aria-hidden="true">{roots.map((p, i) => <i key={i} style={`background:${noteColor(p)}`} />)}</span>;
}

function SongList() {
  const [list, setList] = useState<Song[] | null>(null);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [paste, setPaste] = useState(false);
  const pick = useRef<HTMLInputElement>(null);
  useEffect(() => { void listSongs().then(setList); }, []);
  const add = async (f: File) => {
    setBusy(true); setErr(null);
    const why = await attach(newSong(titleOf(f.name)), f); setBusy(false);
    if (why && !song.value) setErr(why); else if (why) toast(why, 6000);
  };
  const blank = () => { song.value = newSong('New song'); update((d) => d); songView.value = 'song'; };
  const k = home();
  return (
    <>
      <Header field title={`Songs, in ${homeName(k)}`} />
      <main class="screen sg-list">
        <button class="back" id="songs-back" onClick={() => (songView.value = null)}><Icon name="back" /> Lab</button>
        <h2 class="sg-lead">{list?.length ? 'Work a song out by ear' : 'Open a song and find its chords by ear'}</h2>
        {!list?.length && <p class="hint">Loop a few bars, slow them down, then find the bass and the chord. FretLab gives clues. Your ear decides.</p>}
        {err && <p class="sg-warn" role="alert" id="songs-error">{err}</p>}
        <input ref={pick} type="file" accept={AUDIO_FILES} hidden id="song-file" onChange={(e) => { const i = e.target as HTMLInputElement, f = i.files?.[0]; i.value = ''; if (f) void add(f); }} />
        <button class="btn primary big" id="song-open" disabled={busy} onClick={() => pick.current?.click()}>{busy ? 'Opening the song' : 'Open a song'}</button>
        <div class="sg-two">
          <button class="btn" id="song-paste" disabled={busy} onClick={() => setPaste(true)}>Paste a chart</button>
          <button class="btn" id="song-blank" disabled={busy} onClick={blank}>Empty chart</button>
        </div>
        {!!list?.length && (
          <ul class="rows" id="song-rows">
            {list.map((s) => {
              const key = songKey(s.data), [a, b] = rangeOf(s.data), n = doneCount(s.data);
              return (
                <li key={s.id}><button class="rowbtn" onClick={() => void openSong(s)}>
                  <span class="t"><b>{s.name}</b><em>{[key ? keyLabel(key) : 'Home not found yet', s.data.file && !s.data.grid ? 'bars not marked yet' : `${n} of ${b - a + 1} bars settled`].join(', ')}</em></span>
                  <Strip s={s} />
                </button></li>
              );
            })}
          </ul>
        )}
        <p class="hint sg-foot">MP3, M4A and WAV files saved on your phone will open. Songs inside Apple Music, Spotify or YouTube won’t, because those apps don’t share their audio. The recording stays on this phone. Backups hold the chart only.</p>
      </main>
      {paste && <PasteSheet onClose={() => setPaste(false)} />}
    </>
  );
}
