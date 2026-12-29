import { useMemo, useState } from 'preact/hooks';
import { audio } from '../../audio/engine';
import { settings } from '../../state/settings';
import { labChords as labChordsSig, labKey, labSlots, neckAdhoc } from '../../state/lab';
import { type Family, type Voicing, toMidi } from '../../guitar/fretboard';
import { TUNING } from '../../guitar/tuning';
import { voicingsForSlots } from '../lab/playback';
import { playable } from '../../guitar/voicings';
import { analyzeChord } from '../../theory/analyze';
import { type Chord, chordName, chordPcs, chordTones, diatonic } from '../../theory/chords';
import { identify } from '../../theory/identify';
import { numeral, numeralText } from '../../theory/numerals';
import { pc } from '../../theory/pitch';
import { ChordName } from '../../ui/ChordName';
import { Numeral } from '../../ui/Numeral';
import { Segmented, Toggle } from '../../ui/Controls';
import { KeyPicker, keyLabel } from '../../ui/KeyPicker';
import { ZoomableNeck } from '../../ui/neck/ZoomableNeck';
import { type ShowMode, computeMarkers } from '../../ui/neck/markers';
import { haptic } from '../../ui/haptics';
import { neckChord, neckChromatic, neckKey, neckShow, neckTapped, neckVoicing, neckVoicingIdx, labStep } from './state';

const FAMILIES: { id: 'all' | Family; label: string }[] = [
  { id: 'all', label: 'All tones' }, { id: 'shell', label: 'Shell' }, { id: 'drop2', label: 'Drop-2' }, { id: 'drop3', label: 'Drop-3' },
  { id: 'triad', label: 'Triad' }, { id: 'caged', label: 'CAGED' },
];
const SHOWS: { id: ShowMode; label: string }[] = [{ id: 'notes', label: 'Notes' }, { id: 'degrees', label: 'Degrees' }, { id: 'intervals', label: 'Intervals' }, { id: 'off', label: 'Off' }];

