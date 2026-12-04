// ==========================================
// DEDICATED BROWSER NOTIFICATION CONTROLLER
// ==========================================
const NOTIF_FIREBASE_URL = "https://decision-b42a6-default-rtdb.firebaseio.com/portal.json";
const NOTIF_STORAGE_KEY = "np_last_shown_notif_id_v1";

window.PortalNotifications = {
  swReg: null,
  lastId: localStorage.getItem(NOTIF_STORAGE_KEY) || "",
  watcherTimer: null,

  async init() {
    this.injectPermissionOverlay();
    await this.registerServiceWorker();
    this.checkPermissionState();
    this.startRealtimeListener();
  },

  // 1. Service Worker Register Karna
  async registerServiceWorker() {
    if (!("serviceWorker" in navigator)) return;
    try {
      this.swReg = await navigator.serviceWorker.register("./sw.js");
      await navigator.serviceWorker.ready;
      this.syncWatchTarget();
    } catch (err) {
      console.warn("SW Register Error:", err);
    }
  },

  // 2. User ko Notification Allow Karne ke liye Prompt Banner Dikhana
  injectPermissionOverlay() {
    if (document.getElementById("forceNotifBanner")) return;

    const banner = document.createElement("div");
    banner.id = "forceNotifBanner";
    banner.style.cssText = `
      position: fixed; bottom: 16px; left: 50%; transform: translateX(-50%);
      width: calc(100% - 32px); max-width: 480px; z-index: 9999;
      background: #101827; border: 1px solid #38bdf8; border-radius: 14px;
      padding: 14px 16px; box-shadow: 0 14px 35px rgba(0,0,0,0.65);
      display: none; align-items: center; justify-content: space-between; gap: 12px;
      font-family: system-ui, -apple-system, sans-serif; color: #f1f5f9;
    `;
    banner.innerHTML = `
      <div style="font-size: 13px; line-height: 1.4;">
        <strong style="color:#38bdf8; display:block; margin-bottom:2px;">Notifications Zaroori Hain</strong>
        Admin ke messages aur updates hasil karne ke liye browser notifications allow karein.
      </div>
      <button id="forceNotifAllowBtn" type="button" style="
        background: linear-gradient(135deg, #38bdf8, #818cf8); color: #06101d;
        border: none; border-radius: 9px; padding: 9px 14px; font-weight: 700;
        font-size: 12px; cursor: pointer; white-space: nowrap;
      ">Allow Now</button>
    `;
    document.body.appendChild(banner);

    document.getElementById("forceNotifAllowBtn").addEventListener("click", () => {
      this.requestPermission();
    });
  },

  // 3. Permission Check & Force Prompt
  checkPermissionState() {
    const banner = document.getElementById("forceNotifBanner");
    const topBtn = document.getElementById("notifPermBtn");

    if (!("Notification" in window)) {
      if (topBtn) topBtn.textContent = "Not Supported";
      return;
    }

    if (Notification.permission === "granted") {
      if (banner) banner.style.display = "none";
      if (topBtn) {
        topBtn.textContent = "Notifications Allowed";
        topBtn.classList.add("badge-ok");
      }
      this.syncWatchTarget();
    } else if (Notification.permission === "denied") {
      if (banner) {
        banner.style.display = "flex";
        banner.querySelector("strong").textContent = "Notifications Blocked Hain!";
        banner.querySelector("div").lastChild.textContent = "Browser settings (Lock icon) se Notifications ko Allow karein.";
        document.getElementById("forceNotifAllowBtn").textContent = "Retry";
      }
      if (topBtn) topBtn.textContent = "Blocked in Browser Settings";
    } else {
      // Default state: user ko allow karne par force karein
      if (banner) banner.style.display = "flex";
      if (topBtn) topBtn.textContent = "Allow Browser Notifications";
    }
  },

  async requestPermission() {
    if (!("Notification" in window)) return;
    const result = await Notification.requestPermission();
    this.checkPermissionState();

    if (result === "granted") {
      this.triggerNativeNotification(
        "Notifications Active!",
        "Ab Admin Panel se bheja gaya har message aap ke browser/mobile par show hoga.",
        "welcome_" + Date.now()
      );
    }
  },

  // 4. Native Browser + OS Notification Show Karna
  async triggerNativeNotification(title, body, uniqueId = "") {
    if (!("Notification" in window) || Notification.permission !== "granted") return;
    if (uniqueId && uniqueId === this.lastId) return;

    if (uniqueId) {
      this.lastId = uniqueId;
      localStorage.setItem(NOTIF_STORAGE_KEY, uniqueId);
    }

    const options = {
      body: body,
      tag: uniqueId || "portal-push",
      renotify: true,
      requireInteraction: true, // Jab tak user dekhe na, notification screen par rahe
      vibrate: [200, 100, 200]
    };

    try {
      if (this.swReg && this.swReg.showNotification) {
        await this.swReg.showNotification(title, options);
      } else {
        const n = new Notification(title, options);
        n.onclick = () => {
          window.focus();
          n.close();
        };
      }
    } catch (e) {
      console.error("Notification Display Error:", e);
    }
  },

  // 5. Active User ya Admin ka Number Service Worker ko Bhejna
  getActiveWatchInfo() {
    let session = null;
    try {
      session = JSON.parse(sessionStorage.getItem("np_gh_session_v6") || "null");
    } catch (_) {}

    const guestInput = document.getElementById("guestChatPhone");
    const guestPhone = guestInput ? guestInput.value.trim() : "";

    return {
      isAdmin: session?.role === "admin",
      phone: session?.phone || (guestPhone.length === 11 ? guestPhone : "")
    };
  },

  syncWatchTarget() {
    const info = this.getActiveWatchInfo();
    if (navigator.serviceWorker && navigator.serviceWorker.controller) {
      navigator.serviceWorker.controller.postMessage({
        type: "SET_WATCH",
        isAdmin: info.isAdmin,
        phone: info.phone
      });
    }
  },

  // 6. Har 4 Second Baad Firebase se Naye Messages Check Karna
  startRealtimeListener() {
    if (this.watcherTimer) clearInterval(this.watcherTimer);

    this.watcherTimer = setInterval(async () => {
      this.syncWatchTarget();
      if (Notification.permission !== "granted") return;

      const info = this.getActiveWatchInfo();
      if (!info.isAdmin && !info.phone) return;

      try {
        const res = await fetch(`${NOTIF_FIREBASE_URL}?_t=${Date.now()}`, { cache: "no-store" });
        if (!res.ok) return;
        const data = await res.json();
        const threads = (data && data.threads) || {};

        if (info.isAdmin) {
          // Admin ke liye: kisi bhi user ka naya message aaye to notification show ho
          for (const [phone, thread] of Object.entries(threads)) {
            const msgs = thread.messages || [];
            const last = msgs[msgs.length - 1];
            if (last && last.sender === "user" && last.id !== this.lastId) {
              await this.triggerNativeNotification(
                `New Message from ${thread.userName || phone}`,
                last.text,
                last.id
              );
            }
          }
        } else if (info.phone && threads[info.phone]) {
          // User ke liye: Admin jab reply/notification bheje to foran show ho
          const msgs = threads[info.phone].messages || [];
          const last = msgs[msgs.length - 1];
          if (last && last.sender === "admin" && last.id !== this.lastId) {
            await this.triggerNativeNotification(
              "Admin Notification",
              last.text,
              last.id
            );
          }
        }
      } catch (_) {}
    }, 4000);
  }
};

// Page load hote hi notification system start karein
window.addEventListener("DOMContentLoaded", () => {
  window.PortalNotifications.init();
});
