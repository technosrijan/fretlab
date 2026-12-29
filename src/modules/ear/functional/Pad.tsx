import type { ComponentChildren } from 'preact';
import { Icon } from '../../../ui/icons';

export interface SlotView { label: ComponentChildren | null; state: '' | 'ok' | 'bad'; correct?: ComponentChildren }
export function SlotRow({ slots, active, playhead, onSelect }: { slots: SlotView[]; active: number; playhead?: number; onSelect?: (i: number) => void }) {
  return (
    <div class="eslots">
      {slots.map((s, i) => (
        <button key={i} class={`eslot ${s.state} ${active === i ? 'active' : ''}`} disabled={!onSelect} onClick={() => onSelect?.(i)} aria-label={`Slot ${i + 1}`}>
          {playhead === i && <span class="playhead" />}
          <span class="lbl">{s.label ?? <span class="hint" style="margin:0">{['1st', '2nd', '3rd'][i] ?? `${i + 1}th`}</span>}</span>
          {s.state === 'bad' && s.correct && <span class="cor">{s.correct}</span>}
          {s.state === 'ok' && <span class="bdg" style="color:var(--moss)"><Icon name="check" size={14} /></span>}
          {s.state === 'bad' && <span class="bdg" style="color:var(--crimson)"><Icon name="cross" size={14} /></span>}
        </button>
      ))}
    </div>
  );
}
export interface PadKey { id: string; label: ComponentChildren; ink?: string; state?: '' | 'ok' | 'bad' | 'dim' }
export function Pad({ keys, onPick, cols }: { keys: PadKey[]; onPick: (id: string) => void; cols?: number }) {
  return (
    <div class="epad" style={`--cols:${cols ?? (keys.length <= 6 ? 3 : keys.length <= 12 ? 4 : 5)}`}>
      {keys.map((k) => <button key={k.id} class={`padkey ${k.state ?? ''}`} data-id={k.id} style={k.ink ? `border-top-color:${k.ink}` : ''} onClick={() => onPick(k.id)}>{k.label}</button>)}
    </div>
  );
}
