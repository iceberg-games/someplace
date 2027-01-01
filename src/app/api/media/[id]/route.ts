import { reducedVideo } from "@/lib/video-quality";
import sharp from "sharp";
import { animatedProfilePerk, isAnimatedImage } from "@/lib/perks";
import { currentUser } from "@/lib/auth";
import { asBuffer, sql } from "@/lib/db";
import { canViewMedia } from "@/lib/store";
import { safeContentType, safeFilename } from "@/lib/uploads";

export const runtime = "nodejs";

export async function GET(request: Request, context: { params: Promise<{ id: string }> }) {
  const { id } = await context.params;
  const user = await currentUser();
  const allowed = await canViewMedia(id, user?.id ?? null, Boolean(user?.isAdmin));
  if (!allowed) return new Response("Not found", { status: 404 });
  const rows = await sql<{ bytes: unknown; mime: string; filename: string; allow_download: boolean; owner_id: string; byte_size: number; moderator_avatar: boolean }>(
    "select bytes, mime, filename, allow_download, owner_id, byte_size, moderator_avatar from media where id = $1",
    [id],
  );
  const media = rows[0];
  if (!media) return new Response("Not found", { status: 404 });
  const url = new URL(request.url);
  const wantsDownload = url.searchParams.get("download") === "1";
  const owner = user?.id === media.owner_id || user?.isAdmin;
  if (wantsDownload && !media.allow_download && !owner) return new Response("Downloads are off for this file.", { status: 403 });

  let bytes = asBuffer(media.bytes);
  let servedMime = media.mime;
  let checkedAnimation = false;
  if (!media.moderator_avatar && isAnimatedImage(bytes, media.mime)) {
    const profiles = await sql<{ user_id: string }>(
      "select user_id from profiles where avatar_media_id = $1 or banner_media_id = $1",
      [id],
    );
    if (profiles.length) {
      checkedAnimation = true;
      for (const p of profiles) {
        if (!(await animatedProfilePerk(p.user_id)).unlocked) {
          const animatedPost = await sql(
            "select 1 from post_media pm join posts p on p.id = pm.post_id where pm.media_id = $1 and p.status = 'published' limit 1",
            [id],
          );
          if (!animatedPost.length) {
            try {
              bytes = await sharp(bytes, { animated: false, pages: 1 }).png().toBuffer();
              servedMime = "image/png";
            } catch {
              return new Response("Animated profiles unlock at 100 followers", { status: 403 });
            }
          }
        }
      }
    }
  }
  const quality = url.searchParams.get("quality");
  if (!wantsDownload && media.mime.startsWith("video/") && (quality === "low" || quality === "very-low")) {
    try {
      const reduced = await reducedVideo(id, bytes, media.mime, quality);
      bytes = reduced.bytes;
      servedMime = reduced.mime;
    } catch {
      // Serve the original if conversion is unavailable or takes too long.
    }
  }

  const range = request.headers.get("range");
  const contentType = safeContentType(servedMime);
  const inline = contentType.startsWith("image/") || contentType.startsWith("video/") || contentType.startsWith("audio/");
  const headers = new Headers({
    "content-type": contentType,
    "x-content-type-options": "nosniff",
    "accept-ranges": "bytes",
    "cache-control": checkedAnimation ? "private, no-store" : "private, max-age=60",
    "content-disposition": `${wantsDownload || !inline ? "attachment" : "inline"}; filename="${safeFilename(media.filename)}"`,
  });

  if (range) {
    const match = /bytes=(\d*)-(\d*)/.exec(range);
    if (match) {
      const start = match[1] ? Number(match[1]) : 0;
      const end = match[2] ? Number(match[2]) : bytes.length - 1;
      if (start <= end && end < bytes.length) {
        const slice = bytes.subarray(start, end + 1);
        headers.set("content-range", `bytes ${start}-${end}/${bytes.length}`);
        headers.set("content-length", String(slice.length));
        return new Response(new Uint8Array(slice), { status: 206, headers });
      }
    }
  }
  headers.set("content-length", String(bytes.length));
  return new Response(new Uint8Array(bytes), { status: 200, headers });
}
