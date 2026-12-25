import type { NextRequest } from "next/server";
import { serveUploadedFile } from "@/lib/storage";

export async function GET(
  request: NextRequest,
  context: { params: Promise<{ slug: string[] }> },
) {
  const { slug } = await context.params;
  return serveUploadedFile(slug, request);
}
