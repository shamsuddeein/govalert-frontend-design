/**
 * RecruitmentAlert: Progressive Web App Service Worker
 * Designed for low/mid-range Android devices, slow 3G networks, and high data efficiency.
 *
 * Strategies:
 * 1. Static Assets & Immutable Media (/api/v1/media/*): Cache-First with versioned cache names.
 * 2. HTML Pages: Network-First with 8.5-second network timeout & Cache fallback.
 * 3. Offline Fallback: Serves /offline.html when network is unavailable and page is uncached.
 * 4. Web Push API: Receives and displays instant recruitment alerts.
 */

const VERSION = "v2.7.3";
const STATIC_CACHE = `recruitmentalert-static-${VERSION}`;
const MEDIA_CACHE = `recruitmentalert-media-${VERSION}`;
const PAGE_CACHE = `recruitmentalert-pages-${VERSION}`;
const OFFLINE_CACHE = `recruitmentalert-offline-${VERSION}`;
const MAX_PAGE_CACHE_SIZE = 50;
const MAX_MEDIA_CACHE_SIZE = 120;
const NAVIGATION_TIMEOUT_MS = 8500;
const PRIVATE_PREFIXES = ["/admin", "/login", "/dashboard", "/sign-in", "/register", "/forgot-password", "/unsubscribe"];

