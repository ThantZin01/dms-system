"use client";

import { useState, useEffect, useRef } from "react";
import { Bell, BellRing, Check, CheckCheck } from "lucide-react";
import { getUserNotifications, markAsRead, markAllAsRead } from "@/actions/notifications";
import { formatDistanceToNow } from "date-fns";
import { useRouter } from "@/i18n/routing";
import { cn } from "@/lib/utils";
import { toast } from "react-hot-toast";
import {
  DeviceNotificationStatus,
  enableDeviceNotifications,
  getNotificationPermission,
  hasActivePushSubscription,
  isNotificationSupported,
  showLocalDeviceNotification,
} from "@/lib/push-client";

interface NotificationItem {
  id: string;
  title: string;
  message: string;
  url?: string | null;
  isRead: boolean;
  createdAt: Date | string;
}

type BadgingNavigator = Navigator & {
  setAppBadge?: (count?: number) => Promise<void>;
  clearAppBadge?: () => Promise<void>;
};

export function NotificationBell() {
  const router = useRouter();
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [isOpen, setIsOpen] = useState(false);
  const [permission, setPermission] = useState<DeviceNotificationStatus>("unsupported");
  const seenIdsRef = useRef<Set<string> | null>(null);

  useEffect(() => {
    if (isNotificationSupported()) {
      setPermission(getNotificationPermission());
    }
  }, [isOpen]);

  useEffect(() => {
    let active = true;

    const loadNotifications = async () => {
      if (typeof navigator !== "undefined" && !navigator.onLine) return;
      if (typeof document !== "undefined" && document.visibilityState === "hidden") return;
      try {
        const res = await getUserNotifications();
        if (active && res.data) {
          const incoming = res.data as NotificationItem[];

          // Trigger direct OS/browser notification for newly arrived unread items
          // when Service Worker Web Push is not already handling them (e.g. dev mode)
          if (seenIdsRef.current !== null) {
            const newUnread = incoming.filter(
              (n) => !n.isRead && !seenIdsRef.current!.has(n.id)
            );
            if (
              newUnread.length > 0 &&
              isNotificationSupported() &&
              Notification.permission === "granted"
            ) {
              const pushActive = await hasActivePushSubscription();
              if (!pushActive) {
                for (const item of newUnread.slice(0, 3)) {
                  void showLocalDeviceNotification({
                    title: item.title,
                    message: item.message,
                    url: item.url || "/",
                    tag: `dms-notif-${item.id}`,
                  });
                }
              }
            }
          }

          seenIdsRef.current = new Set(incoming.map((n) => n.id));
          setNotifications(incoming);
        }
      } catch {
        // Silently skip transient network errors while polling
      }
    };

    void loadNotifications();
    const interval = setInterval(() => {
      void loadNotifications();
    }, 15000);
    const handleVisibilityOrOnline = () => {
      if (document.visibilityState === "visible" && navigator.onLine) {
        void loadNotifications();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityOrOnline);
    window.addEventListener("online", handleVisibilityOrOnline);
    return () => {
      active = false;
      clearInterval(interval);
      document.removeEventListener("visibilitychange", handleVisibilityOrOnline);
      window.removeEventListener("online", handleVisibilityOrOnline);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.isRead).length;

  // Sync unread count with OS PWA App Badge API when supported
  useEffect(() => {
    const nav = navigator as BadgingNavigator;
    if (unreadCount > 0 && typeof nav.setAppBadge === "function") {
      nav.setAppBadge(unreadCount).catch(() => {});
    } else if (unreadCount === 0 && typeof nav.clearAppBadge === "function") {
      nav.clearAppBadge().catch(() => {});
    }
  }, [unreadCount]);

  const handleMarkAsRead = async (id: string) => {
    setNotifications((prev) =>
      prev.map((n) => (n.id === id ? { ...n, isRead: true } : n))
    );
    await markAsRead(id);
  };

  const handleMarkAllAsRead = async () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
    await markAllAsRead();
  };

  const handleNotificationClick = async (notification: NotificationItem) => {
    if (!notification.isRead) {
      await handleMarkAsRead(notification.id);
    }
    if (notification.url) {
      setIsOpen(false);
      router.push(notification.url);
    }
  };

  const handleEnableAlerts = async () => {
    const result = await enableDeviceNotifications();
    setPermission(result.permission);
    if (result.permission === "granted") {
      toast.success("Phone & desktop notifications enabled!");
      await showLocalDeviceNotification({
        title: "Dormitory MS Alerts Active",
        message: "You will receive direct alerts for your related dormitory updates.",
        url: "/",
        tag: "dms-bell-enabled",
      });
    } else if (result.permission === "denied") {
      toast.error("Notifications are blocked in your browser settings.");
    }
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        aria-label="Notifications"
        className="relative inline-flex h-9 w-9 items-center justify-center rounded-xl border border-white/15 md:border-[var(--border)] bg-white/10 md:bg-[var(--surface)] text-white md:text-[var(--muted-foreground)] hover:bg-white/20 md:hover:text-[var(--foreground)] md:hover:bg-[var(--muted)] transition-colors cursor-pointer"
      >
        <Bell className="h-4 w-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-0.5 -right-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#146B26] px-1 text-[10px] font-bold text-white ring-2 ring-[var(--surface)] tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <>
          <div className="fixed inset-0 z-40" onClick={() => setIsOpen(false)} />
          <div className="fixed left-3 right-3 top-[calc(4rem+env(safe-area-inset-top))] md:absolute md:left-auto md:right-0 md:top-full md:mt-2 md:w-96 surface-elevated rounded-2xl z-50 overflow-hidden">
            <div className="flex items-center justify-between px-4 py-3 border-b border-[var(--border)]">
              <div className="flex items-center gap-2">
                <h3 className="text-sm font-bold text-[var(--foreground)]">Notifications</h3>
                {unreadCount > 0 && (
                  <span className="rounded-full bg-[#EAF1F8] dark:bg-[#2D7DD2]/20 px-2 py-0.5 text-[10px] font-bold text-[#002B5B] dark:text-[#7BB8F7] tabular-nums">
                    {unreadCount} new
                  </span>
                )}
              </div>
              {unreadCount > 0 && (
                <button
                  type="button"
                  onClick={handleMarkAllAsRead}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-[#002B5B] dark:text-[#7BB8F7] hover:underline cursor-pointer"
                >
                  <CheckCheck className="h-3.5 w-3.5" />
                  Mark all read
                </button>
              )}
            </div>

            {permission === "default" && (
              <div className="flex items-center justify-between gap-2 px-4 py-2.5 bg-[#EAF1F8]/70 dark:bg-[#2D7DD2]/10 border-b border-[var(--border)]">
                <span className="text-[11px] font-medium text-[var(--foreground)]">
                  Get alerts directly on this device
                </span>
                <button
                  type="button"
                  onClick={handleEnableAlerts}
                  className="inline-flex items-center gap-1 rounded-lg bg-[#002B5B] dark:bg-[#1E6BB8] px-2.5 py-1 text-[11px] font-semibold text-white hover:opacity-90 transition-opacity cursor-pointer shrink-0"
                >
                  <BellRing className="h-3 w-3" />
                  Enable
                </button>
              </div>
            )}

            <div className="max-h-[380px] overflow-y-auto">
              {notifications.length === 0 ? (
                <div className="px-4 py-10 text-center">
                  <Bell className="h-6 w-6 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
                  <p className="text-xs font-medium text-[var(--muted-foreground)]">
                    All caught up. No notifications yet.
                  </p>
                </div>
              ) : (
                <div className="divide-y divide-[var(--border)]">
                  {notifications.map((notification) => (
                    <div
                      key={notification.id}
                      onClick={() => handleNotificationClick(notification)}
                      className={cn(
                        "px-4 py-3 flex items-start gap-3 transition-colors",
                        notification.url && "cursor-pointer",
                        !notification.isRead
                          ? "bg-[#EAF1F8]/55 dark:bg-[#2D7DD2]/10 hover:bg-[#EAF1F8]/80 dark:hover:bg-[#2D7DD2]/15"
                          : "hover:bg-[var(--muted)]/50"
                      )}
                    >
                      <span
                        className={cn(
                          "mt-1.5 h-2 w-2 rounded-full shrink-0",
                          !notification.isRead ? "bg-[#146B26] dark:bg-[#4ADE80]" : "bg-transparent"
                        )}
                      />
                      <div className="flex-1 min-w-0">
                        <p className="text-[13px] font-semibold text-[var(--foreground)] leading-snug">
                          {notification.title}
                        </p>
                        <p className="text-xs text-[var(--muted-foreground)] mt-0.5 leading-relaxed break-words">
                          {notification.message}
                        </p>
                        <p className="text-[10px] font-medium text-slate-400 mt-1.5">
                          {formatDistanceToNow(new Date(notification.createdAt), {
                            addSuffix: true,
                          })}
                        </p>
                      </div>
                      {!notification.isRead && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleMarkAsRead(notification.id);
                          }}
                          className="shrink-0 rounded-lg p-1.5 text-slate-400 hover:bg-[var(--surface)] hover:text-[#146B26] dark:hover:text-[#4ADE80] transition-colors cursor-pointer"
                          title="Mark as read"
                        >
                          <Check className="h-4 w-4" />
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
