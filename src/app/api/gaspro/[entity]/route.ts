import { NextRequest, NextResponse } from "next/server";
import { getClientIp, getSession } from "@/lib/auth";
import { logAudit } from "@/lib/db";
import {
  bulkUpdateEntityAsync,
  deleteEntityAsync,
  insertEntityAsync,
  readDataAsync,
  updateEntityAsync,
} from "@/lib/store";
import type { GasProData } from "@/types/gaspro";

type EntityKey = keyof GasProData;

const VALID_ENTITIES = new Set<EntityKey>([
  "customers",
  "sales",
  "companies",
  "orders",
  "campaigns",
  "announcements",
  "stocks",
  "stockVouchers",
  "accounts",
  "accountVouchers",
  "catalogs",
]);

function isEntityKey(val: string): val is EntityKey {
  return VALID_ENTITIES.has(val as EntityKey);
}

export async function GET(
  _req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { entity } = await context.params;
  if (!isEntityKey(entity)) {
    return NextResponse.json({ error: "Geçersiz varlık türü" }, { status: 400 });
  }
  const data = await readDataAsync();
  return NextResponse.json({ items: data[entity] });
}

export async function POST(
  req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { entity } = await context.params;
  if (!isEntityKey(entity)) {
    return NextResponse.json({ error: "Geçersiz varlık türü" }, { status: 400 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Geçersiz JSON gövdesi" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi" }, { status: 400 });
  }

  const newItem = await insertEntityAsync(entity, body);
  return NextResponse.json({ item: newItem }, { status: 201 });
}

export async function PATCH(
  req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { entity } = await context.params;
  if (!isEntityKey(entity)) {
    return NextResponse.json({ error: "Geçersiz varlık türü" }, { status: 400 });
  }
  let body: Record<string, unknown>;
  try {
    body = await req.json();
    if (!body || typeof body !== "object" || Array.isArray(body)) {
      return NextResponse.json({ error: "Geçersiz JSON gövdesi" }, { status: 400 });
    }
  } catch {
    return NextResponse.json({ error: "Geçersiz JSON gövdesi" }, { status: 400 });
  }

  if (Array.isArray(body.bulkUpdates)) {
    const updates = body.bulkUpdates as Array<{ id: number; [k: string]: unknown }>;
    const count = await bulkUpdateEntityAsync(entity, updates);
    return NextResponse.json({ ok: true, count });
  }

  const id = Number(body.id);
  if (!id) {
    return NextResponse.json({ error: "Geçerli bir id gerekli" }, { status: 400 });
  }
  const updated = await updateEntityAsync(entity, id, body);
  if (!updated) {
    return NextResponse.json({ error: "Kayıt bulunamadı" }, { status: 404 });
  }
  return NextResponse.json({ item: updated });
}

export async function DELETE(
  req: NextRequest,
  context: { params: Promise<{ entity: string }> }
) {
  const session = await getSession();
  if (!session) {
    return NextResponse.json({ error: "Oturum gerekli." }, { status: 401 });
  }

  const { entity } = await context.params;
  if (!isEntityKey(entity)) {
    return NextResponse.json({ error: "Geçersiz varlık türü" }, { status: 400 });
  }
  const id = Number(req.nextUrl.searchParams.get("id"));
  if (!id) {
    return NextResponse.json({ error: "Silinecek id parametresi gerekli" }, { status: 400 });
  }
  const deleted = await deleteEntityAsync(entity, id);
  if (!deleted) {
    return NextResponse.json({ error: "Kayıt bulunamadı" }, { status: 404 });
  }

  await logAudit({
    username: session.username,
    action: "ENTITY_DELETE",
    entity,
    entityId: String(id),
    ip: getClientIp(req),
  });

  return NextResponse.json({ deletedId: id });
}
