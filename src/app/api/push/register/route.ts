import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json()) as {
      token?: string;
      subscription?: unknown;
      tokenType?: "WEB_PUSH" | "FCM";
      platform?: "android" | "web";
      deviceLabel?: string;
    };

    const tokenType = body.tokenType || (body.subscription ? "WEB_PUSH" : "FCM");
    const token =
      body.token?.trim() ||
      (body.subscription ? JSON.stringify(body.subscription) : "");

    if (!token) {
      return NextResponse.json(
        { error: "Push token or Web Push subscription is required." },
        { status: 400 }
      );
    }

    const device = await prisma.devicePushToken.upsert({
      where: { token },
      update: {
        userId: user.id,
        tokenType,
        platform: body.platform || "android",
        deviceLabel: body.deviceLabel?.trim() || "Android Device",
        isActive: true,
      },
      create: {
        userId: user.id,
        token,
        tokenType,
        platform: body.platform || "android",
        deviceLabel: body.deviceLabel?.trim() || "Android Device",
        isActive: true,
      },
    });

    return NextResponse.json({
      ok: true,
      deviceId: device.id,
      tokenType: device.tokenType,
    });
  } catch (error) {
    console.error("POST /api/push/register error:", error);
    return NextResponse.json(
      { error: "Failed to register push device." },
      { status: 500 }
    );
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    const body = (await request.json().catch(() => ({}))) as {
      token?: string;
      subscription?: unknown;
    };
    const token =
      body.token?.trim() ||
      (body.subscription ? JSON.stringify(body.subscription) : "");

    if (token) {
      await prisma.devicePushToken.updateMany({
        where: { userId: user.id, token },
        data: { isActive: false },
      });
    } else {
      await prisma.devicePushToken.updateMany({
        where: { userId: user.id },
        data: { isActive: false },
      });
    }

    return NextResponse.json({ ok: true });
  } catch (error) {
    console.error("DELETE /api/push/register error:", error);
    return NextResponse.json(
      { error: "Failed to unregister push device." },
      { status: 500 }
    );
  }
}
