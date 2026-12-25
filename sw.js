/* Drive Play service worker: the pages open even with a weak or no connection, and catalog files
   are kept by version. Videos, YouTube and TMDB always come from the network. */
const V = 'dp-v5-202612222300';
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
    /* a slow network (more than 1.8 seconds) does not hold the page back when there is a saved copy */
    const net = fetch(r).then(res => { if (res.ok) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; });
    e.respondWith(Promise.race([net, new Promise(z => setTimeout(z, 1800)).then(() => caches.match(r, { ignoreSearch: true })).then(h => h || net)])
      .catch(async () => (await caches.match(r, { ignoreSearch: true })) || caches.match('/offline.html')));
    return;
  }
  e.respondWith(caches.match(r).then(hit => hit || fetch(r).then(res => { if (res.ok && /\/icons\//.test(u.pathname)) { const cp = res.clone(); caches.open(V).then(c => c.put(r, cp)); } return res; })));
});
