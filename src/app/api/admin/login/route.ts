import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  authenticateAdminCredentials,
  buildSessionCookieOptions,
  getClientIp,
} from "@/lib/auth";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as { username?: string; password?: string };
    const username = String(body.username ?? "").trim();
    const password = String(body.password ?? "");

    if (!username || !password) {
      return NextResponse.json(
        { error: "Vui lòng nhập đầy đủ tài khoản và mật khẩu." },
        { status: 400 },
      );
    }

    const ip = getClientIp(request);
    const result = await authenticateAdminCredentials(ip, username, password);
    if (!result.ok) {
      return NextResponse.json({ error: result.error }, { status: result.status });
    }

    const response = NextResponse.json({ ok: true, username: result.username });
    response.cookies.set(
      ADMIN_COOKIE_NAME,
      result.token,
      buildSessionCookieOptions(request),
    );
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi xử lý đăng nhập." },
      { status: 500 },
    );
  }
}
