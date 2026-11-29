import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { exportSqliteBackupBuffer, getAdminDashboardData } from "@/lib/db";

function escapeCsvCell(val: string | number | boolean): string {
  let s = String(val ?? "");
  if (typeof val === "string" && /^[=+\-@\t\r]/.test(s)) {
    s = `'${s}`;
  }
  if (s.includes(",") || s.includes('"') || s.includes("\n") || s.includes("\r")) {
    return `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

export async function GET(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập quản trị." }, { status: 401 });
  }

  const { searchParams } = new URL(request.url);
  const type = searchParams.get("type") ?? "db";

  if (type === "csv") {
    const data = getAdminDashboardData(session.username);
    const header = [
      "ID",
      "Tên Khách Mời",
      "Mối Quan Hệ",
      "Xác Nhận Tham Dự",
      "Số Lượng Khách",
      "Lời Chúc",
      "Đang Hiển Thị",
      "Thời Gian",
    ];
    const attendingMap: Record<string, string> = {
      yes: "Sẽ tham dự",
      maybe: "Đang sắp xếp",
      no: "Gửi lời chúc từ xa",
    };

    const lines = [
      header.map(escapeCsvCell).join(","),
      ...data.wishes.map((w) =>
        [
          w.dbId,
          w.guestName,
          w.relation,
          attendingMap[w.attending] ?? w.attending,
          w.guestCount,
          w.message,
          w.isVisible ? "Hiển thị" : "Đang ẩn",
          w.createdIso || w.createdAt,
        ]
          .map(escapeCsvCell)
          .join(","),
      ),
    ];

    const csvContent = `\uFEFF${lines.join("\r\n")}`;
    return new Response(csvContent, {
      status: 200,
      headers: {
        "Content-Type": "text/csv; charset=utf-8",
        "Content-Disposition": 'attachment; filename="danh-sach-khach-rsvp.csv"',
      },
    });
  }

  const fileBuf = exportSqliteBackupBuffer();
  const dateTag = new Date().toISOString().slice(0, 10);
  return new Response(new Uint8Array(fileBuf), {
    status: 200,
    headers: {
      "Content-Type": "application/x-sqlite3",
      "Content-Length": String(fileBuf.length),
      "Content-Disposition": `attachment; filename="wedding-backup-${dateTag}.db"`,
    },
  });
}
