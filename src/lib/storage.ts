import crypto from "node:crypto";
import path from "node:path";
import { NextResponse } from "next/server";
import {
  type D1Database,
  getCloudflareEnv,
  isCloudflareWorkersRuntime,
  type R2Bucket,
  type R2UploadedPart,
} from "@/lib/cf-env";
import { ensureD1Ready } from "@/lib/db-d1";

const MIME_BY_EXT: Record<string, string> = {
  ".jpg": "image/jpeg",
  ".jpeg": "image/jpeg",
  ".png": "image/png",
  ".webp": "image/webp",
  ".gif": "image/gif",
  ".avif": "image/avif",
  ".svg": "image/svg+xml",
  ".bmp": "image/bmp",
  ".mp3": "audio/mpeg",
  ".m4a": "audio/mp4",
  ".aac": "audio/aac",
  ".ogg": "audio/ogg",
  ".oga": "audio/ogg",
  ".wav": "audio/wav",
  ".flac": "audio/flac",
  ".webm": "audio/webm",
  ".mp4": "video/mp4",
};

const D1_SUBCHUNK_BYTES = 512 * 1024; // 512 KiB per D1 row (safe under 1 MiB D1 row limit)
const D1_MAX_FILE_BYTES = 25 * 1024 * 1024; // 25 MiB cap for D1 fallback (bind R2 for unlimited)

export interface UploadChunkParams {
  uploadId: string;
  chunkIndex: number;
  totalChunks: number;
  kind: "images" | "audio";
  ext: string;
}

function getMimeForExt(ext: string): string {
  return MIME_BY_EXT[ext.toLowerCase()] ?? "application/octet-stream";
}

function getSecurityHeaders(contentType: string): Record<string, string> {
  const headers: Record<string, string> = {
    "X-Content-Type-Options": "nosniff",
  };
  if (contentType === "image/svg+xml" || contentType === "application/octet-stream") {
    headers["Content-Security-Policy"] =
      "default-src 'none'; img-src 'self' data:; style-src 'unsafe-inline'; sandbox";
  }
  return headers;
}

function toUint8Array(value: unknown): Uint8Array {
  if (value instanceof Uint8Array) return value;
  if (value instanceof ArrayBuffer) return new Uint8Array(value);
  if (Array.isArray(value)) return new Uint8Array(value);
  return new Uint8Array(0);
}

function parseByteRange(
  rangeHeader: string | null,
  total: number,
): { valid: true; start: number; end: number } | { valid: false } | null {
  if (!rangeHeader || !rangeHeader.startsWith("bytes=")) return null;
  const [startStr, endStr] = rangeHeader.replace("bytes=", "").split("-");
  const start = Number.parseInt(startStr, 10);
  const end = endStr ? Number.parseInt(endStr, 10) : total - 1;
  if (Number.isNaN(start) || Number.isNaN(end) || start < 0 || end >= total || start > end) {
    return { valid: false };
  }
  return { valid: true, start, end };
}

function sanitizeSlugKey(slug: string[]): string | null {
  if (!Array.isArray(slug) || slug.length !== 2) return null;
  const [kind, filename] = slug;
  if (kind !== "images" && kind !== "audio") return null;
  if (!filename || filename.includes("..") || filename.includes("/") || filename.includes("\\")) {
    return null;
  }
  return `${kind}/${filename}`;
}

interface R2SessionMeta {
  objectKey: string;
  r2UploadId: string;
  parts: R2UploadedPart[];
}

