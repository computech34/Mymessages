import { NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, deleteSessionByCookie } from "@/lib/auth";

export async function POST() {
  try {
    await deleteSessionByCookie();
    const response = NextResponse.json({ ok: true });
    response.cookies.set(SESSION_COOKIE_NAME, "", {
      httpOnly: true,
      sameSite: "lax",
      secure: process.env.NODE_ENV === "production",
      path: "/",
      maxAge: 0,
    });
    return response;
  } catch (error) {
    console.error("POST /api/auth/logout error:", error);
    return NextResponse.json({ error: "Failed to log out." }, { status: 500 });
  }
}
