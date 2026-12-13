import { NextRequest, NextResponse } from "next/server";
import { getClientIp, getSession } from "@/lib/auth";
import { verifyPassword } from "@/lib/crypto";
import { findUserById, logAudit, updateUserPassword } from "@/lib/db";

export async function POST(req: NextRequest) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  let currentPassword = "";
  let newPassword = "";

  try {
    const body = (await req.json()) as Record<string, unknown>;
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
    }
    currentPassword = typeof body.currentPassword === "string" ? body.currentPassword : "";
    newPassword = typeof body.newPassword === "string" ? body.newPassword : "";
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  if (!currentPassword || !newPassword) {
    return NextResponse.json(
      { error: "Mevcut şifre ve yeni şifre gereklidir." },
      { status: 400 }
    );
  }

  if (newPassword.length < 4) {
    return NextResponse.json(
      { error: "Yeni şifre en az 4 karakter olmalıdır." },
      { status: 400 }
    );
  }

  if (newPassword === currentPassword) {
    return NextResponse.json(
      { error: "Yeni şifre mevcut şifreden farklı olmalıdır." },
      { status: 400 }
    );
  }

  const user = await findUserById(session.uid);
  if (!user || !user.active) {
    return NextResponse.json({ error: "Oturum geçersiz." }, { status: 401 });
  }

  if (!verifyPassword(currentPassword, user.passwordHash)) {
    return NextResponse.json({ error: "Mevcut şifre hatalı." }, { status: 400 });
  }

  await updateUserPassword(user.id, newPassword);
  await logAudit({
    username: session.username,
    action: "CHANGE_PASSWORD",
    entity: "app_users",
    entityId: String(user.id),
    ip: getClientIp(req),
  });

  return NextResponse.json({ ok: true });
}
