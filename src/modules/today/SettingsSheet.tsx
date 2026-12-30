import { clearAudio } from '../../songs/files';
import { useEffect, useRef, useState } from 'preact/hooks';
import { Sheet } from '../../app/Sheet';
import { toast } from '../../app/Toast';
import { APP_VERSION } from '../../app/version';
import { Field, Segmented, Toggle } from '../../ui/Controls';
import { bankStatus } from '../../audio/banks';
import { TONE_IDS, type ToneId } from '../../audio/instruments';
import { settings } from '../../state/settings';
import { backupFilename, exportAll, importAll, summarize, validateBackup } from '../../store/backup';
import { flush, getStore, seal, storeInfo } from '../../store/persist';
import { model } from '../../learn/model';
import { startTour } from '../../app/Tour';

const TONE_LABEL: Record<ToneId, string> = { piano: 'Piano', guitar: 'Guitar', pad: 'Pad', keys: 'Keys' };

function Row({ label, hint, children }: { label: string; hint?: string; children: preact.ComponentChildren }) {
  return <div class="setrow"><div><div>{label}</div>{hint && <div class="hint" style="margin:0">{hint}</div>}</div>{children}</div>;
}

export function SettingsSheet({ onClose }: { onClose: () => void }) {
  const sg = settings();
  const s = sg.value;
  const set = <K extends keyof typeof s>(k: K, v: (typeof s)[K]) => (sg.value = { ...sg.value, [k]: v });
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const [pending, setPending] = useState<null | { text: string; run: () => Promise<void> }>(null);
  const [armedReset, setArmedReset] = useState(false);
  const file = useRef<HTMLInputElement>(null);
  useEffect(() => { void navigator.storage?.persisted?.().then(setPersisted); }, []);

  const doExport = async () => {
    await flush();
    const b = await exportAll(getStore());
    const file = new File([JSON.stringify(b)], backupFilename(), { type: 'application/json' });
    // the share sheet can put it in Files, AirDrop or a message; a plain download is the way out where there is none
    if (navigator.canShare?.({ files: [file] })) {
      try { await navigator.share({ files: [file] }); return; } catch (e) { if ((e as Error).name === 'AbortError') return; }
    }
    const url = URL.createObjectURL(file);
    const a = document.createElement('a'); a.href = url; a.download = backupFilename(); a.click();
    setTimeout(() => URL.revokeObjectURL(url), 5000);
  };
  const onFile = async (e: Event) => {
    const f = (e.target as HTMLInputElement).files?.[0]; if (!f) return;
    try {
      const r = validateBackup(JSON.parse(await f.text()));
      if (!r.ok) { toast(r.error); return; }
      setPending({ text: `Replace everything with this backup (${summarize(r.backup)})? What is here now will be gone.`, run: async () => {
        await flush();
        seal(true); model.sealed = true;
        try { await importAll(getStore(), r.backup); location.reload(); }
        catch { seal(false); model.sealed = false; setPending(null); toast('The backup could not be read in. Your own practice is unchanged.', 5000); }
      } });
    } catch { toast('This file is not a FretLab backup.'); }
    (e.target as HTMLInputElement).value = '';
  };
  const guitar = bankStatus('guitar');
  const standalone = (navigator as unknown as { standalone?: boolean }).standalone || matchMedia('(display-mode: standalone)').matches;

  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s3)">Settings</h2>

      <div class="caption">Display</div>
      <Row label="Theme"><Segmented label="Theme" value={s.theme} options={[{ id: 'system', label: 'System' }, { id: 'ebony', label: 'Ebony' }, { id: 'maple', label: 'Maple' }]} onChange={(v) => set('theme', v)} /></Row>
      <Row label="Major seventh as triangle" hint="Write Cmaj7 as CΔ7."><Toggle label="Triangle notation" on={s.delta} onChange={(v) => set('delta', v)} /></Row>
      <Row label="Left-handed neck" hint="Mirrors the fretboard."><Toggle label="Left-handed" on={s.leftHanded} onChange={(v) => set('leftHanded', v)} /></Row>
      <Row label="Haptics"><Toggle label="Haptics" on={s.haptics} onChange={(v) => set('haptics', v)} /></Row>

      <div class="caption" style="margin-top:var(--s4)">Sound</div>
      <Row label="Instrument"><Segmented label="Instrument" value={s.tone} options={TONE_IDS.map((t) => ({ id: t, label: TONE_LABEL[t] }))} onChange={(v) => set('tone', v)} /></Row>
      <Row label="Qualities instrument"><Segmented label="Qualities instrument" value={s.qualitiesTone} options={TONE_IDS.map((t) => ({ id: t, label: TONE_LABEL[t] }))} onChange={(v) => set('qualitiesTone', v)} /></Row>
      <Field label={`Volume ${Math.round(s.vol * 100)}%`}><input type="range" min="0" max="1" step="0.05" value={s.vol} aria-label="Volume" onInput={(e) => set('vol', Number((e.target as HTMLInputElement).value))} /></Field>
      <Row label="Drone sound"><Segmented label="Drone sound" value={s.droneTone} options={[{ id: 'tanpura', label: 'Tanpura' }, { id: 'pad', label: 'Pad' }]} onChange={(v) => set('droneTone', v)} /></Row>
      <Field label={`Drone level ${s.droneDb} dB`}><input type="range" min="-30" max="-3" step="1" value={s.droneDb} aria-label="Drone level" onInput={(e) => set('droneDb', Number((e.target as HTMLInputElement).value))} /></Field>
      <Row label="Drone in Ear" hint="Hold the key note under each cadence."><Toggle label="Drone in Ear" on={s.earDrone} onChange={(v) => set('earDrone', v)} /></Row>

      <div class="caption" style="margin-top:var(--s4)">Practice</div>
      <Row label="Session length"><Segmented<'10' | '15' | '25' | '40'> label="Session length" value={String(s.sessionMinutes) as '25'} options={(['10', '15', '25', '40'] as const).map((m) => ({ id: m, label: m }))} onChange={(v) => set('sessionMinutes', Number(v) as 25)} /></Row>
      <Row label="Move on automatically" hint="After a correct answer."><Toggle label="Auto advance" on={s.autoAdvance} onChange={(v) => set('autoAdvance', v)} /></Row>
      <Row label="New key every question" hint="In Degrees, Bass, Progressions and In your head."><Toggle label="New key every question" on={s.newKeyEveryQuestion} onChange={(v) => set('newKeyEveryQuestion', v)} /></Row>

      <div class="caption" style="margin-top:var(--s4)">Help</div>
      <Row label="Guided tour" hint="A one-minute walk through every tab."><button class="btn small" id="take-tour" onClick={() => { onClose(); startTour(); }}>Take the tour</button></Row>

      <div class="caption" style="margin-top:var(--s4)">Your data</div>
      <div class="row">
        <button class="btn" id="export" onClick={() => void doExport()}>Export backup</button>
        <button class="btn" id="import" onClick={() => file.current?.click()}>Import backup</button>
        <input ref={file} type="file" accept="application/json,.json" style="display:none" onChange={onFile} />
      </div>
      <p class="hint">Everything stays on this device. Backups hold your song charts, not the recordings. Export a backup now and then, especially before clearing Safari data.</p>
      {pending && (
        <div class="ident" style="margin:0 calc(var(--margin) * -1)">
          <span>{pending.text}</span>
          <div class="row"><button class="btn primary small" onClick={() => void pending.run()}>Replace</button><button class="btn small" onClick={() => setPending(null)}>Cancel</button></div>
        </div>
      )}
      <div class="row">
        <button class="btn" id="reset" onClick={() => {
          if (!armedReset) { setArmedReset(true); return; }
          void (async () => { seal(true); model.sealed = true; const st = getStore(); for (const n of ['kv', 'items', 'snapshots', 'days', 'sessions', 'progressions'] as const) await st.clear(n); await clearAudio(); location.reload(); })();
        }}>{armedReset ? 'Tap again to erase all progress' : 'Reset all progress'}</button>
      </div>

      <div class="caption" style="margin-top:var(--s4)">App status</div>
      <ul class="list" id="status">
        <li class="row between"><span>Version</span><span class="mono">{APP_VERSION}</span></li>
        <li class="row between"><span>Installed to Home Screen</span><span class="mono">{standalone ? 'Yes' : 'No'}</span></li>
        <li class="row between"><span>Works offline</span><span class="mono">{navigator.serviceWorker?.controller ? 'Yes' : 'Not yet'}</span></li>
        <li class="row between"><span>Guitar recordings</span><span class="mono" id="guitar-status">{guitar.state === 'ready' ? 'Ready' : guitar.state === 'error' ? 'Not loaded' : `Loading ${guitar.pct}%`}</span></li>
        <li class="row between"><span>Storage</span><span class="mono">{!storeInfo.persistent ? 'Memory only' : persisted ? 'Protected' : 'Standard'}</span></li>
      </ul>
      {!standalone && <p class="hint">On iPhone, tap Share, then Add to Home Screen. Opened from the Home Screen it keeps its data longer and works offline.</p>}

      <div class="caption" style="margin-top:var(--s4)">About</div>
      <p class="hint">Piano samples: Salamander Grand Piano by Alexander Holm, licensed CC BY 3.0. General MIDI guitar and keys: FluidR3 GM by Frank Wen, served through midi-js-soundfonts, licensed CC BY 3.0. Font: Bricolage Grotesque, SIL Open Font License.</p>
    </Sheet>
  );
}
