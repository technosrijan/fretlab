import { signal } from '@preact/signals';

/** Set once a newer FretLab has been downloaded and is waiting. Calling it swaps versions and reloads. */
export const updateReady = signal<null | (() => void)>(null);

export async function watchForUpdates() {
  if (!('serviceWorker' in navigator) || !import.meta.env.PROD) return;
  const { registerSW } = await import('virtual:pwa-register');
  const swap = registerSW({
    onNeedRefresh() { updateReady.value = () => { void swap(true); }; },
    // an app kept open on the Home Screen never reloads by itself, so ask again whenever it comes back
    onRegisteredSW(_url, reg) { document.addEventListener('visibilitychange', () => { if (!document.hidden) void reg?.update().catch(() => {}); }); },
  });
}
