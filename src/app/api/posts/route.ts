import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allowedGifUrl } from "@/lib/gifs";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { CHECKING, LIMITS } from "@/lib/limits";
import { safeModerateUpload, type ModerationDecision } from "@/lib/moderation";
import { prepareUpload, readUploadForm, UploadError, type PreparedUpload } from "@/lib/prepare-upload";
import { listPosts, uploadRoom } from "@/lib/store";
import { isEmptyPickerFile } from "@/lib/uploads";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  let postId: string | null = null;
  try {
    const blocked = assertSameOrigin(request);
    if (blocked) return blocked;
    const user = await currentUser();
    if (!user) return bad("Sign in to post.", 401);
    if (!rateLimit("post:" + user.id, 12, 60_000)) return bad("You're posting too quickly. Please wait a minute and try again.", 429);
    if (!rateLimit(clientKey(request, "post"), 20, 60_000)) return bad("You're posting too quickly. Please wait a minute and try again.", 429);

    const form = await readUploadForm(request);
    const body = String(form.get("body") ?? "").slice(0, LIMITS.text);
    const declaredOriginal = form.get("declaredOriginal") === "true";
    const declaredRights = form.get("declaredRights") === "true";
    const gifUrl = String(form.get("gifUrl") ?? "");
    const gifPreview = String(form.get("gifPreview") ?? "");
    const gifSource = String(form.get("gifSource") ?? "");
    if (gifUrl && !allowedGifUrl(gifUrl)) return bad("That GIF link is not allowed.");

    // Browsers include an empty file when the file picker was left unused.
    const files = form.getAll("files").filter((item): item is File => typeof item !== "string" && !isEmptyPickerFile(item as File)) as File[];
    if (!body.trim() && files.length === 0 && !gifUrl) return bad("Write something or add a file.");
    if (files.length > 4) return bad("You can attach up to 4 files.");

    const prepared: { upload: PreparedUpload; allow: boolean }[] = [];
    let total = 0;
    for (const file of files) {
      if (!file.size && file.name) return bad("That file is empty. Choose another file.");
      const upload = await prepareUpload(file);
      total += upload.bytes.length;
      const allow = form.get("allow:" + file.name) === "true" || form.get("allowDownload") === "true";
      prepared.push({ upload, allow });
    }
    if (prepared.length) {
      const room = await uploadRoom(user.id, total);
      if (room) return bad(room);
    }

    const id = crypto.randomUUID();
    await sql(
      "insert into posts (id, author_id, body, status, gif_url, gif_preview, gif_source, declared_original, declared_rights) values ($1,$2,$3,'checking',$4,$5,$6,$7,$8)",
      [id, user.id, body, gifUrl || null, gifPreview || null, gifSource || null, declaredOriginal, declaredRights],
    );
    postId = id;

    let status: "published" | "blocked" = "published";
    let message: string | null = null;
    const deadline = Date.now() + 60000;

    async function record(decision: ModerationDecision, kind: string, mediaId: string | null) {
      if (decision.status === "blocked") {
        status = "blocked";
        message = decision.message;
      }
      if (decision.queue || decision.status === "blocked") {
        try {
          await sql(
            "insert into moderation_items (id, post_id, media_id, author_id, kind, reason, check_one, check_two, status) values ($1,$2,$3,$4,$5,$6,$7,$8,$9)",
            [crypto.randomUUID(), id, mediaId, user!.id, kind, decision.reason, decision.checkOne, decision.checkTwo,
              decision.status === "blocked" ? "open" : "flagged"],
          );
        } catch (error) {
          console.error("Could not save moderation flag", error instanceof Error ? error.message : "unknown error");
        }
      }
    }

    const common = { body, declaredOriginal, declaredRights };
    const textDecision = await safeModerateUpload({
      ...common, filename: "", mime: "text/plain", kind: "text", bytes: Buffer.alloc(0),
    });
    await record(textDecision, "text", null);

    let position = 0;
    for (const { upload, allow } of prepared) {
      const mediaId = crypto.randomUUID();
      await sql(
        "insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download) values ($1,$2,$3,$4,$5,$6,$7,$8)",
        [mediaId, user.id, upload.kind, upload.mime, upload.filename.slice(-120), upload.bytes, upload.bytes.length, allow],
      );
      await sql("insert into post_media (post_id, media_id, position) values ($1,$2,$3)", [id, mediaId, position++]);
      const decision = await safeModerateUpload({
        ...common,
        filename: upload.filename,
        mime: upload.mime,
        kind: upload.kind,
        bytes: upload.bytes,
      }, Math.max(1, Math.min(20000, deadline - Date.now())));
      await record(decision, upload.kind, mediaId);
    }

    await sql("update posts set status = $2, block_message = $3 where id = $1", [id, status, message]);
    const posts = await listPosts({ viewerId: user.id, postId: id, includeHidden: true });
    if (!posts[0]) return json({ post: { id, status, blockMessage: message }, checking: CHECKING });
    return json({ post: posts[0], checking: CHECKING });
  } catch (error) {
    if (error instanceof UploadError) return bad(error.message, error.message.includes("too big") ? 413 : 400);
    console.error("Post upload failed", error instanceof Error ? error.message : "unknown error");
    if (postId) {
      await sql("update posts set status = 'failed', block_message = $2 where id = $1", [
        postId, "We couldn't save your post because of a server problem. Please try again.",
      ]).catch(() => undefined);
    }
    return bad("We couldn't save your post because of a server problem. Please try again.", 500);
  }
}
