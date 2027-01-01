import { isUuid } from "@/lib/personalization";
import { currentUser } from "@/lib/auth";
import { extractHashtags, parseTags, sanitizeCategory } from "@/lib/categories";
import { sql } from "@/lib/db";
import { allowedGifUrl } from "@/lib/gifs";
import { assertSameOrigin, bad, clientKey, json, rateLimit } from "@/lib/http";
import { CHECKING, LIMITS } from "@/lib/limits";
import { safeModerateUpload, type ModerationDecision } from "@/lib/moderation";
import { prepareUpload, readUploadForm, UploadError, type PreparedUpload } from "@/lib/prepare-upload";
import { listPosts, uploadRoom } from "@/lib/store";
import { notifyMentions } from "@/lib/mentions";
import { notifySubscribersOfUpload, recordUploadStreak } from "@/lib/streaks";
import { isEmptyPickerFile } from "@/lib/uploads";
import { extractVideoMeta } from "@/lib/video-meta";
import { gameIndicator } from "@/lib/kid-safety";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function GET(request: Request) {
  const user = await currentUser();
  const url = new URL(request.url);
  if (url.searchParams.get("drafts") === "1") {
    if (!user) return bad("Sign in to view drafts.", 401);
    const posts = await listPosts({ viewerId: user.id, draftsFor: user.id, includeHidden: true });
    return json({ posts });
  }
  const posts = await listPosts({ viewerId: user?.id ?? null, discover: true });
  return json({ posts });
}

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
    const title = String(form.get("title") ?? "").trim().slice(0, 120);
    const body = String(form.get("body") ?? "").slice(0, LIMITS.text);
    const category = sanitizeCategory(String(form.get("category") ?? ""));
    const rawTags = String(form.get("tags") ?? "");
    const tags = [...new Set([...parseTags(rawTags), ...extractHashtags(body)])].slice(0, 10);
    const postTypeRaw = String(form.get("postType") ?? "post");
    const postType = ["post", "video", "community", "poll"].includes(postTypeRaw) ? postTypeRaw : "post";
    const isDraft = form.get("draft") === "true";
    const scheduledRaw = String(form.get("scheduledFor") ?? "").trim();
    let scheduledFor: string | null = null;
    if (scheduledRaw && !isDraft) {
      const parsed = new Date(scheduledRaw);
      if (!Number.isNaN(parsed.getTime()) && parsed.getTime() > Date.now() + 30_000) {
        scheduledFor = parsed.toISOString();
      }
    }

    let pollOptions: string[] = [];
    if (postType === "poll") {
      try {
        const parsed = JSON.parse(String(form.get("pollOptions") ?? "[]"));
        if (Array.isArray(parsed)) {
          pollOptions = parsed
            .map((o) => String(o ?? "").trim().slice(0, 80))
            .filter(Boolean)
            .slice(0, 6);
        }
      } catch {
        pollOptions = [];
      }
      if (pollOptions.length < 2) return bad("Polls need at least 2 options.");
    }

    const declaredOriginal = form.get("declaredOriginal") === "true";
    const declaredRights = form.get("declaredRights") === "true";
    const gifUrl = String(form.get("gifUrl") ?? "");
    const gifPreview = String(form.get("gifPreview") ?? "");
    const gifSource = String(form.get("gifSource") ?? "");
    if (gifUrl && !allowedGifUrl(gifUrl)) return bad("That GIF link is not allowed.");

    // Browsers include an empty file when the file picker was left unused.
    const files = form.getAll("files").filter((item): item is File => typeof item !== "string" && !isEmptyPickerFile(item as File)) as File[];
    const thumbFileRaw = form.get("thumbnail");
    const thumbFile =
      thumbFileRaw && typeof thumbFileRaw !== "string" && !isEmptyPickerFile(thumbFileRaw as File) && (thumbFileRaw as File).size > 0
        ? (thumbFileRaw as File)
        : null;

    if (!title && !body.trim() && files.length === 0 && !gifUrl && pollOptions.length === 0) {
      return bad("Write something or add a file.");
    }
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

    let preparedThumb: PreparedUpload | null = null;
    if (thumbFile) {
      const t = await prepareUpload(thumbFile);
      if (t.kind !== "image") return bad("Thumbnails must be an image file.");
      preparedThumb = t;
      total += t.bytes.length;
    }

    if (prepared.length || preparedThumb) {
      const room = await uploadRoom(user.id, total);
      if (room) return bad(room);
    }

    // Extract video metadata & auto-thumbnail if first video has no custom thumbnail
    const firstVideo = prepared.find((p) => p.upload.kind === "video");
    let durationSec: number | null = null;
    let isShort = false;
    let autoThumbBytes: Buffer | null = null;
    if (firstVideo) {
      const meta = await extractVideoMeta(firstVideo.upload.bytes, !preparedThumb);
      durationSec = meta.durationSec;
      isShort = meta.isShort || form.get("isShort") === "true";
      autoThumbBytes = meta.thumbnail;
    }

    let thumbnailMediaId: string | null = null;
    if (preparedThumb) {
      thumbnailMediaId = crypto.randomUUID();
      await sql(
        "insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download) values ($1,$2,$3,$4,$5,$6,$7,false)",
        [thumbnailMediaId, user.id, "image", preparedThumb.mime, preparedThumb.filename.slice(-120), preparedThumb.bytes, preparedThumb.bytes.length],
      );
    } else if (autoThumbBytes) {
      thumbnailMediaId = crypto.randomUUID();
      await sql(
        "insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download) values ($1,$2,'image','image/jpeg','thumbnail.jpg',$3,$4,false)",
        [thumbnailMediaId, user.id, autoThumbBytes, autoThumbBytes.length],
      );
    }

    const finalPostType = firstVideo ? "video" : postType;
    const id = crypto.randomUUID();
    await sql(
      `insert into posts (id, author_id, title, body, category, tags, post_type, poll_options, thumbnail_media_id, duration_sec, is_short, scheduled_for, status, gif_url, gif_preview, gif_source, declared_original, declared_rights)
       values ($1,$2,$3,$4,$5,$6::jsonb,$7,$8::jsonb,$9,$10,$11,$12,'checking',$13,$14,$15,$16,$17)`,
      [
        id, user.id, title, body, category, JSON.stringify(tags), finalPostType, JSON.stringify(pollOptions),
        thumbnailMediaId, durationSec, isShort, scheduledFor,
        gifUrl || null, gifPreview || null, gifSource || null, declaredOriginal, declaredRights,
      ],
    );
    postId = id;
    const remixOf=String(form.get("remixOf")??"");
    if(remixOf){
      const original=isUuid(remixOf)?await sql<{id:string;author_id:string;game_violence:boolean}>(
        "select p.id,p.author_id,exists(select 1 from game_violence_posts gv where gv.post_id=p.id) as game_violence from posts p join users u on u.id=p.author_id where p.id=$1 and p.status='published' and u.is_banned=false",[remixOf]):[];
      if(!original[0])throw new UploadError("The original video is not available for remixing.");
      await sql("insert into video_remixes(post_id,original_id) values($1,$2)",[id,remixOf]);
    }

    let status: "published" | "blocked" | "draft" | "scheduled" = isDraft ? "draft" : scheduledFor ? "scheduled" : "published";
    let message: string | null = null;
    const deadline = Date.now() + 60000;

    async function record(decision: ModerationDecision, kind: string, mediaId: string | null) {
      if (decision.gameViolence) gameViolence = true;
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

    const selfTaggedGameViolence = form.get("gameViolence") === "true";
    const gameOptions = {
      postUpload: true,
      selfTaggedGameViolence,
      gameContent: category === "Gaming" || gameIndicator([title, body, ...tags].join(" ")),
    };
    const inheritedGame=isUuid(form.get("remixOf"))
      ? await sql("select 1 from game_violence_posts where post_id=$1",[form.get("remixOf")]) : [];
    let gameViolence = selfTaggedGameViolence || inheritedGame.length>0;
    const common = { body: [title, body, ...pollOptions].filter(Boolean).join(" "), declaredOriginal, declaredRights };
    const textDecision = await safeModerateUpload({
      ...common,
      ...gameOptions, filename: "", mime: "text/plain", kind: "text", bytes: Buffer.alloc(0),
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
        ...gameOptions,
        filename: upload.filename,
        mime: upload.mime,
        kind: upload.kind,
        bytes: upload.bytes,
      }, Math.max(1, Math.min(20000, deadline - Date.now())));
      await record(decision, upload.kind, mediaId);
    }

    if (gameViolence) {
      await sql("insert into game_violence_posts(post_id) values ($1) on conflict do nothing", [id]);
      await sql(
        "insert into game_violence_media(media_id) "
        + "select media_id from post_media where post_id=$1 "
        + "union select thumbnail_media_id from posts where id=$1 and thumbnail_media_id is not null "
        + "on conflict do nothing",
        [id],
      );
    }
    await sql("update posts set status = $2, block_message = $3 where id = $1", [id, status, message]);

    if (status === "published") {
      await Promise.all([
        recordUploadStreak(user.id),
        notifySubscribersOfUpload(user.id, user.displayName || user.username, id, title),
        notifyMentions({ text: `${title} ${body}`, actorId: user.id, actorUsername: user.username, postId: id, where: "post" }),
      ]);
    }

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
