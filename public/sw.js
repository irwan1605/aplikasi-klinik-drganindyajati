// Only handle the entry page. API calls and patient information never enter Cache Storage.
self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.mode !== "navigate" || request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin || url.pathname !== "/") return;
  event.respondWith(
    fetch(request).catch(
      () =>
        new Response(
          `<!doctype html>
 <html lang="id"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
 <title>Klinik Gigi Drg. Anindyajati</title>
 <style>body{background:#eff7ff;color:#123055;font:16px/1.6 system-ui;display:grid;place-items:center;min-height:95vh;text-align:center}main{max-width:24rem;padding:2rem}h1{font-size:1.5rem}a{display:inline-block;background:#064892;color:white;padding:.8rem 1.5rem;text-decoration:none;border-radius:12px}</style>
 <main>Klinik Gigi Drg. Anindyajati<h1>Koneksi terputus</h1><p>Periksa koneksi internet untuk membuka portal klinik.</p><a href="/">Coba lagi</a></main></html>`,
          {
            headers: {
              "Content-Type": "text/html; charset=utf-8",
              "Cache-Control": "no-store",
            },
          },
        ),
    ),
  );
});
self.addEventListener("install", (event) =>
  event.waitUntil(self.skipWaiting()),
);
self.addEventListener("activate", (event) =>
  event.waitUntil(self.clients.claim()),
);
self.addEventListener("push", (event) => {
  const data = event.data?.json() || {};
  event.waitUntil(
    self.registration.showNotification(data.title || "Klinik Gigi", {
      body: data.body,
      tag: data.tag,
      icon: "/icons/clinic-192.png",
    }),
  );
});
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const current = windows.find(
        (w) => new URL(w.url).origin === self.location.origin,
      );
      if (current) return current.focus();
      return self.clients.openWindow("/");
    })(),
  );
});
