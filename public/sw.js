/*
 * Keekii service worker — app shell + static asset caching.
 *
 * Strategy summary:
 * - Navigations (HTML): network-first, cached shell fallback, so a new deploy
 *   (including logo/brand changes) is picked up immediately when online.
 * - /_next/static + /icons + /images: stale-while-revalidate (hashed/immutable
 *   assets and brand images).
 * - /api/: never intercepted — authenticated responses must not be shared via
 *   the Cache Storage.
 * - Other same-origin GET: stale-while-revalidate.
 *
 * Bump CACHE_NAME whenever the precache list or caching logic changes; the
 * activate handler removes every older cache.
 */
const CACHE_NAME = "keekii-v4";
const APP_SHELL = "/";
const PRECACHE_ASSETS = [
  APP_SHELL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/apple-touch-icon.png",
  "/icons/splash-narrow.png",
  "/icons/splash-wide.png",
];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      // Use individual puts so one missing optional asset cannot reject the
      // whole install (addAll is atomic).
      .then((cache) =>
        Promise.all(
          PRECACHE_ASSETS.map((url) =>
            fetch(url, { cache: "reload" })
              .then((response) => {
                if (response.ok) return cache.put(url, response);
                return undefined;
              })
              .catch(() => undefined)
          )
        )
      )
  );
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((key) => key !== CACHE_NAME).map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener("message", (event) => {
  if (event.data === "SKIP_WAITING") self.skipWaiting();
});

function staleWhileRevalidate(request) {
  return caches.match(request).then((cached) => {
    const network = fetch(request)
      .then((response) => {
        if (response && response.ok && response.type === "basic") {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
        }
        return response;
      })
      .catch(() => cached || Response.error());
    return cached || network;
  });
}

self.addEventListener("fetch", (event) => {
  const { request } = event;

  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Never intercept API calls (auth-sensitive, always fresh).
  if (url.pathname.startsWith("/api/")) return;

  // HTML navigations: network-first so new deploys/brand assets appear at once.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(async () => {
          const cachedPage = await caches.match(request);
          return cachedPage || (await caches.match(APP_SHELL)) || Response.error();
        })
    );
    return;
  }

  // Hashed build output is immutable; cache-first.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(request).then(
        (cached) =>
          cached ||
          fetch(request).then((response) => {
            const copy = response.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(request, copy));
            return response;
          })
      )
    );
    return;
  }

  // Icons, images, fonts and other same-origin GETs: SWR.
  event.respondWith(staleWhileRevalidate(request));
});

self.addEventListener("push", (event) => {
  const data = event.data?.json() ?? { title: "Keekii", body: "New notification" };
  event.waitUntil(
    self.registration.showNotification(data.title, {
      body: data.body,
      icon: "/icons/icon-192.png",
      badge: "/icons/icon-96.png",
      data: data.url || "/dashboard",
    })
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(self.clients.openWindow(event.notification.data));
});
