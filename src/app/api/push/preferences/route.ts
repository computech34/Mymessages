import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const [pref, deviceCount] = await Promise.all([
      prisma.notificationPreference.upsert({
        where: { userId: user.id },
        update: {},
        create: { userId: user.id },
      }),
      prisma.devicePushToken.count({
        where: { userId: user.id, isActive: true },
      }),
    ]);

    return NextResponse.json({
      preferences: {
        pushEnabled: pref.pushEnabled,
        soundEnabled: pref.soundEnabled,
        vibrateEnabled: pref.vibrateEnabled,
        lockScreenPreviews: pref.lockScreenPreviews,
      },
      activeDeviceCount: deviceCount,
      vapidPublicKey: process.env.VAPID_PUBLIC_KEY || null,
    });
  } catch (error) {
    console.error("GET /api/push/preferences error:", error);
    return NextResponse.json(
      { error: "Failed to load notification preferences." },
      { status: 500 }
    );
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      pushEnabled?: boolean;
      soundEnabled?: boolean;
      vibrateEnabled?: boolean;
      lockScreenPreviews?: boolean;
    };

    const pref = await prisma.notificationPreference.upsert({
      where: { userId: user.id },
      update: {
        ...(body.pushEnabled !== undefined
          ? { pushEnabled: Boolean(body.pushEnabled) }
          : {}),
        ...(body.soundEnabled !== undefined
          ? { soundEnabled: Boolean(body.soundEnabled) }
          : {}),
        ...(body.vibrateEnabled !== undefined
          ? { vibrateEnabled: Boolean(body.vibrateEnabled) }
          : {}),
        ...(body.lockScreenPreviews !== undefined
          ? { lockScreenPreviews: Boolean(body.lockScreenPreviews) }
          : {}),
      },
      create: {
        userId: user.id,
        pushEnabled: body.pushEnabled ?? true,
        soundEnabled: body.soundEnabled ?? true,
        vibrateEnabled: body.vibrateEnabled ?? true,
        lockScreenPreviews: body.lockScreenPreviews ?? true,
      },
    });

    return NextResponse.json({
      preferences: {
        pushEnabled: pref.pushEnabled,
        soundEnabled: pref.soundEnabled,
        vibrateEnabled: pref.vibrateEnabled,
        lockScreenPreviews: pref.lockScreenPreviews,
      },
    });
  } catch (error) {
    console.error("PATCH /api/push/preferences error:", error);
    return NextResponse.json(
      { error: "Failed to update notification preferences." },
      { status: 500 }
    );
  }
}
