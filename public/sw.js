// Minimal service worker: its presence alone makes the PWA installable.
// Passthrough only — no caching, so nothing extra is stored on mobile data.
self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("fetch", () => {
  // Intentionally empty: requests go straight to the network.
});
