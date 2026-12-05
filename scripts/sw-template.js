// MMA Manager's service worker, written by scripts/pwa.mjs on every build. It keeps the game's
// files on the computer, so the installed app opens with no connection; the saves stay in the
// browser's own storage, as on the website.
const VERSION = "__VERSION__";
const APP = "__APP__";
const BUILT = "__BUILT__";
const BASE = __BASE__;
const FILES = __FILES__;
const CACHE = `mmam-${VERSION}`;
const FONTS = "mmam-fonts";

self.addEventListener("install", (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(FILES.map((u) => new Request(u, { cache: "reload" })))),
  );
});

// An old version's files go once the new one runs.
self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("mmam-") && k !== CACHE && k !== FONTS).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

// The page asks for it when it's on the title screen: the new version runs at once.
// And it asks which build this worker keeps, for Settings and the title screen.
self.addEventListener("message", (e) => {
  if (e.data === "update") self.skipWaiting();
  if (e.data === "version") e.ports[0]?.postMessage({ v: VERSION, app: APP, built: BUILT });
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);

  // The typeface: kept after the first time it's loaded.
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(
      caches.open(FONTS).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const res = await fetch(req);
          if (res.ok || res.type === "opaque") c.put(req, res.clone());
          return res;
        } catch {
          return Response.error();
        }
      }),
    );
    return;
  }
  if (url.origin !== self.location.origin) return;

  // Every page is the one page (the game routes after the #).
  if (req.mode === "navigate") {
    e.respondWith(caches.match(BASE, { cacheName: CACHE }).then((hit) => hit ?? fetch(req)));
    return;
  }
  e.respondWith(
    caches.match(url.pathname, { cacheName: CACHE }).then((hit) => hit ?? fetch(req)),
  );
});
