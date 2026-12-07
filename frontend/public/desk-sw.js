/* Editorial Desk offline support: lets the installed desk app open without internet so editors can keep drafting.
 * Drafts themselves live in the browser's local storage and sync when back online (see src/desk/offline.js).
 * - Desk pages: network first (always the newest version when online), cached copy when offline.
 * - Site files (scripts, styles, images, fonts): served from cache and refreshed in the background.
 * - API calls are never cached. */
const CACHE = "ee-desk-v1";
const SHELL = "/desk";

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.add(SHELL)).catch(() => undefined).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(keys.filter((k) => k.startsWith("ee-desk-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  const sameOrigin = url.origin === self.location.origin;
  if (sameOrigin && url.pathname.startsWith("/api/")) return; // live data only

  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req)
        .then((res) => { if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(SHELL, copy)); } return res; })
        .catch(() => caches.match(SHELL).then((hit) => hit || Response.error())),
    );
    return;
  }

  const cacheable = sameOrigin || url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!cacheable) return;
  event.respondWith(
    caches.open(CACHE).then((cache) => cache.match(req).then((hit) => {
      const update = fetch(req).then((res) => { if (res.ok || res.type === "opaque") cache.put(req, res.clone()); return res; }).catch(() => hit);
      return hit || update;
    })),
  );
});
