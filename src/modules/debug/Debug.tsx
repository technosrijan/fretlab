import { signal, useSignal } from '@preact/signals';
import { useEffect } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { drone } from '../../audio/drone';
import { TONE_IDS, type ToneId } from '../../audio/instruments';
import { type Pattern, type TransportInput } from '../../audio/scheduler';
import { audioSick, droneRunning, transportRunning } from '../../audio/state';
import { transport } from '../../audio/transport';
import { type Family, fretString } from '../../guitar/fretboard';
import { voiceLead } from '../../guitar/voiceLeading';
import { voicingsFor } from '../../guitar/voicings';
import { parseChord, parseProgression } from '../../theory/parse';
import { key } from '../../theory/keys';
import { pc, parseNote } from '../../theory/pitch';
import type { StrumDir } from '../../audio/engine';

const tick = signal(0);
const FAMILIES: Family[] = ['shell', 'drop2', 'drop3', 'triad', 'caged'];
const PATTERNS: Pattern[] = ['block', 'strum', 'quarters', 'arp'];
const DIRS: StrumDir[] = ['down', 'up', 'block', 'arp'];
const KEYS = ['C', 'Db', 'D', 'Eb', 'E', 'F', 'F#', 'G', 'Ab', 'A', 'Bb', 'B'];

if (typeof window !== 'undefined') (window as unknown as Record<string, unknown>).__fretlab = { audio, drone, transport };

