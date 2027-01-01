import sharp from "sharp";
import { asBuffer, sql } from "@/lib/db";
import { readBanNotice } from "@/lib/ban-notice";
import { safeContentType } from "@/lib/uploads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const notice = await readBanNotice();
  if (!notice?.avatarId) return new Response("Not found", { status: 404 });
  const rows = await sql<{ bytes: unknown; mime: string }>(
    "select bytes, mime from media where id = $1 and kind = 'image'",
    [notice.avatarId],
  );
  if (!rows[0]) return new Response("Not found", { status: 404 });
  const original = asBuffer(rows[0].bytes);
  let body: Buffer = original;
  let contentType = safeContentType(rows[0].mime);
  try {
    body = await sharp(original, { animated: false, pages: 1 })
      .resize(28, 28, { fit: "cover", kernel: "nearest" })
      .png()
      .toBuffer();
    contentType = "image/png";
  } catch {
    // The browser can still draw some images that Sharp cannot convert.
    // The canvas pixelates the original image before displaying it.
    if (!contentType.startsWith("image/")) return new Response("Not found", { status: 404 });
    body = original;
  }
  return new Response(new Uint8Array(body), {
    headers: {
      "content-type": contentType,
      "cache-control": "private, no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
