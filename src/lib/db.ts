import fs from "fs";
import path from "path";
import { Pool } from "pg";
import { hashPassword } from "@/lib/crypto";

export interface AppUser {
  id: number;
  username: string;
  fullName: string;
  role: "ADMIN" | "USER";
  active: boolean;
  failedAttempts: number;
  lockedUntil: string | null;
  lastLoginAt: string | null;
  createdAt: string;
}

export interface AppUserWithSecret extends AppUser {
  passwordHash: string;
}

declare global {
  var __gasproPgPool: Pool | undefined;
  var __gasproSchemaReady: Promise<void> | undefined;
}

const DATA_DIR = path.join(process.cwd(), "data");
const USERS_FILE = path.join(DATA_DIR, "users.json");
const AUDIT_FILE = path.join(DATA_DIR, "audit.log");
const MAX_FAILED_ATTEMPTS = 5;
const LOCK_DURATION_MS = 15 * 60 * 1000;

function getDatabaseUrl(): string {
  if (process.env.USE_LOCAL_STORE === "true") return "";
  return (
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    process.env.POSTGRES_URL_NON_POOLING ||
    ""
  ).trim();
}

export function isPostgresEnabled(): boolean {
  return getDatabaseUrl().length > 0;
}

function shouldUseSsl(connectionString: string): boolean {
  const lower = connectionString.toLowerCase();
  if (lower.includes("sslmode=disable")) return false;
  if (
    lower.includes("localhost") ||
    lower.includes("127.0.0.1") ||
    lower.includes("::1")
  ) {
    return false;
  }
  return true;
}

function sanitizeConnectionString(connectionString: string): string {
  try {
    const parsed = new URL(connectionString);
    parsed.searchParams.delete("sslmode");
    parsed.searchParams.delete("uselibpqcompat");
    return parsed.toString();
  } catch {
    return connectionString;
  }
}

export function getPool(): Pool | null {
  const rawConnectionString = getDatabaseUrl();
  if (!rawConnectionString) return null;

  if (!globalThis.__gasproPgPool) {
    const useSsl = shouldUseSsl(rawConnectionString);
    const connectionString = useSsl
      ? sanitizeConnectionString(rawConnectionString)
      : rawConnectionString;
    globalThis.__gasproPgPool = new Pool({
      connectionString,
      ssl: useSsl ? { rejectUnauthorized: false } : undefined,
      max: 10,
      idleTimeoutMillis: 30_000,
      connectionTimeoutMillis: 10_000,
    });
  }

  return globalThis.__gasproPgPool;
}

function getDefaultUsersSeed(): Array<{
  username: string;
  fullName: string;
  role: "ADMIN" | "USER";
  password: string;
}> {
  return [
    {
      username: "admin",
      fullName: "Sistem Yöneticisi",
      role: "ADMIN",
      password: process.env.ADMIN_INITIAL_PASSWORD || "Bogazici2026!",
    },
    {
      username: "salim",
      fullName: "Salim",
      role: "USER",
      password: "5556",
    },
  ];
}

function toIsoOrNull(val: unknown): string | null {
  if (!val) return null;
  if (val instanceof Date) return val.toISOString();
  if (typeof val === "string") return val;
  return null;
}

interface PgUserRow {
  id: number;
  username: string;
  full_name: string;
  password_hash: string;
  role: string;
  active: boolean;
  failed_attempts: number;
  locked_until: Date | string | null;
  last_login_at: Date | string | null;
  created_at: Date | string;
}

function mapPgUserRow(row: PgUserRow): AppUserWithSecret {
  return {
    id: Number(row.id),
    username: row.username,
    fullName: row.full_name,
    passwordHash: row.password_hash,
    role: row.role === "ADMIN" ? "ADMIN" : "USER",
    active: Boolean(row.active),
    failedAttempts: Number(row.failed_attempts ?? 0),
    lockedUntil: toIsoOrNull(row.locked_until),
    lastLoginAt: toIsoOrNull(row.last_login_at),
    createdAt: toIsoOrNull(row.created_at) ?? new Date().toISOString(),
  };
}

function stripSecret(user: AppUserWithSecret): AppUser {
  const { passwordHash: _ignored, ...rest } = user;
  void _ignored;
  return rest;
}

function ensureLocalDir(): void {
  if (!fs.existsSync(DATA_DIR)) {
    fs.mkdirSync(DATA_DIR, { recursive: true });
  }
}

