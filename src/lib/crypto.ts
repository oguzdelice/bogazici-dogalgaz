import crypto from "crypto";
import type { GasProData } from "@/types/gaspro";

const ENC_PREFIX = "enc:v1:";
const SCRYPT_PREFIX = "scrypt:v1:";
const DEV_FALLBACK_SECRET = "gaspro-local-dev-encryption-key-do-not-use-in-prod";

let devFallbackWarned = false;
let decryptFailureWarned = false;
let cachedRawKey: string | null = null;
let cachedDerivedKey: Buffer | null = null;

function getEncryptionKey(): Buffer {
  const raw = process.env.ENCRYPTION_KEY?.trim() ?? "";
  if (cachedDerivedKey && cachedRawKey === raw) {
    return cachedDerivedKey;
  }

  let keyBuf: Buffer;
  if (!raw) {
    if (process.env.VERCEL === "1" || process.env.NODE_ENV === "production") {
      throw new Error(
        "ENCRYPTION_KEY ortam değişkeni production/Vercel ortamında zorunludur."
      );
    }
    if (!devFallbackWarned) {
      devFallbackWarned = true;
      console.warn(
        "[crypto] ENCRYPTION_KEY tanımlı değil; yerel geliştirme için sabit fallback anahtar kullanılıyor. Production ortamında mutlaka ENCRYPTION_KEY tanımlayın."
      );
    }
    keyBuf = crypto.createHash("sha256").update(DEV_FALLBACK_SECRET, "utf8").digest();
  } else if (/^[0-9a-fA-F]{64}$/.test(raw)) {
    keyBuf = Buffer.from(raw, "hex");
  } else {
    keyBuf = crypto.createHash("sha256").update(raw, "utf8").digest();
  }

  cachedRawKey = raw;
  cachedDerivedKey = keyBuf;
  return keyBuf;
}

export function encryptField(value: string): string {
  if (!value) return "";
  if (value.startsWith(ENC_PREFIX)) return value;

  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", key, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();

  return `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`;
}

export function decryptField(value: string): string {
  if (!value || !value.startsWith(ENC_PREFIX)) return value;

  try {
    const payload = value.slice(ENC_PREFIX.length);
    const parts = payload.split(":");
    if (parts.length !== 3) {
      return "";
    }
    const [ivB64, tagB64, cipherB64] = parts;
    const iv = Buffer.from(ivB64, "base64");
    const tag = Buffer.from(tagB64, "base64");
    const ciphertext = Buffer.from(cipherB64, "base64");

    const key = getEncryptionKey();
    const decipher = crypto.createDecipheriv("aes-256-gcm", key, iv);
    decipher.setAuthTag(tag);
    const plaintext = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
    return plaintext.toString("utf8");
  } catch (err) {
    if (!decryptFailureWarned) {
      decryptFailureWarned = true;
      console.error("[crypto] Şifreli alan çözülemedi (ENCRYPTION_KEY uyuşmuyor veya veri bozuk olabilir):", err);
    }
    return "";
  }
}

const ENTITY_SENSITIVE_FIELDS: Record<string, readonly string[]> = {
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

const CUSTOMER_ADDRESS_SENSITIVE_FIELDS = ["telefon", "aboneNo"] as const;

function transformEntityRecord<T extends Record<string, unknown>>(
  entity: string,
  record: T,
  fn: (val: string) => string
): T {
  const fields = ENTITY_SENSITIVE_FIELDS[entity];
  if (!fields) {
    return record;
  }

  const copy: Record<string, unknown> = { ...record };

  for (const field of fields) {
    const val = copy[field];
    if (typeof val === "string" && val.length > 0) {
      copy[field] = fn(val);
    }
  }

  if (entity === "customers" && Array.isArray(copy.addresses)) {
    copy.addresses = copy.addresses.map((addr) => {
      if (!addr || typeof addr !== "object") return addr;
      const addrCopy: Record<string, unknown> = { ...(addr as Record<string, unknown>) };
      for (const addrField of CUSTOMER_ADDRESS_SENSITIVE_FIELDS) {
        const val = addrCopy[addrField];
        if (typeof val === "string" && val.length > 0) {
          addrCopy[addrField] = fn(val);
        }
      }
      return addrCopy;
    });
  }

  return copy as T;
}

export function encryptEntityRecord<T extends Record<string, unknown>>(
  entity: string,
  record: T
): T {
  return transformEntityRecord(entity, record, encryptField);
}

export function decryptEntityRecord<T extends Record<string, unknown>>(
  entity: string,
  record: T
): T {
  return transformEntityRecord(entity, record, decryptField);
}

export function encryptDataset(data: GasProData): GasProData {
  return {
    ...data,
    customers: (data.customers ?? []).map((c) =>
      encryptEntityRecord("customers", c as unknown as Record<string, unknown>)
    ) as unknown as GasProData["customers"],
    companies: (data.companies ?? []).map((c) =>
      encryptEntityRecord("companies", c as unknown as Record<string, unknown>)
    ) as unknown as GasProData["companies"],
    sales: (data.sales ?? []).map((s) =>
      encryptEntityRecord("sales", s as unknown as Record<string, unknown>)
    ) as unknown as GasProData["sales"],
  };
}

export function decryptDataset(data: GasProData): GasProData {
  return {
    ...data,
    customers: (data.customers ?? []).map((c) =>
      decryptEntityRecord("customers", c as unknown as Record<string, unknown>)
    ) as unknown as GasProData["customers"],
    companies: (data.companies ?? []).map((c) =>
      decryptEntityRecord("companies", c as unknown as Record<string, unknown>)
    ) as unknown as GasProData["companies"],
    sales: (data.sales ?? []).map((s) =>
      decryptEntityRecord("sales", s as unknown as Record<string, unknown>)
    ) as unknown as GasProData["sales"],
  };
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16);
  const derived = crypto.scryptSync(password, salt, 64);
  return `${SCRYPT_PREFIX}${salt.toString("hex")}:${derived.toString("hex")}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  if (!storedHash || !storedHash.startsWith(SCRYPT_PREFIX)) {
    return false;
  }
  try {
    const payload = storedHash.slice(SCRYPT_PREFIX.length);
    const parts = payload.split(":");
    if (parts.length !== 2) return false;
    const [saltHex, hashHex] = parts;
    if (!saltHex || !hashHex) return false;

    const salt = Buffer.from(saltHex, "hex");
    const expected = Buffer.from(hashHex, "hex");
    const derived = crypto.scryptSync(password, salt, expected.length);

    if (derived.length !== expected.length) return false;
    return crypto.timingSafeEqual(derived, expected);
  } catch {
    return false;
  }
}
