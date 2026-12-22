/* AH Khata admin app — offline shell. Bump VERSION when files change. */
var VERSION = 'ahk-v6';
var SHELL = [
  './', 'index.html', 'khata.js', 'manifest.json', 'icon-192.png', 'icon-512.png',
  'https://www.gstatic.com/firebasejs/10.14.0/firebase-app-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.0/firebase-auth-compat.js',
  'https://www.gstatic.com/firebasejs/10.14.0/firebase-firestore-compat.js'
];

self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(VERSION).then(function (c) { return c.addAll(SHELL); }).then(function () { return self.skipWaiting(); }));
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== VERSION && k !== 'ahk-ocr'; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('fetch', function (e) {
  var req = e.request;
  if (req.method !== 'GET') return;
  var url = new URL(req.url);
  var mine = url.origin === self.location.origin;
  var sdk = url.origin === 'https://www.gstatic.com' && url.pathname.indexOf('/firebasejs/') === 0;
  // Photo-to-entry (OCR) engine files: cached on first use, then served offline.
  if (url.origin === 'https://cdn.jsdelivr.net' && /^\/npm\/(tesseract\.js@|tesseract\.js-core@|@tesseract\.js-data\/)/.test(url.pathname)) {
    e.respondWith(caches.open('ahk-ocr').then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) {
          if (res && (res.ok || res.type === 'opaque')) c.put(req, res.clone());
          return res;
        });
      });
    }));
    return;
  }
  if (!mine && !sdk) return; // Firestore / Auth traffic goes straight to the network

  // Serve from cache at once (works offline); refresh the cache in the background when online.
  e.respondWith(caches.open(VERSION).then(function (c) {
    var key = mine && (url.pathname.endsWith('/') || url.pathname.endsWith('/index.html')) ? 'index.html' : req;
    return c.match(key, { ignoreSearch: mine }).then(function (hit) {
      var live = fetch(req).then(function (res) {
        if (res && res.ok) c.put(key, res.clone());
        return res;
      }).catch(function () { return hit; });
      return hit || live;
    });
  }));
});
