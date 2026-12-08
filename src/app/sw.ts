import { defaultCache } from "@serwist/next/worker";
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist";
import { Serwist } from "serwist";

interface PushEventLike extends Event {
  data?: {
    json: () => { title?: string; body?: string; url?: string; tag?: string };
    text: () => string;
  } | null;
  waitUntil: (promise: Promise<unknown>) => void;
}

interface NotificationClickEventLike extends Event {
  notification: Notification & { data?: { url?: string } };
  waitUntil: (promise: Promise<unknown>) => void;
}

interface SwWindowClient {
  focus?: () => Promise<SwWindowClient>;
  navigate?: (url: string) => Promise<SwWindowClient | null>;
}

interface SwGlobalScope extends WorkerGlobalScope, EventTarget {
  __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  registration: ServiceWorkerRegistration;
  clients: {
    matchAll: (options?: {
      type?: string;
      includeUncontrolled?: boolean;
    }) => Promise<SwWindowClient[]>;
    openWindow?: (url: string) => Promise<SwWindowClient | null>;
  };
}

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined;
  }
}

declare const self: SwGlobalScope;

const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  navigationPreload: true,
  runtimeCaching: defaultCache,
  fallbacks: {
    entries: [
      {
        url: "/offline.html",
        matcher({ request }) {
          return request.destination === "document";
        },
      },
    ],
  },
});

serwist.addEventListeners();

// Handle incoming Web Push notifications (works even when the app is closed or backgrounded)
self.addEventListener("push", (rawEvent) => {
  const event = rawEvent as PushEventLike;
  if (!event.data) return;

  let payload: { title?: string; body?: string; url?: string; tag?: string } = {};
  try {
    payload = event.data.json();
  } catch {
    payload = { title: "Dormitory MS", body: event.data.text() };
  }

  const title = payload.title || "Dormitory MS";
  const options: NotificationOptions = {
    body: payload.body || "You have a new dormitory update.",
    icon: "/icons/icon-192x192.png",
    badge: "/icons/icon-192x192.png",
    tag: payload.tag || "dms-notification",
    data: {
      url: payload.url || "/",
    },
  };

  event.waitUntil(self.registration.showNotification(title, options));
});

// Focus an open app window or open the relevant page when the user taps the notification
self.addEventListener("notificationclick", (rawEvent) => {
  const event = rawEvent as NotificationClickEventLike;
  event.notification.close();
  const targetUrl = event.notification.data?.url || "/";

  event.waitUntil(
    self.clients
      .matchAll({ type: "window", includeUncontrolled: true })
      .then((clientList) => {
        for (const client of clientList) {
          if (typeof client.focus === "function") {
            if (typeof client.navigate === "function") {
              client.navigate(targetUrl).catch(() => {});
            }
            return client.focus();
          }
        }
        if (typeof self.clients.openWindow === "function") {
          return self.clients.openWindow(targetUrl);
        }
      })
  );
});
