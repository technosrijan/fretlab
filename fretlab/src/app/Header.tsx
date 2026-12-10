import { droneRunning } from '../audio/state';
export function Header({ title }: { title: string }) {
  return (
    <header class="header">
      <h1 class="display" style="margin:0">{title}</h1>
      <span class="pilot" data-on={droneRunning.value} title="Drone" aria-label={droneRunning.value ? 'Drone on' : 'Drone off'} />
    </header>
  );
}
