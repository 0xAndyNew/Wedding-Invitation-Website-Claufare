import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import type { ReadableStream as NodeReadableStream } from "node:stream/web";
import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { ensureDataDirectories, UPLOADS_DIR } from "@/lib/db";

const SAFE_UPLOAD_ID = /^[a-zA-Z0-9_-]{8,64}$/;
const ALLOWED_IMAGE_EXTS = new Set([
  ".jpg",
  ".jpeg",
  ".png",
  ".webp",
  ".gif",
  ".avif",
  ".bmp",
  ".svg",
]);
const ALLOWED_AUDIO_EXTS = new Set([
  ".mp3",
  ".m4a",
  ".aac",
  ".ogg",
  ".oga",
  ".wav",
  ".flac",
  ".webm",
  ".mp4",
]);

export async function POST(request: Request) {
  const session = await getAdminSession();
  if (!session) {
    return NextResponse.json({ error: "Chưa đăng nhập quản trị." }, { status: 401 });
  }

  try {
    ensureDataDirectories();
    const { searchParams } = new URL(request.url);
    const uploadId = searchParams.get("uploadId") ?? "";
    const chunkIndex = Number.parseInt(searchParams.get("chunkIndex") ?? "0", 10);
    const totalChunks = Number.parseInt(searchParams.get("totalChunks") ?? "1", 10);
    const kind = searchParams.get("kind") === "audio" ? "audio" : "images";
    const rawExt = (searchParams.get("ext") ?? "").toLowerCase();

    if (!SAFE_UPLOAD_ID.test(uploadId)) {
      return NextResponse.json({ error: "Mã phiên upload không hợp lệ." }, { status: 400 });
    }
    if (
      Number.isNaN(chunkIndex) ||
      Number.isNaN(totalChunks) ||
      chunkIndex < 0 ||
      totalChunks < 1 ||
      chunkIndex >= totalChunks
    ) {
      return NextResponse.json({ error: "Thông tin phân mảnh không hợp lệ." }, { status: 400 });
    }

    const allowedSet = kind === "audio" ? ALLOWED_AUDIO_EXTS : ALLOWED_IMAGE_EXTS;
    if (rawExt && !allowedSet.has(rawExt)) {
      return NextResponse.json(
        { error: "Định dạng file tải lên không được hỗ trợ." },
        { status: 400 },
      );
    }
    const ext = rawExt || (kind === "audio" ? ".mp3" : ".jpg");

    const tmpPath = path.join(UPLOADS_DIR, "tmp", `${uploadId}.part`);
    if (chunkIndex > 0 && !fs.existsSync(tmpPath)) {
      return NextResponse.json(
        { error: "Không tìm thấy phiên upload trước đó." },
        { status: 400 },
      );
    }

    if (request.body) {
      const writeFlags = chunkIndex === 0 ? "w" : "a";
      const fileStream = fs.createWriteStream(tmpPath, { flags: writeFlags });
      const nodeReadable = Readable.fromWeb(request.body as unknown as NodeReadableStream);
      await pipeline(nodeReadable, fileStream);
    } else if (chunkIndex === 0) {
      fs.writeFileSync(tmpPath, Buffer.alloc(0));
    }

    if (chunkIndex < totalChunks - 1) {
      return NextResponse.json({
        ok: true,
        done: false,
        chunkIndex,
      });
    }

    const finalFilename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const destPath = path.join(UPLOADS_DIR, kind, finalFilename);
    fs.renameSync(tmpPath, destPath);

    return NextResponse.json({
      ok: true,
      done: true,
      url: `/api/uploads/${kind}/${finalFilename}`,
    });
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi khi tải file lên máy chủ." },
      { status: 500 },
    );
  }
}
