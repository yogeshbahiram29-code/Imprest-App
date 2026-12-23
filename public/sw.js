// Offline cache for web browser deployment only (skipped inside Capacitor native WebView).
const CACHE = "msetcl-office-suite-v54";
const FILES = [
  "./",
  "index.html",
  "manifest.webmanifest",
  "modules/cloud.js",
  "modules/templates.js",
  "modules/engine.js",
  "modules/render.js",
  "modules/logos.js",
  "modules/docs.js",
  "modules/pdfimport.js",
  "modules/office.js",
  "modules/shift_attendance.js",
  "modules/ta_bill.js",
  "modules/ot_bill.js",
  "modules/app.js",
];

self.addEventListener("install", (e) =>
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())
  )
);
self.addEventListener("activate", (e) =>
  e.waitUntil(
    caches
      .keys()
      .then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  )
);
self.addEventListener("fetch", (e) => {
  if (e.request.method !== "GET") return;
  e.respondWith(
    fetch(e.request)
      .then((r) => {
        const copy = r.clone();
        caches.open(CACHE).then((c) => c.put(e.request, copy));
        return r;
      })
      .catch(() => caches.match(e.request))
  );
});