function writeLocalUsers(users: AppUserWithSecret[]): void {
  ensureLocalDir();
  const tmpFile = path.join(
    DATA_DIR,
    `.users.${process.pid}.${Date.now()}.${Math.random().toString(36).slice(2)}.tmp`
  );
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(users, null, 2), "utf-8");
    fs.renameSync(tmpFile, USERS_FILE);
  } catch (err) {
    try {
      if (fs.existsSync(tmpFile)) fs.unlinkSync(tmpFile);
    } catch {
      // ignore cleanup error
    }
    throw err;
  }
}

function ensureLocalUsersFile(): AppUserWithSecret[] {
  if (fs.existsSync(USERS_FILE)) {
    try {
      const raw = fs.readFileSync(USERS_FILE, "utf-8");
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        return parsed as AppUserWithSecret[];
      }
    } catch (err) {
      console.error("[db] data/users.json okunamadı:", err);
    }
  }

  const now = new Date().toISOString();
  const seeded: AppUserWithSecret[] = getDefaultUsersSeed().map((u, idx) => ({
    id: idx + 1,
    username: u.username,
    fullName: u.fullName,
    role: u.role,
    active: true,
    failedAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: now,
    passwordHash: hashPassword(u.password),
  }));

  writeLocalUsers(seeded);
  return seeded;
}

export async function ensureSchema(): Promise<void> {
  if (!isPostgresEnabled()) {
    ensureLocalUsersFile();
    return;
  }

  if (globalThis.__gasproSchemaReady) {
    return globalThis.__gasproSchemaReady;
  }

  const promise = (async () => {
    const pool = getPool();
    if (!pool) return;

    await pool.query(`
      CREATE TABLE IF NOT EXISTS app_users (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL UNIQUE,
        full_name TEXT NOT NULL,
        password_hash TEXT NOT NULL,
        role TEXT NOT NULL DEFAULT 'USER',
        active BOOLEAN NOT NULL DEFAULT TRUE,
        failed_attempts INTEGER NOT NULL DEFAULT 0,
        locked_until TIMESTAMPTZ,
        last_login_at TIMESTAMPTZ,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_app_users_username_lower
        ON app_users (LOWER(username));

      CREATE TABLE IF NOT EXISTS audit_logs (
        id SERIAL PRIMARY KEY,
        username TEXT NOT NULL,
        action TEXT NOT NULL,
        entity TEXT,
        entity_id TEXT,
        ip TEXT,
        details TEXT,
        created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
      );
      CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
        ON audit_logs (created_at DESC);

      CREATE TABLE IF NOT EXISTS gaspro_records (
        entity TEXT NOT NULL,
        id INTEGER NOT NULL,
        data JSONB NOT NULL,
        updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
        PRIMARY KEY (entity, id)
      );
      CREATE INDEX IF NOT EXISTS idx_gaspro_records_entity
        ON gaspro_records (entity);
    `);

    for (const seed of getDefaultUsersSeed()) {
      const existing = await pool.query<{ id: number }>(
        `SELECT id FROM app_users WHERE LOWER(username) = LOWER($1) LIMIT 1`,
        [seed.username]
      );
      if (existing.rows.length === 0) {
        await pool.query(
          `INSERT INTO app_users (username, full_name, password_hash, role, active)
           VALUES ($1, $2, $3, $4, TRUE)
           ON CONFLICT (username) DO NOTHING`,
          [seed.username, seed.fullName, hashPassword(seed.password), seed.role]
        );
      }
    }
  })().catch((err) => {
    globalThis.__gasproSchemaReady = undefined;
    throw err;
  });

  globalThis.__gasproSchemaReady = promise;
  return promise;
}

export async function findUserByUsername(
  username: string
): Promise<AppUserWithSecret | null> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return null;

  await ensureSchema();
  const pool = getPool();
  if (pool) {
    const res = await pool.query<PgUserRow>(
      `SELECT id, username, full_name, password_hash, role, active,
              failed_attempts, locked_until, last_login_at, created_at
       FROM app_users
       WHERE LOWER(username) = $1
       LIMIT 1`,
      [normalized]
    );
    return res.rows[0] ? mapPgUserRow(res.rows[0]) : null;
  }

  const users = ensureLocalUsersFile();
  const found = users.find((u) => u.username.trim().toLowerCase() === normalized);
  return found ? { ...found } : null;
}

