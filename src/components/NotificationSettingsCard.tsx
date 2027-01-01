"use client";

import React, { useCallback, useEffect, useState } from "react";
import { Bell, BellRing, Smartphone } from "lucide-react";

interface PushPreferences {
  pushEnabled: boolean;
  soundEnabled: boolean;
  vibrateEnabled: boolean;
  lockScreenPreviews: boolean;
}

function urlBase64ToUint8Array(base64String: string) {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export default function NotificationSettingsCard() {
  const [prefs, setPrefs] = useState<PushPreferences>({
    pushEnabled: true,
    soundEnabled: true,
    vibrateEnabled: true,
    lockScreenPreviews: true,
  });
  const [deviceCount, setDeviceCount] = useState(0);
  const [vapidPublicKey, setVapidPublicKey] = useState<string | null>(null);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const loadPrefs = useCallback(async () => {
    try {
      const res = await fetch("/api/push/preferences");
      if (!res.ok) return;
      const data = (await res.json()) as {
        preferences: PushPreferences;
        activeDeviceCount: number;
        vapidPublicKey: string | null;
      };
      setPrefs(data.preferences);
      setDeviceCount(data.activeDeviceCount);
      setVapidPublicKey(data.vapidPublicKey);
    } catch {}
  }, []);

  useEffect(() => {
    loadPrefs();
  }, [loadPrefs]);

  async function togglePref(key: keyof PushPreferences) {
    const nextVal = !prefs[key];
    const updated = { ...prefs, [key]: nextVal };
    setPrefs(updated);
    try {
      await fetch("/api/push/preferences", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ [key]: nextVal }),
      });
    } catch {}
  }

  async function handleEnableThisDevice() {
    setStatusMsg(null);
    if (
      typeof window === "undefined" ||
      !("Notification" in window) ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      setStatusMsg("Push notifications are not supported on this browser.");
      return;
    }

    if (!vapidPublicKey) {
      setStatusMsg("Server VAPID public key is not configured.");
      return;
    }

    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatusMsg("Notification permission denied in browser/Android settings.");
        return;
      }

      const registration = await navigator.serviceWorker.register("/sw.js");
      await navigator.serviceWorker.ready;

      let subscription = await registration.pushManager.getSubscription();
      if (!subscription) {
        subscription = await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: urlBase64ToUint8Array(vapidPublicKey),
        });
      }

      const res = await fetch("/api/push/register", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          subscription: subscription.toJSON(),
          tokenType: "WEB_PUSH",
          platform: /android/i.test(navigator.userAgent) ? "android" : "web",
          deviceLabel: navigator.userAgent.slice(0, 60),
        }),
      });

      if (!res.ok) throw new Error("Failed to register device token.");
      setStatusMsg("This device is now registered for instant push alerts.");
      await loadPrefs();
    } catch (err) {
      setStatusMsg(
        err instanceof Error ? err.message : "Could not enable push alerts."
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleSendTestPush() {
    setStatusMsg(null);
    setBusy(true);
    try {
      const res = await fetch("/api/push/test", { method: "POST" });
      const data = (await res.json()) as {
        sent?: number;
        skipped?: string;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error || "Test failed");
      if (data.sent && data.sent > 0) {
        setStatusMsg(`Sent test notification to ${data.sent} device(s).`);
      } else {
        setStatusMsg(
          data.skipped === "no_registered_devices"
            ? "No registered devices yet — tap 'Enable on This Device' first."
            : `Skipped: ${data.skipped || "0 devices"}`
        );
      }
    } catch (err) {
      setStatusMsg(err instanceof Error ? err.message : "Test push failed");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2.5 rounded-2xl border border-[#2a2c32] bg-[#121316] p-3.5">
      <div className="flex items-center justify-between">
        <span className="flex items-center gap-1.5 text-xs font-medium text-[#a8c7fa]">
          <Bell className="h-3.5 w-3.5" />
          Notification Settings
        </span>
        <span className="inline-flex items-center gap-1 rounded-full bg-[#1e1f23] px-2 py-0.5 text-[10px] text-[#9aa0a6]">
          <Smartphone className="h-3 w-3" />
          {deviceCount} device{deviceCount === 1 ? "" : "s"}
        </span>
      </div>

      <div className="space-y-2 text-xs text-[#e3e3e3]">
        {[
          { key: "pushEnabled" as const, label: "Enable push notifications" },
          { key: "soundEnabled" as const, label: "Notification sound" },
          { key: "vibrateEnabled" as const, label: "Vibration" },
          {
            key: "lockScreenPreviews" as const,
            label: "Show previews on lock screen",
          },
        ].map((item) => (
          <label
            key={item.key}
            className="flex items-center justify-between cursor-pointer"
          >
            <span>{item.label}</span>
            <input
              type="checkbox"
              checked={prefs[item.key]}
              onChange={() => togglePref(item.key)}
              className="h-4 w-4 accent-[#0b57d0] cursor-pointer"
            />
          </label>
        ))}
      </div>

      {statusMsg && (
        <p className="rounded-lg bg-[#1e1f23] px-2.5 py-1.5 text-[11px] text-[#d3e3fd]">
          {statusMsg}
        </p>
      )}

      <div className="flex gap-2 pt-1">
        <button
          type="button"
          disabled={busy}
          onClick={handleEnableThisDevice}
          className="flex-1 rounded-full bg-[#0b57d0] py-2 text-xs font-medium text-[#d3e3fd] hover:bg-[#1b6ef3] disabled:opacity-50 cursor-pointer"
        >
          Enable on This Device
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={handleSendTestPush}
          className="inline-flex items-center justify-center gap-1 rounded-full bg-[#2a2c32] px-3 py-2 text-xs font-medium text-white hover:bg-[#34373e] disabled:opacity-50 cursor-pointer"
        >
          <BellRing className="h-3.5 w-3.5" />
          Test
        </button>
      </div>
    </div>
  );
}
