import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { allowedGifUrl } from "@/lib/gifs";
import { ANIMATED_PROFILE_LOCKED, animatedProfilePerk, isAnimatedImage } from "@/lib/perks";
import { currentUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { assertSameOrigin, bad, json } from "@/lib/http";
import { BLOCK_FAILURE, LIMITS } from "@/lib/limits";
import { safeModerateUpload } from "@/lib/moderation";
import { prepareUpload, readUploadForm, UploadError } from "@/lib/prepare-upload";
import { ensureProfile, uploadRoom } from "@/lib/store";
import {
  mergeSections,
  PROFILE_BADGES,
  sanitizeCustomization,
  sanitizeTheme,
  sanitizeWidgets,
  type ProfileCustomization,
  type ProfileWidgets,
  type Theme,
} from "@/lib/theme";

export const runtime = "nodejs";
export const maxDuration = 120;

export async function POST(request: Request) {
  const blocked = assertSameOrigin(request);
  if (blocked) return blocked;
  const session = await currentUser();
  if (!session) return bad("Sign in to edit your profile.", 401);
  const user = session;
  await ensureProfile(user.id);
  let form: FormData;
  try {
    form = await readUploadForm(request);
  } catch (error) {
    return bad(error instanceof UploadError ? error.message : "The upload could not be read. Please try again.");
  }

  const displayName = String(form.get("displayName") ?? user.displayName).trim().slice(0, 40) || user.displayName;
  const bio = String(form.get("bio") ?? "").slice(0, LIMITS.bio);
  const tickerText = String(form.get("tickerText") ?? "").slice(0, LIMITS.ticker);
  const tickerSpeed = Math.min(40, Math.max(8, Number(form.get("tickerSpeed") ?? 22) || 22));
  const tickerColor = String(form.get("tickerColor") ?? "").slice(0, 7);
  const tickerFont = String(form.get("tickerFont") ?? "ui").slice(0, 20);
  const layoutRaw = String(form.get("layout") ?? "comfortable");
  const layout = layoutRaw === "compact" ? "compact" : layoutRaw === "spacious" ? "spacious" : "comfortable";
  const applyThemeToApp = form.get("applyThemeToApp") === "true";
  const allowFriendDecorations = form.get("allowFriendDecorations") !== "false";
  const channelAccentRaw = String(form.get("channelAccent") ?? "").trim();
  const channelAccent = /^#[0-9a-fA-F]{6}$/.test(channelAccentRaw) ? channelAccentRaw.toLowerCase() : "";

  const theme = sanitizeTheme(JSON.parse(String(form.get("theme") ?? "null")) as Theme);

  let customization: ProfileCustomization = sanitizeCustomization(null);
  try {
    customization = sanitizeCustomization(JSON.parse(String(form.get("customization") ?? "null")));
  } catch {
    customization = sanitizeCustomization(null);
  }

  if (customization.avatarFrame === "owner" && !(user.isOwner && user.username.toLowerCase() === "spof")) {
    return bad("This avatar frame is only available to the owner.", 403);
  }

  let widgets: ProfileWidgets = sanitizeWidgets(null);
  try {
    widgets = sanitizeWidgets(JSON.parse(String(form.get("widgets") ?? "null")));
  } catch {
    widgets = sanitizeWidgets(null);
  }

  let badges: string[] = [];
  try {
    const parsed = JSON.parse(String(form.get("badges") ?? "[]"));
    const allowed = new Set<string>(PROFILE_BADGES.map((b) => b.id));
    if (Array.isArray(parsed)) {
      badges = parsed.filter((b): b is string => typeof b === "string" && allowed.has(b)).slice(0, 8);
    }
  } catch {
    badges = [];
  }

  let customReactions: string[] = [];
  try {
    const parsed = JSON.parse(String(form.get("customReactions") ?? "[]"));
    if (Array.isArray(parsed)) {
      customReactions = [...new Set(parsed.map((e) => String(e ?? "").trim().slice(0, 8)).filter(Boolean))].slice(0, 8);
    }
  } catch {
    customReactions = [];
  }

  let pinnedPostId: string | null = null;
  const rawPinned = String(form.get("pinnedPostId") ?? "").trim();
  if (rawPinned) {
    const check = await sql<{ id: string }>(
      "select id from posts where id = $1 and author_id = $2 and status = 'published'",
      [rawPinned, user.id],
    );
    if (check[0]) pinnedPostId = check[0].id;
  }

  let featuredPostId: string | null = null;
  const rawFeatured = String(form.get("featuredPostId") ?? "").trim();
  if (rawFeatured) {
    const check = await sql<{ id: string }>(
      "select id from posts where id = $1 and author_id = $2 and status = 'published'",
      [rawFeatured, user.id],
    );
    if (check[0]) featuredPostId = check[0].id;
  }

  let sections = mergeSections(null);
  try {
    sections = mergeSections(JSON.parse(String(form.get("sections") ?? "null")));
  } catch {
    sections = mergeSections(null);
  }

  let savedStyles: Theme[] = [];
  try {
    const parsed = JSON.parse(String(form.get("savedStyles") ?? "[]"));
    if (Array.isArray(parsed)) savedStyles = parsed.slice(0, 12).map((item) => sanitizeTheme(item));
  } catch {
    savedStyles = [];
  }

  const topFriendIds: string[] = [];
  try {
    const names = JSON.parse(String(form.get("topFriends") ?? "[]"));
    if (Array.isArray(names)) {
      for (const name of names.slice(0, 8)) {
        const row = await sql<{ id: string }>("select id from users where username = $1 and is_banned = false", [
          String(name).toLowerCase(),
        ]);
        if (row[0] && row[0].id !== user.id) topFriendIds.push(row[0].id);
      }
    }
  } catch {
    // ignore
  }

  let playlistMediaIds: string[] = [];
  try {
    const parsed = JSON.parse(String(form.get("playlistMediaIds") ?? "[]"));
    if (Array.isArray(parsed)) {
      playlistMediaIds = parsed.filter((id): id is string => typeof id === "string" && id.length > 10).slice(0, 12);
    }
  } catch {
    playlistMediaIds = [];
  }

  async function saveSingleFile(
    file: File,
    kindRule: "audio" | "image" | "video" | "image-or-video",
    profileImage = false,
  ): Promise<string> {
    if (profileImage && file.size > 8 * 1024 * 1024 && (file.type === "image/gif" || /\.gif$/i.test(file.name))) {
      throw new UploadError("GIF limit is 8 MB.");
    }
    const upload = await prepareUpload(file);
    if (kindRule === "audio" && upload.kind !== "audio") throw new UploadError("Audio files only.");
    if (kindRule === "image" && upload.kind !== "image") throw new UploadError("Image files only.");
    if (kindRule === "video" && upload.kind !== "video") throw new UploadError("Video files only.");
    if (kindRule === "image-or-video" && upload.kind !== "image" && upload.kind !== "video") {
      throw new UploadError("Image or video files only.");
    }
    if (profileImage && isAnimatedImage(upload.bytes, upload.mime)) {
      if (upload.bytes.length > 8 * 1024 * 1024) throw new UploadError("GIF limit is 8 MB.");
      const perk = await animatedProfilePerk(user.id);
      if (!perk.unlocked) throw new UploadError(ANIMATED_PROFILE_LOCKED);
    }
    const room = await uploadRoom(user.id, upload.bytes.length);
    if (room) throw new UploadError(room);
    const decision = await safeModerateUpload({
      body: displayName + " " + bio,
      filename: upload.filename,
      mime: upload.mime,
      kind: upload.kind,
      bytes: upload.bytes,
      declaredOriginal: form.get("declaredOriginal") === "true",
      declaredRights: form.get("declaredRights") === "true",
    });
    if (decision.status === "blocked") {
      throw new UploadError(decision.message || BLOCK_FAILURE);
    }
    const id = crypto.randomUUID();
    await sql(
      `insert into media (id, owner_id, kind, mime, filename, bytes, byte_size, allow_download)
       values ($1,$2,$3,$4,$5,$6,$7,false)`,
      [id, user.id, upload.kind, upload.mime, upload.filename.slice(-120), upload.bytes, upload.bytes.length],
    );
    if (decision.queue) {
      await sql(
        `insert into moderation_items (id, media_id, author_id, kind, reason, check_one, check_two, status)
         values ($1,$2,$3,$4,$5,$6,$7,'flagged')`,
        [crypto.randomUUID(), id, user.id, upload.kind, decision.reason, decision.checkOne, decision.checkTwo],
      );
    }
    return id;
  }

  async function pickedGif(url: string): Promise<File> {
    if (!allowedGifUrl(url)) throw new UploadError("Choose a GIF from the GIF picker.");
    const max = 8 * 1024 * 1024;
    if (/^\/sample-gifs\/(wave|spark|star)\.gif$/.test(url)) {
      const bytes = await readFile(join(process.cwd(), "public", url.slice(1)));
      return new File([new Uint8Array(bytes)], "profile.gif", { type: "image/gif" });
    }
    if (url.startsWith("/")) throw new UploadError("Choose a GIF from the GIF picker.");
    try {
      const parsed = new URL(url);
      if (parsed.username || parsed.password || parsed.port) throw new UploadError("Choose a GIF from the GIF picker.");
      const response = await fetch(parsed, { redirect: "error", signal: AbortSignal.timeout(12000) });
      if (!response.ok || !response.body) throw new UploadError("Couldn't load that GIF. Please try another.");
      if (Number(response.headers.get("content-length") ?? 0) > max) throw new UploadError("GIF limit is 8 MB.");
      const reader = response.body.getReader();
      const chunks: Uint8Array[] = [];
      let total = 0;
      while (true) {
        const part = await reader.read();
        if (part.done) break;
        total += part.value.length;
        if (total > max) {
          await reader.cancel();
          throw new UploadError("GIF limit is 8 MB.");
        }
        chunks.push(part.value);
      }
      const bytes = Buffer.concat(chunks);
      const mime = bytes.subarray(0, 3).toString() === "GIF" ? "image/gif" :
        bytes.subarray(0, 4).toString() === "RIFF" && bytes.subarray(8, 12).toString() === "WEBP" ? "image/webp" : "";
      if (!mime) throw new UploadError("That selection is not a GIF image. Please choose another.");
      return new File([new Uint8Array(bytes)], mime === "image/gif" ? "profile.gif" : "profile.webp", { type: mime });
    } catch (error) {
      if (error instanceof UploadError) throw error;
      throw new UploadError("Couldn't load that GIF. Please try another.");
    }
  }

  async function saveSlot(
    field: string,
    slot: "avatar_media_id" | "banner_media_id" | "song_media_id" | "background_media_id" | "trailer_media_id",
    rule: "audio" | "image" | "video" | "image-or-video",
  ) {
    let file = form.get(field);
    const gifUrl = field === "avatar" || field === "banner" ? String(form.get(field + "GifUrl") ?? "").trim() : "";
    const profileImage = field === "avatar" || field === "banner";
    if (gifUrl) {
      const perk = await animatedProfilePerk(user.id);
      if (!perk.unlocked) throw new UploadError(ANIMATED_PROFILE_LOCKED);
      file = await pickedGif(gifUrl);
    }
    if (!(file instanceof File) || file.size === 0) return;
    const id = await saveSingleFile(file, rule, profileImage);
    await sql(`update profiles set ${slot} = $2 where user_id = $1`, [user.id, id]);
  }

  try {
    // Reject locked animated uploads before saving any other profile changes.
    for (const field of ["avatar", "banner"] as const) {
      const file = form.get(field);
      const picked = String(form.get(field + "GifUrl") ?? "").trim();
      let animated = Boolean(picked);
      if (file instanceof File && file.size > 0) {
        const upload = await prepareUpload(file);
        animated = animated || isAnimatedImage(upload.bytes, upload.mime);
      }
      if (animated && !(await animatedProfilePerk(user.id)).unlocked) return bad(ANIMATED_PROFILE_LOCKED, 403);
    }
    await saveSlot("avatar", "avatar_media_id", "image");
    await saveSlot("banner", "banner_media_id", "image-or-video");
    await saveSlot("song", "song_media_id", "audio");
    await saveSlot("backgroundImage", "background_media_id", "image");
    await saveSlot("trailer", "trailer_media_id", "video");

    const playlistUploads = form.getAll("playlistTracks").filter((f): f is File => f instanceof File && f.size > 0);
    for (const track of playlistUploads.slice(0, 6)) {
      const id = await saveSingleFile(track, "audio");
      playlistMediaIds.push(id);
    }
    playlistMediaIds = [...new Set(playlistMediaIds)].slice(0, 12);
  } catch (error) {
    if (error instanceof UploadError) return bad(error.message);
    console.error("Profile upload failed", error instanceof Error ? error.message : "unknown error");
    return bad("We couldn't save your profile file because of a server problem. Please try again.", 500);
  }

  if (form.get("clearBackgroundImage") === "true") {
    await sql("update profiles set background_media_id = null where user_id = $1", [user.id]);
  }
  if (form.get("clearTrailer") === "true") {
    await sql("update profiles set trailer_media_id = null where user_id = $1", [user.id]);
  }

  await sql("update users set display_name = $2, bio = $3 where id = $1", [user.id, displayName, bio]);
  await sql(
    `update profiles
     set ticker_text = $2, ticker_speed = $3, ticker_color = $4, ticker_font = $5, theme = $6::jsonb,
         saved_styles = $7::jsonb, apply_theme_to_app = $8, sections = $9::jsonb, top_friend_ids = $10::jsonb,
         layout = $11, allow_friend_decorations = $12, pinned_post_id = $13, badges = $14::jsonb, customization = $15::jsonb,
         featured_post_id = $16, channel_accent = $17, playlist_media_ids = $18::jsonb, custom_reactions = $19::jsonb,
         widgets = $20::jsonb
     where user_id = $1`,
    [
      user.id,
      tickerText,
      tickerSpeed,
      tickerColor,
      tickerFont,
      JSON.stringify(theme),
      JSON.stringify(savedStyles),
      applyThemeToApp,
      JSON.stringify(sections),
      JSON.stringify(topFriendIds),
      layout,
      allowFriendDecorations,
      pinnedPostId,
      JSON.stringify(badges),
      JSON.stringify(customization),
      featuredPostId,
      channelAccent,
      JSON.stringify(playlistMediaIds),
      JSON.stringify(customReactions),
      JSON.stringify(widgets),
    ],
  );
  return json({ ok: true });
}
