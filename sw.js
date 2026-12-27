// Billfold — keeps the app working offline, and picks up updates as one whole set.
// Every file of a version is fetched together when the new version installs, so old and new files never mix.
// After a change to the app, raise VERSION: that is what makes buyers' phones download the new set.
const VERSION = "billfold-1.0.5";
const FONTS = "billfold-fonts";
const FILES = [
  "./", "index.html", "manifest.webmanifest", "css/looks.css", "css/app.css",
  "js/main.js", "js/core.js", "js/calc.js", "js/model.js", "js/store.js", "js/views.js", "js/flows.js", "js/ui.js", "js/demo.js", "js/card.js",
  "icons/icon-192.png", "icons/icon-512.png", "icons/apple-touch-icon.png",
];

self.addEventListener("install", e => {
  // Each file is fetched as file?v=VERSION so no browser or CDN cache can hand back an older copy, then kept under its plain name.
  e.waitUntil(caches.open(VERSION).then(c => Promise.all(FILES.map(async f => {
    const res = await fetch(new Request(f + (f.includes("?") ? "&" : "?") + "v=" + VERSION, { cache: "reload" }));
    if (!res.ok) throw new Error("Could not fetch " + f);
    await c.put(f, res);
  }))).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== VERSION && k !== FONTS).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(staleWhileRevalidate(req, FONTS));
    return;
  }
  if (url.origin !== location.origin) return;
  e.respondWith(fromThisVersion(req));
});

// The app's own files come from this version's set (fast, works offline, never half old and half new).
// Anything not in the set yet is fetched from the web and kept.
async function fromThisVersion(req) {
  const cache = await caches.open(VERSION);
  const hit = (await cache.match(req, { ignoreSearch: true })) || (req.mode === "navigate" ? await cache.match("index.html") : null);
  if (hit) return hit;
  try {
    const res = await fetch(req);
    if (res && res.ok) cache.put(new Request(new URL(req.url).pathname), res.clone());
    return res;
  } catch {
    return new Response("You're offline and this page isn't saved yet.", { status: 503 });
  }
}

async function staleWhileRevalidate(req, cacheName) {
  const cache = await caches.open(cacheName);
  const hit = await cache.match(req);
  const net = fetch(req).then(res => { if (res && (res.ok || res.type === "opaque")) cache.put(req, res.clone()); return res; }).catch(() => null);
  return hit || (await net) || new Response("Offline", { status: 503 });
}
