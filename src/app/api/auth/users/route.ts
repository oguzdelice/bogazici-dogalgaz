import { NextRequest, NextResponse } from "next/server";
import { getClientIp, getSession, type SessionPayload } from "@/lib/auth";
import {
  createUser,
  findUserById,
  findUserByUsername,
  listUsers,
  logAudit,
  setUserActive,
  updateUserPassword,
} from "@/lib/db";

async function requireAdmin(): Promise<
  { session: SessionPayload; error: null } | { session: null; error: NextResponse }
> {
  const session = await getSession();
  if (!session) {
    return {
      session: null,
      error: NextResponse.json({ error: "Oturum gerekli." }, { status: 401 }),
    };
  }
  if (session.role !== "ADMIN") {
    return {
      session: null,
      error: NextResponse.json(
        { error: "Bu işlem için yönetici yetkisi gereklidir." },
        { status: 403 }
      ),
    };
  }
  return { session, error: null };
}

export async function GET() {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;

  const users = await listUsers();
  return NextResponse.json({ users });
}

export async function POST(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const { session } = auth;

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const username = typeof body.username === "string" ? body.username.trim() : "";
  const fullName = typeof body.fullName === "string" ? body.fullName.trim() : "";
  const password = typeof body.password === "string" ? body.password : "";
  const role = body.role === "ADMIN" ? "ADMIN" : body.role === "USER" ? "USER" : null;

  if (!username || username.length < 2) {
    return NextResponse.json(
      { error: "Kullanıcı adı en az 2 karakter olmalıdır." },
      { status: 400 }
    );
  }
  if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
    return NextResponse.json(
      { error: "Kullanıcı adı yalnızca harf, rakam, nokta, alt çizgi ve tire içerebilir." },
      { status: 400 }
    );
  }
  if (!fullName) {
    return NextResponse.json({ error: "Ad Soyad gereklidir." }, { status: 400 });
  }
  if (password.length < 4) {
    return NextResponse.json(
      { error: "Şifre en az 4 karakter olmalıdır." },
      { status: 400 }
    );
  }
  if (!role) {
    return NextResponse.json(
      { error: "Geçersiz rol (ADMIN veya USER olmalıdır)." },
      { status: 400 }
    );
  }

  const existing = await findUserByUsername(username);
  if (existing) {
    return NextResponse.json(
      { error: "Bu kullanıcı adı zaten kayıtlı." },
      { status: 409 }
    );
  }

  const created = await createUser({ username, fullName, password, role });
  await logAudit({
    username: session.username,
    action: "USER_CREATE",
    entity: "app_users",
    entityId: String(created.id),
    ip: getClientIp(req),
    details: `username=${created.username}, role=${created.role}`,
  });

  return NextResponse.json({ user: created }, { status: 201 });
}

export async function PATCH(req: NextRequest) {
  const auth = await requireAdmin();
  if (auth.error) return auth.error;
  const { session } = auth;

  let body: Record<string, unknown>;
  try {
    const parsed = await req.json();
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      return NextResponse.json({ error: "Geçersiz istek gövdesi." }, { status: 400 });
    }
    body = parsed as Record<string, unknown>;
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi." }, { status: 400 });
  }

  const targetId = Number(body.id);
  if (!targetId || !Number.isInteger(targetId)) {
    return NextResponse.json({ error: "Geçerli bir kullanıcı id gereklidir." }, { status: 400 });
  }

  const hasActive = typeof body.active === "boolean";
  const hasNewPassword = typeof body.newPassword === "string" && body.newPassword.length > 0;

  if (!hasActive && !hasNewPassword) {
    return NextResponse.json(
      { error: "Güncellenecek alan (active veya newPassword) belirtilmelidir." },
      { status: 400 }
    );
  }

  const targetUser = await findUserById(targetId);
  if (!targetUser) {
    return NextResponse.json({ error: "Kullanıcı bulunamadı." }, { status: 404 });
  }

  const ip = getClientIp(req);

  if (hasActive) {
    const nextActive = body.active as boolean;
    if (targetId === session.uid && nextActive === false) {
      return NextResponse.json(
        { error: "Kendi yönetici hesabınızı pasif yapamazsınız." },
        { status: 400 }
      );
    }
    await setUserActive(targetId, nextActive);
    await logAudit({
      username: session.username,
      action: nextActive ? "USER_ACTIVATE" : "USER_DEACTIVATE",
      entity: "app_users",
      entityId: String(targetId),
      ip,
      details: `target=${targetUser.username}`,
    });
  }

  if (hasNewPassword) {
    const newPassword = body.newPassword as string;
    if (newPassword.length < 4) {
      return NextResponse.json(
        { error: "Yeni şifre en az 4 karakter olmalıdır." },
        { status: 400 }
      );
    }
    await updateUserPassword(targetId, newPassword);
    await logAudit({
      username: session.username,
      action: "USER_PASSWORD_RESET",
      entity: "app_users",
      entityId: String(targetId),
      ip,
      details: `target=${targetUser.username}`,
    });
  }

  return NextResponse.json({ ok: true });
}
