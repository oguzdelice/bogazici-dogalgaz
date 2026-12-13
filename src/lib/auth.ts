import type { NextRequest } from "next/server";

export const SESSION_COOKIE_NAME = "bogazici_session";
export const SESSION_TTL_SECONDS = 8 * 60 * 60; // 8 hours

export interface SessionPayload {
  uid: number;
  username: string;
  fullName: string;
  role: "ADMIN" | "USER";
  exp: number;
}

const DEV_FALLBACK_SECRET = "bogazici-gaspro-local-dev-auth-secret-do-not-use-in-prod";
let warnedMissingSecret = false;

const textEncoder = new TextEncoder();
const textDecoder = new TextDecoder();

function getAuthSecret(): string {
  const envSecret = process.env.AUTH_SECRET?.trim();
  if (envSecret) {
    return envSecret;
  }
  const isProd = process.env.NODE_ENV === "production" || process.env.VERCEL === "1";
  if (isProd) {
    throw new Error("[auth] AUTH_SECRET ortam değişkeni üretim ortamında zorunludur.");
  }
  if (!warnedMissingSecret) {
    warnedMissingSecret = true;
    console.warn("[auth] AUTH_SECRET tanımlı değil; yalnızca yerel geliştirme için varsayılan anahtar kullanılıyor.");
  }
  return DEV_FALLBACK_SECRET;
}

function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "");
}

function base64UrlToBytes(input: string): Uint8Array {
  const base64 = input.replace(/-/g, "+").replace(/_/g, "/");
  const padLen = (4 - (base64.length % 4)) % 4;
  const padded = base64 + "=".repeat(padLen);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function importHmacKey(secret: string): Promise<CryptoKey> {
  return globalThis.crypto.subtle.importKey(
    "raw",
    textEncoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign", "verify"]
  );
}

export async function createSessionToken(
  payload: Omit<SessionPayload, "exp">
): Promise<string> {
  const secret = getAuthSecret();
  const fullPayload: SessionPayload = {
    uid: payload.uid,
    username: payload.username,
    fullName: payload.fullName,
    role: payload.role,
    exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS,
  };

  const encodedPayload = bytesToBase64Url(
    textEncoder.encode(JSON.stringify(fullPayload))
  );
  const key = await importHmacKey(secret);
  const signature = await globalThis.crypto.subtle.sign(
    "HMAC",
    key,
    textEncoder.encode(encodedPayload)
  );
  const encodedSig = bytesToBase64Url(new Uint8Array(signature));
  return `${encodedPayload}.${encodedSig}`;
}

export async function verifySessionToken(
  token: string
): Promise<SessionPayload | null> {
  if (!token || typeof token !== "string") {
    return null;
  }

  const parts = token.split(".");
  if (parts.length !== 2 || !parts[0] || !parts[1]) {
    return null;
  }

  const [encodedPayload, encodedSig] = parts;

  try {
    const secret = getAuthSecret();
    const key = await importHmacKey(secret);
    const sigBytes = base64UrlToBytes(encodedSig);
    const valid = await globalThis.crypto.subtle.verify(
      "HMAC",
      key,
      sigBytes as Uint8Array<ArrayBuffer>,
      textEncoder.encode(encodedPayload)
    );
    if (!valid) {
      return null;
    }

    const payloadJson = textDecoder.decode(base64UrlToBytes(encodedPayload));
    const parsed = JSON.parse(payloadJson) as Partial<SessionPayload>;

    if (
      typeof parsed.uid !== "number" ||
      typeof parsed.username !== "string" ||
      typeof parsed.fullName !== "string" ||
      (parsed.role !== "ADMIN" && parsed.role !== "USER") ||
      typeof parsed.exp !== "number"
    ) {
      return null;
    }

    if (parsed.exp <= Math.floor(Date.now() / 1000)) {
      return null;
    }

    return {
      uid: parsed.uid,
      username: parsed.username,
      fullName: parsed.fullName,
      role: parsed.role,
      exp: parsed.exp,
    };
  } catch {
    return null;
  }
}

export async function getSession(): Promise<SessionPayload | null> {
  const { cookies } = await import("next/headers");
  const cookieStore = await cookies();
  const token = cookieStore.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export async function getSessionFromRequest(
  req: NextRequest
): Promise<SessionPayload | null> {
  const token = req.cookies.get(SESSION_COOKIE_NAME)?.value;
  if (!token) {
    return null;
  }
  return verifySessionToken(token);
}

export function getClientIp(req: NextRequest): string {
  const forwarded = req.headers.get("x-forwarded-for");
  if (forwarded) {
    const first = forwarded.split(",")[0]?.trim();
    if (first) return first;
  }
  const realIp = req.headers.get("x-real-ip")?.trim();
  if (realIp) return realIp;
  return "unknown";
}
