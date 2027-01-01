import crypto from "node:crypto";
import * as webpush from "web-push";
import { prisma } from "@/lib/prisma";

export interface DispatchPushInput {
  userId: string;
  contactId: string;
  messageId: string;
  title?: string;
  subtitle?: string;
  body: string;
  referenceCode?: string;
  timestampIso?: string;
}

function configureWebPush(): boolean {
  const pub = process.env.VAPID_PUBLIC_KEY;
  const priv = process.env.VAPID_PRIVATE_KEY;
  const subj = process.env.VAPID_SUBJECT || "mailto:support@pulsesms.app";
  if (!pub || !priv) return false;
  webpush.setVapidDetails(subj, pub, priv);
  return true;
}

async function getFcmAccessToken(): Promise<{
  projectId: string;
  accessToken: string;
} | null> {
  const projectId = process.env.FCM_PROJECT_ID;
  const clientEmail = process.env.FCM_CLIENT_EMAIL;
  const privateKey = process.env.FCM_PRIVATE_KEY?.replace(/\\n/g, "\n");
  if (!projectId || !clientEmail || !privateKey) return null;

  const now = Math.floor(Date.now() / 1000);
  const header = Buffer.from(
    JSON.stringify({ alg: "RS256", typ: "JWT" })
  ).toString("base64url");
  const claim = Buffer.from(
    JSON.stringify({
      iss: clientEmail,
      scope: "https://www.googleapis.com/auth/firebase.messaging",
      aud: "https://oauth2.googleapis.com/token",
      exp: now + 3600,
      iat: now,
    })
  ).toString("base64url");

  const signer = crypto.createSign("RSA-SHA256");
  signer.update(`${header}.${claim}`);
  const signature = signer.sign(privateKey, "base64url");
  const jwt = `${header}.${claim}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion: jwt,
    }).toString(),
  });

  if (!tokenRes.ok) return null;
  const tokenJson = (await tokenRes.json()) as { access_token?: string };
  if (!tokenJson.access_token) return null;
  return { projectId, accessToken: tokenJson.access_token };
}

/**
 * Dispatches real-time push notifications to all active devices belonging to `userId`.
 * Supports both Web Push (VAPID for Android Chrome/PWA) and native FCM HTTP v1 tokens.
 * Enforces user NotificationPreference, deduplication per messageId, and invalid token cleanup.
 */
export async function sendPushForNewMessage(input: DispatchPushInput) {
  const pref = await prisma.notificationPreference.findUnique({
    where: { userId: input.userId },
  });

  if (pref && !pref.pushEnabled) {
    return { sent: 0, skipped: "push_disabled" };
  }

  const soundEnabled = pref?.soundEnabled ?? true;
  const vibrateEnabled = pref?.vibrateEnabled ?? true;
  const lockScreenPreviews = pref?.lockScreenPreviews ?? true;

  const devices = await prisma.devicePushToken.findMany({
    where: { userId: input.userId, isActive: true },
  });

  if (devices.length === 0) {
    return { sent: 0, skipped: "no_registered_devices" };
  }

  const title = input.title || "MPESA";
  const subtitle = input.subtitle || "New message.";
  const displayBody = lockScreenPreviews
    ? input.body
    : "New message. Unlock to view details.";

  const webPushReady = configureWebPush();
  let fcmAuth: { projectId: string; accessToken: string } | null = null;
  if (devices.some((d) => d.tokenType === "FCM")) {
    fcmAuth = await getFcmAccessToken();
  }

  let sentCount = 0;

  for (const device of devices) {
    // Deduplicate per (messageId, deviceTokenId)
    const alreadyDelivered = await prisma.pushDeliveryLog.findUnique({
      where: {
        messageId_deviceTokenId: {
          messageId: input.messageId,
          deviceTokenId: device.id,
        },
      },
    });
    if (alreadyDelivered) continue;

    if (device.tokenType === "WEB_PUSH") {
      if (!webPushReady) continue;
      try {
        const subscription = JSON.parse(device.token) as webpush.PushSubscription;
        const payload = JSON.stringify({
          title,
          subtitle,
          body: displayBody,
          fullBody: input.body,
          contactId: input.contactId,
          messageId: input.messageId,
          referenceCode: input.referenceCode || "",
          timestamp: input.timestampIso || new Date().toISOString(),
          soundEnabled,
          vibrateEnabled,
          lockScreenPreviews,
          url: `/?contactId=${encodeURIComponent(input.contactId)}`,
        });

        await webpush.sendNotification(subscription, payload, {
          TTL: 86400,
          urgency: "high",
        });

        await prisma.pushDeliveryLog.create({
          data: {
            messageId: input.messageId,
            deviceTokenId: device.id,
            status: "SENT",
          },
        });
        sentCount++;
      } catch (err: unknown) {
        const statusCode =
          typeof err === "object" && err !== null && "statusCode" in err
            ? Number((err as { statusCode: number }).statusCode)
            : 0;
        const isExpired = statusCode === 404 || statusCode === 410;

        if (isExpired) {
          await prisma.devicePushToken.update({
            where: { id: device.id },
            data: { isActive: false },
          });
        }

        await prisma.pushDeliveryLog.create({
          data: {
            messageId: input.messageId,
            deviceTokenId: device.id,
            status: isExpired ? "INVALID_TOKEN" : "FAILED",
            errorMessage:
              err instanceof Error ? err.message : "Web push delivery failed",
          },
        });
      }
      continue;
    }

    if (device.tokenType === "FCM") {
      if (!fcmAuth) continue;
      try {
        const fcmRes = await fetch(
          `https://fcm.googleapis.com/v1/projects/${fcmAuth.projectId}/messages:send`,
          {
            method: "POST",
            headers: {
              Authorization: `Bearer ${fcmAuth.accessToken}`,
              "Content-Type": "application/json",
            },
            body: JSON.stringify({
              message: {
                token: device.token,
                notification: {
                  title,
                  body: displayBody,
                },
                android: {
                  priority: "HIGH",
                  notification: {
                    channel_id: "mpesa_messages",
                    title,
                    body: displayBody,
                    sound: soundEnabled ? "default" : undefined,
                    default_vibrate_timings: vibrateEnabled,
                    visibility: lockScreenPreviews ? "PUBLIC" : "PRIVATE",
                    click_action: "OPEN_CONVERSATION",
                  },
                },
                data: {
                  contactId: input.contactId,
                  messageId: input.messageId,
                  referenceCode: input.referenceCode || "",
                  subtitle,
                },
              },
            }),
          }
        );

        if (!fcmRes.ok) {
          const errText = await fcmRes.text();
          const isUnregistered =
            errText.includes("UNREGISTERED") || errText.includes("NOT_FOUND");
          if (isUnregistered) {
            await prisma.devicePushToken.update({
              where: { id: device.id },
              data: { isActive: false },
            });
          }
          await prisma.pushDeliveryLog.create({
            data: {
              messageId: input.messageId,
              deviceTokenId: device.id,
              status: isUnregistered ? "INVALID_TOKEN" : "FAILED",
              errorMessage: errText.slice(0, 240),
            },
          });
        } else {
          await prisma.pushDeliveryLog.create({
            data: {
              messageId: input.messageId,
              deviceTokenId: device.id,
              status: "SENT",
            },
          });
          sentCount++;
        }
      } catch (err) {
        await prisma.pushDeliveryLog.create({
          data: {
            messageId: input.messageId,
            deviceTokenId: device.id,
            status: "FAILED",
            errorMessage:
              err instanceof Error ? err.message : "FCM delivery failed",
          },
        });
      }
    }
  }

  return { sent: sentCount };
}
