import { signal } from '@preact/signals';
export const droneOn = signal(false);
export function Header({ title }: { title: string }) {
  return (
    <header class="header">
      <h1 class="display" style="margin:0">{title}</h1>
      <span class="pilot" data-on={droneOn.value} title="Drone" aria-label={droneOn.value ? 'Drone on' : 'Drone off'} />
    </header>
  );
}
