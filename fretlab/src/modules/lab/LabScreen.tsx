import { noteColor } from '../../ui/palette';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { Header } from '../../app/Header';
import { toast } from '../../app/Toast';
import { tab } from '../../app/router';
import { Icon } from '../../ui/icons';
import { ChordName } from '../../ui/ChordName';
import { Numeral } from '../../ui/Numeral';
import { Segmented } from '../../ui/Controls';
import { KeyPicker, keyLabel } from '../../ui/KeyPicker';
import { haptic } from '../../ui/haptics';
import { settings } from '../../state/settings';
import { type Slot, labBpm, labFamily, labKey, labPattern, labSlots } from '../../state/lab';
import { type Analysis, analyze } from '../../theory/analyze';
import { type Chord, chordTones, diatonic } from '../../theory/chords';
import { type Key } from '../../theory/keys';
import { keyNotes } from '../../theory/keys';
import { numeral } from '../../theory/numerals';
import { display, pc } from '../../theory/pitch';
import { transportRunning } from '../../audio/state';
import type { Pattern } from '../../audio/scheduler';
import type { Family } from '../../guitar/fretboard';
import { neckChord, neckKey, neckVoicing, labStep } from '../neck/state';
import { History, MAX_SLOTS, changeKey, keyFromString, keyString, loadPreset, slotFromString, slotString, summaryLine } from './model';
import { BpmSheet, EditorSheet, PaletteSheet, PresetsSheet, TypeSheet, listSaved } from './LabSheets';
import { labClick, labDrone, labLoop, labPlayhead, playChordNow, playProgression, setDrone, stopProgression, syncDroneKey } from './playback';
import { useLongPress } from './useLongPress';
import { getStore } from '../../store/persist';
import type { SavedProgression } from '../../store/schema';
import { train } from '../ear/handoff';

type Snap = { key: Key; slots: Slot[] };
const history = new History<Snap>();
const FN_INK: Record<string, string> = { T: 'var(--ink)', PD: 'var(--cobalt)', D: 'var(--vermilion)', B: 'var(--ochre)', X: 'var(--crimson)' };

const TAGS: Record<string, string> = {
  diatonic: 'DIATONIC', 'diatonic-color': 'DIATONIC', neapolitan: 'NEAPOLITAN', 'tritone-sub': 'SUBV7', 'passing-dim': 'PASSING °7', 'chromatic-mediant': 'CHROMATIC MEDIANT', outside: 'OUTSIDE',
};
export function statusTag(a: Analysis): string {
  const lab = a.label.split(' ')[0];
  if (a.status === 'secondary') return `${lab} → ${a.resolves === false ? "DOESN'T RESOLVE" : 'RESOLVES'}`;
  if (a.status === 'borrowed') return `BORROWED · ${(a.source ?? '').toUpperCase()}`;
  if (a.status === 'tritone-sub') return lab.replace(/^sub/i, 'SUB');
  return TAGS[a.status] ?? a.status.toUpperCase();
}
const DEG = ['1', '♭2', '2', '♭3', '3', '4', '♯4', '5', '♭6', '6', '♭7', '7'];
const inKeyPcs = (k: Key) => new Set([...keyNotes(k), ...(k.mode === 'minor' ? keyNotes(k, 'harmonicMinor') : [])].map(pc));

const useSel = () => { const [sel, setSel] = useState<number>(-1); return [sel, setSel] as const; };

