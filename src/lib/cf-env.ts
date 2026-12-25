export interface D1Meta {
  last_row_id?: number;
  changes?: number;
}

export interface D1Result<T = Record<string, unknown>> {
  results: T[];
  success: boolean;
  meta?: D1Meta;
}

export interface D1PreparedStatement {
  bind(...values: unknown[]): D1PreparedStatement;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<D1Result<T>>;
  run(): Promise<D1Result>;
}

export interface D1Database {
  prepare(query: string): D1PreparedStatement;
  batch<T = Record<string, unknown>>(statements: D1PreparedStatement[]): Promise<D1Result<T>[]>;
  exec(query: string): Promise<unknown>;
}

export interface R2HttpMetadata {
  contentType?: string;
  cacheControl?: string;
}

export interface R2Object {
  key: string;
  size: number;
  httpMetadata?: R2HttpMetadata;
}

export interface R2ObjectBody extends R2Object {
  body: ReadableStream;
  arrayBuffer(): Promise<ArrayBuffer>;
  text(): Promise<string>;
}

export interface R2UploadedPart {
  partNumber: number;
  etag: string;
}

export interface R2MultipartUpload {
  readonly key: string;
  readonly uploadId: string;
  uploadPart(
    partNumber: number,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob,
  ): Promise<R2UploadedPart>;
  complete(uploadedParts: R2UploadedPart[]): Promise<R2Object>;
  abort(): Promise<void>;
}

export interface R2Bucket {
  head(key: string): Promise<R2Object | null>;
  get(
    key: string,
    options?: {
      range?: { offset?: number; length?: number; suffix?: number };
    },
  ): Promise<R2ObjectBody | null>;
  put(
    key: string,
    value: ReadableStream | ArrayBuffer | ArrayBufferView | string | Blob | null,
    options?: { httpMetadata?: R2HttpMetadata },
  ): Promise<R2Object | null>;
  delete(keys: string | string[]): Promise<void>;
  createMultipartUpload(
    key: string,
    options?: { httpMetadata?: R2HttpMetadata },
  ): Promise<R2MultipartUpload>;
  resumeMultipartUpload(key: string, uploadId: string): R2MultipartUpload;
}

export interface CloudflareAppEnv {
  DB?: D1Database;
  UPLOADS_BUCKET?: R2Bucket;
  ADMIN_SESSION_SECRET?: string;
  [key: string]: unknown;
}

// OpenNext Cloudflare stores the per-request context on globalThis via AsyncLocalStorage
// under Symbol.for("__cloudflare-context__"). Reading it directly avoids ever spawning
// Wrangler/Miniflare when running in pure Node.js (local dev, VPS, Docker).
const CF_CONTEXT_SYMBOL = Symbol.for("__cloudflare-context__");

export function getCloudflareEnv(): CloudflareAppEnv | null {
  const ctx = (globalThis as Record<PropertyKey, unknown>)[CF_CONTEXT_SYMBOL] as
    | { env?: CloudflareAppEnv }
    | undefined;
  return ctx?.env ?? null;
}

export function isCloudflareWorkersRuntime(): boolean {
  if (getCloudflareEnv() !== null) return true;
  if (typeof navigator !== "undefined" && navigator.userAgent === "Cloudflare-Workers") {
    return true;
  }
  return false;
}