function isPrivateRoute(pathname) {
  return PRIVATE_PREFIXES.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`));
}

function isPreviewUrl(url) {
  for (const [rawKey, rawValue] of url.searchParams.entries()) {
    const key = rawKey.toLowerCase();
    if (key === "preview_token") return true;
    if (key === "preview") {
      const value = rawValue.trim().replace(/^["']+|["']+$/g, "").toLowerCase();
      if (value === "1" || value === "true") return true;
    }
  }
  return false;
}

const STATIC_ASSETS = [
  "/manifest.json",
  "/favicon.ico",
  "/favicon-16.png",
  "/favicon-32.png",
  "/brand-mark-64.png",
  "/push-badge.png",
  "/apple-touch-icon.png",
  "/icon-192.png",
  "/theme-init.js",
  "/offline.html",
  "/offline.js",
];

// Helper: Trim cache to max items (LRU/FIFO policy)
async function trimCache(cacheName, maxItems) {
  const cache = await caches.open(cacheName);
  const keys = await cache.keys();
  if (keys.length > maxItems) {
    await cache.delete(keys[0]);
    await trimCache(cacheName, maxItems);
  }
}

// Installation: Pre-cache static shell & offline fallback
self.addEventListener("install", (event) => {
  event.waitUntil(
    (async () => {
      const offlineCache = await caches.open(OFFLINE_CACHE);
      await Promise.all([
        offlineCache.add(new Request("/offline.html", { cache: "reload" })),
        offlineCache.add(new Request("/offline.js", { cache: "reload" })),
        offlineCache.add(new Request("/theme-init.js", { cache: "reload" })),
      ]);

      const staticCache = await caches.open(STATIC_CACHE);
      await staticCache.addAll(STATIC_ASSETS);

      await self.skipWaiting();
    })()
  );
});

// Activation: Clean up stale caches from previous deployments
self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const cacheNames = await caches.keys();
      await Promise.all(
        cacheNames.map((cacheName) => {
          if (
            cacheName !== STATIC_CACHE &&
            cacheName !== MEDIA_CACHE &&
            cacheName !== PAGE_CACHE &&
            cacheName !== OFFLINE_CACHE
          ) {
            return caches.delete(cacheName);
          }
        })
      );
      await self.clients.claim();
    })()
  );
});

// Fetch Routing & Interception
self.addEventListener("fetch", (event) => {
  const request = event.request;
  const url = new URL(request.url);

  // Skip non-GET or cross-origin requests
  if (request.method !== "GET" || url.origin !== self.location.origin) {
    return;
  }

  // 0. Public immutable media assets (/api/v1/media/*) -> Cache-First (saves mobile data)
  if (url.pathname.startsWith("/api/v1/media/")) {
    event.respondWith(
      (async () => {
        const mediaCache = await caches.open(MEDIA_CACHE);
        const cached = await mediaCache.match(request);
        if (cached) return cached;

        try {
          const response = await fetch(request);
          if (response && response.status === 200) {
            mediaCache.put(request, response.clone()).then(() => {
              trimCache(MEDIA_CACHE, MAX_MEDIA_CACHE_SIZE);
            });
          }
          return response;
        } catch {
          return Response.error();
        }
      })()
    );
    return;
  }

  // Skip all other API calls
  if (url.pathname.startsWith("/api/")) {
    return;
  }

  // 1. Static Assets (CSS, JS, Fonts, Images) -> Cache-First
  const isStaticAsset =
    request.mode !== "navigate" &&
    (STATIC_ASSETS.includes(url.pathname) ||
      /\.(js|css|png|jpg|jpeg|svg|webp|ico|woff2?)$/i.test(url.pathname));

  if (isStaticAsset) {
    event.respondWith(
      (async () => {
        const cached = await caches.match(request);
        if (cached) return cached;

        try {
          const response = await fetch(request);
          if (response && response.status === 200) {
            const cache = await caches.open(STATIC_CACHE);
            cache.put(request, response.clone());
          }
          return response;
        } catch {
          return Response.error();
        }
      })()
    );
    return;
  }

  // 2. Navigation / HTML Pages -> Network-First with 3-Second Timeout & Cache Fallback
  const isNavigation =
    request.mode === "navigate" ||
    (request.headers.get("accept") &&
      request.headers.get("accept").includes("text/html"));

  if (isNavigation) {
    // Never cache authenticated, admin, or draft-preview pages on shared devices
    if (isPrivateRoute(url.pathname) || isPreviewUrl(url)) {
      return;
    }

    event.respondWith(
      (async () => {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), NAVIGATION_TIMEOUT_MS);
        try {
          const response = await fetch(request, { signal: controller.signal });
          clearTimeout(timeoutId);
          if (response && response.status === 200) {
            const responseClone = response.clone();
            caches.open(PAGE_CACHE).then((cache) => {
              cache.put(request, responseClone);
              trimCache(PAGE_CACHE, MAX_PAGE_CACHE_SIZE);
            });
          }
          return response;
        } catch {
          clearTimeout(timeoutId);
          // Network failed or timed out: serve cached copy or retry once when online
          const cachedPage = await caches.match(request);
          if (cachedPage) return cachedPage;

          if (typeof self.navigator === "undefined" || self.navigator.onLine !== false) {
            try {
              const directResponse = await fetch(request, { cache: "no-store" });
              if (directResponse && directResponse.status === 200) {
                const clone = directResponse.clone();
                caches.open(PAGE_CACHE).then((cache) => {
                  cache.put(request, clone);
                  trimCache(PAGE_CACHE, MAX_PAGE_CACHE_SIZE);
                });
              }
              return directResponse;
            } catch {
              // Genuine offline/network failure — fall through to /offline.html
            }
          }

          const offlineFallback = await caches.match("/offline.html");
          if (offlineFallback) {
            return new Response(offlineFallback.body, {
              status: 200,
              headers: {
                "Content-Type": offlineFallback.headers.get("Content-Type") || "text/html; charset=utf-8",
                "Cache-Control": "no-store",
              },
            });
          }

          return new Response("Offline mode unavailable", {
            status: 503,
            headers: { "Content-Type": "text/plain" },
          });
        }
      })()
    );
    return;
  }
});

// Push Notifications Listener
self.addEventListener("push", (event) => {
  let data = {
    title: "New RecruitmentAlert Notice",
    body: "A newly published government recruitment notice is available.",
    url: "/jobs",
    icon: "/icon-192.png",
  };

  if (event.data) {
    try {
      data = Object.assign(data, event.data.json());
    } catch {
      data.body = event.data.text();
    }
  }

  const options = {
    body: data.body,
    icon: data.icon || "/icon-192.png",
    badge: "/push-badge.png",
    data: { url: data.url || "/jobs" },
    tag: data.tag || `job-alert-${Date.now()}`,
    renotify: true,
    vibrate: [100, 50, 100],
    actions: [
      { action: "explore", title: "View Listing" },
      { action: "close", title: "Dismiss" },
    ],
  };

  event.waitUntil(self.registration.showNotification(data.title, options));
});

// Notification Click Action
self.addEventListener("notificationclick", (event) => {
  event.notification.close();

  if (event.action === "close") return;

  const rawUrl = event.notification.data?.url || "/jobs";
  let targetUrl = "/jobs";
  try {
    const resolved = new URL(rawUrl, self.location.origin);
    if (resolved.origin === self.location.origin) {
      targetUrl = resolved.pathname + resolved.search + resolved.hash;
    }
  } catch {
    targetUrl = "/jobs";
  }

  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        try {
          const clientPath = new URL(client.url).pathname;
          if (clientPath === targetUrl && "focus" in client) {
            return client.focus();
          }
        } catch {
          // ignore malformed client URL
        }
      }
      if (clients.openWindow) {
        return clients.openWindow(targetUrl);
      }
    })
  );
});
