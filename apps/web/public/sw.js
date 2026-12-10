// Service Worker ligero para SAMI PWA (Iglesia Río de Vida)
// Regla de seguridad RN-06: NUNCA cachear rutas confidenciales (/consejeria, /api/v1/notas-confidenciales)
// ni respuestas de APIs autenticadas. Solo se cachea el shell estático público.

const CACHE_NAME = "sami-shell-v1";
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png"
];

const EXCLUDED_PATH_PREFIXES = [
  "/consejeria",
  "/api/v1/notas-confidenciales",
  "/api/v1/auth",
  "/api/"
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(STATIC_ASSETS))
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) =>
      Promise.all(
        keys
          .filter((key) => key !== CACHE_NAME)
          .map((oldKey) => caches.delete(oldKey))
      )
    )
  );
  self.clients.claim();
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") {
    return;
  }

  const url = new URL(request.url);

  // Exclusión explícita de seguridad RN-06 y datos dinámicos de API
  const isExcluded =
    url.origin !== self.location.origin ||
    EXCLUDED_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    url.pathname.includes("notas-confidenciales");

  if (isExcluded) {
    return;
  }

  // Solo cachear recursos estáticos inmutables del shell (_next/static, icons, manifest, images)
  const isStaticShellAsset =
    url.pathname.startsWith("/_next/static/") ||
    url.pathname.startsWith("/icons/") ||
    url.pathname.startsWith("/images/") ||
    url.pathname === "/manifest.webmanifest";

  if (!isStaticShellAsset) {
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      if (cached) {
        return cached;
      }
      return fetch(request).then((networkResponse) => {
        if (networkResponse && networkResponse.status === 200) {
          const clone = networkResponse.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, clone));
        }
        return networkResponse;
      });
    })
  );
});
