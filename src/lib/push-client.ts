"use client";

export type DeviceNotificationStatus =
  | "granted"
  | "denied"
  | "default"
  | "unsupported";

export function isNotificationSupported(): boolean {
  return typeof window !== "undefined" && "Notification" in window;
}

export function isPushSupported(): boolean {
  return (
    typeof window !== "undefined" &&
    "serviceWorker" in navigator &&
    "PushManager" in window
  );
}

export function getNotificationPermission(): DeviceNotificationStatus {
  if (!isNotificationSupported()) return "unsupported";
  return Notification.permission as DeviceNotificationStatus;
}

export function isIosWithoutStandalone(): boolean {
  if (typeof window === "undefined") return false;
  const ua = navigator.userAgent.toLowerCase();
  const isIos = /iphone|ipad|ipod/.test(ua);
  const isStandalone =
    window.matchMedia("(display-mode: standalone)").matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  return isIos && !isStandalone;
}

function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function syncPushSubscription(): Promise<boolean> {
  if (!isPushSupported()) return false;
  if (getNotificationPermission() !== "granted") return false;

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey) return false;

  try {
    // Only attach push if a Service Worker is registered (active in production / PWA)
    const registrations = await navigator.serviceWorker.getRegistrations();
    if (registrations.length === 0) return false;

    const registration = await navigator.serviceWorker.ready;
    if (!registration.pushManager) return false;

    let subscription = await registration.pushManager.getSubscription();
    if (!subscription) {
      subscription = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
      });
    }

    const res = await fetch("/api/push/subscribe", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(subscription.toJSON()),
    });

    return res.ok;
  } catch (err) {
    console.warn("Push subscription skipped:", err);
    return false;
  }
}

export async function hasActivePushSubscription(): Promise<boolean> {
  if (!isPushSupported()) return false;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    if (registrations.length === 0) return false;
    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager?.getSubscription();
    return Boolean(subscription);
  } catch {
    return false;
  }
}

export async function enableDeviceNotifications(): Promise<{
  permission: DeviceNotificationStatus;
  pushSubscribed: boolean;
}> {
  if (!isNotificationSupported()) {
    return { permission: "unsupported", pushSubscribed: false };
  }

  let permission = Notification.permission as DeviceNotificationStatus;
  if (permission === "default") {
    permission = (await Notification.requestPermission()) as DeviceNotificationStatus;
  }

  if (permission !== "granted") {
    return { permission, pushSubscribed: false };
  }

  const pushSubscribed = await syncPushSubscription();
  return { permission: "granted", pushSubscribed };
}

export async function disableDeviceNotifications(): Promise<void> {
  if (!isPushSupported()) return;
  try {
    const registrations = await navigator.serviceWorker.getRegistrations();
    if (registrations.length === 0) return;

    const registration = await navigator.serviceWorker.ready;
    const subscription = await registration.pushManager?.getSubscription();
    if (subscription) {
      const endpoint = subscription.endpoint;
      await subscription.unsubscribe();
      await fetch("/api/push/subscribe", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ endpoint }),
      });
    }
  } catch (err) {
    console.warn("Failed to unsubscribe push:", err);
  }
}

export async function showLocalDeviceNotification(payload: {
  title: string;
  message: string;
  url?: string;
  tag?: string;
}) {
  if (!isNotificationSupported() || Notification.permission !== "granted") {
    return;
  }

  try {
    if ("serviceWorker" in navigator) {
      const registrations = await navigator.serviceWorker.getRegistrations();
      if (registrations.length > 0) {
        const reg = await navigator.serviceWorker.ready;
        await reg.showNotification(payload.title, {
          body: payload.message,
          icon: "/icons/icon-192x192.png",
          badge: "/icons/icon-192x192.png",
          tag: payload.tag,
          data: { url: payload.url || "/" },
        });
        return;
      }
    }

    const notification = new Notification(payload.title, {
      body: payload.message,
      icon: "/icons/icon-192x192.png",
      tag: payload.tag,
    });
    notification.onclick = () => {
      window.focus();
      if (payload.url) {
        window.location.href = payload.url;
      }
      notification.close();
    };
  } catch {
    // Ignore browser-specific Notification constructor errors on mobile WebViews
  }
}
