import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type Grid, barAt, barOf, bpmOf, fitTaps, onsets, retap, shift, snap, span } from '../../songs/bars';
import { regrid } from '../../songs/model';
import { clickCues } from '../../songs/play';
import { player, songPlaying } from '../../songs/player';
import { closeSong, song, songHome, songView, update } from '../../songs/state';
import { Segmented } from '../../ui/Controls';
import { haptic } from '../../ui/haptics';
import { Icon } from '../../ui/icons';
import { Wave } from './Wave';

const NEED = 4;
const clock = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** Bars counted so the first whole bar of the recording is the first bar of the song. */
export function fromStart(g: Grid, dur: number): Grid { const [a] = span(g, dur); return { ...g, marks: g.marks.map((m) => ({ ...m, bar: m.bar - a })) }; }

/** Tap along on beat 1, then hear clicks over the song and put them right. */
export function BarsScreen() {
  const s = song.value!, had = s.data.grid;
  const [grid, setGrid] = useState<Grid | null>(null);
  const [taps, setTaps] = useState<number[]>([]);
  const [pos, setPos] = useState(0);
  const [drift, setDrift] = useState(false);
  const on = useMemo(() => (player.mono ? onsets(player.mono, player.sr) : new Float32Array(0)), []);
  const last = useRef(0), playing = songPlaying.value;
  useEffect(() => () => player.stop(), []);
  useEffect(() => { if (!playing || grid) return; const t = setInterval(() => setPos(player.at()), 250); return () => clearInterval(t); }, [playing, grid]);

  const tap = (e: Event) => {
    if (!playing) return;
    const t = player.at(e.timeStamp); haptic();
    const fresh = taps.length && t - taps[taps.length - 1] > Math.max(6, 3 * (taps.length > 1 ? taps[1] - taps[0] : 3));
    if (!fresh && taps.length && t - taps[taps.length - 1] < 0.3) return;
    setTaps(fresh ? [t] : [...taps, t]);
  };
  const check = (g: Grid, at: number) => {
    const from = barOf(g, at + 0.01), n = 4; last.current = from;
    player.hear = 'both'; player.cues = clickCues(g, from, n); player.playLoop(barAt(g, from), barAt(g, from + n), { rate: 1, lift: false });
  };
  const use = () => {
    const fit = fitTaps(taps); if (!fit) return;
    const beats = grid?.beats ?? had?.beats ?? 4, f = snap(on, fit, taps.length, beats);
    const g = drift && had ? retap(had, f) : fromStart({ marks: [{ ...f, bar: 0 }], beats }, player.dur);
    setGrid(g); check(g, f.at);
  };
  const change = (g: Grid) => { setGrid(g); check(g, barAt(g, last.current)); };
  const beat = grid ? (barAt(grid, last.current + 1) - barAt(grid, last.current)) / grid.beats : 0;
  const again = () => { player.stop(); player.cues = []; setGrid(null); setTaps([]); };
  const done = () => { player.stop(); update((d) => (drift && had ? { ...d, grid } : regrid(d, fromStart(grid!, player.dur)))); songView.value = 'song'; };

  return (
    <div class="qscreen sg-bars">
      <div class={songHome() === null ? 'sg-top' : 'wash topfield sg-top'}>
        <button class="back" id="bars-back" onClick={() => (had ? (songView.value = 'song') : void closeSong())}><Icon name="back" /> {had ? s.name : 'Songs'}</button>
        <h2 class="sg-name">{grid ? 'Do the clicks fit?' : 'Mark the bars'}</h2>
      </div>
      {!grid ? (
        <main class="screen sg-mark">
          <p class="hint" id="bars-how">Start the song and count along: 1, 2, 3, 4. Tap every time you reach 1, for {NEED} bars or more. FretLab evens out your taps and moves them to the drums.</p>
          <Wave from={0} to={player.dur} h={56} onSeek={(t) => { setPos(t); setTaps([]); if (playing) player.playFrom(t); }} />
          <div class="row between" style="margin:0"><span class="hint">{clock(pos)}</span><span class="hint">Touch the wave to start somewhere else</span></div>
          <button class="sg-tap" id="bars-tap" disabled={!playing} onPointerDown={tap} onKeyDown={(e) => { if (!e.repeat && (e.key === ' ' || e.key === 'Enter')) tap(e); }}><b>{taps.length || (playing ? '1' : '')}</b><span>{!playing ? 'Press play first' : taps.length >= NEED ? 'Keep going, or use these' : taps.length ? `${NEED - taps.length} more` : 'Tap on beat 1'}</span></button>
          {had && <label class="row between sg-drift"><span>Only fix the bars from here on</span><input type="checkbox" checked={drift} onChange={(e) => setDrift((e.target as HTMLInputElement).checked)} /></label>}
          <div class="sg-two">
            <button class="btn" id="bars-play" onClick={() => (playing ? player.stop() : player.playFrom(pos > player.dur - 2 ? 0 : pos))}><Icon name={playing ? 'stop' : 'play'} size={18} /> {playing ? 'Stop' : 'Play'}</button>
            <button class="btn primary" id="bars-use" disabled={taps.length < NEED} onClick={use}>Use my taps</button>
          </div>
          <p class="hint">Bluetooth plays late, which throws your taps off. The phone’s speaker or a cable works best for this step.</p>
        </main>
      ) : (
        <main class="screen sg-mark">
          <p class="hint" id="bars-check">The high click should land on beat 1 and the others on the beats. If they don’t, move them. About {bpmOf(grid, last.current)} beats a minute.</p>
          <Wave from={barAt(grid, last.current)} to={barAt(grid, last.current + 4)} h={56} lines={[1, 2, 3].map((i) => barAt(grid, last.current + i))} />
          <p class="caption">The clicks come</p>
          <div class="sg-two"><button class="btn" id="bars-later" onClick={() => change(shift(grid, -0.015))}>A touch late</button><button class="btn" id="bars-early" onClick={() => change(shift(grid, 0.015))}>A touch early</button></div>
          <p class="caption">The high click is</p>
          <div class="sg-two"><button class="btn" onClick={() => change(shift(grid, -beat))}>A beat late</button><button class="btn" onClick={() => change(shift(grid, beat))}>A beat early</button></div>
          <div class="row between"><span>Beats in a bar</span><Segmented label="Beats in a bar" value={String(grid.beats)} options={['3', '4', '6'].map((id) => ({ id, label: id }))} onChange={(v) => change({ ...grid, beats: Number(v) })} /></div>
          <div class="sg-end">
            <button class="btn primary big" id="bars-done" onClick={done}>The bars are right</button>
            <div class="sg-two" style="margin-top:var(--s2)"><button class="btn" onClick={() => (playing ? player.stop() : check(grid, barAt(grid, last.current)))}><Icon name={playing ? 'stop' : 'play'} size={18} /> {playing ? 'Stop' : 'Play'}</button><button class="btn" id="bars-again" onClick={again}>Tap again</button></div>
          </div>
        </main>
      )}
    </div>
  );
}
