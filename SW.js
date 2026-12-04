const FIREBASE_DB_URL = "https://decision-b42a6-default-rtdb.firebaseio.com/portal.json";
let lastSeenMsgId = "";

self.addEventListener("install", (event) => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: "window", includeUncontrolled: true }).then((clientList) => {
      for (const client of clientList) {
        if ("focus" in client) return client.focus();
      }
      if (clients.openWindow) return clients.openWindow("./index.html");
    })
  );
});

let watchedPhone = "";
let isAdmin = false;

self.addEventListener("message", (event) => {
  if (event.data && event.data.type === "SET_WATCH") {
    watchedPhone = event.data.phone || "";
    isAdmin = !!event.data.isAdmin;
  }
});

async function checkCloudForNotifications() {
  try {
    const res = await fetch(`${FIREBASE_DB_URL}?_t=${Date.now()}`, { cache: "no-store" });
    if (!res.ok) return;
    const data = await res.json();
    const threads = (data && data.threads) || {};

    if (isAdmin) {
      for (const [phone, thread] of Object.entries(threads)) {
        const msgs = thread.messages || [];
        const last = msgs[msgs.length - 1];
        if (last && last.sender === "user" && last.id !== lastSeenMsgId) {
          lastSeenMsgId = last.id;
          await self.registration.showNotification(`New Message: ${thread.userName || phone}`, {
            body: last.text,
            tag: last.id,
            renotify: true
          });
        }
      }
    } else if (watchedPhone && threads[watchedPhone]) {
      const msgs = threads[watchedPhone].messages || [];
      const last = msgs[msgs.length - 1];
      if (last && last.sender === "admin" && last.id !== lastSeenMsgId) {
        lastSeenMsgId = last.id;
        await self.registration.showNotification("Admin Notification", {
          body: last.text,
          tag: last.id,
          renotify: true
        });
      }
    }
  } catch (e) {}
}

setInterval(checkCloudForNotifications, 10000);
