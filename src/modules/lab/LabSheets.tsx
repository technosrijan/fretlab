import { useRef, useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import type { Chord } from '../../theory/chords';
import { type Key } from '../../theory/keys';
import { QUALITIES } from '../../theory/qualities';
import { type Note, display, parseNote, pc } from '../../theory/pitch';
import { spellPc } from '../../theory/spelling';
import { Segmented } from '../../ui/Controls';
import { ChordName, QualitySymbol } from '../../ui/ChordName';
import { Numeral } from '../../ui/Numeral';
import { Icon } from '../../ui/icons';
import { numeral } from '../../theory/numerals';
import { settings } from '../../state/settings';
import type { Slot } from '../../state/lab';
import type { Family } from '../../guitar/fretboard';
import { type PaletteEntry, PRESETS, type Preset, palette, slotsFromText } from './model';
import { useLongPress } from './useLongPress';
import { haptic } from '../../ui/haptics';
import type { Rec } from '../../songs/model';
import { getStore } from '../../store/persist';
import type { SavedProgression } from '../../store/schema';

/* ---------- palette ---------- */
export function PaletteSheet({ k, onPlay, onAdd, onClose }: { k: Key; onPlay: (c: Chord) => void; onAdd: (c: Chord) => void; onClose: () => void }) {
  const delta = settings().value.delta;
  const Row = ({ e }: { e: PaletteEntry }) => {
    const [alt, setAlt] = useState(false);
    const cur = alt && e.alt ? e.alt : e;
    const lp = useLongPress(() => onPlay(cur.chord), () => { if (e.alt) { haptic(); setAlt(!alt); onPlay((alt ? e : e.alt).chord); } });
    return (
      <li class="palrow">
        <button class="tile" {...lp} aria-label={`Play ${cur.numeral}`}>
          <span style="min-width:64px"><Numeral n={numeral(k, cur.chord)} delta={delta} /></span>
          <span style="min-width:64px;font-family:var(--font-serif);font-weight:600"><ChordName chord={cur.chord} delta={delta} /></span>
          <span class="hint" style="margin:0;flex:1">{cur.note}{e.alt && !alt ? ' Long-press for vii°7.' : ''}</span>
        </button>
        <button class="btn small" aria-label={`Add ${cur.numeral}`} onClick={() => { haptic(); onAdd(cur.chord); }}><Icon name="plus" size={18} /></button>
      </li>
    );
  };
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s2)">Borrowed and secondary</h2>
      <p class="hint" style="margin:0 0 var(--s3)">Tap a chord to hear it, plus to add it.</p>
      {palette(k).map((sec) => (
        <section key={sec.title}>
          <p class="caption" style="margin:var(--s4) 0 var(--s2)">{sec.title}</p>
          <ul class="list">{sec.entries.map((e) => <Row key={e.numeral} e={e} />)}</ul>
        </section>
      ))}
    </Sheet>
  );
}

