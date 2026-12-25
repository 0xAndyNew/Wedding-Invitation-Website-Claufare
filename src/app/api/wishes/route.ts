import { NextResponse } from "next/server";
import { getClientIp } from "@/lib/auth";
import { insertGuestWish, readPublicWishes } from "@/lib/db";

declare global {
  var __weddingWishRateLimit: Map<string, { count: number; resetAt: number }> | undefined;
}

const WISH_WINDOW_MS = 60 * 1000;
const WISH_MAX_PER_WINDOW = 8;

function checkWishRateLimit(ip: string): boolean {
  if (!globalThis.__weddingWishRateLimit) {
    globalThis.__weddingWishRateLimit = new Map();
  }
  const map = globalThis.__weddingWishRateLimit;
  const now = Date.now();
  if (map.size > 2000) {
    for (const [k, v] of map) {
      if (v.resetAt <= now) map.delete(k);
    }
  }
  const rec = map.get(ip);
  if (!rec || rec.resetAt <= now) {
    map.set(ip, { count: 1, resetAt: now + WISH_WINDOW_MS });
    return true;
  }
  if (rec.count >= WISH_MAX_PER_WINDOW) {
    return false;
  }
  rec.count += 1;
  return true;
}

export async function GET() {
  const wishes = await readPublicWishes();
  return NextResponse.json({ wishes });
}

export async function POST(request: Request) {
  try {
    const ip = getClientIp(request);
    if (!checkWishRateLimit(ip)) {
      return NextResponse.json(
        { error: "Bạn gửi lời chúc quá nhanh. Vui lòng thử lại sau ít phút." },
        { status: 429 },
      );
    }

    const body = (await request.json()) as {
      guestName?: unknown;
      relation?: unknown;
      attending?: unknown;
      guestCount?: unknown;
      message?: unknown;
    } | null;

    if (!body || typeof body !== "object") {
      return NextResponse.json(
        { error: "Dữ liệu gửi lên không hợp lệ." },
        { status: 400 },
      );
    }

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
    const parsedCount = Number(body.guestCount ?? 1);

    const wish = await insertGuestWish({
      guestName: guestName.slice(0, 120),
      relation: String(body.relation ?? "Khách mời").slice(0, 120),
      attending,
      guestCount: Number.isFinite(parsedCount) ? parsedCount : 1,
      message: message.slice(0, 1500),
    });

    return NextResponse.json({ ok: true, wish });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Không thể lưu lời chúc lúc này." },
      { status: 500 },
    );
  }
}
