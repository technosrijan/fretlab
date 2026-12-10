import { signal } from '@preact/signals';
const msg = signal<string | null>(null);
let timer: number | undefined;
export function toast(text: string, ms = 3500) {
  msg.value = text;
  clearTimeout(timer);
  timer = window.setTimeout(() => (msg.value = null), ms);
}
export function Toast() {
  return msg.value ? <div class="toast" role="status">{msg.value}</div> : null;
}