export async function findUserById(id: number): Promise<AppUserWithSecret | null> {
  if (!Number.isFinite(id) || id <= 0) return null;

  await ensureSchema();
  const pool = getPool();
  if (pool) {
    const res = await pool.query<PgUserRow>(
      `SELECT id, username, full_name, password_hash, role, active,
              failed_attempts, locked_until, last_login_at, created_at
       FROM app_users
       WHERE id = $1
       LIMIT 1`,
      [id]
    );
    return res.rows[0] ? mapPgUserRow(res.rows[0]) : null;
  }

  const users = ensureLocalUsersFile();
  const found = users.find((u) => u.id === id);
  return found ? { ...found } : null;
}

export async function listUsers(): Promise<AppUser[]> {
  await ensureSchema();
  const pool = getPool();
  if (pool) {
    const res = await pool.query<PgUserRow>(
      `SELECT id, username, full_name, password_hash, role, active,
              failed_attempts, locked_until, last_login_at, created_at
       FROM app_users
       ORDER BY id ASC`
    );
    return res.rows.map((row) => stripSecret(mapPgUserRow(row)));
  }

  const users = ensureLocalUsersFile();
  return users
    .slice()
    .sort((a, b) => a.id - b.id)
    .map(stripSecret);
}

export async function createUser(input: {
  username: string;
  fullName: string;
  password: string;
  role: "ADMIN" | "USER";
}): Promise<AppUser> {
  const username = input.username.trim().toLowerCase();
  const fullName = input.fullName.trim();
  const role: "ADMIN" | "USER" = input.role === "ADMIN" ? "ADMIN" : "USER";

  if (!username) {
    throw new Error("Kullanıcı adı boş olamaz.");
  }
  if (!fullName) {
    throw new Error("Ad soyad boş olamaz.");
  }
  if (!input.password || input.password.length < 4) {
    throw new Error("Şifre en az 4 karakter olmalıdır.");
  }

  const passwordHash = hashPassword(input.password);
  await ensureSchema();

  const pool = getPool();
  if (pool) {
    const existing = await pool.query<{ id: number }>(
      `SELECT id FROM app_users WHERE LOWER(username) = $1 LIMIT 1`,
      [username]
    );
    if (existing.rows.length > 0) {
      throw new Error("Bu kullanıcı adı zaten kayıtlı.");
    }

    const res = await pool.query<PgUserRow>(
      `INSERT INTO app_users (username, full_name, password_hash, role, active)
       VALUES ($1, $2, $3, $4, TRUE)
       RETURNING id, username, full_name, password_hash, role, active,
                 failed_attempts, locked_until, last_login_at, created_at`,
      [username, fullName, passwordHash, role]
    );
    return stripSecret(mapPgUserRow(res.rows[0]));
  }

  const users = ensureLocalUsersFile();
  if (users.some((u) => u.username.trim().toLowerCase() === username)) {
    throw new Error("Bu kullanıcı adı zaten kayıtlı.");
  }

  const nextUserId = users.reduce((max, u) => (u.id > max ? u.id : max), 0) + 1;
  const created: AppUserWithSecret = {
    id: nextUserId,
    username,
    fullName,
    role,
    active: true,
    failedAttempts: 0,
    lockedUntil: null,
    lastLoginAt: null,
    createdAt: new Date().toISOString(),
    passwordHash,
  };
  users.push(created);
  writeLocalUsers(users);
  return stripSecret(created);
}

export async function updateUserPassword(
  userId: number,
  newPassword: string
): Promise<boolean> {
  if (!Number.isFinite(userId) || userId <= 0) return false;
  const passwordHash = hashPassword(newPassword);

  await ensureSchema();
  const pool = getPool();
  if (pool) {
    const res = await pool.query(
      `UPDATE app_users
       SET password_hash = $2, failed_attempts = 0, locked_until = NULL
       WHERE id = $1`,
      [userId, passwordHash]
    );
    return (res.rowCount ?? 0) > 0;
  }

  const users = ensureLocalUsersFile();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return false;
  users[idx] = {
    ...users[idx],
    passwordHash,
    failedAttempts: 0,
    lockedUntil: null,
  };
  writeLocalUsers(users);
  return true;
}

