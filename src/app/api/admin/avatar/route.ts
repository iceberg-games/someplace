import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { ensureProfile, uploadRoom } from "@/lib/store";
import { fetchProfileGif } from "@/lib/profile-gif";
import { prepareUpload, readUploadForm, UploadError } from "@/lib/prepare-upload";
import { safeModerateUpload } from "@/lib/moderation";
import { BLOCK_FAILURE } from "@/lib/limits";

const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user || !(user.isAdmin || user.isOwner)) return bad("Owner or admins only.", 403);

  try {
    const form = await readUploadForm(request);
    const id = String(form.get("id") ?? "");
    if (!uuid.test(id)) return bad("User not found.", 404);
    const targets = await sql<{ id: string; username: string; is_owner: boolean }>(
      "select id, username, is_owner from users where id = $1", [id],
    );
    const target = targets[0];
    if (!target) return bad("User not found.", 404);
    if ((target.is_owner || target.username.toLowerCase() === "spof") && !user.isOwner) {
      return bad("Admins can't change the owner's profile picture.", 403);
    }

    let file = form.get("avatar");
    const gifUrl = String(form.get("avatarGifUrl") ?? "").trim();
    if (gifUrl) file = await fetchProfileGif(gifUrl);
    if (!(file instanceof File) || file.size === 0) return bad("Choose an image or GIF.");
    if (file.size > 8 * 1024 * 1024) return bad("Image and GIF limit is 8 MB.");

    const upload = await prepareUpload(file);
    if (upload.kind !== "image") return bad("Image files only.");
    if (upload.bytes.length > 8 * 1024 * 1024) return bad("Image and GIF limit is 8 MB.");
    const room = await uploadRoom(target.id, upload.bytes.length);
    if (room) return bad(room);
    const decision = await safeModerateUpload({
      body: "",
      filename: upload.filename,
      mime: upload.mime,
      kind: upload.kind,
      bytes: upload.bytes,
      declaredOriginal: form.get("declaredOriginal") === "true",
      declaredRights: form.get("declaredRights") === "true",
    });
    if (decision.status === "blocked") return bad(decision.message || BLOCK_FAILURE);

    await ensureProfile(target.id);
    const mediaId = crypto.randomUUID();
    const rows = await sql(
      `with target as (
         select id from users
         where id = $1 and ($7::boolean or (is_owner = false and lower(username) <> 'spof'))
       ),
       new_media as (
         insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download, moderator_avatar)
         select $2::uuid, id, 'image', $3, $4, $5, $6::integer, false, true from target
         returning id, owner_id
       ),
       changed as (
         update profiles p set avatar_media_id = new_media.id
         from new_media where p.user_id = new_media.owner_id
         returning p.user_id
       ),
       flagged as (
         insert into moderation_items (id, media_id, author_id, kind, reason, check_one, check_two, status)
         select $8::uuid, new_media.id, new_media.owner_id, 'image', $9, $10, $11, 'flagged'
         from new_media where $12::boolean
       )
       insert into moderation_log (id, actor_id, actor_username, target_id, target_username, action, details)
       select $13::uuid, $14::uuid, $15, changed.user_id, $16, 'change-avatar', $17
       from changed returning id`,
      [
        target.id, mediaId, upload.mime, upload.filename.slice(-120), upload.bytes, upload.bytes.length,
        user.isOwner, crypto.randomUUID(), decision.reason ?? "", decision.checkOne ?? "", decision.checkTwo ?? "",
        Boolean(decision.queue), crypto.randomUUID(), user.id, user.username, target.username,
        gifUrl ? "Changed profile picture using the GIF picker" : "Changed profile picture with an uploaded image",
      ],
    );
    if (!rows.length) return bad("Couldn't change this profile picture.", 403);
    return json({ ok: true, avatarId: mediaId });
  } catch (error) {
    if (error instanceof UploadError) return bad(error.message);
    console.error("Moderator avatar change failed", error instanceof Error ? error.message : "unknown error");
    return bad("Couldn't change this profile picture. Please try again.", 500);
  }
}
