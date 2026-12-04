// ==========================================
// sw.js — Service Worker for Notifications
// ==========================================
const SW_VERSION = "v1.0";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

// Push notifications (future use ke liye)
self.addEventListener("push", (event) => {
  let data = { title: "Portal Alert", body: "New update available" };
  try { if (event.data) data = event.data.json(); } catch (_) {}
  event.waitUntil(
    self.registration.showNotification(data.title || "Portal Alert", {
      body: data.body || "",
      icon: data.icon,
      badge: data.badge,
      tag: data.tag || "portal-push",
      renotify: true
    })
  );
});

// Notification click — window focus
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) return client.focus();
      }
      if (self.clients.openWindow) return self.clients.openWindow("/");
    })
  );
});

// Message from main page (SET_WATCH etc.)
self.addEventListener("message", (event) => {
  if (event.data?.type === "PING") {
    event.source?.postMessage({ type: "PONG", version: SW_VERSION });
  }
});
