import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { normalizeEmail } from "@/lib/auth";
import { reconcileUnmatchedChartoviaTransactions } from "@/lib/reconcile";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      email?: string;
      code?: string;
    };

    const email = normalizeEmail(body.email || "");
    const code = (body.code || "").trim();

    if (!email || !code) {
      return NextResponse.json(
        { error: "Email and verification code are required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      return NextResponse.json({ error: "Account not found." }, { status: 404 });
    }

    if (user.emailVerified) {
      return NextResponse.json({
        verified: true,
        reconciledCount: 0,
        message: "Email is already verified.",
      });
    }

    if (
      !user.verificationToken ||
      user.verificationToken !== code ||
      !user.verificationExpires ||
      user.verificationExpires.getTime() < Date.now()
    ) {
      return NextResponse.json(
        { error: "Invalid or expired verification code." },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        emailVerified: true,
        verificationToken: null,
        verificationExpires: null,
      },
    });

    const { reconciledCount } = await reconcileUnmatchedChartoviaTransactions(
      user.id,
      email
    );

    return NextResponse.json({
      verified: true,
      reconciledCount,
      message:
        reconciledCount > 0
          ? `Email verified! ${reconciledCount} pending Chartovia transaction(s) matched to your inbox.`
          : "Email verified successfully.",
    });
  } catch (error) {
    console.error("POST /api/auth/verify-email error:", error);
    return NextResponse.json(
      { error: "Failed to verify email." },
      { status: 500 }
    );
  }
}