async function uploadChunkToR2(
  bucket: R2Bucket,
  params: UploadChunkParams,
  request: Request,
): Promise<NextResponse> {
  const { uploadId, chunkIndex, totalChunks, kind, ext } = params;
  const contentType = getMimeForExt(ext);
  const bytes = new Uint8Array(await request.arrayBuffer());

  if (totalChunks === 1) {
    const finalFilename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const objectKey = `${kind}/${finalFilename}`;
    await bucket.put(objectKey, bytes, {
      httpMetadata: {
        contentType,
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
    return NextResponse.json({
      ok: true,
      done: true,
      url: `/api/uploads/${objectKey}`,
    });
  }

  const metaKey = `_tmp/${uploadId}.json`;
  let meta: R2SessionMeta;

  if (chunkIndex === 0) {
    const finalFilename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
    const objectKey = `${kind}/${finalFilename}`;
    const mpu = await bucket.createMultipartUpload(objectKey, {
      httpMetadata: {
        contentType,
        cacheControl: "public, max-age=31536000, immutable",
      },
    });
    meta = { objectKey, r2UploadId: mpu.uploadId, parts: [] };
  } else {
    const existing = await bucket.get(metaKey);
    if (!existing) {
      return NextResponse.json(
        { error: "Không tìm thấy phiên upload trước đó." },
        { status: 400 },
      );
    }
    meta = JSON.parse(await existing.text()) as R2SessionMeta;
  }

  const mpu = bucket.resumeMultipartUpload(meta.objectKey, meta.r2UploadId);
  const uploadedPart = await mpu.uploadPart(chunkIndex + 1, bytes);
  meta.parts = [...meta.parts.filter((p) => p.partNumber !== uploadedPart.partNumber), uploadedPart];

  if (chunkIndex < totalChunks - 1) {
    await bucket.put(metaKey, JSON.stringify(meta), {
      httpMetadata: { contentType: "application/json" },
    });
    return NextResponse.json({ ok: true, done: false, chunkIndex });
  }

  meta.parts.sort((a, b) => a.partNumber - b.partNumber);
  await mpu.complete(meta.parts);
  await bucket.delete(metaKey).catch(() => {});

  return NextResponse.json({
    ok: true,
    done: true,
    url: `/api/uploads/${meta.objectKey}`,
  });
}

async function uploadChunkToD1(
  db: D1Database,
  params: UploadChunkParams,
  request: Request,
): Promise<NextResponse> {
  await ensureD1Ready(db);
  const { uploadId, chunkIndex, totalChunks, kind, ext } = params;
  const contentType = getMimeForExt(ext);
  const bytes = new Uint8Array(await request.arrayBuffer());

  if (chunkIndex > 0) {
    const prev = await db
      .prepare("SELECT COUNT(*) as c FROM upload_sessions WHERE upload_id = ?")
      .bind(uploadId)
      .first<{ c: number }>();
    if (!prev || Number(prev.c) === 0) {
      return NextResponse.json(
        { error: "Không tìm thấy phiên upload trước đó." },
        { status: 400 },
      );
    }
  } else {
    await db.prepare("DELETE FROM upload_sessions WHERE upload_id = ?").bind(uploadId).run();
  }

  // Insert incoming chunk as <= 512 KiB slices
  const insertStmts = [];
  let subIndex = 0;
  for (let offset = 0; offset < bytes.byteLength || (bytes.byteLength === 0 && subIndex === 0); offset += D1_SUBCHUNK_BYTES) {
    const slice = bytes.slice(offset, Math.min(bytes.byteLength, offset + D1_SUBCHUNK_BYTES));
    insertStmts.push(
      db
        .prepare(
          "INSERT OR REPLACE INTO upload_sessions (upload_id, chunk_index, sub_index, data) VALUES (?, ?, ?, ?)",
        )
        .bind(uploadId, chunkIndex, subIndex, slice),
    );
    subIndex += 1;
    if (bytes.byteLength === 0) break;
  }

  // Execute in small batches to stay well within D1 request size limits
  for (let i = 0; i < insertStmts.length; i += 4) {
    await db.batch(insertStmts.slice(i, i + 4));
  }

  if (chunkIndex < totalChunks - 1) {
    return NextResponse.json({ ok: true, done: false, chunkIndex });
  }

  // Finalize: verify size and assemble normalized 512 KiB chunks into uploaded_files + uploaded_file_chunks
  const sessionSizeRow = await db
    .prepare("SELECT COALESCE(SUM(LENGTH(data)), 0) as total FROM upload_sessions WHERE upload_id = ?")
    .bind(uploadId)
    .first<{ total: number }>();
  const totalSize = Number(sessionSizeRow?.total ?? 0);

  if (totalSize > D1_MAX_FILE_BYTES) {
    await db.prepare("DELETE FROM upload_sessions WHERE upload_id = ?").bind(uploadId).run();
    return NextResponse.json(
      {
        error:
          "File vượt quá giới hạn 25 MB khi lưu qua D1. Hãy gắn thêm Cloudflare R2 (binding: UPLOADS_BUCKET) để tải file dung lượng lớn.",
      },
      { status: 413 },
    );
  }

  const finalFilename = `${Date.now()}-${crypto.randomBytes(6).toString("hex")}${ext}`;
  const pathKey = `${kind}/${finalFilename}`;

  const rowsRes = await db
    .prepare(
      "SELECT data FROM upload_sessions WHERE upload_id = ? ORDER BY chunk_index ASC, sub_index ASC",
    )
    .bind(uploadId)
    .all<{ data: unknown }>();

  const combined = new Uint8Array(totalSize);
  let cursor = 0;
  for (const row of rowsRes.results) {
    const part = toUint8Array(row.data);
    combined.set(part, cursor);
    cursor += part.byteLength;
  }

  const finalChunkCount = Math.max(1, Math.ceil(totalSize / D1_SUBCHUNK_BYTES));
  await db
    .prepare(
      "INSERT INTO uploaded_files (path_key, content_type, size, chunk_count, created_at) VALUES (?, ?, ?, ?, ?)",
    )
    .bind(pathKey, contentType, totalSize, finalChunkCount, new Date().toISOString())
    .run();

  const fileChunkStmts = [];
  for (let i = 0; i < finalChunkCount; i++) {
    const start = i * D1_SUBCHUNK_BYTES;
    const end = Math.min(totalSize, start + D1_SUBCHUNK_BYTES);
    const slice = combined.slice(start, end);
    fileChunkStmts.push(
      db
        .prepare("INSERT INTO uploaded_file_chunks (path_key, chunk_index, data) VALUES (?, ?, ?)")
        .bind(pathKey, i, slice),
    );
  }
  for (let i = 0; i < fileChunkStmts.length; i += 4) {
    await db.batch(fileChunkStmts.slice(i, i + 4));
  }

  await db.prepare("DELETE FROM upload_sessions WHERE upload_id = ?").bind(uploadId).run();

  return NextResponse.json({
    ok: true,
    done: true,
    url: `/api/uploads/${pathKey}`,
  });
}

async function uploadChunkToLocalFs(
  params: UploadChunkParams,
  request: Request,
): Promise<NextResponse> {
  const fs = await import("node:fs");
  const { Readable } = await import("node:stream");
  const { pipeline } = await import("node:stream/promises");
  const { ensureDataDirectories, UPLOADS_DIR } = await import("@/lib/db-sqlite");

  ensureDataDirectories();
  const { uploadId, chunkIndex, totalChunks, kind, ext } = params;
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
    const nodeReadable = Readable.fromWeb(
      request.body as unknown as import("node:stream/web").ReadableStream,
    );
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
}

export async function handleChunkUpload(
  params: UploadChunkParams,
  request: Request,
): Promise<NextResponse> {
  const cfEnv = getCloudflareEnv();
  if (cfEnv?.UPLOADS_BUCKET) {
    return uploadChunkToR2(cfEnv.UPLOADS_BUCKET, params, request);
  }
  if (cfEnv?.DB) {
    return uploadChunkToD1(cfEnv.DB, params, request);
  }
  if (isCloudflareWorkersRuntime()) {
    return NextResponse.json(
      {
        error:
          "Chưa cấu hình lưu trữ Cloudflare (D1 'DB' hoặc R2 'UPLOADS_BUCKET'). Vui lòng gắn binding trong wrangler.jsonc.",
      },
      { status: 503 },
    );
  }
  return uploadChunkToLocalFs(params, request);
}

async function serveFromR2(
  bucket: R2Bucket,
  objectKey: string,
  request: Request,
): Promise<Response> {
  const head = await bucket.head(objectKey);
  if (!head) return new Response("Not Found", { status: 404 });

  const total = head.size;
  const contentType = head.httpMetadata?.contentType || getMimeForExt(path.extname(objectKey));
  const securityHeaders = getSecurityHeaders(contentType);
  const parsedRange = parseByteRange(request.headers.get("range"), total);

  if (parsedRange && !parsedRange.valid) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${total}`, ...securityHeaders },
    });
  }

  if (parsedRange && parsedRange.valid) {
    const chunkLength = parsedRange.end - parsedRange.start + 1;
    const obj = await bucket.get(objectKey, {
      range: { offset: parsedRange.start, length: chunkLength },
    });
    if (!obj) return new Response("Not Found", { status: 404 });
    return new Response(obj.body, {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(chunkLength),
        "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${total}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
        ...securityHeaders,
      },
    });
  }

  const obj = await bucket.get(objectKey);
  if (!obj) return new Response("Not Found", { status: 404 });
  return new Response(obj.body, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(total),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
      ...securityHeaders,
    },
  });
}

async function serveFromD1(
  db: D1Database,
  pathKey: string,
  request: Request,
): Promise<Response> {
  await ensureD1Ready(db);
  const meta = await db
    .prepare("SELECT content_type, size, chunk_count FROM uploaded_files WHERE path_key = ?")
    .bind(pathKey)
    .first<{ content_type: string; size: number; chunk_count: number }>();

  if (!meta) return new Response("Not Found", { status: 404 });

  const total = Number(meta.size);
  const contentType = meta.content_type || getMimeForExt(path.extname(pathKey));
  const securityHeaders = getSecurityHeaders(contentType);
  const parsedRange = parseByteRange(request.headers.get("range"), total);

  if (parsedRange && !parsedRange.valid) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${total}`, ...securityHeaders },
    });
  }

  const start = parsedRange && parsedRange.valid ? parsedRange.start : 0;
  const end = parsedRange && parsedRange.valid ? parsedRange.end : Math.max(0, total - 1);
  const outputLength = total === 0 ? 0 : end - start + 1;

  const firstChunkIdx = Math.floor(start / D1_SUBCHUNK_BYTES);
  const lastChunkIdx = total === 0 ? 0 : Math.floor(end / D1_SUBCHUNK_BYTES);

  const chunksRes = await db
    .prepare(
      "SELECT chunk_index, data FROM uploaded_file_chunks WHERE path_key = ? AND chunk_index >= ? AND chunk_index <= ? ORDER BY chunk_index ASC",
    )
    .bind(pathKey, firstChunkIdx, lastChunkIdx)
    .all<{ chunk_index: number; data: unknown }>();

  const out = new Uint8Array(outputLength);
  let outOffset = 0;

  for (const row of chunksRes.results) {
    const chunkBytes = toUint8Array(row.data);
    const chunkStartGlobal = Number(row.chunk_index) * D1_SUBCHUNK_BYTES;
    const sliceStart = Math.max(0, start - chunkStartGlobal);
    const sliceEnd = Math.min(chunkBytes.byteLength, end - chunkStartGlobal + 1);
    if (sliceEnd > sliceStart) {
      out.set(chunkBytes.subarray(sliceStart, sliceEnd), outOffset);
      outOffset += sliceEnd - sliceStart;
    }
  }

  const headers: Record<string, string> = {
    "Content-Type": contentType,
    "Content-Length": String(outputLength),
    "Accept-Ranges": "bytes",
    "Cache-Control": "public, max-age=31536000, immutable",
    ...securityHeaders,
  };

  if (parsedRange && parsedRange.valid) {
    headers["Content-Range"] = `bytes ${start}-${end}/${total}`;
    return new Response(out, { status: 206, headers });
  }

  return new Response(out, { status: 200, headers });
}

