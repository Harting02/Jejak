/* Jejak service worker — offline app shell.
   Bump CACHE when you change core files so clients pick up the update. */
const CACHE = "jejak-v1";

// Same-origin files that make up the app shell. Paths are relative so this
// works whether the site is at the domain root or a /repo-name/ subpath.
const SHELL = [
  "./",
  "./index.html",
  "./style.css",
  "./app.js",
  "./trails.json",
  "./manifest.webmanifest",
  "./assets/logo.svg",
  "./assets/icons/icon-192.png",
  "./assets/icons/icon-512.png",
  "./gpx/bung-jagoi.gpx",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // Only manage same-origin requests. Map tiles / CDN / fonts go straight to network.
  if (url.origin !== self.location.origin) return;

  // Cache-first for the app shell and data, with a background refresh.
  e.respondWith(
    caches.match(req).then((cached) => {
      const network = fetch(req).then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => cached);
      return cached || network;
    })
  );
});