/* ---------- chord editor ---------- */
const FAMILY_NAMES: Record<string, string> = { maj: 'Major', min: 'Minor', dom: 'Dominant', sus: 'Suspended', ten: 'Tense' };
export function EditorSheet({ k, slot, onChange, onDuplicate, onDelete, onClose }: {
  k: Key; slot: Slot; onChange: (s: Slot) => void; onDuplicate: () => void; onDelete: () => void; onClose: () => void;
}) {
  const [flats, setFlats] = useState(slot.chord.root.acc < 0 || (slot.chord.root.acc === 0 && k.tonic.acc <= 0));
  const delta = settings().value.delta;
  const roots = Array.from({ length: 12 }, (_, p) => {
    const inKey = spellPc(p, k);
    const black = [1, 3, 6, 8, 10].includes(p);
    if (!black) return inKey;
    const sharp = parseNote(['', 'C#', '', 'D#', '', '', 'F#', '', 'G#', '', 'A#', ''][p]);
    const flat = parseNote(['', 'Db', '', 'Eb', '', '', 'Gb', '', 'Ab', '', 'Bb', ''][p]);
    return flats ? flat : sharp;
  });
  const set = (patch: Partial<Chord>) => onChange({ ...slot, chord: { ...slot.chord, ...patch } });
  const grouped = Object.keys(FAMILY_NAMES).map((f) => ({ f, qs: QUALITIES.filter((q) => q.family === f) })).filter((g) => g.qs.length);
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Edit chord <span class="muted" style="font-weight:400"><ChordName chord={slot.chord} delta={delta} /></span></h2>
      <div class="row between"><p class="caption" style="margin:0">Root</p><Segmented label="Accidentals" value={flats ? 'b' : '#'} options={[{ id: 'b', label: '♭' }, { id: '#', label: '♯' }]} onChange={(v) => setFlats(v === 'b')} /></div>
      <div class="chips">
        {roots.map((n: Note) => (
          <button key={pc(n)} class="chip" aria-pressed={pc(n) === pc(slot.chord.root)} onClick={() => set({ root: n })}>{display(n)}</button>
        ))}
      </div>
      <p class="caption" style="margin:var(--s4) 0 var(--s2)">Quality</p>
      {grouped.map((g) => (
        <div key={g.f} class="chips" aria-label={FAMILY_NAMES[g.f]}>
          {g.qs.map((q) => <button key={q.id} class="chip" aria-pressed={q.id === slot.chord.quality} onClick={() => set({ quality: q.id })}><QualitySymbol symbol={q.symbol || 'maj'} delta={delta} /></button>)}
        </div>
      ))}
      <div class="row" style="margin-top:var(--s4);align-items:flex-end">
        <label class="field"><span class="caption">Bass</span>
          <select aria-label="Slash bass" value={slot.chord.bass ? String(pc(slot.chord.bass)) : 'none'} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; set({ bass: v === 'none' ? undefined : roots[Number(v)] }); }}>
            <option value="none">Root</option>
            {roots.map((n) => <option value={String(pc(n))}>{display(n)}</option>)}
          </select>
        </label>
        <label class="field"><span class="caption">Voicing</span>
          <select aria-label="Voicing family" value={slot.family ?? 'auto'} onChange={(e) => { const v = (e.target as HTMLSelectElement).value; onChange({ ...slot, family: v === 'auto' ? undefined : (v as Family) }); }}>
            <option value="auto">Follow transport</option><option value="shell">Shell</option><option value="drop2">Drop-2</option><option value="drop3">Drop-3</option><option value="triad">Triad</option><option value="caged">CAGED</option>
          </select>
        </label>
        <div class="field"><span class="caption">Beats</span>
          <div class="row" style="margin:0;flex-wrap:nowrap">
            <button class="btn small" aria-label="Fewer beats" disabled={slot.beats <= 1} onClick={() => onChange({ ...slot, beats: slot.beats - 1 })}><Icon name="minus" size={18} /></button>
            <span class="mono" style="min-width:24px;text-align:center">{slot.beats}</span>
            <button class="btn small" aria-label="More beats" disabled={slot.beats >= 8} onClick={() => onChange({ ...slot, beats: slot.beats + 1 })}><Icon name="plus" size={18} /></button>
          </div>
        </div>
      </div>
      <div class="row" style="margin-top:var(--s4)">
        <button class="btn" onClick={onDuplicate}>Duplicate</button>
        <button class="btn" onClick={onDelete} style="color:var(--crimson)">Delete</button>
        <button class="btn primary" style="margin-left:auto" onClick={onClose}>Done</button>
      </div>
    </Sheet>
  );
}

/* ---------- typed input ---------- */
export function TypeSheet({ k, onApply, onClose }: { k: Key; onApply: (s: Slot[]) => void; onClose: () => void }) {
  const [text, setText] = useState('');
  const r = slotsFromText(text, k);
  const ref = useRef<HTMLInputElement>(null);
  const bad = r.errors[0];
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Type a progression</h2>
      <p class="hint" style="margin:0 0 var(--s3)">Chord symbols (Cmaj7 A7 Dm7 G7) or numerals (I vi7 ii7 V7, ♭VII, V7/ii).</p>
      <input ref={ref} autofocus aria-label="Progression" value={text} style="width:100%;font-family:var(--font-mono)" autocapitalize="off" autocomplete="off" spellcheck={false}
        onInput={(e) => setText((e.target as HTMLInputElement).value)} onKeyDown={(e) => { if (e.key === 'Enter' && r.slots.length && !r.errors.length) onApply(r.slots); }} />
      {bad && (
        <p class="hint" style="margin:var(--s2) 0 0;color:var(--crimson)" role="alert">
          <span style="font-family:var(--font-mono)">{text.slice(0, bad.index)}<u class="hatch" style="text-decoration:underline wavy var(--crimson)">{text.slice(bad.index).split(/[\s,-]/)[0] || ' '}</u></span><br />{bad.message}.
        </p>
      )}
      {!bad && r.slots.length > 0 && <p class="hint" style="margin:var(--s2) 0 0">{r.slots.length} chord{r.slots.length === 1 ? '' : 's'}: {r.slots.map((s, i) => <span key={i}>{i ? ' ' : ''}<ChordName chord={s.chord} /></span>)}</p>}
      <div class="row" style="margin-top:var(--s4)"><button class="btn primary" disabled={!r.slots.length || r.errors.length > 0} onClick={() => onApply(r.slots)}>Replace progression</button></div>
    </Sheet>
  );
}

