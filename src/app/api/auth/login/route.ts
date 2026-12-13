import { NextRequest, NextResponse } from "next/server";
import {
  SESSION_COOKIE_NAME,
  SESSION_TTL_SECONDS,
  createSessionToken,
  getClientIp,
} from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import {
  findUserByUsername,
  logAudit,
  recordFailedLogin,
  resetFailedLogin,
} from "@/lib/db";

const INVALID_CREDENTIALS_MSG = "Kullanıcı adı veya şifre hatalı.";
const LOCKED_MSG = "Çok fazla hatalı giriş denemesi. Lütfen 15 dakika sonra tekrar deneyin.";

export async function POST(req: NextRequest) {
  let username = "";
  let password = "";

  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
    }
    username = typeof body.username === "string" ? body.username.trim() : "";
    password = typeof body.password === "string" ? body.password : "";
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  if (!username || !password) {
    return NextResponse.json(
      { error: "Kullanıcı adı ve şifre gereklidir." },
      { status: 400 }
    );
  }

  const ip = getClientIp(req);
  const user = await findUserByUsername(username);

  if (!user || !user.active) {
    await logAudit({
      username,
      action: "LOGIN_FAILED",
      ip,
      details: !user ? "Kullanıcı bulunamadı" : "Pasif kullanıcı",
    });
    return NextResponse.json({ error: INVALID_CREDENTIALS_MSG }, { status: 401 });
  }

  if (user.lockedUntil && new Date(user.lockedUntil).getTime() > Date.now()) {
    await logAudit({
      username: user.username,
      action: "LOGIN_LOCKED",
      ip,
      details: `Kilit bitişi: ${user.lockedUntil}`,
    });
    return NextResponse.json({ error: LOCKED_MSG }, { status: 423 });
  }

  const isValid = verifyPassword(password, user.passwordHash);
  if (!isValid) {
    const lockResult = await recordFailedLogin(user.username);
    await logAudit({
      username: user.username,
      action: "LOGIN_FAILED",
      ip,
      details: `Hatalı şifre (deneme: ${lockResult.failedAttempts})`,
    });
    if (lockResult.lockedUntil && new Date(lockResult.lockedUntil).getTime() > Date.now()) {
      return NextResponse.json({ error: LOCKED_MSG }, { status: 423 });
    }
    return NextResponse.json({ error: INVALID_CREDENTIALS_MSG }, { status: 401 });
  }

  await resetFailedLogin(user.id);

  const token = await createSessionToken({
    uid: user.id,
    username: user.username,
    fullName: user.fullName,
    role: user.role,
  });

  await logAudit({
    username: user.username,
    action: "LOGIN_SUCCESS",
    ip,
  });

  const response = NextResponse.json({
    ok: true,
    user: {
      id: user.id,
      username: user.username,
      fullName: user.fullName,
      role: user.role,
    },
  });

  response.cookies.set(SESSION_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: "lax",
    secure: process.env.NODE_ENV === "production",
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  });

  return response;
}