export function LabScreen() {
  const k = labKey.value;
  const slots = labSlots.value;
  const s = settings().value;
  const [sel, setSel] = useSel();
  const [size, setSize] = useState<3 | 4>(4);
  const [sheet, setSheet] = useState<null | 'key' | 'palette' | 'edit' | 'type' | 'presets' | 'bpm' | 'menu' | 'save'>(null);
  const [saved, setSaved] = useState<SavedProgression[]>([]);
  const [keep, setKeep] = useState<'numerals' | 'chords'>('numerals');
  const [lastTile, setLastTile] = useState('');
  const [alt, setAlt] = useState<Record<number, boolean>>({});
  const [, force] = useState(0);
  const running = transportRunning.value;
  const playhead = labPlayhead.value;

  const analyses = useMemo(() => analyze(k, slots.map((x) => x.chord)), [k, slots]);
  const dia = useMemo(() => diatonic(k, size), [k, size]);
  const sa = sel >= 0 && sel < slots.length ? slots[sel] : null;
  const an = sel >= 0 && sel < slots.length ? analyses[sel] : null;

  const commit = (next: Slot[], nextKey: Key = k) => {
    history.push({ key: k, slots });
    labKey.value = nextKey; labSlots.value = next.slice(0, MAX_SLOTS);
  };
  const undo = () => { const p = history.undo({ key: k, slots }); if (p) { labKey.value = p.key; labSlots.value = p.slots; setSel(-1); } };
  const redo = () => { const p = history.redo({ key: k, slots }); if (p) { labKey.value = p.key; labSlots.value = p.slots; setSel(-1); } };
  const append = (c: Chord) => {
    if (slots.length >= MAX_SLOTS) { toast('Sixteen chords is the limit.'); return; }
    commit([...slots, { chord: c, beats: 4 }]); setSel(slots.length); haptic();
  };
  const play = (c: Chord, fam?: Family) => playChordNow(c, fam ?? labFamily.value);

  useEffect(() => { if (sheet === 'presets') void listSaved().then(setSaved); }, [sheet]);
  useEffect(() => () => { /* leaving the tab keeps playback running */ }, []);

  const pickKey = (nk: Key) => {
    if (slots.length && (nk.tonic.letter !== k.tonic.letter || nk.tonic.acc !== k.tonic.acc || nk.mode !== k.mode)) commit(changeKey(slots, k, nk, keep), nk);
    else labKey.value = nk;
    setTimeout(syncDroneKey, 0);
  };

  /* diatonic tiles */
  const Tile = ({ i }: { i: number }) => {
    const d = dia[i];
    const useAlt = !!(alt[i] && d.alt);
    const c = useAlt ? d.alt! : d.chord;
    const id = `${size}:${i}:${useAlt}`;
    const a = analyze(k, [c])[0];
    const lp = useLongPress(
      () => { if (lastTile === id) { append(c); setLastTile(''); } else { play(c); setLastTile(id); } },
      () => { if (d.alt) { haptic(); setAlt({ ...alt, [i]: !alt[i] }); setLastTile(''); play(!alt[i] ? d.alt! : d.chord); } },
    );
    return (
      <button class="dtile" {...lp} aria-label={`${numeral(k, c).roman} ${a.label}`} style={`background:${noteColor(pc(c.root))}`} data-sel={lastTile === id}>
        <span class="bar" />
        <Numeral n={numeral(k, c)} delta={s.delta} />
        <span class="cn"><ChordName chord={c} delta={s.delta} /></span>
        <span class="tg">{a.fn}{d.alt ? (useAlt ? ' alt' : ' ·') : ''}</span>
      </button>
    );
  };

  /* timeline with long-press reorder */
  const strip = useRef<HTMLDivElement>(null);
  const drag = useRef<{ from: number; active: boolean; timer: number; x: number; y: number; over: number } | null>(null);
  const [dragFrom, setDragFrom] = useState(-1);
  const [dragOver, setDragOver] = useState(-1);
  useEffect(() => {
    const el = strip.current;
    if (!el) return;
    const stop = (e: TouchEvent) => { if (drag.current?.active) e.preventDefault(); };
    el.addEventListener('touchmove', stop, { passive: false });
    return () => el.removeEventListener('touchmove', stop);
  }, []);
  const overIndex = (x: number) => {
    const el = strip.current!;
    const kids = Array.from(el.querySelectorAll<HTMLElement>('[data-slot]'));
    for (let i = 0; i < kids.length; i++) { const r = kids[i].getBoundingClientRect(); if (x < r.left + r.width / 2) return i; }
    return Math.max(0, kids.length - 1);
  };
  const edgeScroll = useRef(0);
  const onDown = (i: number) => (e: PointerEvent) => {
    const d = { from: i, active: false, timer: 0, x: e.clientX, y: e.clientY, over: i };
    d.timer = window.setTimeout(() => { d.active = true; setDragFrom(i); setDragOver(i); haptic(); (e.target as HTMLElement).setPointerCapture?.(e.pointerId); }, 300);
    drag.current = d;
  };
  const onMove = (e: PointerEvent) => {
    const d = drag.current; if (!d) return;
    if (!d.active) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) > 8) { clearTimeout(d.timer); drag.current = null; } return; }
    d.over = overIndex(e.clientX); setDragOver(d.over);
    const r = strip.current!.getBoundingClientRect();
    cancelAnimationFrame(edgeScroll.current);
    const dir = e.clientX < r.left + 40 ? -1 : e.clientX > r.right - 40 ? 1 : 0;
    if (dir) { const loop = () => { strip.current!.scrollLeft += dir * 6; edgeScroll.current = requestAnimationFrame(loop); }; loop(); }
  };
  const onUp = (i: number) => () => {
    const d = drag.current; drag.current = null; cancelAnimationFrame(edgeScroll.current);
    if (!d) return; clearTimeout(d.timer);
    if (d.active) {
      setDragFrom(-1); setDragOver(-1);
      if (d.over !== d.from) { const next = [...slots]; const [m] = next.splice(d.from, 1); next.splice(d.over, 0, m); commit(next); setSel(d.over); haptic(); }
      return;
    }
    setSel(i); play(slots[i].chord, slots[i].family);
  };

  const idxOver = dragFrom >= 0 ? dragOver : -1;
  const strums = running;

  const toggleTransport = () => { if (running) stopProgression(); else playProgression(); };
  const restartIfRunning = () => { if (transportRunning.value) playProgression(); };

  const doSave = async (name: string) => {
    const rec: SavedProgression = { id: `p${Date.now()}`, name, key: keyString(k), slots: slots.map(slotString), bpm: labBpm.value, pattern: labPattern.value, voicingFamily: labFamily.value, updated: Date.now() };
    try { await getStore().put('progressions', rec); toast(`Saved ${name}.`); } catch { toast('Could not save here.'); }
    setSheet(null);
  };

  const summary = summaryLine(k, slots);
  const tones = an ? chordTones(an.chord) : [];
  const keyPcs = inKeyPcs(k);

  return (
    <>
      <div class="row between" style="padding-right:var(--margin);flex-wrap:nowrap">
        <Header title="Lab" />
        <button class="btn small" id="lab-menu" aria-label="Menu" onClick={() => setSheet('menu')}><Icon name="settings" size={20} /> Menu</button>
      </div>
      <main class="screen labscreen" style="padding-bottom:var(--s3)">
        <div class="row">
          <button class="btn small" aria-label="Key" id="lab-key" onClick={() => setSheet('key')}>{keyLabel(k)}</button>
          <Segmented label="Chord size" value={String(size) as '3' | '4'} options={[{ id: '3', label: 'Triads' }, { id: '4', label: '7ths' }]} onChange={(v) => setSize(Number(v) as 3 | 4)} />
        </div>
        <div class="dia" role="group" aria-label="Diatonic chords">{dia.map((_, i) => <Tile key={`${size}${i}`} i={i} />)}</div>
        <div class="row between"><p class="hint" style="margin:0">Tap to hear. Tap again to add.</p><button class="btn small" id="open-palette" onClick={() => setSheet('palette')}>Borrowed &amp; secondary ▸</button></div>

        <p class="caption" style="margin:var(--s4) 0 var(--s2)">Progression</p>
        <div class="timeline" ref={strip} id="timeline">
          {slots.length === 0 && <p class="hint" style="margin:var(--s3) 0">A blank page. Tap two chords above, or load a song from the menu, and hear where they take you.</p>}
          {slots.map((sl, i) => {
            const a = analyses[i];
            const out = a.status === 'outside';
            const outline = a.outline;
            const ink = out ? FN_INK.X : FN_INK[a.status === 'borrowed' ? 'B' : a.fn];
            return (
              <button key={i} data-slot={i} class={`slot ${sel === i ? 'sel' : ''} ${dragFrom === i ? 'lift' : ''} ${idxOver === i && dragFrom !== i ? 'target' : ''}`}
                style={`width:${Math.max(64, 22 * sl.beats)}px;--sc:${noteColor(pc(sl.chord.root))}`} aria-label={`${display(sl.chord.root)} ${sl.chord.quality}, ${sl.beats} beats`}
                onPointerDown={onDown(i)} onPointerMove={onMove} onPointerUp={onUp(i)} onPointerCancel={() => { drag.current = null; setDragFrom(-1); }} onContextMenu={(e) => e.preventDefault()}>
                <span class={`bar ${out ? 'hatch' : ''}`} style={outline ? `background:none;border:1.5px solid ${ink}` : out ? '' : `background:${ink}`} />
                {playhead === i && running && <span class="playhead" />}
                <Numeral n={numeral(k, sl.chord)} delta={s.delta} />
                <span class="cn" style={playhead === i && running ? 'color:var(--signal)' : ''}><ChordName chord={sl.chord} delta={s.delta} /></span>
                <span class="mono beats">{sl.beats}</span>
              </button>
            );
          })}
          {slots.length > 0 && slots.length < MAX_SLOTS && (
            <button class="slot add" aria-label="Add chord" onClick={() => { const c = sel >= 0 ? slots[sel].chord : dia[0].chord; append(c); }}><Icon name="plus" /></button>
          )}
        </div>

        {an && sa && (
          <section class="analysis" aria-live="polite" id="analysis">
            <div class="row" style="align-items:baseline;gap:var(--s3);margin-bottom:0">
              <span style="font-size:34px;line-height:38px"><Numeral n={an.numeral} delta={s.delta} /></span>
              <span style="font-size:20px;font-family:var(--font-serif)"><ChordName chord={an.chord} delta={s.delta} /></span>
              <span class="caption" style={`text-transform:none;margin-left:auto;${an.status === 'outside' ? 'color:var(--crimson)' : ''}`} id="status-tag">{statusTag(an)}</span>
            </div>
            <div class="tones row" aria-label="Chord tones" style="gap:var(--s4)">
              {tones.map((n, i) => {
                const out = !keyPcs.has(pc(n));
                const degLabel = DEG[(pc(n) - pc(k.tonic) + 12) % 12];
                return <div key={i} class={`tone ${out ? 'out' : ''}`}><span class="nm">{display(n)}</span><span class="dg">{degLabel}</span>{out && <span class="hatch ul" />}</div>;
              })}
            </div>
            <p style="margin:var(--s2) 0">{an.explanation}</p>
            {an.fixes.length > 0 && (
              <div class="row">
                {an.fixes.map((f, i) => (
                  <button key={i} class="btn small" onClick={() => { const next = slots.map((x, j) => (j === sel ? { ...x, chord: f.chord } : x)); commit(next); play(f.chord, sa.family); }}>{f.text}</button>
                ))}
              </div>
            )}
            <div class="row"><button class="btn small" id="edit-chord" onClick={() => setSheet('edit')}>Edit chord</button></div>
          </section>
        )}
        {slots.length > 0 && <p class="hint" id="summary" style="margin:var(--s3) 0 0">{summary}</p>}
      </main>

      <div class="transport" role="group" aria-label="Transport">
        <button class="btn primary tbtn" id="play" aria-label={running ? 'Stop' : 'Play'} disabled={!slots.length} onClick={toggleTransport}><Icon name={running ? 'stop' : 'play'} size={20} /></button>
        <button class="btn small tbtn" aria-pressed={labLoop.value} aria-label="Loop" onClick={() => { labLoop.value = !labLoop.value; restartIfRunning(); }}><Icon name="loop" size={20} /></button>
        <button class="btn small mono" aria-label="Tempo" id="bpm" onClick={() => setSheet('bpm')}>{labBpm.value}</button>
        <button class="btn small tbtn" aria-pressed={labDrone.value} aria-label="Drone" onClick={() => setDrone(!labDrone.value)}><Icon name="drone" size={20} /></button>
        <button class="btn small tbtn" aria-pressed={labClick.value} aria-label="Click" onClick={() => { labClick.value = !labClick.value; restartIfRunning(); }}><Icon name="metronome" size={20} /></button>
        <select aria-label="Pattern" value={labPattern.value} onChange={(e) => { labPattern.value = (e.target as HTMLSelectElement).value as Pattern; restartIfRunning(); }}>
          <option value="block">Block</option><option value="strum">Strum</option><option value="quarters">Quarters</option><option value="arp">Arp</option>
        </select>
        <select aria-label="Voicing" value={labFamily.value} onChange={(e) => { labFamily.value = (e.target as HTMLSelectElement).value as Family; restartIfRunning(); }}>
          <option value="shell">Shells</option><option value="drop2">Drop-2</option><option value="caged">CAGED</option>
        </select>
        <select aria-label="Instrument" value={s.tone} onChange={(e) => { settings().value = { ...settings().value, tone: (e.target as HTMLSelectElement).value as typeof s.tone }; }}>
          <option value="guitar">Guitar</option><option value="piano">Piano</option>
        </select>
      </div>
      {void strums /* keeps lint quiet */}

      {sheet === 'key' && (
        <KeyPicker value={k} onPick={pickKey} onClose={() => setSheet(null)}
          extra={slots.length > 0 ? <div class="row"><Segmented label="When changing key" value={keep} options={[{ id: 'numerals', label: 'Keep numerals' }, { id: 'chords', label: 'Keep chords' }]} onChange={setKeep} /></div> : null} />
      )}
      {sheet === 'palette' && <PaletteSheet k={k} onPlay={(c) => play(c)} onAdd={append} onClose={() => setSheet(null)} />}
      {sheet === 'edit' && sa && (
        <EditorSheet k={k} slot={sa}
          onChange={(n) => { labSlots.value = slots.map((x, j) => (j === sel ? n : x)); if (n.chord !== sa.chord) play(n.chord, n.family); force((v) => v + 1); }}
          onDuplicate={() => { if (slots.length < MAX_SLOTS) { const next = [...slots]; next.splice(sel + 1, 0, { ...sa }); commit(next); setSel(sel + 1); } }}
          onDelete={() => { commit(slots.filter((_, j) => j !== sel)); setSel(-1); setSheet(null); }}
          onClose={() => setSheet(null)} />
      )}
      {sheet === 'type' && <TypeSheet k={k} onApply={(n) => { commit(n); setSel(-1); setSheet(null); }} onClose={() => setSheet(null)} />}
      {sheet === 'presets' && (
        <PresetsSheet saved={saved} onClose={() => setSheet(null)}
          onPreset={(p) => { const r = loadPreset(p, k.tonic); commit(r.slots, r.key); setSel(-1); setSheet(null); if (p.note) toast(p.note); }}
          onSaved={(sv) => { const sl = sv.slots.map(slotFromString).filter((x): x is Slot => !!x); history.push({ key: k, slots }); labKey.value = keyFromString(sv.key); labSlots.value = sl; labBpm.value = sv.bpm; labPattern.value = sv.pattern as Pattern; labFamily.value = sv.voicingFamily as Family; setSel(-1); setSheet(null); }}
          onDeleteSaved={async (id) => { await getStore().del('progressions', id); setSaved(await listSaved()); }} />
      )}
      {sheet === 'bpm' && <BpmSheet bpm={labBpm.value} onChange={(n) => { labBpm.value = n; }} onClose={() => { setSheet(null); restartIfRunning(); }} />}
      {sheet === 'save' && <SaveSheet onSave={doSave} onClose={() => setSheet(null)} />}
      {sheet === 'menu' && (
        <MenuSheet onClose={() => setSheet(null)} canUndo={history.canUndo} canRedo={history.canRedo} hasSlots={slots.length > 0}
          onAction={(a) => {
            setSheet(null);
            if (a === 'undo') undo(); else if (a === 'redo') redo();
            else if (a === 'type') setSheet('type'); else if (a === 'presets') setSheet('presets'); else if (a === 'save') setSheet('save');
            else if (a === 'clear') { commit([]); setSel(-1); }
            else if (a === 'neck') { neckKey.value = k; neckChord.value = 'lab'; neckVoicing.value = labFamily.value === 'caged' ? 'caged' : labFamily.value; labStep.value = 0; tab.value = 'neck'; }
            else if (a === 'train') { train(k, slots.map((x) => x.chord)); }
          }} />
      )}
    </>
  );
}

