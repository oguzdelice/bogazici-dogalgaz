#!/usr/bin/env node
/**
 * data/gaspro-local.json içindeki tüm kayıtları AES-256-GCM şifreli olarak
 * PostgreSQL `gaspro_records` tablosuna ve varsayılan `admin` + `salim`
 * kullanıcılarını `app_users` tablosuna toplu aktarır (idempotent).
 *
 * Kullanım:
 *   node scripts/migrate-to-postgres.mjs
 *
 * Gerekli ortam değişkenleri (.env.local veya shell):
 *   DATABASE_URL
 *   ENCRYPTION_KEY
 *   ADMIN_INITIAL_PASSWORD (opsiyonel, varsayılan: Bogazici2026!)
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";
import pg from "pg";

const { Pool } = pg;

const ROOT = process.cwd();
const DATA_FILE = path.join(ROOT, "data", "gaspro-local.json");
const ENC_PREFIX = "enc:v1:";
const SCRYPT_PREFIX = "scrypt:v1:";

const ENTITY_KEYS = [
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
];

const ENTITY_SENSITIVE_FIELDS = {
  customers: [
    "tcKimlikNo",
    "mobile",
    "isTel",
    "phone",
    "phone2",
    "fax",
    "email",
    "address",
    "notes",
    "vergiNo",
    "aboneNo",
  ],
  companies: ["telefon", "cepTel", "vergiNo", "adres"],
  sales: ["phone", "aboneNo", "satisAdresi"],
};

const CUSTOMER_ADDRESS_SENSITIVE_FIELDS = ["telefon", "aboneNo"];

function loadEnvFile(filePath) {
  if (!fs.existsSync(filePath)) return;
  const content = fs.readFileSync(filePath, "utf-8");
  for (const rawLine of content.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const eqIdx = line.indexOf("=");
    if (eqIdx === -1) continue;
    const key = line.slice(0, eqIdx).trim();
    let val = line.slice(eqIdx + 1).trim();
    if (
      (val.startsWith('"') && val.endsWith('"')) ||
      (val.startsWith("'") && val.endsWith("'"))
    ) {
      val = val.slice(1, -1);
    }
    if (!process.env[key]) {
      process.env[key] = val;
    }
  }
}

function shouldUseSsl(connectionString) {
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

function deriveKey(rawKey) {
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }
  return crypto.createHash("sha256").update(rawKey, "utf8").digest();
}

function encryptField(value, keyBuf) {
  if (!value) return "";
  if (value.startsWith(ENC_PREFIX)) return value;
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyBuf, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

function encryptEntityRecord(entity, record, keyBuf) {
  const fields = ENTITY_SENSITIVE_FIELDS[entity];
  if (!fields) return record;
  const copy = { ...record };
  for (const field of fields) {
    if (typeof copy[field] === "string" && copy[field].length > 0) {
      copy[field] = encryptField(copy[field], keyBuf);
    }
  }
  if (entity === "customers" && Array.isArray(copy.addresses)) {
    copy.addresses = copy.addresses.map((addr) => {
      if (!addr || typeof addr !== "object") return addr;
      const addrCopy = { ...addr };
      for (const addrField of CUSTOMER_ADDRESS_SENSITIVE_FIELDS) {
        if (typeof addrCopy[addrField] === "string" && addrCopy[addrField].length > 0) {
          addrCopy[addrField] = encryptField(addrCopy[addrField], keyBuf);
        }
      }
      return addrCopy;
    });
  }
  return copy;
}

function hashPassword(password) {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `${SCRYPT_PREFIX}${salt.toString("hex")}:${derived.toString("hex")}`;
}

async function main() {
  loadEnvFile(path.join(ROOT, ".env.local"));
  loadEnvFile(path.join(ROOT, ".env"));

  const databaseUrl = (
    process.env.POSTGRES_URL_NON_POOLING ||
    process.env.DATABASE_URL ||
    process.env.POSTGRES_URL ||
    process.env.POSTGRES_PRISMA_URL ||
    ""
  ).trim();
  const rawKey = (process.env.ENCRYPTION_KEY || "").trim();

  if (!databaseUrl) {
    console.error("[migrate] HATA: DATABASE_URL tanımlı değil.");
    process.exit(1);
  }
  if (!rawKey) {
    console.error("[migrate] HATA: ENCRYPTION_KEY tanımlı değil.");
    process.exit(1);
  }
  if (!fs.existsSync(DATA_FILE)) {
    console.error(`[migrate] HATA: ${DATA_FILE} bulunamadı.`);
    process.exit(1);
  }

  const keyBuf = deriveKey(rawKey);
  const data = JSON.parse(fs.readFileSync(DATA_FILE, "utf-8"));

  const useSsl = shouldUseSsl(databaseUrl);
  let cleanDbUrl = databaseUrl;
  if (useSsl) {
    try {
      const parsed = new URL(databaseUrl);
      parsed.searchParams.delete("sslmode");
      parsed.searchParams.delete("uselibpqcompat");
      cleanDbUrl = parsed.toString();
    } catch {
      cleanDbUrl = databaseUrl;
    }
  }

  const pool = new Pool({
    connectionString: cleanDbUrl,
    ssl: useSsl ? { rejectUnauthorized: false } : undefined,
  });

  const client = await pool.connect();
  try {
    console.log("[migrate] Tablolar ve indeksler hazırlanıyor...");
    await client.query(`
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

    console.log("[migrate] Varsayılan kullanıcılar aktarılıyor (admin, salim)...");
    const defaultUsers = [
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

    for (const u of defaultUsers) {
      await client.query(
        `INSERT INTO app_users (username, full_name, password_hash, role, active)
         VALUES ($1, $2, $3, $4, TRUE)
         ON CONFLICT (username) DO UPDATE
           SET full_name = EXCLUDED.full_name,
               role = EXCLUDED.role`,
        [u.username, u.fullName, hashPassword(u.password), u.role]
      );
    }

    console.log("[migrate] GasPro kayıtları şifrelenerek PostgreSQL'e aktarılıyor...");
    const BATCH_SIZE = 200;
    let totalMigrated = 0;

    for (const entity of ENTITY_KEYS) {
      const items = Array.isArray(data[entity]) ? data[entity] : [];
      if (items.length === 0) continue;

      await client.query("BEGIN");
      try {
        for (let i = 0; i < items.length; i += BATCH_SIZE) {
          const batch = items.slice(i, i + BATCH_SIZE);
          const values = [];
          const placeholders = [];
          let paramIdx = 1;

          for (const item of batch) {
            const id = Number(item?.id);
            if (!Number.isFinite(id) || id <= 0) continue;
            const encrypted = encryptEntityRecord(entity, item, keyBuf);
            placeholders.push(`($${paramIdx}, $${paramIdx + 1}, $${paramIdx + 2}::jsonb, NOW())`);
            values.push(entity, id, JSON.stringify(encrypted));
            paramIdx += 3;
          }

          if (placeholders.length > 0) {
            await client.query(
              `INSERT INTO gaspro_records (entity, id, data, updated_at)
               VALUES ${placeholders.join(", ")}
               ON CONFLICT (entity, id) DO UPDATE
                 SET data = EXCLUDED.data, updated_at = NOW()`,
              values
            );
            totalMigrated += placeholders.length;
          }
        }
        await client.query("COMMIT");
        console.log(`  - ${entity}: ${items.length} kayıt aktarıldı.`);
      } catch (err) {
        await client.query("ROLLBACK");
        throw err;
      }
    }

    console.log(`[migrate] Tamamlandı. Toplam ${totalMigrated} kayıt PostgreSQL'e aktarıldı.`);
  } finally {
    client.release();
    await pool.end();
  }
}

main().catch((err) => {
  console.error("[migrate] Beklenmeyen hata:", err);
  process.exit(1);
});
