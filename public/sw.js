const CACHE = "today-music-shell-v2";
const ORIGIN = self.location.origin;

function publicAsset(url) {
  return (
    url.origin === ORIGIN &&
    !url.search &&
    (url.pathname === "/icon.svg" || url.pathname.startsWith("/_next/static/"))
  );
}

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) => cache.addAll(["/", "/icon.svg"])),
  );
});
self.addEventListener("activate", (event) => {
  event.waitUntil(
    Promise.all([
      caches
        .keys()
        .then((keys) =>
          Promise.all(
            keys
              .filter(
                (key) => key.startsWith("today-music-shell-") && key !== CACHE,
              )
              .map((key) => caches.delete(key)),
          ),
        ),
      self.clients.claim(),
    ]),
  );
});

// 只预缓存本页已加载的公共构建资源；不接受接口、授权、天气或用户数据。
self.addEventListener("message", (event) => {
  if (event.data?.type !== "CACHE_STATIC" || !Array.isArray(event.data.urls))
    return;
  const urls = event.data.urls.slice(0, 80).flatMap((value) => {
    try {
      const url = new URL(value);
      return publicAsset(url) ? [url.href] : [];
    } catch {
      return [];
    }
  });
  event.waitUntil(
    caches
      .open(CACHE)
      .then((cache) =>
        Promise.all(urls.map((url) => cache.add(url).catch(() => undefined))),
      ),
  );
});

self.addEventListener("fetch", (event) => {
  if (event.request.method !== "GET") return;
  const url = new URL(event.request.url);
  if (url.origin !== ORIGIN || url.pathname.startsWith("/api/")) return;
  if (
    event.request.mode === "navigate" &&
    url.pathname === "/" &&
    !url.search
  ) {
    event.respondWith(
      fetch(event.request)
        .then(async (response) => {
          if (response.ok) {
            const copy = response.clone();
            event.waitUntil(
              caches
                .open(CACHE)
                .then((cache) => cache.put("/", copy))
                .catch(() => undefined),
            );
            return response;
          }
          return (await caches.match("/")) || response;
        })
        .catch(async () => (await caches.match("/")) || Response.error()),
    );
    return;
  }
  if (!publicAsset(url)) return;
  event.respondWith(
    caches.match(event.request).then(async (cached) => {
      if (cached) return cached;
      const response = await fetch(event.request);
      if (response.ok) {
        const copy = response.clone();
        event.waitUntil(
          caches
            .open(CACHE)
            .then((cache) => cache.put(event.request, copy))
            .catch(() => undefined),
        );
      }
      return response;
    }),
  );
});
