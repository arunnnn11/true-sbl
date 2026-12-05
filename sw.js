/* True SBL offline cache for the standalone PWA. */
const CACHE = 'truesbl-v13';
const SHELL = ['./', 'index.html', 'styles.css', 'manifest.json', 'icon.svg', 'icon-512.png', 'img/rank-mountain.jpg', 'js/logic.js', 'js/data.js', 'js/ai.js', 'js/store.js', 'js/app.js'];
self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  if (url.origin === location.origin) {
    // Network first so updates land, cache as offline fallback.
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    }).catch(() => caches.match(e.request).then((r) => r || caches.match('index.html'))));
  } else if (url.hostname.endsWith('gstatic.com') || url.hostname.endsWith('googleapis.com')) {
    e.respondWith(caches.match(e.request).then((r) => r || fetch(e.request).then((res) => {
      const copy = res.clone();
      caches.open(CACHE).then((c) => c.put(e.request, copy));
      return res;
    })));
  }
});

// Lock-screen workout card: tap opens the app, "Done set" ticks the current set.
self.addEventListener('notificationclick', (e) => {
  const n = e.notification;
  const d = n.data || {};
  n.close();
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((list) => {
    const base = new URL('./', self.registration.scope).href;
    if (e.action === 'tick' && d.exUid && d.setId) {
      if (list.length) { list.forEach((c) => c.postMessage({ type: 'tsl-tick', data: { exUid: d.exUid, setId: d.setId } })); return; }
      return self.clients.openWindow(base + 'index.html?tick=' + encodeURIComponent(d.exUid + '~' + d.setId) + '#lift');
    }
    const c = list[0];
    if (c) return c.focus().catch(() => null);
    return self.clients.openWindow(base + 'index.html#lift');
  }));
});
