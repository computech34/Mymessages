import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import { generateVerificationCode, normalizeEmail } from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as { email?: string };
    const email = normalizeEmail(body.email || "");

    if (!email) {
      return NextResponse.json(
        { error: "Email address is required." },
        { status: 400 }
      );
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (!user) {
      // Do not leak account existence in general message, but succeed cleanly
      return NextResponse.json({
        ok: true,
        message: "If that email is registered, a reset code has been generated.",
      });
    }

    const resetToken = generateVerificationCode();
    const resetExpires = new Date(Date.now() + 60 * 60 * 1000);

    await prisma.user.update({
      where: { id: user.id },
      data: { resetToken, resetExpires },
    });

    return NextResponse.json({
      ok: true,
      resetCodePreview: resetToken,
      message: "Password reset code generated. Enter it below with your new password.",
    });
  } catch (error) {
    console.error("POST /api/auth/forgot-password error:", error);
    return NextResponse.json(
      { error: "Failed to initiate password reset." },
      { status: 500 }
    );
  }
}
