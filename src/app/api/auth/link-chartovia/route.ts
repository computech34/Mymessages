import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { getSessionUser } from "@/lib/auth";
import { reconcileUnmatchedChartoviaTransactions } from "@/lib/reconcile";

export async function POST(request: NextRequest) {
  try {
    const user = await getSessionUser();
    if (!user) {
      return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
    }

    if (!user.emailVerified) {
      return NextResponse.json(
        { error: "Please verify your email address before linking Chartovia." },
        { status: 400 }
      );
    }

    const body = (await request.json().catch(() => ({}))) as {
      chartoviaUserId?: string;
    };
    const chartoviaUserId = body.chartoviaUserId?.trim() || user.chartoviaUserId;

    await prisma.user.update({
      where: { id: user.id },
      data: {
        chartoviaLinked: true,
        ...(chartoviaUserId ? { chartoviaUserId } : {}),
      },
    });

    const { reconciledCount } = await reconcileUnmatchedChartoviaTransactions(
      user.id,
      user.email
    );

    return NextResponse.json({
      linked: true,
      reconciledCount,
      message:
        reconciledCount > 0
          ? `Chartovia account linked and ${reconciledCount} pending payout(s) delivered!`
          : "Chartovia account linked to your verified email.",
    });
  } catch (error) {
    console.error("POST /api/auth/link-chartovia error:", error);
    return NextResponse.json(
      { error: "Failed to link Chartovia account." },
      { status: 500 }
    );
  }
}
