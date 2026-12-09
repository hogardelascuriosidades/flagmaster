// ===== FlagMaster · funcionamiento sin Internet (Fase 7) =====
// Este archivo guarda una copia del juego en el iPhone para que funcione sin conexión.

const CACHE = "flagmaster-v1.0.1";

// Archivos que se guardan al instalar
const FILES = [
  "./",
  "index.html",
  "styles.css?v=1.0",
  "countries.js?v=1.0",
  "app.js?v=1.0",
  "manifest.json",
  "icon-180.png",
  "icon-192.png",
  "icon-512.png"
];

// Al instalar: descarga y guarda todos los archivos
self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return cache.addAll(FILES);
    }).then(function () {
      return self.skipWaiting();
    })
  );
});

// Al activar: borra las copias de versiones antiguas
self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.filter(function (key) {
        return key !== CACHE;
      }).map(function (key) {
        return caches.delete(key);
      }));
    }).then(function () {
      return self.clients.claim();
    })
  );
});

self.addEventListener("fetch", function (event) {
  const request = event.request;
  if (request.method !== "GET" || new URL(request.url).origin !== self.location.origin) return;

  // La página principal: primero intenta Internet (para ver siempre la última versión)
  // y, si no hay conexión, usa la copia guardada.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).then(function (response) {
        const copy = response.clone();
        caches.open(CACHE).then(function (cache) { cache.put("index.html", copy); });
        return response;
      }).catch(function () {
        return caches.match("index.html");
      })
    );
    return;
  }

  // El resto (estilos, banderas, código, iconos): usa la copia guardada
  // y, si no la tiene, la descarga y la guarda.
  event.respondWith(
    caches.match(request).then(function (cached) {
      return cached || fetch(request).then(function (response) {
        if (response.ok) {
          const copy = response.clone();
          caches.open(CACHE).then(function (cache) { cache.put(request, copy); });
        }
        return response;
      });
    })
  );
});
