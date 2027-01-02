/* Drive Play service worker: the pages open even with a weak or no connection, and catalog files
   are kept by version. Videos, YouTube and TMDB always come from the network. */
const V = 'dp-v6-202612261900';
const SHELL = ['/', '/watch/', '/cineai/', '/hub/', '/news/', '/legal/', '/app/', '/tv/', '/offline.html', '/icons/favicon.svg', '/icons/icon-192.png', '/manifest.webmanifest'];
self.addEventListener('install', e => { e.waitUntil(caches.open(V).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== V && k !== V + '-data' && k !== 'dp-cat-1' && k.startsWith('dp-')).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const r = e.request, u = new URL(r.url);
  if (r.method !== 'GET' || u.origin !== location.origin || !u.pathname.startsWith('/') || /^\/(drive-play-account|Drive-Play|sites)\//.test(u.pathname)) return;
  /* catalog files: the page itself keeps the versioned ones (shared/pre.js); the rest come from the network, with the last copy when offline */
  if (u.pathname.startsWith('/data/')) {
    if (u.searchParams.has('v') && u.pathname.endsWith('.b64')) { e.respondWith(caches.match(r).then(h => h || fetch(r))); return; }
    const key = u.origin + u.pathname;
    e.respondWith(fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V + '-data').then(c => c.put(key, cp)); } return res; }).catch(() => caches.match(key).then(h => h || Response.error())));
    return;
  }
  /* pages: the network first (always the latest version), the saved copy when offline */
  if (r.mode === 'navigate') {
    /* 6.4: always the newest version. The saved copy is used only when there is no connection at all
       (it used to stand in after 1.8 seconds on a slow network, so some visitors saw an older version). */
    e.respondWith(fetch(r, { cache: 'no-cache' }).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })
      .catch(async () => (await caches.match(r, { ignoreSearch: true })) || caches.match('/offline.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok && /\/icons\//.test(u.pathname)) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});

/* 6.4: notifications. A click on the notification (or its "לצפייה" button) opens the address it carries in the window
   that is already open, or in a new one; "אחר כך" only closes it. */
self.addEventListener('notificationclick', e => {
  const n = e.notification; n.close();
  if (e.action === 'later') return;
  const url = (n.data && n.data.url) || '/watch/';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then(list => {
    const w = list.find(c => new URL(c.url).origin === location.origin);
    if (w) { w.postMessage({ type: 'dp-open', url }); return w.focus(); }
    return self.clients.openWindow(url);
  }));
});
