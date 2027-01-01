import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";

export async function GET() {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ user: null });
    }

    const [confirmedCount, latestTx] = await Promise.all([
      prisma.chartoviaTransaction.count({
        where: { userId: user.id, paymentConfirmed: true },
      }),
      prisma.chartoviaTransaction.findFirst({
        where: { userId: user.id, paymentConfirmed: true },
        orderBy: { createdAt: "desc" },
      }),
    ]);

    return NextResponse.json({
      user: {
        id: user.id,
        fullName: user.fullName,
        email: user.email,
        emailVerified: user.emailVerified,
        chartoviaLinked: user.chartoviaLinked,
        chartoviaUserId: user.chartoviaUserId,
        role: user.role,
        confirmedTransactionCount: confirmedCount,
        accumulatedBalance: latestTx?.newBalance ?? 0,
        verificationCodePreview: !user.emailVerified
          ? user.verificationToken
          : null,
      },
    });
  } catch (error) {
    console.error("GET /api/auth/me error:", error);
    return NextResponse.json(
      { error: "Failed to load profile" },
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

    const body = (await request.json()) as { fullName?: string };
    const fullName = body.fullName?.trim();
    if (!fullName || fullName.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    const updated = await prisma.user.update({
      where: { id: user.id },
      data: { fullName },
    });

    return NextResponse.json({
      user: {
        id: updated.id,
        fullName: updated.fullName,
        email: updated.email,
        emailVerified: updated.emailVerified,
        chartoviaLinked: updated.chartoviaLinked,
        role: updated.role,
      },
    });
  } catch (error) {
    console.error("PATCH /api/auth/me error:", error);
    return NextResponse.json(
      { error: "Failed to update profile" },
      { status: 500 }
    );
  }
}
