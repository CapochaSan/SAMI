// Service Worker ligero para SAMI PWA (Iglesia Río de Vida)
// Regla de seguridad RN-06: NUNCA cachear rutas confidenciales (/consejeria, /api/v1/notas-confidenciales)
// ni respuestas de APIs autenticadas. En desarrollo local (localhost) nunca cachear chunks de Next.js.

const CACHE_NAME = "sami-shell-v4";
const STATIC_ASSETS = [
  "/manifest.webmanifest",
  "/icons/icon-192x192.png",
  "/icons/icon-512x512.png"
];

const EXCLUDED_PATH_PREFIXES = [
  "/consejeria",
  "/api/v1/notas-confidenciales",
  "/api/v1/acompanamiento-pastoral",
  "/api/v1/portal/acompanamiento",
  "/api/v1/auth",
  "/api/"
];

const IS_LOCAL_DEV =
  self.location.hostname === "localhost" ||
  self.location.hostname === "127.0.0.1";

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
  if (request.method !== "GET" || request.mode === "navigate") {
    return;
  }

  let url;
  try {
    url = new URL(request.url);
  } catch {
    return;
  }

  // Nunca interceptar navegaciones ni recursos de otros orígenes (ej. SAAC)
  if (url.origin !== self.location.origin) {
    return;
  }

  // Exclusión explícita de seguridad RN-06, HMR y datos dinámicos de API
  const isExcluded =
    EXCLUDED_PATH_PREFIXES.some((prefix) => url.pathname.startsWith(prefix)) ||
    url.pathname.includes("notas-confidenciales") ||
    url.pathname.includes("acompanamiento") ||
    url.pathname.includes("consejeria") ||
    url.pathname.includes("hot-update") ||
    url.pathname.startsWith("/_next/webpack-hmr");

  if (isExcluded) {
    return;
  }

  // En localhost (next dev) los chunks /_next/static/ no tienen hash: nunca cachearlos
  if (IS_LOCAL_DEV && url.pathname.startsWith("/_next/static/")) {
    return;
  }

  // Solo cachear recursos estáticos inmutables del shell (icons, manifest, images y _next/static en producción)
  const isStaticShellAsset =
    (!IS_LOCAL_DEV && url.pathname.startsWith("/_next/static/")) ||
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


self.addEventListener("push", (event) => {
  if (!event.data) return;
  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "SAMI", body: event.data.text() };
  }
  const title = data.title || "SAMI · Iglesia Río de Vida";
  const options = {
    body: data.body || "",
    icon: data.icon || "/icons/icon-192x192.png",
    badge: "/icons/icon-192x192.png",
    data: {
      url: (data.data && data.data.url) || data.url || "/dashboard"
    }
  };
  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const targetUrl =
    (event.notification.data && event.notification.data.url) || "/dashboard";
  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if ("focus" in client) {
            client.focus();
            if ("navigate" in client) {
              return client.navigate(targetUrl);
            }
            return client;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
        return undefined;
      })
  );
});
