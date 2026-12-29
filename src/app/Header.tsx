import { droneRunning } from '../audio/state';
import type { ComponentChildren } from 'preact';
/** `field` paints it, and the status bar above it, in the day's home note. */
export function Header({ title, field, children }: { title: string; field?: boolean; children?: ComponentChildren }) {
  return (
    <header class={field ? 'header field topfield' : 'header'}>
      <h1 class={field ? 'fieldtitle' : 'display'} style="margin:0">{title}</h1>
      <span class="pilot" data-on={droneRunning.value} title="Drone" aria-label={droneRunning.value ? 'Drone on' : 'Drone off'} />
      {children}
    </header>
  );
}
