"use client";

import { useState, useEffect } from "react";
import { BellRing, BellOff, Send, CheckCircle2, AlertTriangle, Smartphone, Loader2 } from "lucide-react";
import { toast } from "react-hot-toast";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import {
  DeviceNotificationStatus,
  disableDeviceNotifications,
  enableDeviceNotifications,
  getNotificationPermission,
  hasActivePushSubscription,
  isIosWithoutStandalone,
  isNotificationSupported,
  showLocalDeviceNotification,
} from "@/lib/push-client";

export function NotificationSettingsCard() {
  const [mounted, setMounted] = useState(false);
  const [permission, setPermission] = useState<DeviceNotificationStatus>("unsupported");
  const [iosNeedsHomeScreen, setIosNeedsHomeScreen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [testing, setTesting] = useState(false);

  useEffect(() => {
    setMounted(true);
    setIosNeedsHomeScreen(isIosWithoutStandalone());
    if (isNotificationSupported()) {
      setPermission(getNotificationPermission());
    }
  }, []);

  const handleEnable = async () => {
    setBusy(true);
    try {
      const result = await enableDeviceNotifications();
      setPermission(result.permission);
      if (result.permission === "granted") {
        toast.success("Notifications enabled on this device!");
        await showLocalDeviceNotification({
          title: "Dormitory MS Alerts Enabled",
          message: "You will now receive instant updates directly on this device.",
          url: "/settings",
          tag: "dms-enabled",
        });
      } else if (result.permission === "denied") {
        toast.error("Blocked by browser. Enable notifications in your site settings.");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = async () => {
    setBusy(true);
    try {
      await disableDeviceNotifications();
      toast.success("Background push alerts disabled for this device.");
    } finally {
      setBusy(false);
    }
  };

  const handleTest = async () => {
    setTesting(true);
    try {
      const pushActive = await hasActivePushSubscription();
      const res = await fetch("/api/push/test", { method: "POST" });
      if (!res.ok) throw new Error("Failed to send test alert");

      // If service worker push is not active (e.g. local dev mode), show local OS notification directly
      if (!pushActive) {
        await showLocalDeviceNotification({
          title: "Dormitory MS Test Alert",
          message: "Notifications are working on your device!",
          url: "/settings",
          tag: `dms-test-${Date.now()}`,
        });
      }
      toast.success("Test notification sent!");
    } catch (error: any) {
      toast.error(error?.message || "Could not send test notification");
    } finally {
      setTesting(false);
    }
  };

  if (!mounted) {
    return null;
  }

  return (
    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-elevated)] p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#EAF1F8] dark:bg-[#2D7DD2]/15 text-[#002B5B] dark:text-[#7BB8F7]">
            <BellRing className="h-4 w-4" />
          </div>
          <div>
            <p className="text-sm font-bold text-[var(--foreground)]">
              Device Notifications
            </p>
            <p className="text-xs text-[var(--muted-foreground)] mt-0.5 leading-relaxed">
              Receive direct alerts on your phone or desktop for garbage turns, fees, water
              splits, and shared bills.
            </p>
          </div>
        </div>
        {permission === "granted" && (
          <Badge variant="green" dot>
            Active
          </Badge>
        )}
        {permission === "denied" && <Badge variant="neutral">Blocked</Badge>}
      </div>

      {iosNeedsHomeScreen ? (
        <div className="flex items-start gap-2 rounded-lg bg-amber-50 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-500/20 p-3 text-xs text-amber-800 dark:text-amber-300">
          <Smartphone className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            On iPhone/iPad, tap <strong>Share → Add to Home Screen</strong> first, then open
            the installed app to enable phone notifications.
          </span>
        </div>
      ) : permission === "unsupported" ? (
        <p className="text-xs text-[var(--muted-foreground)]">
          This browser does not support system notifications.
        </p>
      ) : permission === "denied" ? (
        <div className="flex items-start gap-2 rounded-lg bg-rose-50 dark:bg-rose-500/10 border border-rose-200/80 dark:border-rose-500/20 p-3 text-xs text-rose-700 dark:text-rose-300">
          <AlertTriangle className="h-4 w-4 shrink-0 mt-0.5" />
          <span>
            Notifications are currently blocked in your browser settings. Click the lock/site
            icon in your address bar to allow notifications, then reload this page.
          </span>
        </div>
      ) : permission === "granted" ? (
        <div className="flex flex-wrap items-center gap-2 pt-1">
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={handleTest}
            disabled={testing}
          >
            {testing ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Send className="h-3.5 w-3.5" />
            )}
            Send Test Alert
          </Button>
          <Button
            type="button"
            size="sm"
            variant="ghost"
            onClick={handleDisable}
            disabled={busy}
            className="text-slate-500 hover:text-rose-600"
          >
            <BellOff className="h-3.5 w-3.5" />
            Pause Push
          </Button>
          <span className="ml-auto inline-flex items-center gap-1 text-[11px] font-medium text-[#146B26] dark:text-[#4ADE80]">
            <CheckCircle2 className="h-3.5 w-3.5" />
            Ready
          </span>
        </div>
      ) : (
        <div className="pt-1">
          <Button
            type="button"
            size="sm"
            onClick={handleEnable}
            disabled={busy}
            className="w-full sm:w-auto"
          >
            {busy ? (
              <>
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                Requesting Permission...
              </>
            ) : (
              <>
                <BellRing className="h-3.5 w-3.5" />
                Enable Phone & Desktop Alerts
              </>
            )}
          </Button>
        </div>
      )}
    </div>
  );
}
