import { NextResponse } from "next/server";
import { getAdminSession } from "@/lib/auth";
import { handleChunkUpload } from "@/lib/storage";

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

    return await handleChunkUpload(
      { uploadId, chunkIndex, totalChunks, kind, ext },
      request,
    );
  } catch (err) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : "Lỗi khi tải file lên máy chủ." },
      { status: 500 },
    );
  }
}
