// Service worker — ikona na zaslonu in delo brez povezave (v3.43).
//
// Pravila, ki jih držimo (in zakaj):
//  • Navigacija (odpiranje strani) gre VEDNO najprej na omrežje; iz predpomnilnika se
//    postreže le, ko omrežja ni. Tako po objavi nikoli ne ostanemo na stari strani.
//  • /api/ se ne predpomnilni nikoli. Vanj se ne vmešavamo: aplikacija ima svoj
//    outbox (offline-queue.js) in svoja pravila, kaj se sme shraniti.
//  • Ostale datoteke: najprej predpomnilnik, v ozadju osvežitev (stale-while-revalidate),
//    da je stran hitra, nova različica pa pride sama.
//  • Novega service workerja ne aktiviramo tiho — počaka, dokler ga človek ne potrdi
//    v pasu »Na voljo je nova različica« (pwa.js). Tiha zamenjava sredi dela je past.
//
// CACHE se mora ujemati z APP_VERSION v app.js; to preveri tests/v343.test.js.
const CACHE = 'roksal-v3.88.0';
// Kaj predpomnimo: lupino in vse, kar index.html naloži — skupaj s ?v= (predpomnilnik
// pozna polne naslove, zato se nova različica ne more pomešati s staro). Seznam se
// prebere iz index.html, da ga ni treba ročno dopolnjevati ob vsaki novi datoteki.
const EXTRA = ['icons/icon-192.png', 'icons/icon-512.png', 'manifest.webmanifest'];

function shellUrls(html) {
  const urls = new Set(['./', 'index.html']);
  const re = /(?:src|href)="([^"]+)"/g;
  let m;
  while ((m = re.exec(html))) {
    const u = m[1];
    if (!u || u.startsWith('data:') || u.startsWith('http') || u.startsWith('#') || u.startsWith('mailto:')) continue;
    urls.add(u.replace(/^\.\//, ''));
  }
  return [...urls];
}

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    let html = '';
    try {
      const res = await fetch('index.html', { cache: 'reload' });
      html = await res.text();
      await cache.put('index.html', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
      await cache.put('./', new Response(html, { headers: { 'Content-Type': 'text/html; charset=utf-8' } }));
    } catch (err) {
      html = '';
    }
    const urls = shellUrls(html).filter((u) => u !== './' && u !== 'index.html').concat(EXTRA);
    // po enem samem neuspelem kosu ne obtičimo brez predpomnilnika
    await Promise.all(urls.map((u) => cache.add(new Request(u, { cache: 'reload' })).catch(() => null)));
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (e) => {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});

const isAsset = (url) => /\.(js|css|woff2?|png|jpe?g|svg|webp|ico|webmanifest)$/i.test(url.pathname);

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith('/api/')) return;          // zaledje: nikoli iz predpomnilnika

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put('index.html', copy)).catch(() => {});
          return res;
        })
        .catch(() => caches.match('index.html').then((r) => r || caches.match('./')))
    );
    return;
  }

  if (isAsset(url)) {
    e.respondWith(
      caches.match(req).then((hit) => {
        const net = fetch(req)
          .then((res) => {
            if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone())).catch(() => {});
            return res;
          })
          .catch(() => hit);
        return hit || net;
      })
    );
  }
});
