import type { ComponentChildren } from 'preact';
import { haptic } from './haptics';

export function Segmented<T extends string>({ value, options, onChange, label }: { value: T; options: { id: T; label: ComponentChildren }[]; onChange: (v: T) => void; label: string }) {
  return (
    <div class="seg" role="group" aria-label={label}>
      {options.map((o) => (
        <button key={o.id} aria-pressed={value === o.id} onClick={() => { haptic(); onChange(o.id); }}>{o.label}</button>
      ))}
    </div>
  );
}
export function Toggle({ on, onChange, label }: { on: boolean; onChange: (v: boolean) => void; label: string }) {
  return <button class="toggle" role="switch" aria-checked={on} aria-label={label} onClick={() => { haptic(); onChange(!on); }}><span /></button>;
}
export function Field({ label, children }: { label: string; children: ComponentChildren }) {
  return <div class="field"><div class="caption">{label}</div>{children}</div>;
}