export async function setUserActive(
  userId: number,
  active: boolean
): Promise<boolean> {
  if (!Number.isFinite(userId) || userId <= 0) return false;

  await ensureSchema();
  const pool = getPool();
  if (pool) {
    const res = await pool.query(
      `UPDATE app_users SET active = $2 WHERE id = $1`,
      [userId, active]
    );
    return (res.rowCount ?? 0) > 0;
  }

  const users = ensureLocalUsersFile();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return false;
  users[idx] = { ...users[idx], active };
  writeLocalUsers(users);
  return true;
}

export async function recordFailedLogin(
  username: string
): Promise<{ lockedUntil: string | null; failedAttempts: number }> {
  const normalized = username.trim().toLowerCase();
  if (!normalized) return { lockedUntil: null, failedAttempts: 0 };

  await ensureSchema();
  const pool = getPool();
  if (pool) {
    const res = await pool.query<{
      id: number;
      failed_attempts: number;
    }>(
      `SELECT id, failed_attempts FROM app_users WHERE LOWER(username) = $1 LIMIT 1`,
      [normalized]
    );
    if (res.rows.length === 0) {
      return { lockedUntil: null, failedAttempts: 0 };
    }
    const row = res.rows[0];
    const nextAttempts = Number(row.failed_attempts ?? 0) + 1;
    const lockedUntil =
      nextAttempts >= MAX_FAILED_ATTEMPTS
        ? new Date(Date.now() + LOCK_DURATION_MS).toISOString()
        : null;

    await pool.query(
      `UPDATE app_users
       SET failed_attempts = $2,
           locked_until = COALESCE($3::timestamptz, locked_until)
       WHERE id = $1`,
      [row.id, nextAttempts, lockedUntil]
    );
    return { lockedUntil, failedAttempts: nextAttempts };
  }

  const users = ensureLocalUsersFile();
  const idx = users.findIndex((u) => u.username.trim().toLowerCase() === normalized);
  if (idx === -1) return { lockedUntil: null, failedAttempts: 0 };

  const nextAttempts = (users[idx].failedAttempts ?? 0) + 1;
  const lockedUntil =
    nextAttempts >= MAX_FAILED_ATTEMPTS
      ? new Date(Date.now() + LOCK_DURATION_MS).toISOString()
      : users[idx].lockedUntil;

  users[idx] = {
    ...users[idx],
    failedAttempts: nextAttempts,
    lockedUntil,
  };
  writeLocalUsers(users);
  return { lockedUntil, failedAttempts: nextAttempts };
}

export async function resetFailedLogin(userId: number): Promise<void> {
  if (!Number.isFinite(userId) || userId <= 0) return;

  await ensureSchema();
  const pool = getPool();
  if (pool) {
    await pool.query(
      `UPDATE app_users
       SET failed_attempts = 0, locked_until = NULL, last_login_at = NOW()
       WHERE id = $1`,
      [userId]
    );
    return;
  }

  const users = ensureLocalUsersFile();
  const idx = users.findIndex((u) => u.id === userId);
  if (idx === -1) return;
  users[idx] = {
    ...users[idx],
    failedAttempts: 0,
    lockedUntil: null,
    lastLoginAt: new Date().toISOString(),
  };
  writeLocalUsers(users);
}

export async function logAudit(entry: {
  username: string;
  action: string;
  entity?: string;
  entityId?: string;
  ip?: string;
  details?: string;
}): Promise<void> {
  try {
    await ensureSchema();
    const pool = getPool();
    if (pool) {
      await pool.query(
        `INSERT INTO audit_logs (username, action, entity, entity_id, ip, details)
         VALUES ($1, $2, $3, $4, $5, $6)`,
        [
          entry.username || "anonymous",
          entry.action,
          entry.entity ?? null,
          entry.entityId ?? null,
          entry.ip ?? null,
          entry.details ?? null,
        ]
      );
      return;
    }

    ensureLocalDir();
    const line = JSON.stringify({
      timestamp: new Date().toISOString(),
      username: entry.username || "anonymous",
      action: entry.action,
      entity: entry.entity ?? null,
      entityId: entry.entityId ?? null,
      ip: entry.ip ?? null,
      details: entry.details ?? null,
    });
    fs.appendFileSync(AUDIT_FILE, `${line}\n`, "utf-8");
  } catch (err) {
    console.error("[db] Audit kaydı yazılamadı:", err);
  }
}
