import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  hashPassword,
  normalizeEmail,
  validatePasswordStrength,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      email?: string;
      code?: string;
      newPassword?: string;
      confirmPassword?: string;
    };

    const email = normalizeEmail(body.email || "");
    const code = (body.code || "").trim();
    const newPassword = body.newPassword || "";
    const confirmPassword = body.confirmPassword || "";

    if (!email || !code) {
      return NextResponse.json(
        { error: "Email and reset code are required." },
        { status: 400 }
      );
    }

    if (newPassword !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 }
      );
    }

    const strengthError = validatePasswordStrength(newPassword);
    if (strengthError) {
      return NextResponse.json({ error: strengthError }, { status: 400 });
    }

    const user = await prisma.user.findUnique({ where: { email } });
    if (
      !user ||
      !user.resetToken ||
      user.resetToken !== code ||
      !user.resetExpires ||
      user.resetExpires.getTime() < Date.now()
    ) {
      return NextResponse.json(
        { error: "Invalid or expired reset code." },
        { status: 400 }
      );
    }

    await prisma.user.update({
      where: { id: user.id },
      data: {
        passwordHash: hashPassword(newPassword),
        resetToken: null,
        resetExpires: null,
      },
    });

    // Invalidate existing sessions on password reset
    await prisma.authSession.deleteMany({ where: { userId: user.id } });

    return NextResponse.json({
      ok: true,
      message: "Password reset successfully. You can now log in.",
    });
  } catch (error) {
    console.error("POST /api/auth/reset-password error:", error);
    return NextResponse.json(
      { error: "Failed to reset password." },
      { status: 500 }
    );
  }
}
