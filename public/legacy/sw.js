/* ChordLab is retired. Browsers that still run its old worker pick this one up: it clears ChordLab's
   offline copy, shows the goodbye page and removes itself. It touches no other app's caches. */
self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k.startsWith('chordlab-')).map((k) => caches.delete(k)));
    await self.clients.claim();
    const open = await self.clients.matchAll({ type: 'window' });
    await self.registration.unregister();
    await Promise.all(open.map((c) => c.navigate(c.url).catch(() => {})));
  })());
});
