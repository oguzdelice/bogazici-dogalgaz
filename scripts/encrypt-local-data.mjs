#!/usr/bin/env node
/**
 * data/gaspro-local.json içindeki tüm hassas PII alanlarını `.env.local` (veya
 * ortam değişkeni) içindeki ENCRYPTION_KEY ile AES-256-GCM olarak yerinde şifreler.
 * Zaten `enc:v1:` önekine sahip alanları tekrar şifrelemez (idempotent).
 */
import crypto from "crypto";
import fs from "fs";
import path from "path";

const ROOT = process.cwd();
const DATA_FILE = path.join(ROOT, "data", "gaspro-local.json");
const ENC_PREFIX = "enc:v1:";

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

function deriveKey(rawKey) {
  if (/^[0-9a-fA-F]{64}$/.test(rawKey)) {
    return Buffer.from(rawKey, "hex");
  }
  return crypto.createHash("sha256").update(rawKey, "utf8").digest();
}

function encryptField(value, keyBuf) {
  if (!value) return { value: "", status: "empty" };
  if (value.startsWith(ENC_PREFIX)) return { value, status: "already" };

  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", keyBuf, iv);
  const ciphertext = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    value: `${ENC_PREFIX}${iv.toString("base64")}:${tag.toString("base64")}:${ciphertext.toString("base64")}`,
    status: "encrypted",
  };
}

function main() {
  loadEnvFile(path.join(ROOT, ".env.local"));
  loadEnvFile(path.join(ROOT, ".env"));

  const rawKey = (process.env.ENCRYPTION_KEY || "").trim();
  if (!rawKey) {
    console.error("[encrypt-local-data] HATA: ENCRYPTION_KEY bulunamadı (.env.local veya ortam değişkeni gerekli).");
    process.exit(1);
  }

  if (!fs.existsSync(DATA_FILE)) {
    console.log("[encrypt-local-data] data/gaspro-local.json bulunamadı; işlem atlandı.");
    return;
  }

  const keyBuf = deriveKey(rawKey);
  const raw = fs.readFileSync(DATA_FILE, "utf-8");
  const data = JSON.parse(raw);

  let encryptedCount = 0;
  let alreadyEncryptedCount = 0;
  const entityStats = {};

  for (const [entity, fields] of Object.entries(ENTITY_SENSITIVE_FIELDS)) {
    const list = Array.isArray(data[entity]) ? data[entity] : [];
    let entEncrypted = 0;
    let entAlready = 0;

    for (const record of list) {
      if (!record || typeof record !== "object") continue;

      for (const field of fields) {
        if (typeof record[field] === "string" && record[field].length > 0) {
          const res = encryptField(record[field], keyBuf);
          record[field] = res.value;
          if (res.status === "encrypted") {
            encryptedCount++;
            entEncrypted++;
          } else if (res.status === "already") {
            alreadyEncryptedCount++;
            entAlready++;
          }
        }
      }

      if (entity === "customers" && Array.isArray(record.addresses)) {
        for (const addr of record.addresses) {
          if (!addr || typeof addr !== "object") continue;
          for (const addrField of CUSTOMER_ADDRESS_SENSITIVE_FIELDS) {
            if (typeof addr[addrField] === "string" && addr[addrField].length > 0) {
              const res = encryptField(addr[addrField], keyBuf);
              addr[addrField] = res.value;
              if (res.status === "encrypted") {
                encryptedCount++;
                entEncrypted++;
              } else if (res.status === "already") {
                alreadyEncryptedCount++;
                entAlready++;
              }
            }
          }
        }
      }
    }

    entityStats[entity] = { records: list.length, encrypted: entEncrypted, already: entAlready };
  }

  if (encryptedCount === 0) {
    console.log(
      `[encrypt-local-data] Tüm hassas alanlar zaten şifreli (${alreadyEncryptedCount} alan). Dosyaya yazılmadı.`
    );
    return;
  }

  const tmpFile = path.join(
    path.dirname(DATA_FILE),
    `.gaspro-local.enc.${process.pid}.${Date.now()}.tmp`
  );
  try {
    fs.writeFileSync(tmpFile, JSON.stringify(data, null, 2), "utf-8");
    fs.renameSync(tmpFile, DATA_FILE);
  } catch (err) {
    if (fs.existsSync(tmpFile)) {
      try {
        fs.unlinkSync(tmpFile);
      } catch {
        // ignore
      }
    }
    throw err;
  }

  console.log("[encrypt-local-data] Yerel veri dosyası başarıyla şifrelendi:");
  for (const [entity, st] of Object.entries(entityStats)) {
    console.log(
      `  - ${entity}: ${st.records} kayıt (${st.encrypted} yeni şifrelendi, ${st.already} zaten şifreliydi)`
    );
  }
  console.log(
    `[encrypt-local-data] Toplam: ${encryptedCount} yeni alan şifrelendi, ${alreadyEncryptedCount} alan zaten şifreliydi.`
  );
}

main();
