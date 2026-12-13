import { NextRequest, NextResponse } from "next/server";
import { SESSION_COOKIE_NAME, getClientIp, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (session) {
    await logAudit({
      username: session.username,
      action: "LOGOUT",
      ip: getClientIp(req),
    });
  }

  const response = NextResponse.json({ ok: true });
  response.cookies.set(SESSION_COOKIE_NAME, "", {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: 0,
  });

  return response;
}