function SaveSheet({ onSave, onClose }: { onSave: (n: string) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  return (
    <>
      <div class="scrim" onClick={onClose} />
      <section class="sheet" role="dialog" aria-modal="true"><div class="grabber" />
        <h2 class="title" style="margin:0 0 var(--s3)">Save progression</h2>
        <input aria-label="Name" autofocus value={name} style="width:100%" onInput={(e) => setName((e.target as HTMLInputElement).value)} onKeyDown={(e) => { if (e.key === 'Enter' && name.trim()) onSave(name.trim()); }} />
        <div class="row" style="margin-top:var(--s4)"><button class="btn primary" disabled={!name.trim()} onClick={() => onSave(name.trim())}>Save</button></div>
      </section>
    </>
  );
}

function MenuSheet({ onAction, onClose, canUndo, canRedo, hasSlots }: { onAction: (a: string) => void; onClose: () => void; canUndo: boolean; canRedo: boolean; hasSlots: boolean }) {
  const items: [string, string, boolean][] = [
    ['undo', 'Undo', canUndo], ['redo', 'Redo', canRedo], ['type', 'Type progression', true], ['presets', 'Presets', true],
    ['save', 'Save', hasSlots], ['clear', 'Clear', hasSlots], ['neck', 'Show on neck', hasSlots], ['train', 'Train this', hasSlots],
  ];
  return (
    <>
      <div class="scrim" onClick={onClose} />
      <section class="sheet" role="dialog" aria-modal="true"><div class="grabber" />
        <ul class="list">{items.map(([id, label, on]) => <li key={id}><button class="tile" style="width:100%" id={`menu-${id}`} disabled={!on} onClick={() => onAction(id)}>{label}</button></li>)}</ul>
      </section>
    </>
  );
}