/* ---------- presets and saved ---------- */
export function PresetsSheet({ saved, onPreset, onSaved, onDeleteSaved, onClose }: {
  saved: SavedProgression[]; onPreset: (p: Preset) => void; onSaved: (s: SavedProgression) => void; onDeleteSaved: (id: string) => void; onClose: () => void;
}) {
  const row = (name: string, sub: string, go: () => void, del?: () => void) => (
    <li key={name + sub} class="row between" style="flex-wrap:nowrap">
      <button class="tile" style="flex:1" onClick={go}><span><strong>{name}</strong><span class="hint" style="margin:0;display:block">{sub}</span></span></button>
      {del && <button class="btn small" aria-label={`Delete ${name}`} onClick={del}><Icon name="close" size={18} /></button>}
    </li>
  );
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Presets</h2>
      {saved.length > 0 && <><p class="caption">Yours</p><ul class="list">{saved.map((s) => row(s.name, `${s.key}, ${s.slots.length} chords, ${s.bpm} bpm`, () => onSaved(s), () => onDeleteSaved(s.id)))}</ul></>}
      {(['major', 'minor'] as const).map((m) => (
        <section key={m}>
          <p class="caption" style="margin-top:var(--s4)">{m === 'major' ? 'Major' : 'Minor'}</p>
          <ul class="list">{PRESETS.filter((p) => p.mode === m).map((p) => row(p.name, p.numerals.replace(/x(\d)/g, ' ×$1').replace(/\*(\d)/g, ' ($1 bars)').replace(/b(?=[IV])/g, '♭'), () => onPreset(p)))}</ul>
        </section>
      ))}
    </Sheet>
  );
}

export async function listSaved(): Promise<SavedProgression[]> {
  try { return ((await getStore().getAll('progressions')) as Rec[]).filter((p) => !p.song).sort((a, b) => b.updated - a.updated); } catch { return []; }
}

/* ---------- bpm ---------- */
export function BpmSheet({ bpm, onChange, onClose }: { bpm: number; onChange: (n: number) => void; onClose: () => void }) {
  const taps = useRef<number[]>([]);
  const tap = () => {
    const now = performance.now();
    const t = taps.current;
    if (t.length && now - t[t.length - 1] > 2000) t.length = 0;
    t.push(now);
    if (t.length > 6) t.shift();
    if (t.length >= 2) onChange(Math.max(40, Math.min(200, Math.round(60000 / ((t[t.length - 1] - t[0]) / (t.length - 1))))));
  };
  const set = (n: number) => onChange(Math.max(40, Math.min(200, n)));
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s4)">Tempo</h2>
      <div class="row" style="justify-content:center;gap:var(--s4)">
        <button class="btn" aria-label="Slower" onClick={() => set(bpm - 1)}><Icon name="minus" /></button>
        <span class="mono" style="font-size:40px;min-width:96px;text-align:center" id="bpm-value">{bpm}</span>
        <button class="btn" aria-label="Faster" onClick={() => set(bpm + 1)}><Icon name="plus" /></button>
      </div>
      <input type="range" min="40" max="200" value={bpm} aria-label="Tempo" style="width:100%;margin:var(--s3) 0" onInput={(e) => set(Number((e.target as HTMLInputElement).value))} />
      <button class="btn" style="width:100%" onClick={tap}>Tap tempo</button>
    </Sheet>
  );
}
