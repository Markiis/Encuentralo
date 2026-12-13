// Actualizar la revisión y el inventario al publicar cambios.
const PREFIX = "encuentralo:" + self.registration.scope + ":";
const CACHE = PREFIX + "1.0.0-opt-source-1";
const ASSETS = [
    "index.html",
    "manifest.json",
    "assets/fonts/dm-sans.ttf",
    "assets/icons/brand.svg",
    "assets/icons/icon-192.png",
    "assets/icons/icon-512.png",
    "assets/icons/icon-maskable.png",
    "assets/vendor/pdfjs/pdf.mjs",
    "assets/vendor/pdfjs/pdf.worker.mjs",
    "assets/vendor/zipjs/zip-module.wasm",
    "assets/vendor/zipjs/zip-web-worker.js",
    "assets/vendor/zipjs/zip.min.js",
    "css/accessibility.css",
    "css/base.css",
    "css/categories.css",
    "css/dashboard.css",
    "css/delete-dialog.css",
    "css/document-actions.css",
    "css/document-form.css",
    "css/document-preview.css",
    "css/documents.css",
    "css/favorites.css",
    "css/fonts.css",
    "css/icons.css",
    "css/interactions.css",
    "css/layout-overrides.css",
    "css/layout.css",
    "css/recent-carousel.css",
    "css/responsive.css",
    "css/search.css",
    "css/settings.css",
    "css/styles.css",
    "css/themes.css",
    "css/variables.css",
    "js/app.js",
    "js/core/database.js",
    "js/core/document-refresh.js",
    "js/core/navigation.js",
    "js/core/pwa.js",
    "js/core/state.js",
    "js/features/backup.js",
    "js/features/categories.js",
    "js/features/document-actions.js",
    "js/features/document-delete.js",
    "js/features/document-form.js",
    "js/features/document-preview.js",
    "js/features/documents.js",
    "js/features/favorites.js",
    "js/features/media-preview.js",
    "js/features/pdf-viewer.js",
    "js/features/preview-controls.js",
    "js/features/recent-carousel.js",
    "js/features/search.js",
    "js/features/settings.js",
    "js/utils/backup-crypto.js",
    "js/utils/backup-validation.js",
    "js/utils/backup-zip.js",
    "js/utils/dom.js",
    "js/utils/file-formats.js",
    "js/utils/file-validation.js",
    "js/utils/formatters.js",
    "js/utils/icons.js",
];
const urls = new Set(ASSETS.map((path) => new URL(path, self.registration.scope).href));
const home = new URL("index.html", self.registration.scope).href;
self.addEventListener("install", (event) => {
    event.waitUntil(
        caches
            .open(CACHE)
            .then((cache) =>
                cache.addAll([...urls].map((url) => new Request(url, { cache: "reload" }))),
            ),
    );
});
self.addEventListener("activate", (event) => {
    event.waitUntil(
        (async () => {
            for (const key of await caches.keys()) {
                if (key.startsWith(PREFIX) && key !== CACHE) await caches.delete(key);
            }
            await self.clients.claim();
        })(),
    );
});
self.addEventListener("message", (event) => {
    if (event.data === "ACTIVATE_UPDATE") event.waitUntil(self.skipWaiting());
});
self.addEventListener("fetch", (event) => {
    const request = event.request;
    if (request.method !== "GET") return;
    const url = new URL(request.url);
    if (url.origin !== self.location.origin) return;
    const navigation =
        request.mode === "navigate" &&
        (url.pathname === new URL(self.registration.scope).pathname ||
            url.pathname === new URL(home).pathname);
    if (!navigation && !urls.has(url.href)) return;
    event.respondWith(
        (async () => {
            const cache = await caches.open(CACHE);
            const key = navigation ? home : url.href;
            return (await cache.match(key)) || fetch(request);
        })(),
    );
});
