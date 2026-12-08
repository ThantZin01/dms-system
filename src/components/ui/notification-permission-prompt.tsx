"use client";

import { useState, useEffect } from "react";
import { BellRing, X, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import {
  DeviceNotificationStatus,
  enableDeviceNotifications,
  getNotificationPermission,
  isIosWithoutStandalone,
  isNotificationSupported,
  showLocalDeviceNotification,
  syncPushSubscription,
} from "@/lib/push-client";

const DISMISS_KEY = "dms-notif-prompt-dismissed-until";
const SNOOZE_MS = 7 * 24 * 60 * 60 * 1000; // 7 days

export function NotificationPermissionPrompt() {
  const [visible, setVisible] = useState(false);
  const [loading, setLoading] = useState(false);
  const [permission, setPermission] = useState<DeviceNotificationStatus>("unsupported");

  useEffect(() => {
    if (!isNotificationSupported()) return;

    const current = getNotificationPermission();
    setPermission(current);

    if (current === "granted") {
      // Keep this device's Web Push subscription synced for the signed-in user
      void syncPushSubscription();
      return;
    }

    if (current !== "default" || isIosWithoutStandalone()) {
      return;
    }

    const dismissedUntil = Number(localStorage.getItem(DISMISS_KEY) || "0");
    if (Date.now() < dismissedUntil) {
      return;
    }

    setVisible(true);
  }, []);

  if (!visible || permission !== "default") {
    return null;
  }

  const handleEnable = async () => {
    setLoading(true);
    try {
      const result = await enableDeviceNotifications();
      setPermission(result.permission);

      if (result.permission === "granted") {
        setVisible(false);
        toast.success("Phone & desktop notifications enabled!");
        await showLocalDeviceNotification({
          title: "Dormitory MS Notifications On",
          message:
            "You'll receive direct alerts for your garbage turns, fees, water splits, and shared expenses.",
          url: "/",
          tag: "dms-welcome",
        });
      } else if (result.permission === "denied") {
        setVisible(false);
        toast.error(
          "Notifications were blocked. You can enable them anytime in browser settings."
        );
      }
    } finally {
      setLoading(false);
    }
  };

  const handleDismiss = () => {
    localStorage.setItem(DISMISS_KEY, String(Date.now() + SNOOZE_MS));
    setVisible(false);
  };

  return (
    <div className="mb-4 md:mb-5 rounded-2xl border border-[#002B5B]/15 dark:border-[#2D7DD2]/25 bg-gradient-to-r from-[#EAF1F8] via-[#F4F8FC] to-[#EAF6ED] dark:from-[#0C1A2E] dark:via-[#0B1726] dark:to-[#0B1E14] px-4 py-3.5 shadow-xs">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#002B5B] dark:bg-[#1E6BB8] text-white shadow-xs">
            <BellRing className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-sm font-bold text-[var(--foreground)] leading-snug">
              Enable Phone & Desktop Notifications
            </p>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5 leading-relaxed">
              Get notified directly when it&apos;s your garbage turn, a dormitory fee is recorded,
              or a shared bill/water split includes you.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
          <Button
            type="button"
            size="sm"
            onClick={handleEnable}
            disabled={loading}
            className="h-9"
          >
            {loading ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Enabling...
              </>
            ) : (
              <>
                <BellRing className="h-3.5 w-3.5" />
                Allow Notifications
              </>
            )}
          </Button>
          <button
            type="button"
            onClick={handleDismiss}
            aria-label="Remind me later"
            className="inline-flex h-9 w-9 items-center justify-center rounded-xl text-slate-400 hover:text-[var(--foreground)] hover:bg-black/5 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
