import sharp from "sharp";
import { asBuffer, sql } from "@/lib/db";
import { readBanNotice } from "@/lib/ban-notice";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  const notice = await readBanNotice();
  if (!notice?.avatarId) return new Response("Not found", { status: 404 });
  const rows = await sql<{ bytes: unknown }>(
    "select bytes from media where id = $1 and kind = 'image'",
    [notice.avatarId],
  );
  if (!rows[0]) return new Response("Not found", { status: 404 });
  try {
    const png = await sharp(asBuffer(rows[0].bytes), { animated: false, pages: 1 })
      .rotate()
      .resize(28, 28, { fit: "cover", kernel: "nearest" })
      .png()
      .toBuffer();
    return new Response(new Uint8Array(png), {
      headers: {
        "content-type": "image/png",
        "cache-control": "private, no-store",
        "x-content-type-options": "nosniff",
      },
    });
  } catch {
    return new Response("Not found", { status: 404 });
  }
}
