import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { allowedGifUrl } from "@/lib/gifs";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { BLOCK_FAILURE, CHECKING, LIMITS } from "@/lib/limits";
import { moderateUpload } from "@/lib/moderation";
import { listPosts, uploadRoom } from "@/lib/store";
import { classifyUpload, imageTooLarge, sniff } from "@/lib/uploads";

export const runtime = "nodejs";
export const maxDuration = 60;

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to post.", 401);
  if (!rateLimit(`post:${user.id}`, 12, 60_000)) return bad("Please wait a moment and try again.", 429);
  if (!rateLimit(clientKey(request, "post"), 20, 60_000)) return bad("Please wait a moment and try again.", 429);

  const form = await request.formData();
  const body = String(form.get("body") ?? "").slice(0, LIMITS.text);
  const declaredOriginal = form.get("declaredOriginal") === "true";
  const declaredRights = form.get("declaredRights") === "true";
  const gifUrl = String(form.get("gifUrl") ?? "");
  const gifPreview = String(form.get("gifPreview") ?? "");
  const gifSource = String(form.get("gifSource") ?? "");
  if (gifUrl && !allowedGifUrl(gifUrl)) return bad("That GIF link is not allowed.");
  const files = form.getAll("files").filter((item): item is File => item instanceof File);
  if (!body.trim() && files.length === 0 && !gifUrl) return bad("Write something or add a file.");
  if (files.length > 4) return bad("You can attach up to 4 files.");

  const postId = crypto.randomUUID();
  await sql(
    `insert into posts (id, author_id, body, status, gif_url, gif_preview, gif_source, declared_original, declared_rights)
     values ($1,$2,$3,'checking',$4,$5,$6,$7,$8)`,
    [postId, user.id, body, gifUrl || null, gifPreview || null, gifSource || null, declaredOriginal, declaredRights],
  );

  let worst: "published" | "review" | "blocked" | "failed" = "published";
  let message: string | null = null;
  const rank = { published: 0, review: 1, blocked: 2, failed: 3 };

  try {
    const textDecision = await moderateUpload({
      body,
      filename: "",
      mime: "text/plain",
      kind: "text",
      bytes: Buffer.alloc(0),
      declaredOriginal,
      declaredRights,
    });
    worst = textDecision.status;
    message = textDecision.message;
    if (textDecision.queue || textDecision.status !== "published") {
      await sql(
        `insert into moderation_items (id, post_id, author_id, kind, reason, check_one, check_two, status)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [
          crypto.randomUUID(),
          postId,
          user.id,
          "text",
          textDecision.reason,
          textDecision.checkOne,
          textDecision.checkTwo,
          textDecision.status === "published" ? "noted" : "open",
        ],
      );
    }

    let position = 0;
    for (const file of files) {
      const bytes = Buffer.from(await file.arrayBuffer());
      const classified = classifyUpload(file.name, file.type, bytes.length);
      if ("error" in classified) throw new Error(classified.error);
      if (!sniff(bytes, classified.kind, file.name)) throw new Error("That file did not look like the type it claimed.");
      if (classified.kind === "image" && imageTooLarge(bytes)) throw new Error("That image is too large to check.");
      const room = await uploadRoom(user.id, bytes.length);
      if (room) throw new Error(room);
      const allow = form.get(`allow:${file.name}`) === "true" || form.get("allowDownload") === "true";
      const mediaId = crypto.randomUUID();
      await sql(
        `insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download)
         values ($1,$2,$3,$4,$5,$6,$7,$8)`,
        [mediaId, user.id, classified.kind, classified.mime, file.name.slice(0, 120), bytes, bytes.length, allow],
      );
      await sql("insert into post_media (post_id, media_id, position) values ($1,$2,$3)", [postId, mediaId, position++]);
      const decision = await moderateUpload({
        body,
        filename: file.name,
        mime: classified.mime,
        kind: classified.kind,
        bytes,
        declaredOriginal,
        declaredRights,
      });
      if (rank[decision.status] > rank[worst]) {
        worst = decision.status;
        message = decision.message;
      }
      if (decision.queue || decision.status !== "published") {
        await sql(
          `insert into moderation_items (id, post_id, media_id, author_id, kind, reason, check_one, check_two, status)
           values ($1,$2,$3,$4,$5,$6,$7,$8,'open')`,
          [crypto.randomUUID(), postId, mediaId, user.id, classified.kind, decision.reason, decision.checkOne, decision.checkTwo],
        );
      }
    }
  } catch (error) {
    worst = "failed";
    message = BLOCK_FAILURE;
    await sql(
      `insert into moderation_items (id, post_id, author_id, kind, reason, status)
       values ($1,$2,$3,'error',$4,'open')`,
      [crypto.randomUUID(), postId, user.id, error instanceof Error ? error.message : "Upload failed"],
    );
  }

  const status = worst === "published" ? "published" : worst === "review" ? "review" : worst === "failed" ? "failed" : "blocked";
  await sql("update posts set status = $2, block_message = $3 where id = $1", [postId, status, message]);
  const posts = await listPosts({ viewerId: user.id, postId, includeHidden: true });
  return json({ post: posts[0], checking: CHECKING });
}
