import { useEffect, useRef, useState } from 'preact/hooks';
import { bankStatus, keepLoaded } from '../audio/banks';
import { TONES } from '../audio/instruments';
import { settings } from '../state/settings';

/** Shows the recordings loading, then ready. Stays out of the way when they load at once from the phone. */
export function SoundBar() {
  const tone = settings().value.tone;
  const guitar = bankStatus('guitar');
  const id = guitar.state !== 'ready' ? 'guitar' : tone;
  const st = bankStatus(id);
  const busy = st.state === 'loading' || st.state === 'idle';
  const [show, setShow] = useState<'no' | 'loading' | 'ready'>('no');
  const seen = useRef(false);
  useEffect(() => {
    if (busy) { const t = setTimeout(() => { seen.current = true; setShow('loading'); }, 700); return () => clearTimeout(t); }
    if (st.state === 'ready' && seen.current) { seen.current = false; setShow('ready'); const t = setTimeout(() => setShow('no'), 1800); return () => clearTimeout(t); }
    setShow('no');
    return undefined;
  }, [busy, st.state, id]);
  const name = TONES[id].name;
  if (st.state === 'error') {
    return (
      <div class="sessbar" role="status" id="soundbar">
        <div style="flex:1;min-width:0;font-size:14px">{name} recordings did not load. You are hearing Keys.</div>
        <button class="btn small" onClick={() => void keepLoaded(id)}>Try again</button>
      </div>
    );
  }
  if (show === 'no') return null;
  return (
    <div class="sessbar" role="status" id="soundbar">
      <div style="flex:1;min-width:0;font-size:14px">{show === 'ready' ? 'Sounds ready' : `Loading ${name.toLowerCase()} recordings`}</div>
      {show === 'loading' && <span class="mono" style="font-size:13px">{st.pct}%</span>}
    </div>
  );
}
