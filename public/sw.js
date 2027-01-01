self.addEventListener("install", () => {
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener("push", (event) => {
  if (!event.data) return;

  let data = {};
  try {
    data = event.data.json();
  } catch {
    data = { title: "MPESA", body: event.data.text() };
  }

  const title = data.title || "MPESA";
  const body = data.body || "New message.";
  const targetUrl = data.url || "/";
  const soundEnabled = data.soundEnabled !== false;
  const vibrateEnabled = data.vibrateEnabled !== false;

  const options = {
    body,
    icon: "/icon.svg",
    badge: "/icon.svg",
    tag: data.messageId || `mpesa-${Date.now()}`,
    renotify: true,
    silent: !soundEnabled,
    vibrate: vibrateEnabled ? [180, 90, 180] : [],
    timestamp: data.timestamp ? Date.parse(data.timestamp) : Date.now(),
    data: {
      url: targetUrl,
      contactId: data.contactId || "",
      messageId: data.messageId || "",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const data = event.notification.data || {};
  const targetUrl = data.url || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clients) => {
        for (const client of clients) {
          if ("focus" in client) {
            client.focus();
            client.postMessage({
              type: "OPEN_CONVERSATION",
              contactId: data.contactId || "",
            });
            return;
          }
        }
        if (self.clients.openWindow) {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
