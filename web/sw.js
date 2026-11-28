// Service worker: keeps the whole app (shell, Pyodide, engine, content) on the device so it
// works offline after the first visit (SDD 9). The build (tools/build_web.py) replaces the
// two placeholders below; a new build id means a new cache, and the old one is deleted.
// It never contacts any other site: only this app's own files are cached or served.

const BUILD_ID = "__BUILD_ID__";
const PRECACHE = __PRECACHE__;
const CACHE = `outbreak-ripple-${BUILD_ID}`;

self.addEventListener("install", (event) => {
  // cache: "reload" skips the browser's HTTP cache, so a new build never mixes in old files.
  const requests = PRECACHE.map((url) => new Request(url, { cache: "reload" }));
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(requests))
    .then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(caches.keys().then((names) => Promise.all(names
    .filter((name) => name.startsWith("outbreak-ripple-") && name !== CACHE)
    .map((name) => caches.delete(name)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== "GET" || url.origin !== self.location.origin) return;
  const key = request.mode === "navigate" ? new URL("index.html", self.registration.scope).href
    : request.url;
  event.respondWith(caches.open(CACHE).then((cache) => cache.match(key, { ignoreSearch: true })
    .then((hit) => hit || fetch(request))));
});
