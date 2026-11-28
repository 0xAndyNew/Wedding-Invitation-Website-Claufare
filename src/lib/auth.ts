import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { cookies } from "next/headers";
import {
  DATA_DIR,
  ensureDataDirectories,
  getAdminById,
  getAdminByUsername,
  verifyPassword,
} from "@/lib/db";

export const ADMIN_COOKIE_NAME = "wedding_admin_session";
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7; // 7 days

interface SessionPayload {
  uid: number;
  usr: string;
  ver: number;
  exp: number;
}

declare global {
  var __weddingSessionSecret: Buffer | undefined;
  var __weddingLoginAttempts: Map<string, { count: number; blockedUntil: number }> | undefined;
}

function getSessionSecret(): Buffer {
  if (globalThis.__weddingSessionSecret) {
    return globalThis.__weddingSessionSecret;
  }
  const envSecret = process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) {
    globalThis.__weddingSessionSecret = crypto.createHash("sha256").update(envSecret).digest();
    return globalThis.__weddingSessionSecret;
  }

  ensureDataDirectories();
  const secretFile = path.join(DATA_DIR, ".session-secret");
  if (fs.existsSync(secretFile)) {
    const hex = fs.readFileSync(secretFile, "utf8").trim();
    if (hex.length >= 64) {
      globalThis.__weddingSessionSecret = Buffer.from(hex, "hex");
      return globalThis.__weddingSessionSecret;
    }
  }

  const generated = crypto.randomBytes(32);
  fs.writeFileSync(secretFile, generated.toString("hex"), { encoding: "utf8", mode: 0o600 });
  globalThis.__weddingSessionSecret = generated;
  return generated;
}

export function signAdminToken(payload: SessionPayload): string {
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest("base64url");
  return `${body}.${sig}`;
}

export function verifyAdminToken(token: string | undefined): { id: number; username: string } | null {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const expectedSig = crypto
    .createHmac("sha256", getSessionSecret())
    .update(body)
    .digest();

  let actualSig: Buffer;
  try {
    actualSig = Buffer.from(sig, "base64url");
  } catch {
    return null;
  }

  if (actualSig.length !== expectedSig.length) return null;
  if (!crypto.timingSafeEqual(actualSig, expectedSig)) return null;

  let payload: SessionPayload;
  try {
    payload = JSON.parse(Buffer.from(body, "base64url").toString("utf8")) as SessionPayload;
  } catch {
    return null;
  }

  if (!payload || typeof payload.uid !== "number" || typeof payload.exp !== "number") {
    return null;
  }
  if (Date.now() > payload.exp) return null;

  const admin = getAdminById(payload.uid);
  if (!admin || admin.sessionVersion !== payload.ver) return null;

  return { id: admin.id, username: admin.username };
}

export async function getAdminSession(): Promise<{ id: number; username: string } | null> {
  const store = await cookies();
  const token = store.get(ADMIN_COOKIE_NAME)?.value;
  return verifyAdminToken(token);
}

export function isHttpsRequest(request: Request): boolean {
  const forwardedProto = request.headers.get("x-forwarded-proto");
  if (forwardedProto) {
    return forwardedProto.split(",")[0].trim().toLowerCase() === "https";
  }
  return request.url.startsWith("https://");
}

export function buildSessionCookieOptions(request: Request) {
  return {
    httpOnly: true,
    secure: isHttpsRequest(request),
    sameSite: "lax" as const,
    path: "/",
    maxAge: SESSION_TTL_SECONDS,
  };
}

function getAttemptsMap() {
  if (!globalThis.__weddingLoginAttempts) {
    globalThis.__weddingLoginAttempts = new Map();
  }
  return globalThis.__weddingLoginAttempts;
}

export function getClientIp(request: Request): string {
  return (
    request.headers.get("cf-connecting-ip") ||
    request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "local"
  );
}

export function authenticateAdminCredentials(
  ip: string,
  username: string,
  password: string,
): { ok: true; token: string; username: string } | { ok: false; error: string; status: number } {
  const map = getAttemptsMap();
  const now = Date.now();
  const rec = map.get(ip);

  if (rec && rec.blockedUntil > now) {
    const remainSec = Math.ceil((rec.blockedUntil - now) / 1000);
    return {
      ok: false,
      error: `Đăng nhập sai quá nhiều lần. Vui lòng thử lại sau ${remainSec} giây.`,
      status: 429,
    };
  }

  const admin = getAdminByUsername(username);
  if (!admin || !verifyPassword(password, admin.passwordHash)) {
    const nextCount = (rec?.count ?? 0) + 1;
    const blockedUntil = nextCount >= 10 ? now + 3 * 60 * 1000 : 0;
    map.set(ip, { count: nextCount >= 10 ? 0 : nextCount, blockedUntil });
    return {
      ok: false,
      error: "Tài khoản hoặc mật khẩu không chính xác.",
      status: 401,
    };
  }

  map.delete(ip);
  const token = signAdminToken({
    uid: admin.id,
    usr: admin.username,
    ver: admin.sessionVersion,
    exp: now + SESSION_TTL_SECONDS * 1000,
  });

  return { ok: true, token, username: admin.username };
}

export function createTokenForAdmin(admin: {
  id: number;
  username: string;
  sessionVersion: number;
}): string {
  return signAdminToken({
    uid: admin.id,
    usr: admin.username,
    ver: admin.sessionVersion,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
}
