import { NextResponse } from "next/server";
import {
  ADMIN_COOKIE_NAME,
  buildSessionCookieOptions,
  createTokenForAdmin,
  getAdminSession,
} from "@/lib/auth";
import { getAdminById, updateAdminAccount, verifyPassword } from "@/lib/db";

export async function PUT(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập quản trị." }, { status: 401 });
  }

  try {
    const body = (await request.json()) as {
      currentPassword?: string;
      newUsername?: string;
      newPassword?: string;
    };

    const currentPassword = String(body.currentPassword ?? "");
    const newUsername = String(body.newUsername ?? "").trim();
    const newPassword = String(body.newPassword ?? "").trim();

    const admin = await getAdminById(session.id);
    if (!admin || !verifyPassword(currentPassword, admin.passwordHash)) {
      return NextResponse.json(
        { error: "Mật khẩu hiện tại không chính xác." },
        { status: 400 },
      );
    }

    if (newPassword && newPassword.length < 6) {
      return NextResponse.json(
        { error: "Mật khẩu mới cần ít nhất 6 ký tự." },
        { status: 400 },
      );
    }

    const updated = await updateAdminAccount(
      session.id,
      newUsername || admin.username,
      newPassword,
    );
    const freshToken = await createTokenForAdmin(updated);

    const response = NextResponse.json({ ok: true, username: updated.username });
    response.cookies.set(
      ADMIN_COOKIE_NAME,
      freshToken,
      buildSessionCookieOptions(request),
    );
    return response;
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không thể cập nhật tài khoản." },
      { status: 500 },
    );
  }
}
