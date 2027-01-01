import { NextRequest, NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";
import {
  SESSION_COOKIE_NAME,
  createAuthSession,
  generateVerificationCode,
  hashPassword,
  isValidEmail,
  normalizeEmail,
  validatePasswordStrength,
} from "@/lib/auth";

export async function POST(request: NextRequest) {
  try {
    const body = (await request.json()) as {
      fullName?: string;
      email?: string;
      password?: string;
      confirmPassword?: string;
    };

    const fullName = body.fullName?.trim() || "";
    const email = normalizeEmail(body.email || "");
    const password = body.password || "";
    const confirmPassword = body.confirmPassword || "";

    if (!fullName || fullName.length < 2) {
      return NextResponse.json(
        { error: "Full name must be at least 2 characters." },
        { status: 400 }
      );
    }

    if (!email || !isValidEmail(email)) {
      return NextResponse.json(
        { error: "Please enter a valid email address." },
        { status: 400 }
      );
    }

    if (password !== confirmPassword) {
      return NextResponse.json(
        { error: "Passwords do not match." },
        { status: 400 }
      );
    }

    const strengthError = validatePasswordStrength(password);
    if (strengthError) {
      return NextResponse.json({ error: strengthError }, { status: 400 });
    }

    const existing = await prisma.user.findUnique({ where: { email } });
    if (existing) {
      return NextResponse.json(
        { error: "An account with this email address already exists." },
        { status: 409 }
      );
    }

    const passwordHash = hashPassword(password);
    const verificationToken = generateVerificationCode();
    const verificationExpires = new Date(Date.now() + 24 * 60 * 60 * 1000);

    const userCount = await prisma.user.count();
    const user = await prisma.user.create({
      data: {
        fullName,
        email,
        passwordHash,
        emailVerified: false,
        verificationToken,
        verificationExpires,
        role: userCount === 0 ? "ADMIN" : "USER",
      },
    });

    const { rawToken, expiresAt } = await createAuthSession(user.id);

    const response = NextResponse.json(
      {
        user: {
          id: user.id,
          fullName: user.fullName,
          email: user.email,
          emailVerified: user.emailVerified,
          chartoviaLinked: user.chartoviaLinked,
          role: user.role,
        },
        verificationCodePreview: verificationToken,
        message:
          "Account created. Please verify your email address using the 6-digit verification code.",
      },
      { status: 201 }
    );

    response.cookies.set(SESSION_COOKIE_NAME, rawToken, {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      expires: expiresAt,
    });

    return response;
  } catch (error) {
    console.error("POST /api/auth/register error:", error);
    return NextResponse.json(
      { error: "Failed to create account." },
      { status: 500 }
    );
  }
}
