import type { ComponentChildren } from 'preact';
import { Sheet } from '../app/Sheet';
import { type Key, key } from '../theory/keys';
import { display } from '../theory/pitch';

/** Circle of fifths order. */
const MAJOR = ['C', 'G', 'D', 'A', 'E', 'B', 'F#', 'Db', 'Ab', 'Eb', 'Bb', 'F'];
const MINOR = ['A', 'E', 'B', 'F#', 'C#', 'G#', 'Eb', 'Bb', 'F', 'C', 'G', 'D'];
const nm = (t: string) => display(key(t, 'major').tonic);

export function keyLabel(k: Key) { return `${display(k.tonic)}${k.mode === 'minor' ? ' minor' : ' major'}`; }

export function KeyPicker({ value, onPick, onClose, extra }: { value: Key; onPick: (k: Key) => void; onClose: () => void; extra?: ComponentChildren }) {
  const cell = (t: string, mode: 'major' | 'minor') => {
    const sel = display(value.tonic) === nm(t) && value.mode === mode;
    return (
      <button key={`${mode}${t}`} class="btn small" aria-pressed={sel} style={sel ? 'background:var(--raised);border-color:var(--signal)' : ''}
        onClick={() => { onPick(key(t, mode)); onClose(); }}>
        <span style="font-family:var(--font-serif);font-weight:600">{nm(t)}{mode === 'minor' ? 'm' : ''}</span>
      </button>
    );
  };
  return (
    <Sheet onClose={onClose}>
      <h2 class="title" style="margin:0 0 var(--s4)">Key</h2>
      {extra}
      <p class="caption">Major</p>
      <div class="keygrid">{MAJOR.map((t) => cell(t, 'major'))}</div>
      <p class="caption" style="margin-top:var(--s4)">Minor</p>
      <div class="keygrid">{MINOR.map((t) => cell(t, 'minor'))}</div>
    </Sheet>
  );
}