export function Debug() {
  const chordText = useSignal('Cmaj7');
  const family = useSignal<Family>('shell');
  const idx = useSignal(0);
  const tone = useSignal<ToneId>('guitar');
  const dir = useSignal<StrumDir>('down');
  const droneKey = useSignal('C');
  const droneTone = useSignal<'tanpura' | 'pad'>('tanpura');
  const droneDb = useSignal(-12);
  const prog = useSignal('Dm7 G7 Cmaj7');
  const bpm = useSignal(100);
  const pattern = useSignal<Pattern>('strum');
  const countIn = useSignal(false);
  const click = useSignal(true);
  const playhead = useSignal(-1);

  useEffect(() => {
    let raf = 0;
    const loop = () => {
      for (const t of transport.popDue(audio.now)) playhead.value = t.index;
      if (!transport.running) playhead.value = -1;
      tick.value++;
      raf = requestAnimationFrame(loop);
    };
    raf = requestAnimationFrame(loop);
    return () => cancelAnimationFrame(raf);
  }, []);

  const parsed = parseChord(chordText.value);
  const voicings = 'chord' in parsed ? voicingsFor(parsed.chord, family.value) : [];
  const v = voicings[idx.value % Math.max(1, voicings.length)];
  const bank = (id: ToneId) => audio.bank(id);
  const k = key('C', 'major');

  const startTransport = () => {
    audio.unlock(true);
    const p = parseProgression(prog.value, k);
    const chords = p.chords.filter((c): c is NonNullable<typeof c> => !!c);
    const voics = voiceLead(chords, { family: 'shell', startFret: 3 });
    const steps = chords.map((_, i) => ({ voicing: voics[i]!, beats: 4 })).filter((s) => s.voicing);
    const input: TransportInput = { steps, bpm: bpm.value, loop: true, countIn: countIn.value ? 1 : 0, click: click.value, pattern: pattern.value, tone: tone.value };
    transport.start(input);
  };

  return (
    <div class="screen" style="padding-top:var(--s5)">
      <h1 class="title" style="margin:0 0 var(--s4)">Audio debug</h1>
      <p class="caption" id="dbg-status">
        ctx {audio.live ? audio.ctx.state : 'none'} · sick {String(audioSick.value)} · rebuilds {audio.rebuilds} · t {audio.now.toFixed(2)} · tick {tick.value % 1000}
      </p>
      <p class="caption" id="dbg-banks">
        {TONE_IDS.filter((t) => TONE_IDS.includes(t)).map((t) => `${t}:${bank(t)?.state ?? '-'}${bank(t) ? ` ${bank(t)!.got}/${bank(t)!.total}` : ''}`).join(' · ')}
      </p>
      <div class="row">
        <button class="btn" id="dbg-unlock" onClick={() => audio.unlock(true)}>Unlock</button>
        <button class="btn" id="dbg-load-guitar" onClick={() => { audio.unlock(true); audio.load('guitar').catch(() => {}); }}>Load guitar</button>
        <button class="btn" id="dbg-load-piano" onClick={() => { audio.unlock(true); audio.load('piano').catch(() => {}); }}>Load piano</button>
        <button class="btn" id="dbg-sleep" onClick={() => audio.sleep()}>Sleep</button>
      </div>

      <h2 class="caption" style="margin-top:var(--s5)">Voicing</h2>
      <div class="row">
        <input id="dbg-chord" value={chordText.value} onInput={(e) => { chordText.value = (e.target as HTMLInputElement).value; idx.value = 0; }} />
        <select id="dbg-family" value={family.value} onChange={(e) => { family.value = (e.target as HTMLSelectElement).value as Family; idx.value = 0; }}>
          {FAMILIES.map((f) => <option value={f}>{f}</option>)}
        </select>
        <select id="dbg-tone" value={tone.value} onChange={(e) => (tone.value = (e.target as HTMLSelectElement).value as ToneId)}>
          {TONE_IDS.map((f) => <option value={f}>{f}</option>)}
        </select>
        <select id="dbg-dir" value={dir.value} onChange={(e) => (dir.value = (e.target as HTMLSelectElement).value as StrumDir)}>
          {DIRS.map((f) => <option value={f}>{f}</option>)}
        </select>
      </div>
      <div class="row">
        <button class="btn" onClick={() => (idx.value = (idx.value + voicings.length - 1) % Math.max(1, voicings.length))}>Prev</button>
        <span class="mono" id="dbg-voicing">{v ? `${fretString(v)} · ${v.variant ?? v.family} · ${idx.value % voicings.length + 1}/${voicings.length}` : 'none'}</span>
        <button class="btn" onClick={() => (idx.value = (idx.value + 1) % Math.max(1, voicings.length))}>Next</button>
        <button class="btn primary" id="dbg-play" onClick={() => { audio.unlock(true); if (v) audio.playVoicing(v, { tone: tone.value, dir: dir.value }); }}>Play</button>
      </div>

      <h2 class="caption" style="margin-top:var(--s5)">Drone {droneRunning.value ? '(running)' : '(stopped)'}</h2>
      <div class="row">
        <select id="dbg-dkey" value={droneKey.value} onChange={(e) => { droneKey.value = (e.target as HTMLSelectElement).value; if (drone.running) drone.setKey(pc(parseNote(droneKey.value))); }}>
          {KEYS.map((f) => <option value={f}>{f}</option>)}
        </select>
        <select id="dbg-dtone" value={droneTone.value} onChange={(e) => { droneTone.value = (e.target as HTMLSelectElement).value as 'tanpura' | 'pad'; drone.setTone(droneTone.value); }}>
          <option value="tanpura">Tanpura</option><option value="pad">Pad</option>
        </select>
        <input id="dbg-dlevel" type="range" min={-24} max={0} value={droneDb.value} onInput={(e) => { droneDb.value = Number((e.target as HTMLInputElement).value); drone.setLevelDb(droneDb.value); }} />
        <span class="mono">{droneDb.value} dB</span>
        <button class="btn primary" id="dbg-drone" onClick={() => { audio.unlock(true); if (drone.running) drone.stop(); else { drone.setTone(droneTone.value); drone.start(pc(parseNote(droneKey.value))); } }}>{droneRunning.value ? 'Stop' : 'Start'}</button>
      </div>

      <h2 class="caption" style="margin-top:var(--s5)">Transport {transportRunning.value ? '(running)' : '(stopped)'}</h2>
      <div class="row">
        <input id="dbg-prog" value={prog.value} onInput={(e) => (prog.value = (e.target as HTMLInputElement).value)} />
        <select id="dbg-pattern" value={pattern.value} onChange={(e) => (pattern.value = (e.target as HTMLSelectElement).value as Pattern)}>
          {PATTERNS.map((f) => <option value={f}>{f}</option>)}
        </select>
        <input id="dbg-bpm" type="number" min={40} max={200} value={bpm.value} onInput={(e) => (bpm.value = Number((e.target as HTMLInputElement).value))} />
        <label><input type="checkbox" checked={countIn.value} onChange={(e) => (countIn.value = (e.target as HTMLInputElement).checked)} /> count-in</label>
        <label><input type="checkbox" checked={click.value} onChange={(e) => (click.value = (e.target as HTMLInputElement).checked)} /> click</label>
        <button class="btn primary" id="dbg-transport" onClick={() => (transport.running ? transport.stop() : startTransport())}>{transportRunning.value ? 'Stop' : 'Start'}</button>
      </div>
      <p class="mono" id="dbg-playhead">playhead {playhead.value}</p>
    </div>
  );
}
