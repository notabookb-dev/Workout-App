// Service worker: offline support.
// RELEASES: change VERSION on every release (v1 -> v2 -> v3...). That is the only edit needed.
var VERSION = 'v4';
var SHELL = 'shell-' + VERSION;   // replaced every release
var PHOTOS = 'photos';            // never replaced, so the 154 photos download once

var SHELL_FILES = [
  './', 'index.html', 'manifest.json',
  'data.js', 'engine.js', 'foods.js', 'nutrition.js', 'app.js',
  'fonts/barlow-latin-500-normal.woff2', 'fonts/barlow-latin-600-normal.woff2', 'fonts/barlow-latin-700-normal.woff2',
  'fonts/barlow-condensed-latin-600-normal.woff2', 'fonts/barlow-condensed-latin-700-normal.woff2', 'fonts/barlow-condensed-latin-800-normal.woff2',
  'fonts/inter-latin-wght-normal.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-maskable-512.png', 'icons/apple-touch-icon.png'
];

// The photo list comes from the exercise list itself (img/<id>_0.jpg and _1.jpg).
importScripts('data.js');
var PHOTO_FILES = [];
LIB.forEach(function (x) { PHOTO_FILES.push('img/' + x.id + '_0.jpg', 'img/' + x.id + '_1.jpg'); });

self.addEventListener('install', function (e) {
  e.waitUntil(Promise.all([
    // App files: always fetch fresh copies, never the browser's old copy.
    caches.open(SHELL).then(function (c) {
      return c.addAll(SHELL_FILES.map(function (u) { return new Request(u, { cache: 'reload' }); }));
    }),
    // Photos: only fetch the ones not saved yet. A failed photo doesn't stop the install.
    caches.open(PHOTOS).then(function (c) {
      return Promise.all(PHOTO_FILES.map(function (u) {
        return c.match(u).then(function (hit) { return hit || c.add(u).catch(function () {}); });
      }));
    })
  ]));
  // No skipWaiting here: the new version waits until the user taps "Update ready".
});

self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k.indexOf('shell-') === 0 && k !== SHELL; })
      .map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});

self.addEventListener('message', function (e) {
  if (e.data === 'skipWaiting') self.skipWaiting();
  // The app asks which version is running and shows it in its footer.
  if (e.data === 'version' && e.ports && e.ports[0]) e.ports[0].postMessage({ version: VERSION });
});

self.addEventListener('fetch', function (e) {
  var req = e.request, url = new URL(req.url);
  if (req.method !== 'GET' || url.origin !== location.origin) return;

  if (url.pathname.indexOf('/img/') >= 0) {
    e.respondWith(caches.open(PHOTOS).then(function (c) {
      return c.match(req).then(function (hit) {
        return hit || fetch(req).then(function (res) { if (res.ok) c.put(req, res.clone()); return res; });
      });
    }));
    return;
  }

  e.respondWith(caches.open(SHELL).then(function (c) {
    return c.match(req, { ignoreSearch: true }).then(function (hit) {
      if (hit) return hit;
      return fetch(req).catch(function () {
        if (req.mode === 'navigate') return c.match('index.html');
        return Response.error();
      });
    });
  }));
});
