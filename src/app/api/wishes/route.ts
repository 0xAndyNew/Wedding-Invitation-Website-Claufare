import { NextResponse } from "next/server";
import { insertGuestWish, readPublicWishes } from "@/lib/db";

export async function GET() {
  const wishes = readPublicWishes();
  return NextResponse.json({ wishes });
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      guestName?: string;
      relation?: string;
      attending?: string;
      guestCount?: number;
      message?: string;
    };

    const guestName = String(body.guestName ?? "").trim();
    const message = String(body.message ?? "").trim();

    if (!guestName || !message) {
      return NextResponse.json(
        { error: "Vui lòng nhập tên và lời chúc." },
        { status: 400 },
      );
    }

    const attending =
      body.attending === "maybe" || body.attending === "no" ? body.attending : "yes";

    const wish = insertGuestWish({
      guestName: guestName.slice(0, 120),
      relation: String(body.relation ?? "Khách mời").slice(0, 120),
      attending,
      guestCount: Number(body.guestCount ?? 1),
      message: message.slice(0, 1500),
    });

    return NextResponse.json({ ok: true, wish });
  } catch {
    return NextResponse.json(
      { error: "Không thể lưu lời chúc lúc này." },
      { status: 500 },
    );
  }
}