async function serveFromLocalFs(slug: string[], request: Request): Promise<Response> {
  const fs = await import("node:fs");
  const { Readable } = await import("node:stream");
  const { UPLOADS_DIR } = await import("@/lib/db-sqlite");

  const rootDir = path.resolve(UPLOADS_DIR);
  const targetPath = path.resolve(rootDir, ...slug);

  if (!targetPath.startsWith(rootDir + path.sep)) {
    return new Response("Forbidden", { status: 403 });
  }

  let stat: import("node:fs").Stats;
  try {
    stat = fs.statSync(targetPath);
    if (!stat.isFile()) {
      return new Response("Not Found", { status: 404 });
    }
  } catch {
    return new Response("Not Found", { status: 404 });
  }

  const contentType = getMimeForExt(path.extname(targetPath));
  const securityHeaders = getSecurityHeaders(contentType);
  const total = stat.size;
  const parsedRange = parseByteRange(request.headers.get("range"), total);

  if (parsedRange && !parsedRange.valid) {
    return new Response(null, {
      status: 416,
      headers: { "Content-Range": `bytes */${total}`, ...securityHeaders },
    });
  }

  if (parsedRange && parsedRange.valid) {
    const chunkLength = parsedRange.end - parsedRange.start + 1;
    const nodeStream = fs.createReadStream(targetPath, {
      start: parsedRange.start,
      end: parsedRange.end,
    });
    const webStream = Readable.toWeb(nodeStream) as ReadableStream;
    return new Response(webStream, {
      status: 206,
      headers: {
        "Content-Type": contentType,
        "Content-Length": String(chunkLength),
        "Content-Range": `bytes ${parsedRange.start}-${parsedRange.end}/${total}`,
        "Accept-Ranges": "bytes",
        "Cache-Control": "public, max-age=31536000, immutable",
        ...securityHeaders,
      },
    });
  }

  const nodeStream = fs.createReadStream(targetPath);
  const webStream = Readable.toWeb(nodeStream) as ReadableStream;
  return new Response(webStream, {
    status: 200,
    headers: {
      "Content-Type": contentType,
      "Content-Length": String(total),
      "Accept-Ranges": "bytes",
      "Cache-Control": "public, max-age=31536000, immutable",
      ...securityHeaders,
    },
  });
}

export async function serveUploadedFile(slug: string[], request: Request): Promise<Response> {
  if (!Array.isArray(slug) || slug.length === 0) {
    return new Response("Not Found", { status: 404 });
  }

  const cfEnv = getCloudflareEnv();
  if (cfEnv?.UPLOADS_BUCKET || cfEnv?.DB || isCloudflareWorkersRuntime()) {
    const objectKey = sanitizeSlugKey(slug);
    if (!objectKey) return new Response("Forbidden", { status: 403 });

    if (cfEnv?.UPLOADS_BUCKET) {
      const r2Resp = await serveFromR2(cfEnv.UPLOADS_BUCKET, objectKey, request);
      if (r2Resp.status !== 404 || !cfEnv.DB) return r2Resp;
    }
    if (cfEnv?.DB) {
      return serveFromD1(cfEnv.DB, objectKey, request);
    }
    return new Response("Not Found", { status: 404 });
  }

  return serveFromLocalFs(slug, request);
}
