import crypto from "node:crypto";
import { cookies } from "next/headers";
import { getCloudflareEnv } from "@/lib/cf-env";
import {
  getAdminById,
  getAdminByUsername,
  getPersistentSessionSecret,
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

async function getSessionSecret(): Promise<Buffer> {
  if (globalThis.__weddingSessionSecret) {
    return globalThis.__weddingSessionSecret;
  }
  const cfEnv = getCloudflareEnv();
  const envSecret =
    (typeof cfEnv?.ADMIN_SESSION_SECRET === "string" ? cfEnv.ADMIN_SESSION_SECRET.trim() : "") ||
    process.env.ADMIN_SESSION_SECRET?.trim();
  if (envSecret) {
    globalThis.__weddingSessionSecret = crypto.createHash("sha256").update(envSecret).digest();
    return globalThis.__weddingSessionSecret;
  }

  const persisted = await getPersistentSessionSecret();
  globalThis.__weddingSessionSecret = persisted;
  return persisted;
}

export async function signAdminToken(payload: SessionPayload): Promise<string> {
  const secret = await getSessionSecret();
  const body = Buffer.from(JSON.stringify(payload), "utf8").toString("base64url");
  const sig = crypto.createHmac("sha256", secret).update(body).digest("base64url");
  return `${body}.${sig}`;
}

export async function verifyAdminToken(
  token: string | undefined,
): Promise<{ id: number; username: string } | null> {
  if (!token) return null;
  const dotIdx = token.indexOf(".");
  if (dotIdx <= 0) return null;

  const body = token.slice(0, dotIdx);
  const sig = token.slice(dotIdx + 1);
  const secret = await getSessionSecret();
  const expectedSig = crypto.createHmac("sha256", secret).update(body).digest();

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

  const admin = await getAdminById(payload.uid);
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

export async function authenticateAdminCredentials(
  ip: string,
  username: string,
  password: string,
): Promise<
  { ok: true; token: string; username: string } | { ok: false; error: string; status: number }
> {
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

  const admin = await getAdminByUsername(username);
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
  const token = await signAdminToken({
    uid: admin.id,
    usr: admin.username,
    ver: admin.sessionVersion,
    exp: now + SESSION_TTL_SECONDS * 1000,
  });

  return { ok: true, token, username: admin.username };
}

export async function createTokenForAdmin(admin: {
  id: number;
  username: string;
  sessionVersion: number;
}): Promise<string> {
  return signAdminToken({
    uid: admin.id,
    usr: admin.username,
    ver: admin.sessionVersion,
    exp: Date.now() + SESSION_TTL_SECONDS * 1000,
  });
}