export function Explore({ width, viewportH }: { width: number; viewportH: number }) {
  const k = neckKey.value;
  const [picker, setPicker] = useState(false);
  const s = settings().value;
  const dia = useMemo(() => diatonic(k, 4), [k]);

  const sel = neckChord.value;
  const labChords = labChordsSig.value;
  const labVoicings = useMemo(() => (sel === 'lab' ? voicingsForSlots(labSlots.value, neckVoicing.value === 'all' ? 'shell' : neckVoicing.value) : []), [sel, labChords, neckVoicing.value]);
  const chord: Chord | null = sel === 'none' ? null : sel === 'lab' ? labChords[labStep.value] ?? null : sel === 'adhoc' ? neckAdhoc.value : dia[sel].chord;
  const fam = neckVoicing.value;
  const voicings: Voicing[] = chord && fam !== 'all' ? (sel === 'lab' ? [labVoicings[labStep.value]].filter(Boolean) as Voicing[] : playable(chord, fam)) : [];
  const voicing = voicings.length ? voicings[neckVoicingIdx.value % voicings.length] : null;

  const tapped = neckTapped.value;
  const markers = computeMarkers({ key: k, show: neckShow.value, chord, voicing, chromatic: neckChromatic.value, tapped });

  const playChord = (v: Voicing | null) => { if (v) { audio.unlock(true); audio.playVoicing(v, { tone: s.tone }); } };

  const onTap = (str: number, fret: number) => {
    haptic();
    audio.unlock(true);
    const midi = TUNING[str] + fret;
    audio.playNote(midi, str, s.tone);
    const same = tapped.find((t) => t.string === str);
    neckTapped.value = same && same.fret === fret ? tapped.filter((t) => t.string !== str) : [...tapped.filter((t) => t.string !== str), { string: str, fret }];
  };

  const ident = useMemo(() => {
    if (tapped.length < 2) return [];
    const notes = tapped.map((t) => TUNING[t.string] + t.fret).sort((a, b) => a - b);
    return identify(notes.map((m) => m % 12), notes[0] % 12, k);
  }, [tapped, k]);
  const strumTapped = () => {
    audio.unlock(true);
    audio.playSpecs(tapped.map((t) => ({ midi: TUNING[t.string] + t.fret, string: t.string })), { tone: s.tone });
  };
  void toMidi; void chordPcs; void chordTones; void pc;

  const step = (d: number) => {
    if (sel === 'lab') { labStep.value = (labStep.value + d + labChords.length) % Math.max(1, labChords.length); neckVoicingIdx.value = 0; setTimeout(() => playChord(labVoicings[labStep.value] ?? null), 0); }
    else if (voicings.length) { neckVoicingIdx.value = (neckVoicingIdx.value + d + voicings.length) % voicings.length; setTimeout(() => playChord(voicings[neckVoicingIdx.value]), 0); }
  };
  const showVoicing = voicing ?? (sel === 'lab' ? labVoicings[labStep.value] ?? null : null);
  const mk = sel === 'lab' && showVoicing && !voicing ? computeMarkers({ key: k, show: neckShow.value, chord, voicing: showVoicing, tapped }) : markers;
  const activePos = showVoicing ? (() => { const f = showVoicing.frets.findIndex((x) => x !== null); return f >= 0 ? { string: f, fret: showVoicing.frets[f] as number } : null; })() : null;

  return (
    <>
      <div class="controls" style="padding:0 var(--margin)">
        <div class="row">
          <button class="btn small" aria-label="Key" onClick={() => setPicker(true)}>{keyLabel(k)}</button>
          <Segmented label="Show" value={neckShow.value} options={SHOWS} onChange={(v) => (neckShow.value = v)} />
        </div>
        <div class="row">
          <select aria-label="Chord" value={String(sel)} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; neckChord.value = v === 'none' || v === 'lab' || v === 'adhoc' ? v : Number(v); neckVoicingIdx.value = 0; labStep.value = 0; }}>
            <option value="none">No chord</option>
            {dia.map((d, i) => <option value={i}>{numeralText(numeral(k, d.chord))}</option>)}
            {labChords.length > 0 && <option value="lab">Lab progression</option>}
            {neckAdhoc.value && <option value="adhoc">{chordName(neckAdhoc.value)}</option>}
          </select>
          <select aria-label="Voicing" value={fam} onChange={(e) => { neckVoicing.value = (e.target as HTMLSelectElement).value as 'all' | Family; neckVoicingIdx.value = 0; }}>
            {FAMILIES.map((f) => <option value={f.id}>{f.label}</option>)}
          </select>
          {(voicings.length > 1 || sel === 'lab') && (
            <>
              <button class="btn small" aria-label="Previous" onClick={() => step(-1)}>‹</button>
              <button class="btn small" aria-label="Next" onClick={() => step(1)}>›</button>
            </>
          )}
          <label class="row" style="gap:var(--s2)"><span class="caption">Chromatic</span><Toggle label="Chromatic" on={neckChromatic.value} onChange={(v) => (neckChromatic.value = v)} /></label>
        </div>
        {chord && (
          <p class="hint" style="margin:0">
            <ChordName chord={chord} delta={s.delta} /> · <Numeral n={numeral(k, chord)} delta={s.delta} />
            {showVoicing ? ` · ${showVoicing.variant ?? (showVoicing.family === 'rooted' ? 'root in the bass' : showVoicing.family)}${voicings.length > 1 ? ` ${neckVoicingIdx.value % voicings.length + 1}/${voicings.length}` : ''}` : ''}
          </p>
        )}
      </div>
      <ZoomableNeck id="neckwrap" width={width} viewportH={viewportH} leftHanded={s.leftHanded} markers={mk} onTap={onTap} active={activePos} />
      {tapped.length >= 2 && (
        <div class="ident" role="region" aria-label="Chord identifier">
          {ident.length ? (
            <>
              <div class="row between">
                <div>
                  <div class="caption">Identified</div>
                  <div style="font-size:22px"><ChordName chord={ident[0].chord} delta={s.delta} /> <span class="muted" style="font-size:15px"><Numeral n={analyzeChord(k, ident[0].chord).numeral} delta={s.delta} /></span></div>
                </div>
              </div>
              {ident[0].equivalents.length > 0 && <p class="hint" style="margin:0">Also {ident[0].equivalents.map((c, i) => <span key={i}>{i ? ', ' : ''}<ChordName chord={c} /></span>)}</p>}
              {ident.slice(1, 3).length > 0 && <p class="hint" style="margin:0">Or {ident.slice(1, 3).map((c, i) => <span key={i}>{i ? ', ' : ''}<ChordName chord={c.chord} /></span>)}</p>}
            </>
          ) : <p class="hint" style="margin:0">No chord in the catalog matches these notes.</p>}
          <div class="row">
            <button class="btn small primary" onClick={strumTapped}>Strum it</button>
            <button class="btn small" onClick={() => (neckTapped.value = [])}>Clear</button>
            {ident.length > 0 && <button class="btn small" onClick={() => { labKey.value = k; labSlots.value = [...labSlots.value, { chord: ident[0].chord, beats: 4 }]; haptic(); }}>Add to Lab</button>}
          </div>
        </div>
      )}
      {picker && <KeyPicker value={k} onPick={(v) => (neckKey.value = v)} onClose={() => setPicker(false)} />}
    </>
  );
}
