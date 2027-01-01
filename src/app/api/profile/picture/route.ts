import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { BLOCK_FAILURE } from "@/lib/limits";
import { safeModerateUpload } from "@/lib/moderation";
import { prepareUpload, readUploadForm, UploadError } from "@/lib/prepare-upload";
import { ANIMATED_PROFILE_LOCKED, animatedProfilePerk, isAnimatedImage } from "@/lib/perks";
import { profileLockResponse } from "@/lib/profile-lock";
import { ensureProfile, uploadRoom } from "@/lib/store";

export const runtime = "nodejs";
export const maxDuration = 60;

/** Sets only the avatar or banner from a creation, leaving every other profile setting untouched. */
export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const user = await currentUser();
  if (!user) return bad("Sign in to change your profile.", 401);
  const locked = await profileLockResponse(user.id);
  if (locked) return locked;

  let form: FormData;
  try {
    form = await readUploadForm(request);
  } catch (error) {
    return bad(error instanceof UploadError ? error.message : "The upload could not be read. Please try again.");
  }
  const slot = String(form.get("slot") ?? "");
  if (slot !== "avatar" && slot !== "banner") return bad("Choose avatar or banner.");
  const file = form.get("file");
  if (!(file instanceof File) || file.size === 0) return bad("No picture was sent.");

  try {
    const upload = await prepareUpload(file);
    if (upload.kind !== "image") return bad("Pictures and GIFs only.");
    if (isAnimatedImage(upload.bytes, upload.mime)) {
      if (upload.bytes.length > 8 * 1024 * 1024) return bad("GIF limit is 8 MB.");
      const perk = await animatedProfilePerk(user.id);
      if (!perk.unlocked) return bad(ANIMATED_PROFILE_LOCKED, 403);
    }
    const room = await uploadRoom(user.id, upload.bytes.length);
    if (room) return bad(room);
    const decision = await safeModerateUpload({
      body: "",
      filename: upload.filename,
      mime: upload.mime,
      kind: upload.kind,
      bytes: upload.bytes,
      declaredOriginal: false,
      declaredRights: false,
    });
    if (decision.status === "blocked") return bad(decision.message || BLOCK_FAILURE);

    await ensureProfile(user.id);
    const id = crypto.randomUUID();
    await sql(
      "insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download) values ($1,$2,$3,$4,$5,$6,$7,false)",
      [id, user.id, upload.kind, upload.mime, upload.filename.slice(-120), upload.bytes, upload.bytes.length],
    );
    if (decision.queue) {
      await sql(
        "insert into moderation_items (id, media_id, author_id, kind, reason, check_one, check_two, status) values ($1,$2,$3,$4,$5,$6,$7,'flagged')",
        [crypto.randomUUID(), id, user.id, upload.kind, decision.reason, decision.checkOne, decision.checkTwo],
      );
    }
    const column = slot === "avatar" ? "avatar_media_id" : "banner_media_id";
    await sql("update profiles set " + column + " = $2 where user_id = $1", [user.id, id]);
    return json({ ok: true, slot, mediaId: id, username: user.username });
  } catch (error) {
    if (error instanceof UploadError) return bad(error.message);
    console.error("Profile picture update failed", error instanceof Error ? error.message : "unknown error");
    return bad("We couldn't save that picture because of a server problem. Please try again.", 500);
  }
}
