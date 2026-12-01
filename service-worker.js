/* =====================================================
   FISHMARKET CONNECT — SERVICE WORKER
   Makes the app installable and quick to open.
   - Pages, CSS and JS: always try the internet first (so
     updates show right away), use the saved copy if offline.
   - Images: use the saved copy first (faster).
   - /api/... requests (login, reports, accounts) are NEVER
     saved; they always go to the server.
   Change CACHE_VERSION when you want every phone to
   download fresh files.
===================================================== */

const CACHE_VERSION = "fishmarket-v2";

const APP_SHELL = [
    "index.html",
    "admin.html",
    "style.css",
    "theme.css",
    "app.css",
    "i18n.js",
    "admin.css",
    "admin.js",
    "pwa.js",
    "script.js/script.js",
    "manifest.json",
    "admin-manifest.json",
    "images/logo.png",
    "images/app-icons/icon-192.png",
    "images/app-icons/icon-512.png",
    "script.js/icons/home.png",
    "script.js/icons/prices.png",
    "script.js/icons/casas.png",
    "script.js/icons/map.png",
    "script.js/icons/report.png",
    "script.js/icons/analytics.png",
    "script.js/icons/ai.png"
];

self.addEventListener("install", event => {
    event.waitUntil(
        caches.open(CACHE_VERSION)
            .then(cache => cache.addAll(APP_SHELL))
            .then(() => self.skipWaiting())
    );
});

self.addEventListener("activate", event => {
    event.waitUntil(
        caches.keys()
            .then(keys => Promise.all(
                keys.filter(key => key !== CACHE_VERSION).map(key => caches.delete(key))
            ))
            .then(() => self.clients.claim())
    );
});

self.addEventListener("fetch", event => {
    const request = event.request;
    const url = new URL(request.url);

    // Only handle normal page loads from our own website
    if (request.method !== "GET" || url.origin !== self.location.origin) return;

    // Never cache the API (accounts, reports, verification)
    if (url.pathname.startsWith("/api/")) return;

    const isImage = request.destination === "image";

    if (isImage) {
        // Cache first, then network
        event.respondWith(
            caches.match(request).then(cached => cached || fetch(request).then(response => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_VERSION).then(cache => cache.put(request, copy));
                }
                return response;
            }))
        );
        return;
    }

    // Network first, fall back to the saved copy when offline
    event.respondWith(
        fetch(request)
            .then(response => {
                if (response.ok) {
                    const copy = response.clone();
                    caches.open(CACHE_VERSION).then(cache => cache.put(request, copy));
                }
                return response;
            })
            .catch(() =>
                caches.match(request).then(cached =>
                    cached ||
                    (request.mode === "navigate" ? caches.match("index.html") : undefined)
                )
            )
    );
});
