import * as webpush from "web-push";
import prisma from "@/lib/db";

let vapidConfigured = false;

function ensureVapidConfigured(): boolean {
  if (vapidConfigured) return true;

  const publicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  const privateKey = process.env.VAPID_PRIVATE_KEY;
  const subject = process.env.VAPID_SUBJECT || "mailto:admin@dms.local";

  if (!publicKey || !privateKey) {
    return false;
  }

  webpush.setVapidDetails(subject, publicKey, privateKey);
  vapidConfigured = true;
  return true;
}

export interface NotificationPayload {
  userId: string;
  title: string;
  message: string;
  url?: string;
}

export async function sendPushToUser(
  userId: string,
  payload: { title: string; message: string; url?: string; tag?: string }
) {
  if (!ensureVapidConfigured()) {
    return { sent: 0, skipped: true };
  }

  const subscriptions = await prisma.pushSubscription.findMany({
    where: { userId },
  });

  if (subscriptions.length === 0) {
    return { sent: 0, skipped: false };
  }

  const body = JSON.stringify({
    title: payload.title,
    body: payload.message,
    url: payload.url || "/",
    tag: payload.tag || `dms-${Date.now()}`,
  });

  let sent = 0;

  await Promise.all(
    subscriptions.map(async (sub) => {
      try {
        await webpush.sendNotification(
          {
            endpoint: sub.endpoint,
            keys: {
              p256dh: sub.p256dh,
              auth: sub.auth,
            },
          },
          body
        );
        sent += 1;
      } catch (err: any) {
        const statusCode = err?.statusCode;
        // 404 / 410 means the browser subscription expired or was revoked — clean it up
        if (statusCode === 404 || statusCode === 410) {
          await prisma.pushSubscription
            .delete({ where: { id: sub.id } })
            .catch(() => {});
        } else {
          console.error("Web Push delivery failed:", statusCode || err?.message);
        }
      }
    })
  );

  return { sent, skipped: false };
}

export async function notifyUser({
  userId,
  title,
  message,
  url = "/",
}: NotificationPayload) {
  try {
    const notification = await prisma.notification.create({
      data: {
        userId,
        title,
        message,
        url,
      },
    });

    // Fire OS/phone Web Push notification asynchronously (never fail main action)
    await sendPushToUser(userId, {
      title,
      message,
      url,
      tag: `dms-notif-${notification.id}`,
    }).catch((err) => {
      console.error("Push error:", err);
    });

    return { success: true, data: notification };
  } catch (error) {
    console.error("Failed to create/send notification:", error);
    return { success: false };
  }
}

export async function notifyUsers(items: NotificationPayload[]) {
  if (items.length === 0) return;

  // Deduplicate by userId + title + message
  const seen = new Set<string>();
  const unique = items.filter((item) => {
    const key = `${item.userId}::${item.title}::${item.message}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  await Promise.all(unique.map((item) => notifyUser(item)));
}
